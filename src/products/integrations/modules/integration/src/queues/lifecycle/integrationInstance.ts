import { createQueue } from '@lowerdeck/queue';
import { db } from '@metorial-subspace/db';
import { identityInternalService } from '@metorial-subspace/module-identity';
import { identityDeletedQueue } from '@metorial-subspace/module-identity/src/queues/lifecycle/identity';
import { enqueueCallbackInstanceReconcileForIntegrationInstance } from '@metorial-subspace/module-callback/src/queues/reconcile/callbackInstance';
import { enqueueSyncIntegrationInstanceGroupSessionTemplatesMany } from '@metorial-subspace/module-session/src/queues/lifecycle/linkedIntegrationInstanceGroupTemplate';
import {
  enqueueArchiveIntegrationInstanceSessionTemplates,
  enqueueSyncIntegrationInstanceSessionTemplates
} from '@metorial-subspace/module-session/src/queues/lifecycle/linkedSessionTemplate';
import { env } from '../../env';
import { isMagicMcpBackingInstance } from '../../lib/instancePurpose';
import { syncMagicMcpServerProviderRows } from '../../lib/magicMcpBacking/serverProviderSync';
import { indexIntegrationInstanceQueue } from '../search/integrationInstance';
import { enqueueIntegrationInstanceProvidersSet } from './integrationInstanceProvider';
import { integrationInstanceService } from '../../services/integrationInstance';

export let syncIntegrationInstanceProviderCredentials = async (
  integrationInstanceId: string
) => {
  let integrationInstanceProviders = await db.integrationInstanceProvider.findMany({
    where: {
      integrationInstance: {
        id: integrationInstanceId
      },
      status: {
        not: 'deleted'
      }
    },
    select: {
      id: true
    }
  });
  if (integrationInstanceProviders.length === 0) return;

  await identityInternalService.syncIntegrationInstanceProviderCredentials({
    integrationInstanceProviderIds: integrationInstanceProviders.map(
      integrationInstanceProvider => integrationInstanceProvider.id
    )
  });
};

export let runIntegrationInstanceArchivedEffects = async (d: {
  integrationInstanceId: string;
  integrationInstanceOid: bigint;
  archivedAt: Date;
}) => {
  let archivedIntegrationInstanceProviders = await db.integrationInstanceProvider.findMany({
    where: { integrationInstanceOid: d.integrationInstanceOid, status: 'active' },
    select: { id: true }
  });

  await db.integrationInstanceProvider.updateMany({
    where: { integrationInstanceOid: d.integrationInstanceOid, status: 'active' },
    data: {
      status: 'archived',
      archivedAt: d.archivedAt
    }
  });

  await syncMagicMcpServerProviderRows({
    integrationInstanceOids: [d.integrationInstanceOid]
  });

  let ownedIdentities = await db.identity.findMany({
    where: {
      ownedByIntegrationInstanceOid: d.integrationInstanceOid,
      status: 'active'
    },
    select: {
      oid: true,
      id: true
    }
  });
  if (ownedIdentities.length) {
    await db.identity.updateMany({
      where: {
        oid: {
          in: ownedIdentities.map(identity => identity.oid)
        }
      },
      data: {
        status: 'archived',
        archivedAt: d.archivedAt,
        needsReconciliation: true
      }
    });

    await identityDeletedQueue.addMany(
      ownedIdentities.map(identity => ({
        identityId: identity.id
      }))
    );
  }

  await indexIntegrationInstanceQueue.add({
    integrationInstanceId: d.integrationInstanceId
  });
  await enqueueArchiveIntegrationInstanceSessionTemplates({
    integrationInstanceId: d.integrationInstanceId
  });
  if (archivedIntegrationInstanceProviders.length) {
    await enqueueIntegrationInstanceProvidersSet(
      archivedIntegrationInstanceProviders.map(integrationInstanceProvider => ({
        integrationInstanceId: d.integrationInstanceId,
        integrationInstanceProviderId: integrationInstanceProvider.id
      }))
    );
  }
  await integrationInstanceArchiveGroupSourcesManyQueue.add({
    integrationInstanceId: d.integrationInstanceId
  });
  await syncIntegrationInstanceProviderCredentials(d.integrationInstanceId);
  await enqueueCallbackInstanceReconcileForIntegrationInstance({
    integrationInstanceId: d.integrationInstanceId
  });
};

export let integrationInstanceArchiveGroupSourcesManyQueue = createQueue<{
  integrationInstanceId: string;
  cursor?: string;
}>({
  name: 'sub/int/lc/integrationInstance/archiveGroupSourcesMany',
  workerOpts: { concurrency: 1 },
  redisUrl: env.service.REDIS_URL
});

