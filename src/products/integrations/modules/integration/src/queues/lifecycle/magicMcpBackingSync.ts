import { createQueue, QueueRetryError } from '@lowerdeck/queue';
import { db, type Environment, type Solution, type Tenant } from '@metorial-subspace/db';
import { sessionTemplateProviderService } from '@metorial-subspace/module-session';
import { enqueueSessionTemplateSyncHash } from '@metorial-subspace/module-session/src/queues/lifecycle/sessionTemplateProvider';
import { env } from '../../env';
import { integrationInstanceGroupProviderService } from '../../services/integrationInstanceGroupProvider';
import { syncMagicMcpServerProviderRows } from '../../lib/magicMcpBacking/serverProviderSync';

export type MagicMcpBackingReconcileInput = {
  tenantId: string;
  solutionId: string;
  environmentId: string;
} & (
  | { kind: 'server'; magicMcpServerBackingId: string }
  | { kind: 'endpoint'; magicMcpEndpointBackingId: string }
);

export let magicMcpBackingReconcileQueue = createQueue<MagicMcpBackingReconcileInput>({
  name: 'sub/int/magicMcpBacking/reconcile',
  workerOpts: { concurrency: 10 },
  redisUrl: env.service.REDIS_URL
});

let loadScope = async (d: { tenantId: string; solutionId: string; environmentId: string }) => {
  let environment = await db.environment.findFirst({
    where: {
      id: d.environmentId,
      tenant: { OR: [{ id: d.tenantId }, { identifier: d.tenantId }] }
    },
    include: {
      tenant: true
    }
  });
  if (!environment) throw new QueueRetryError();
  let solution = await db.solution.findFirst({
    where: {
      OR: [{ id: d.solutionId }, { identifier: d.solutionId }]
    }
  });
  if (!solution) throw new QueueRetryError();

  return {
    tenant: environment.tenant,
    solution,
    environment
  };
};

export let enqueueMagicMcpEndpointBackingReconcile = async (d: {
  tenant: Tenant;
  solution: Solution;
  environment: Environment;
  magicMcpEndpointBackingId: string;
}) => {
  await magicMcpBackingReconcileQueue.add({
    kind: 'endpoint',
    tenantId: d.tenant.id,
    solutionId: d.solution.id,
    environmentId: d.environment.id,
    magicMcpEndpointBackingId: d.magicMcpEndpointBackingId
  });
};

// Backings created before the inline sync could be left with isReconciling set.
let clearLegacyReconcilingFlag = async (ephemeralManagedSession: {
  oid: bigint;
  isReconciling: boolean;
}) => {
  if (!ephemeralManagedSession.isReconciling) return;

  await db.ephemeralManagedSession.update({
    where: { oid: ephemeralManagedSession.oid },
    data: { isReconciling: false }
  });
};

export let syncMagicMcpServerBacking = async (d: {
  tenant: Tenant;
  solution: Solution;
  environment: Environment;
  magicMcpServerBackingId: string;
}) => {
  let backing = await db.magicMcpServerBacking.findFirst({
    where: {
      id: d.magicMcpServerBackingId,
      integrationInstance: {
        tenantOid: d.tenant.oid,
        solutionOid: d.solution.oid,
        environmentOid: d.environment.oid
      }
    },
    include: {
      integrationInstance: true,
      sessionTemplate: true,
      ephemeralManagedSession: true
    }
  });
  if (!backing) throw new QueueRetryError();

  try {
    await sessionTemplateProviderService.syncForIntegrationInstance({
      sessionTemplate: backing.sessionTemplate,
      integrationInstance: backing.integrationInstance
    });
    await enqueueSessionTemplateSyncHash(backing.sessionTemplate.id);

    await syncMagicMcpServerProviderRows({ magicMcpServerBackingOids: [backing.oid] });
  } finally {
    await clearLegacyReconcilingFlag(backing.ephemeralManagedSession);
  }
};

let serverBackingProvidersInclude = {
  integrationInstance: {
    include: {
      integrationInstanceProviders: {
        where: { status: 'active' as const, isParentDeleted: false },
        include: { currentVersion: true }
      }
    }
  }
};

