import { getSentry } from '@lowerdeck/sentry';
import type {
  SlateAuthConfigProfileStatus,
  SlateAuthMethod
} from '@mtsrc/slates-hub-db/client';
import { db, withTransaction } from '@mtsrc/slates-hub-db/db';
import { ID, snowflake } from '@mtsrc/slates-hub-db/id';
import { slateErrorService } from '@mtsrc/slates-hub-module-errors/slateError';
import { slateInvocationService } from '@mtsrc/slates-hub-module-invocations/slateInvocation';
import { secretService } from '@mtsrc/slates-hub-module-secrets/secret';

let Sentry = getSentry();

export type AuthProfileFetchOutcome =
  'resolved' | 'unsupported' | 'failed' | 'deferred' | 'not_found';

export let isProfileFetchSupported = (authMethod: Pick<SlateAuthMethod, 'spec'>) =>
  !!authMethod.spec.capabilities.getProfile?.enabled;

export let initialProfileStatus = (
  authMethod: Pick<SlateAuthMethod, 'spec'>
): SlateAuthConfigProfileStatus =>
  isProfileFetchSupported(authMethod) ? 'pending' : 'unsupported';

let asString = (value: unknown) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'bigint') return String(value);
  return null;
};

export let storeAuthProfile = async (d: {
  authConfigOid: bigint;
  status: SlateAuthConfigProfileStatus;
  profile?: SlatesHubPrismaJson.AuthProfile;
}) =>
  withTransaction(async db => {
    // Serializes concurrent writers (inline resolve + queue) so only one emits the event.
    await db.$queryRaw`SELECT "oid" FROM "SlateAuthConfig" WHERE "oid" = ${d.authConfigOid} FOR UPDATE`;

    let current = await db.slateAuthConfig.findUnique({ where: { oid: d.authConfigOid } });
    if (!current) return { changed: false };

    let next = d.profile
      ? {
          profileUid: asString(d.profile.id),
          profileEmail: asString(d.profile.email),
          profileName: asString(d.profile.name),
          profileImageUrl: asString(d.profile.imageUrl)
        }
      : {
          profileUid: current.profileUid,
          profileEmail: current.profileEmail,
          profileName: current.profileName,
          profileImageUrl: current.profileImageUrl
        };

    // A failed refetch keeps a previously resolved profile intact.
    let status =
      d.status === 'failed' && current.profileStatus === 'resolved' ? 'resolved' : d.status;

    let changed =
      current.profileStatus !== status ||
      current.profileUid !== next.profileUid ||
      current.profileEmail !== next.profileEmail ||
      current.profileName !== next.profileName ||
      current.profileImageUrl !== next.profileImageUrl;

    await db.slateAuthConfig.update({
      where: { oid: d.authConfigOid },
      data: {
        ...next,
        ...(d.profile ? { profile: d.profile } : {}),
        profileStatus: status
      }
    });

    if (changed) {
      await db.slateAuthConfigEvent.create({
        data: {
          oid: snowflake.nextId(),
          id: ID.generateIdSync('slateAuthConfigEvent'),
          type: 'profile_updated',
          configOid: d.authConfigOid
        }
      });
    }

    return { changed };
  });

export let fetchAndStoreAuthProfile = async (d: {
  configId: string;
}): Promise<AuthProfileFetchOutcome> => {
  let authConfig = await db.slateAuthConfig.findFirst({
    where: { id: d.configId },
    include: {
      authMethod: {
        include: {
          mostRecentSpecification: {
            include: {
              mostRecentVersion: true
            }
          }
        }
      },
      oauthCredentials: true,
      tenant: true
    }
  });
  if (!authConfig) return 'not_found';

  if (!isProfileFetchSupported(authConfig.authMethod)) {
    await storeAuthProfile({ authConfigOid: authConfig.oid, status: 'unsupported' });
    return 'unsupported';
  }

  let version = authConfig.authMethod.mostRecentSpecification?.mostRecentVersion;
  if (!version) return 'deferred';

  let decrypted = await secretService.DANGEROUSLY_decryptSecret({
    secretOid: authConfig.secretOid,
    purpose: 'slate_authentication_configuration',
    tenant: authConfig.tenant,
    note: `prof cfg:${authConfig.id}`
  });

  // Auth output is produced by processAuthQueue, which enqueues the profile fetch once done.
  if (!decrypted.output) return 'deferred';

  let stack = await slateInvocationService.createInvocation({
    tenant: authConfig.tenant,
    slateVersion: version,
    participants: []
  });
  let res = await slateInvocationService.getAuthProfile({
    stack,
    authenticationMethodId: authConfig.authMethod.key,
    scopes: authConfig.oauthCredentials?.scopes || [],
    input: decrypted.input || {},
    output: decrypted.output
  });

  if (res.status === 'error') {
    Sentry.captureMessage('Failed to fetch auth profile', {
      level: 'warning',
      extra: {
        authConfigId: authConfig.id,
        errorCode: res.error.code,
        errorMessage: res.error.message,
        invocationId: res.invocation.id
      }
    });
    slateErrorService
      .recordSlateError({
        type: 'profile_fetch_failed',
        errorCode: res.error.code,
        errorMessage: res.error.message,
        tenantOid: authConfig.tenant.oid,
        slateOid: authConfig.authMethod.mostRecentSpecification?.slateOid,
        slateVersionOid: version.oid,
        invocationOid: res.invocation.oid,
        authConfigOid: authConfig.oid
      })
      .catch(() => {});

    await storeAuthProfile({ authConfigOid: authConfig.oid, status: 'failed' });
    return 'failed';
  }

  await storeAuthProfile({
    authConfigOid: authConfig.oid,
    status: 'resolved',
    profile: {
      ...res.data.profile,
      id: res.data.profile.id ? String(res.data.profile.id) : undefined,
      email: res.data.profile.email,
      name: res.data.profile.name,
      imageUrl: res.data.profile.imageUrl
    }
  });

  return 'resolved';
};
