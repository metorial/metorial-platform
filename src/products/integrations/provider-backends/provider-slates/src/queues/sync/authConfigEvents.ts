import { canonicalize } from '@lowerdeck/canonicalize';
import { createLock } from '@lowerdeck/lock';
import { Hash } from '@lowerdeck/hash';
import { createQueue, QueueRetryError } from '@lowerdeck/queue';
import { db, getId } from '@metorial-subspace/db';
import { providerAuthConfigProfileService } from '@metorial-subspace/module-provider-internal';
import { providerIssueRecorderService } from '@metorial-subspace/module-provider-issue';
import {
  recordProviderAuthErrorUsage,
  recordProviderAuthEventUsage
} from '@metorial/module-usage';
import {
  createProviderInvocationId,
  getRetentionPolicy,
  redactJsonShape,
  redactSensitiveKeys
} from '@metorial-subspace/provider-utils';
import { backend as slatesBackend } from '../../backend';
import { getTenantForSlates, slates } from '../../client';
import { env } from '../../env';
import { shouldApplyProfile, toProviderAuthProfile } from '../../impl/profileMapping';

type SlateAuthConfigEventItem = Awaited<
  ReturnType<typeof slates.slateAuthConfigEvent.listSync>
>['items'][number];

let DEFAULT_ERROR_MESSAGES: Record<string, string> = {
  oauth_token_refresh_failed: 'Failed to refresh the OAuth authentication token.'
};

let pickErrorSource = (value: unknown) => {
  if (
    value &&
    typeof value === 'object' &&
    'code' in value &&
    typeof (value as any).code === 'string'
  ) {
    let v = value as { code: string; message?: unknown };
    return {
      code: v.code,
      message: typeof v.message === 'string' && v.message.length ? v.message : null
    };
  }
  return null;
};

let getErrorInfo = (event: SlateAuthConfigEventItem) => {
  let fromEvent = pickErrorSource(event.error);
  if (fromEvent) {
    return {
      code: fromEvent.code,
      message: fromEvent.message ?? DEFAULT_ERROR_MESSAGES[fromEvent.code] ?? fromEvent.code
    };
  }

  let fromInvocation = pickErrorSource(event.invocation?.error);
  if (fromInvocation) {
    return {
      code: fromInvocation.code,
      message:
        fromInvocation.message ??
        DEFAULT_ERROR_MESSAGES[fromInvocation.code] ??
        fromInvocation.code
    };
  }

  let code = event.type;
  return {
    code,
    message:
      DEFAULT_ERROR_MESSAGES[code] ??
      'An unknown error occurred while processing the authentication configuration.'
  };
};

let getProviderInvocationId = (slateInvocationId: string | null | undefined) =>
  slateInvocationId ? createProviderInvocationId('slate.invocation', slateInvocationId) : null;

let getEventStatus = (event: SlateAuthConfigEventItem): 'succeeded' | 'failed' => {
  if (event.type.endsWith('_failed')) return 'failed';

  let invocationStatus = event.invocation?.status;
  if (invocationStatus === 'invocation_failed' || invocationStatus === 'message_failed') {
    return 'failed';
  }

  return 'succeeded';
};

export let syncAuthConfigEventsQueue = createQueue<{}>({
  name: 'sub/slt/authEvt/many',
  redisUrl: env.service.REDIS_URL
});

export let syncAuthConfigEventQueue = createQueue<{
  event: SlateAuthConfigEventItem;
}>({
  name: 'sub/slt/authEvt/single',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 10 }
});

let lock = createLock({
  name: 'sub/slt/authEvt/lock',
  redisUrl: env.service.REDIS_URL
});

let profileLock = createLock({
  name: 'sub/slt/authEvt/profile/lock',
  redisUrl: env.service.REDIS_URL
});

export let syncAuthConfigEventsQueueProcessor = syncAuthConfigEventsQueue.process(async () =>
  lock.usingLock(slatesBackend.id, async () => {
    let backend = await db.backend.findFirst({
      where: { id: slatesBackend.id },
      include: { slatesSyncAuthConfigEventCursor: true }
    });
    if (!backend) throw new QueueRetryError();

    let events = await slates.slateAuthConfigEvent.listSync({
      limit: 100,
      after: backend.slatesSyncAuthConfigEventCursor?.cursor,
      order: 'asc'
    });
    if (!events.items.length) return;

    await syncAuthConfigEventQueue.addManyWithOps(
      events.items.map(event => ({
        data: { event },
        opts: { id: event.id }
      }))
    );

    let lastItem = events.items[events.items.length - 1];
    if (!lastItem) return;

    await db.slatesSyncAuthConfigEventCursor.upsert({
      where: { backendOid: backend.oid },
      create: { backendOid: backend.oid, cursor: lastItem.id },
      update: { cursor: lastItem.id }
    });

    await syncAuthConfigEventsQueue.add({});
  })
);