type SyncInstanceProvider = {
  id: string;
  status: string;
  isParentDeleted: boolean;
  currentVersion: { configOid: bigint | null } | null;
};

type MagicMcpEndpointBackingSyncMember = {
  toolFilters: unknown;
  nameTemplate: string | null;
  magicMcpServerBacking: {
    integrationInstance: { integrationInstanceProviders: SyncInstanceProvider[] };
  } | null;
  integrationInstanceProvider: SyncInstanceProvider | null;
};

let isSyncableInstanceProvider = (provider: SyncInstanceProvider) =>
  provider.status === 'active' &&
  !provider.isParentDeleted &&
  !!provider.currentVersion?.configOid;

export let getMagicMcpEndpointBackingGroupProviderInput = (
  members: MagicMcpEndpointBackingSyncMember[]
) =>
  members.flatMap(member => {
    let toolFilters = member.toolFilters as PrismaJson.ToolFilter | null;

    // Server members follow the server backing's current instance providers, so relinking a
    // standalone magic server reaches every endpoint containing it.
    let providers = member.magicMcpServerBacking
      ? member.magicMcpServerBacking.integrationInstance.integrationInstanceProviders
      : member.integrationInstanceProvider
        ? [member.integrationInstanceProvider]
        : [];

    return providers.filter(isSyncableInstanceProvider).map(provider => ({
      integrationInstanceProviderId: provider.id,
      toolFilters,
      nameTemplate: member.nameTemplate
    }));
  });

export let syncMagicMcpEndpointBacking = async (d: {
  tenant: Tenant;
  solution: Solution;
  environment: Environment;
  magicMcpEndpointBackingId: string;
}) => {
  let backing = await db.magicMcpEndpointBacking.findFirst({
    where: {
      id: d.magicMcpEndpointBackingId,
      integrationGroup: {
        tenantOid: d.tenant.oid,
        solutionOid: d.solution.oid,
        environmentOid: d.environment.oid
      }
    },
    include: {
      integrationGroup: true,
      sessionTemplate: true,
      ephemeralManagedSession: true,
      members: {
        include: {
          magicMcpServerBacking: { include: serverBackingProvidersInclude },
          integrationInstanceProvider: { include: { currentVersion: true } }
        },
        orderBy: { oid: 'asc' }
      },
      servers: {
        include: {
          magicMcpServerBacking: { include: serverBackingProvidersInclude }
        }
      }
    }
  });
  if (!backing) throw new QueueRetryError();

  try {
    let members: MagicMcpEndpointBackingSyncMember[] = backing.members.length
      ? backing.members
      : backing.servers.map(server => ({
          ...server,
          integrationInstanceProvider: null,
          nameTemplate: null
        }));

    let seenInstanceProviderIds = new Set<string>();
    let input = getMagicMcpEndpointBackingGroupProviderInput(members).filter(provider => {
      if (seenInstanceProviderIds.has(provider.integrationInstanceProviderId)) return false;
      seenInstanceProviderIds.add(provider.integrationInstanceProviderId);
      return true;
    });

    await integrationInstanceGroupProviderService.syncMagicMcpIntegrationInstanceGroupProvidersInternal(
      {
        tenant: d.tenant,
        environment: d.environment,
        integrationInstanceGroup: backing.integrationGroup,
        input
      }
    );

    await sessionTemplateProviderService.syncForIntegrationInstanceGroup({
      sessionTemplate: backing.sessionTemplate,
      integrationInstanceGroup: backing.integrationGroup
    });
    await enqueueSessionTemplateSyncHash(backing.sessionTemplate.id);
  } finally {
    await clearLegacyReconcilingFlag(backing.ephemeralManagedSession);
  }
};

export let magicMcpBackingReconcileQueueProcessor = magicMcpBackingReconcileQueue.process(
  async data => {
    let scope = await loadScope(data);

    if (data.kind === 'server') {
      await syncMagicMcpServerBacking({
        ...scope,
        magicMcpServerBackingId: data.magicMcpServerBackingId
      });
      return;
    }

    await syncMagicMcpEndpointBacking({
      ...scope,
      magicMcpEndpointBackingId: data.magicMcpEndpointBackingId
    });
  }
);
