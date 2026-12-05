import { createLock } from '@lowerdeck/lock';
import { type Environment, type Solution, type Tenant } from '@metorial-subspace/db';
import { identityActorService, identityService } from '@metorial-subspace/module-identity';
import { env } from '../../env';
import { integrationProviderVersionInclude } from '../../lib/integrationIncludes';
import { integrationInstanceProviderInclude } from '../integrationInstance';
import { integrationInstanceGroupInclude } from '../integrationInstanceGroup';
import { integrationVersionInclude } from '../integrationVersion';

export type BackingProviderInput = {
  providerDeploymentId: string;
  providerConfigId?: string | null;
  providerAuthConfigId?: string | null;
  toolFilters?: PrismaJson.ToolFilter | null;
};

export type MagicMcpBackingInputBase = {
  id: string;
  name?: string | null;
  description?: string | null;
  metadata?: Record<string, any> | null;
  privateMetadata?: Record<string, any> | null;
  identityActorId?: string | null;
  identityId?: string | null;
  ownerActorId?: string | null;
  isOwnerLocked?: boolean;
  isOwnerOnlyVisible?: boolean;
  maxSessionDurationInMinutes: number;
};

export type MagicMcpOwnerType = 'provider_template' | 'integration' | 'server_owned';

let magicMcpBackingLock = createLock({
  name: 'sub/int/magicMcpBacking/upsert/lock',
  redisUrl: env.service.REDIS_URL
});

// An upsert holds the lock for a whole transaction, so concurrent upserts of the same backing
// (e.g. endpoints sharing a server) legitimately wait longer than the 5s default.
let MAGIC_MCP_BACKING_LOCK_ACQUISITION_TIMEOUT_MS = 20_000;

export let withMagicMcpBackingLock = async <T>(
  keys: string | string[],
  cb: () => Promise<T>
) => {
  let sortedKeys = Array.isArray(keys) ? Array.from(new Set(keys)).sort() : [keys];

  let run = async (idx: number): Promise<T> => {
    let key = sortedKeys[idx];
    if (!key) return await cb();

    return await magicMcpBackingLock.usingLock(key, async () => await run(idx + 1), {
      acquisitionTimeoutMs: MAGIC_MCP_BACKING_LOCK_ACQUISITION_TIMEOUT_MS,
      retryCount: 100
    });
  };

  return await run(0);
};

let magicMcpBackingIntegrationInclude = {
  currentVersion: {
    include: integrationVersionInclude
  },
  providers: {
    where: { status: 'active' as const },
    include: {
      provider: true,
      currentVersion: {
        include: integrationProviderVersionInclude
      }
    }
  },
  providerTemplateBacking: true,
  magicMcpServerBacking: true
} as const;

export let magicMcpProviderTemplateBackingInclude = {
  integration: {
    include: magicMcpBackingIntegrationInclude
  }
} as const;

export let magicMcpServerBackingInclude = {
  providerTemplateBacking: {
    include: magicMcpProviderTemplateBackingInclude
  },
  ownerIntegration: {
    include: magicMcpBackingIntegrationInclude
  },
  integration: {
    include: magicMcpBackingIntegrationInclude
  },
  integrationInstance: {
    include: {
      integration: true,
      identityActor: true,
      identity: true,
      integrationInstanceProviders: {
        where: { status: 'active' as const, isParentDeleted: false },
        include: integrationInstanceProviderInclude
      }
    }
  },
  sessionTemplate: true,
  ephemeralManagedSession: true,
  actor: true
} as const;

export let getMagicMcpOwnerType = (d: {
  ownerType: MagicMcpOwnerType;
  providerTemplateBackingOid?: bigint | null;
  ownerIntegrationOid?: bigint | null;
}) => {
  if (d.ownerType === 'provider_template' || d.providerTemplateBackingOid) {
    return 'provider_template' as const;
  }
  if (d.ownerType === 'integration' || d.ownerIntegrationOid) {
    return 'integration' as const;
  }

  return 'server_owned' as const;
};

export let getMagicMcpOwnerIntegration = <
  T extends {
    ownerType: MagicMcpOwnerType;
    providerTemplateBacking: { integration: any } | null;
    ownerIntegration: any | null;
    integration: any | null;
  }