export let integrationInstanceArchiveGroupSourcesManyQueueProcessor =
  integrationInstanceArchiveGroupSourcesManyQueue.process(async data => {
    let integrationInstance = await db.integrationInstance.findUnique({
      where: { id: data.integrationInstanceId }
    });
    if (!integrationInstance || integrationInstance.status !== 'archived') return;

    let groupSources = await db.integrationInstanceGroupSource.findMany({
      where: {
        integrationInstanceOid: integrationInstance.oid,
        status: 'active',
        id: data.cursor ? { gt: data.cursor } : undefined
      },
      orderBy: { id: 'asc' },
      take: 100,
      include: { integrationInstanceGroup: true }
    });
    if (groupSources.length === 0) return;

    let archivedAt = integrationInstance.archivedAt ?? new Date();

    await db.integrationInstanceGroupSource.updateMany({
      where: { oid: { in: groupSources.map(source => source.oid) } },
      data: {
        status: 'archived',
        archivedAt
      }
    });
    await db.integrationInstanceGroupProvider.updateMany({
      where: {
        integrationInstanceGroupSourceOid: {
          in: groupSources.map(source => source.oid)
        },
        status: 'active'
      },
      data: {
        status: 'archived',
        archivedAt
      }
    });

    await enqueueSyncIntegrationInstanceGroupSessionTemplatesMany(
      Array.from(new Set(groupSources.map(source => source.integrationInstanceGroup.id))).map(
        integrationInstanceGroupId => ({ integrationInstanceGroupId })
      )
    );

    let lastSource = groupSources[groupSources.length - 1];
    if (!lastSource) return;

    await integrationInstanceArchiveGroupSourcesManyQueue.add({
      integrationInstanceId: data.integrationInstanceId,
      cursor: lastSource.id
    });
  });

export let integrationInstanceCreatedQueue = createQueue<{ integrationInstanceId: string }>({
  name: 'sub/int/lc/integrationInstance/created',
  workerOpts: { concurrency: 10 },
  redisUrl: env.service.REDIS_URL
});

export let integrationInstanceCreatedQueueProcessor = integrationInstanceCreatedQueue.process(
  async data => {
    let integrationInstance = await db.integrationInstance.findUnique({
      where: { id: data.integrationInstanceId },
      include: {
        tenant: true,
        solution: true,
        environment: true,
        defaultSessionTemplate: true
      }
    });
    if (
      !integrationInstance ||
      integrationInstance.status === 'archived' ||
      integrationInstance.status === 'deleted'
    ) {
      return;
    }

    if (isMagicMcpBackingInstance(integrationInstance)) {
      await indexIntegrationInstanceQueue.add({
        integrationInstanceId: data.integrationInstanceId
      });
      return;
    }

    await integrationInstanceService.createSessionTemplateForIntegrationInstanceInternal({
      tenant: integrationInstance.tenant,
      environment: integrationInstance.environment,
      integrationInstance,
      input: {}
    });

    await indexIntegrationInstanceQueue.add({
      integrationInstanceId: data.integrationInstanceId
    });
    await enqueueSyncIntegrationInstanceSessionTemplates({
      integrationInstanceId: data.integrationInstanceId
    });
    await syncIntegrationInstanceProviderCredentials(data.integrationInstanceId);
    await enqueueCallbackInstanceReconcileForIntegrationInstance({
      integrationInstanceId: data.integrationInstanceId
    });
  }
);

export let integrationInstanceUpdatedQueue = createQueue<{ integrationInstanceId: string }>({
  name: 'sub/int/lc/integrationInstance/updated',
  workerOpts: { concurrency: 10 },
  redisUrl: env.service.REDIS_URL
});

export let integrationInstanceUpdatedQueueProcessor = integrationInstanceUpdatedQueue.process(
  async data => {
    let integrationInstance = await db.integrationInstance.findUnique({
      where: { id: data.integrationInstanceId }
    });
    if (!integrationInstance || isMagicMcpBackingInstance(integrationInstance)) {
      if (integrationInstance) {
        await indexIntegrationInstanceQueue.add({
          integrationInstanceId: data.integrationInstanceId
        });
      }
      return;
    }

    await indexIntegrationInstanceQueue.add({
      integrationInstanceId: data.integrationInstanceId
    });
    await enqueueSyncIntegrationInstanceSessionTemplates({
      integrationInstanceId: data.integrationInstanceId
    });
    await syncIntegrationInstanceProviderCredentials(data.integrationInstanceId);
    await enqueueCallbackInstanceReconcileForIntegrationInstance({
      integrationInstanceId: data.integrationInstanceId
    });
  }
);

export let integrationInstanceArchivedQueue = createQueue<{ integrationInstanceId: string }>({
  name: 'sub/int/lc/integrationInstance/archived',
  workerOpts: { concurrency: 10 },
  redisUrl: env.service.REDIS_URL
});

export let integrationInstanceArchivedQueueProcessor =
  integrationInstanceArchivedQueue.process(async data => {
    let integrationInstance = await db.integrationInstance.findUnique({
      where: { id: data.integrationInstanceId }
    });
    if (!integrationInstance || integrationInstance.status !== 'archived') return;

    await runIntegrationInstanceArchivedEffects({
      integrationInstanceId: data.integrationInstanceId,
      integrationInstanceOid: integrationInstance.oid,
      archivedAt: integrationInstance.archivedAt ?? new Date()
    });
  });

export let integrationInstanceDeletedQueue = createQueue<{ integrationInstanceId: string }>({
  name: 'sub/int/lc/integrationInstance/deleted',
  workerOpts: { concurrency: 10 },
  redisUrl: env.service.REDIS_URL
});

export let integrationInstanceDeletedQueueProcessor = integrationInstanceDeletedQueue.process(
  async data => {
    await indexIntegrationInstanceQueue.add({
      integrationInstanceId: data.integrationInstanceId
    });
  }
);