export let syncAuthConfigEventQueueProcessor = syncAuthConfigEventQueue.process(async data => {
  let slateAuthConfig = await db.slateAuthConfig.findUnique({
    where: { id: data.event.authConfigId }
  });
  if (!slateAuthConfig) throw new QueueRetryError();

  let authConfigVersion = await db.providerAuthConfigVersion.findUnique({
    where: { slateAuthConfigOid: slateAuthConfig.oid },
    include: { authConfig: { include: { tenant: true } } }
  });
  if (!authConfigVersion) throw new QueueRetryError();

  let retention = getRetentionPolicy(authConfigVersion.authConfig.tenant);
  let safePayload = redactSensitiveKeys(data.event);

  let authConfigEvent = await db.providerAuthConfigEvent.findUnique({
    where: {
      sourceType_sourceId: {
        sourceType: 'slates.auth_config_event',
        sourceId: data.event.id
      }
    }
  });

  if (!authConfigEvent) {
    authConfigEvent = await db.providerAuthConfigEvent.create({
      data: {
        ...getId('providerAuthConfigEvent'),
        type: data.event.type,
        status: getEventStatus(data.event),
        sourceType: 'slates.auth_config_event',
        sourceId: data.event.id,
        providerInvocationId: getProviderInvocationId(data.event.invocation?.id),
        payload: retention.storeErrorPayload ? safePayload : redactJsonShape(safePayload),
        authConfigOid: authConfigVersion.authConfigOid,
        authCredentialsOid:
          authConfigVersion.authCredentialsOid ??
          authConfigVersion.authConfig.authCredentialsOid,
        providerOid: authConfigVersion.authConfig.providerOid,
        tenantOid: authConfigVersion.authConfig.tenantOid,
        projectOid: authConfigVersion.authConfig.projectOid,
        environmentOid: authConfigVersion.authConfig.environmentOid,
        instanceOid: authConfigVersion.authConfig.instanceOid,
        solutionOid: authConfigVersion.authConfig.solutionOid
      }
    });

    await recordProviderAuthEventUsage(authConfigEvent);
  }

  if (data.event.type === 'profile_updated') {
    // Events carry the hub's values at listing time and run concurrently, so read the
    // current profile under a lock instead: the last writer always stores the newest state.
    await profileLock.usingLock(authConfigVersion.authConfig.id, async () => {
      let authConfig = await db.providerAuthConfig.findUniqueOrThrow({
        where: { oid: authConfigVersion.authConfigOid }
      });
      if (
        authConfig.currentVersionOid &&
        authConfig.currentVersionOid !== authConfigVersion.oid
      ) {
        return;
      }

      let tenant = await getTenantForSlates(authConfigVersion.authConfig.tenant);
      let config = await slates.slateAuthConfig.get({
        tenantId: tenant.id,
        slateAuthConfigId: slateAuthConfig.id
      });

      let profile = toProviderAuthProfile(config);
      if (!shouldApplyProfile(authConfig, profile)) return;

      await providerAuthConfigProfileService.applyProfile({ authConfig, profile });
    });

    return;
  }

  if (data.event.type !== 'oauth_token_refresh_failed') return;
  if (!retention.collectErrors) return;

  let existingError = await db.providerAuthConfigError.findUnique({
    where: {
      sourceType_sourceId: {
        sourceType: 'slates.auth_config_event',
        sourceId: data.event.id
      }
    }
  });
  if (existingError) return;

  let { code, message } = getErrorInfo(data.event);

  let error = await db.providerAuthConfigError.create({
    data: {
      ...getId('providerAuthConfigError'),
      type: data.event.type,
      sourceType: 'slates.auth_config_event',
      sourceId: data.event.id,
      isProcessing: true,
      code,
      message,
      payload: retention.storeErrorPayload ? safePayload : redactJsonShape(safePayload),
      providerInvocationId: getProviderInvocationId(data.event.invocation?.id),
      authConfigEventOid: authConfigEvent.oid,
      authConfigOid: authConfigVersion.authConfigOid,
      authCredentialsOid:
        authConfigVersion.authCredentialsOid ??
        authConfigVersion.authConfig.authCredentialsOid,
      providerOid: authConfigVersion.authConfig.providerOid,
      tenantOid: authConfigVersion.authConfig.tenantOid,
      projectOid: authConfigVersion.authConfig.projectOid,
      environmentOid: authConfigVersion.authConfig.environmentOid,
      instanceOid: authConfigVersion.authConfig.instanceOid,
      solutionOid: authConfigVersion.authConfig.solutionOid
    }
  });

  await recordProviderAuthErrorUsage(error);

  let hash = await Hash.sha256(
    canonicalize([
      error.type,
      String(error.providerOid),
      String(error.tenantOid),
      error.code,
      error.message
    ])
  );

  let group = await db.providerAuthConfigErrorGlobal.upsert({
    where: {
      type_hash_tenantOid: {
        type: error.type,
        hash,
        tenantOid: error.tenantOid
      }
    },
    create: {
      ...getId('providerAuthConfigErrorGlobal'),
      type: error.type,
      code: error.code,
      message: error.message,
      hash,
      providerOid: error.providerOid,
      tenantOid: error.tenantOid,
      projectOid: error.projectOid,
      environmentOid: error.environmentOid,
      instanceOid: error.instanceOid,
      firstOccurrenceOid: error.oid
    },
    update: {}
  });

  await db.providerAuthConfigErrorGlobal.updateMany({
    where: { oid: group.oid },
    data: { occurrenceCount: { increment: 1 } }
  });

  await db.providerAuthConfigError.update({
    where: { oid: error.oid },
    data: {
      isProcessing: false,
      groupOid: group.oid
    }
  });

  await providerIssueRecorderService.recordAuthConfigError({ authConfigErrorId: error.id });
});