>(
  backing: T
) => {
  let ownerType = getMagicMcpOwnerType(backing);
  if (ownerType === 'provider_template') {
    return backing.providerTemplateBacking?.integration ?? null;
  }
  if (ownerType === 'integration') {
    return backing.ownerIntegration ?? null;
  }

  return backing.integration ?? null;
};

export type MagicMcpBackingPolicy = {
  ownerType: MagicMcpOwnerType;
  canMutateIntegrationProviders: boolean;
  canMutateIntegrationInstanceProviders: boolean;
  canArchiveProviders: boolean;
  archivesIntegration: boolean;
  archivesIntegrationInstance: boolean;
};

export let resolveMagicMcpBackingPolicy = (d: {
  ownerType: MagicMcpOwnerType;
  providerTemplateBackingOid?: bigint | null;
  ownerIntegrationOid?: bigint | null;
}): MagicMcpBackingPolicy => {
  let ownerType = getMagicMcpOwnerType(d);

  if (ownerType === 'server_owned') {
    return {
      ownerType,
      canMutateIntegrationProviders: true,
      canMutateIntegrationInstanceProviders: true,
      canArchiveProviders: true,
      archivesIntegration: true,
      archivesIntegrationInstance: true
    };
  }

  if (ownerType === 'provider_template') {
    return {
      ownerType,
      canMutateIntegrationProviders: false,
      canMutateIntegrationInstanceProviders: true,
      canArchiveProviders: false,
      archivesIntegration: false,
      archivesIntegrationInstance: true
    };
  }

  return {
    ownerType,
    canMutateIntegrationProviders: false,
    canMutateIntegrationInstanceProviders: false,
    canArchiveProviders: false,
    archivesIntegration: false,
    archivesIntegrationInstance: false
  };
};

export let magicMcpEndpointBackingInclude = {
  integrationGroup: {
    include: integrationInstanceGroupInclude
  },
  sessionTemplate: true,
  ephemeralManagedSession: true,
  actor: true,
  members: {
    include: {
      magicMcpServerBacking: {
        include: magicMcpServerBackingInclude
      },
      integrationInstanceProvider: {
        include: {
          integrationInstance: {
            include: {
              identityActor: true,
              identity: true
            }
          }
        }
      }
    }
  },
  servers: {
    include: {
      magicMcpServerBacking: {
        include: magicMcpServerBackingInclude
      }
    }
  }
} as const;

type MagicMcpEndpointBackingMemberSource = {
  members: {
    magicMcpServerBacking: { integrationInstance: MemberIntegrationInstance } | null;
    integrationInstanceProvider: { integrationInstance: MemberIntegrationInstance } | null;
  }[];
  servers: { magicMcpServerBacking: { integrationInstance: MemberIntegrationInstance } }[];
};

type MemberIntegrationInstance = {
  identityActor: { id: string } | null;
  identity: { id: string } | null;
};

// Backings written before members existed only have server rows until their next upsert.
export let getMagicMcpEndpointBackingMemberIntegrationInstances = (
  backing: MagicMcpEndpointBackingMemberSource
) => {
  if (!backing.members.length) {
    return backing.servers.map(server => server.magicMcpServerBacking.integrationInstance);
  }

  return backing.members.flatMap(member => {
    let integrationInstance =
      member.magicMcpServerBacking?.integrationInstance ??
      member.integrationInstanceProvider?.integrationInstance;

    return integrationInstance ? [integrationInstance] : [];
  });
};

export let resolveActorOid = async (d: {
  tenant: Tenant;
  solution: Solution;
  environment: Environment;
  identityActorId?: string | null;
  identityId?: string | null;
}) => {
  if (!d.identityActorId && d.identityId) {
    let identity = await identityService.getIdentityByIdInternal({
      tenant: d.tenant,
      environment: d.environment,
      identityId: d.identityId
    });

    return identity?.actorOid ?? null;
  }

  if (!d.identityActorId) return null;

  let actor = await identityActorService.getIdentityActorByIdInternal({
    tenant: d.tenant,
    environment: d.environment,
    identityActorId: d.identityActorId
  });

  return actor.oid;
};
