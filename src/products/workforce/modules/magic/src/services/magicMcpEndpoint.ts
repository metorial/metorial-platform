import {
  badRequestError,
  conflictError,
  forbiddenError,
  notFoundError,
  preconditionFailedError,
  ServiceError
} from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import { slugify } from '@lowerdeck/slugify';
import {
  ConsumerProfile,
  db,
  ID,
  Instance,
  MagicMcpEndpoint,
  MagicMcpEndpointStatus,
  MagicMcpServer,
  OrganizationActor,
  Prisma,
  Skill,
  SkillGroup,
  withTransaction
} from '@metorial/db';
import {
  assertCanAttachCoreOwnedResources,
  assertCanChangeCoreOwnerLock,
  assertCanChangeCoreOwnerOnlyVisibility,
  assertCanSeeCoreOwnedResource,
  assertCanUseCoreOwnedResources,
  getOwnershipAccessor,
  internalOwnershipAccessor,
  ownedCoreResourceWhere,
  subspaceScopeService,
  type OwnershipFilter
} from '@metorial-subspace/module-tenant';
import {
  ensureMagicMcpEndpointBacking,
  setMagicMcpEndpointBackingOwnerLock
} from '../lib/backing';
import {
  endpointHasServerMemberWhere,
  getEndpointMemberServers,
  migrateEndpointServersToMembers,
  mirrorServerMemberToLink,
  removeServerLinks
} from '../lib/endpointMembers';
import { magicMcpServerOwnerActorSelect } from '../lib/ownerActor';
import { Fabric } from '@metorial/fabric';
import { generatePlainId } from '@metorial/id';
import { flagService } from '@metorial/module-flags';
import {
  consumerMagicMcpReadRoles,
  consumerMagicMcpWriteRoles,
  type AnyAccessTagSelector
} from '@metorial/module-access';
import { magicMcpEndpointDeletedQueue } from '../queues/lifecycle/magicMcpEndpoint';
import { getAccessTagFilter, getActiveStatusFilter } from './consumerAccess';

let buildSlug = (name?: string | null) => {
  let base = slugify(name ?? '');
  if (base.length > 0) return `${base}-${generatePlainId(4)}`;

  return `magic-endpoint-${generatePlainId(10)}`;
};

type MagicMcpEndpointToolFilter =
  | {
      type: 'tool_keys';
      keys: string[];
    }
  | {
      type: 'tool_categories';
      keys: string[];
    }
  | {
      type: 'tool_regex';
      pattern: string;
    }
  | {
      type: 'resource_regex';
      pattern: string;
    }
  | {
      type: 'resource_uris';
      uris: string[];
    }
  | {
      type: 'prompt_keys';
      keys: string[];
    }
  | {
      type: 'prompt_regex';
      pattern: string;
    };

export type MagicMcpEndpointToolFilters =
  MagicMcpEndpointToolFilter | MagicMcpEndpointToolFilter[] | null;

export type MagicMcpEndpointSkillSelectionInput = {
  skills: Pick<Skill, 'oid'>[];
  skillGroups: Pick<SkillGroup, 'oid'>[];
};

type MagicMcpEndpointServerInput = {
  magicMcpServerId: string;
  toolFilters?: MagicMcpEndpointToolFilters;
};

type MagicMcpEndpointServerMemberInput = {
  type: 'magic_mcp_server';
} & MagicMcpEndpointServerInput;

type MagicMcpEndpointAccountMemberInput = {
  type: 'connection_account';
  connectionAccountId: string;
  toolFilters?: MagicMcpEndpointToolFilters;
};

export type MagicMcpEndpointMemberInput =
  MagicMcpEndpointServerMemberInput | MagicMcpEndpointAccountMemberInput;

let toNullableJson = (value: Prisma.InputJsonValue | null | undefined) => {
  if (value === undefined) return undefined;
  if (value === null) return Prisma.JsonNull;

  return value;
};

let buildSkillSelection = async (selection: MagicMcpEndpointSkillSelectionInput | null) => {
  if (!selection) return { type: 'all' as const, rows: [] };

  if (!selection.skills.length && !selection.skillGroups.length) {
    throw new ServiceError(
      badRequestError({ message: 'Pick at least one skill or skill group' })
    );
  }

  let skillOids = [...new Set(selection.skills.map(skill => skill.oid))];
  let skillGroupOids = [...new Set(selection.skillGroups.map(group => group.oid))];

  let rows = await Promise.all([
    ...skillOids.map(async skillOid => ({
      id: await ID.generateId('magicMcpEndpointSkillSelection'),
      skillOid
    })),
    ...skillGroupOids.map(async skillGroupOid => ({
      id: await ID.generateId('magicMcpEndpointSkillSelection'),
      skillGroupOid
    }))
  ]);

  return { type: 'selected' as const, rows };
};

let hasToolFiltersInput = (input: MagicMcpEndpointMemberInput | undefined) =>
  !!input && Object.prototype.hasOwnProperty.call(input, 'toolFilters');

let toServerMemberInputs = (servers?: MagicMcpEndpointServerInput[]) =>
  (servers ?? []).map(server => ({ ...server, type: 'magic_mcp_server' as const }));

let dedupeMemberInputs = <T extends MagicMcpEndpointMemberInput>(
  members: T[] | undefined,
  getKey: (member: T) => string
) => {
  if (!members?.length) return [];

  let entries = new Map<string, T>();
  for (let member of members) {
    entries.set(getKey(member), member);
  }

  return Array.from(entries.values());
};

let splitMemberInputs = (members?: MagicMcpEndpointMemberInput[]) => ({
  servers: dedupeMemberInputs(
    (members ?? []).filter(
      (member): member is MagicMcpEndpointServerMemberInput =>
        member.type === 'magic_mcp_server'
    ),
    member => member.magicMcpServerId
  ),
  accounts: dedupeMemberInputs(
    (members ?? []).filter(
      (member): member is MagicMcpEndpointAccountMemberInput =>
        member.type === 'connection_account'
    ),
    member => member.connectionAccountId
  )
});

let magicMcpEndpointMemberServerInclude = {
  include: {
    aliases: true,
    subspaceSession: true,
    ownerActor: magicMcpServerOwnerActorSelect
  }
} as const;

export let magicMcpEndpointSkillSelectionInclude = {
  include: {
    skill: { select: { id: true } },
    skillGroup: { select: { id: true } }
  }
} satisfies Prisma.MagicMcpEndpoint$skillSelectionsArgs;

export let magicMcpEndpointInclude = {
  consumerProfile: true,
  ownerActor: magicMcpServerOwnerActorSelect,
  consumerIntegrationEndpoints: {
    include: {
      consumer: true,
      consumerProfile: true
    }
  },
  members: {
    include: {
      magicMcpServer: magicMcpEndpointMemberServerInclude,
      connectionAccount: { include: { serviceAccount: true } }
    },
    orderBy: { oid: 'asc' }
  },
  servers: {
    include: {
      magicMcpServer: magicMcpEndpointMemberServerInclude
    }
  },
  subspaceSession: true,
  skillPlugin: true,
  skillSelections: magicMcpEndpointSkillSelectionInclude
} satisfies Prisma.MagicMcpEndpointInclude;

export type MagicMcpEndpointWithRelations = Prisma.MagicMcpEndpointGetPayload<{
  include: typeof magicMcpEndpointInclude;
}>;

let applyEndpointBacking = async (d: {
  instance: Instance;
  endpoint: MagicMcpEndpointWithRelations;
}) => {
  let backed = await ensureMagicMcpEndpointBacking(d);

  return {
    ...d.endpoint,
    hasSubspaceBacking: backed.hasSubspaceBacking,
    subspaceEphemeralManagedSessionId: backed.subspaceEphemeralManagedSessionId,
    isSubspaceBackingReconciling: backed.isSubspaceBackingReconciling
  };
};

class MagicMcpEndpointImpl {
  private async assertSkillsEnabled(d: { instance: Pick<Instance, 'oid'>; feature: string }) {
    let skillsEnabled = await flagService.isFlagEnabledForInstance({
      instance: d.instance,
      flag: 'skills-enabled'
    });
    if (!skillsEnabled) {
      throw new ServiceError(
        forbiddenError({
          message: `${d.feature} can only be enabled when skills are enabled for this instance`
        })
      );
    }
  }

  private async assertSkillEditingAvailable(d: { instance: Pick<Instance, 'oid'> }) {
    await this.assertSkillsEnabled({ instance: d.instance, feature: 'Skill editing' });

    let instance = await db.instance.findUniqueOrThrow({
      where: { oid: d.instance.oid },
      include: { project: true }
    });
    if (!instance.project.allowConsumerSkillEditing) {
      throw new ServiceError(
        forbiddenError({
          message: 'Skill editing is turned off for this project'
        })
      );
    }
  }

  private async assertSkillSelectionAvailable(d: { instance: Pick<Instance, 'oid'> }) {
    let instance = await db.instance.findUniqueOrThrow({
      where: { oid: d.instance.oid },
      include: { project: true }
    });
    if (!instance.project.allowConsumerSkillSelection) {
      throw new ServiceError(
        forbiddenError({
          message: 'Skill selection is turned off for this project'
        })
      );
    }
  }

  async getMagicMcpEndpointById(d: {
    instance: Instance;
    magicMcpEndpointId: string;
    accessTags?: AnyAccessTagSelector;
    organizationActor?: OrganizationActor;
    includeSystemOwned?: boolean;
  }) {
    let magicMcpEndpoint = await db.magicMcpEndpoint.findFirst({
      where: {
        instanceOid: d.instance.oid,
        status: d.accessTags ? 'active' : undefined,
        isSystemOwned: d.includeSystemOwned ? undefined : false,
        id: d.magicMcpEndpointId
      },
      include: magicMcpEndpointInclude
    });
    if (!magicMcpEndpoint) {
      throw new ServiceError(notFoundError('magic_mcp.endpoint'));
    }

    if (d.organizationActor) {
      await assertCanSeeCoreOwnedResource(await this.getAccessor(d), magicMcpEndpoint, {
        resource: 'magic_mcp.endpoint',
        id: d.magicMcpEndpointId
      });
    }

    if (d.accessTags) {
      await this.checkConsumerReadAccess({
        endpoint: magicMcpEndpoint,
        accessTags: d.accessTags
      });
    }

    return magicMcpEndpoint;
  }

  async getMagicMcpEndpointByIdOrSlug(d: {
    magicMcpEndpointIdOrSlug: string;
    instance?: Instance;
    accessTags?: AnyAccessTagSelector;
    includeSystemOwned?: boolean;
  }) {
    let magicMcpEndpoint = await db.magicMcpEndpoint.findFirst({
      where: {
        instanceOid: d.instance?.oid,
        isSystemOwned: d.includeSystemOwned ? undefined : false,
        status: d.accessTags ? 'active' : 'active',
        OR: [{ id: d.magicMcpEndpointIdOrSlug }, { slug: d.magicMcpEndpointIdOrSlug }]
      },
      include: {
        ...magicMcpEndpointInclude,
        instance: true
      }
    });
    if (!magicMcpEndpoint) {
      throw new ServiceError(notFoundError('magic_mcp.endpoint'));
    }

    if (d.accessTags) {
      await this.checkConsumerReadAccess({
        endpoint: magicMcpEndpoint,
        accessTags: d.accessTags
      });
    }

    return magicMcpEndpoint;
  }

  async checkConsumerReadAccess(d: {
    endpoint: MagicMcpEndpoint;
    accessTags: AnyAccessTagSelector;
  }) {
    let accessTagFilter = await getAccessTagFilter({
      accessTags: d.accessTags,
      roles: [...consumerMagicMcpReadRoles]
    });
    if (!accessTagFilter) return;

    let allowed = await db.magicMcpEndpoint.findFirst({
      where: {
        oid: d.endpoint.oid,
        accessTagEntities: accessTagFilter
      }
    });

    if (!allowed) {
      throw new ServiceError(notFoundError('magic_mcp.endpoint'));
    }
  }

  async checkWriteAccess(d: {
    endpoint: MagicMcpEndpoint;
    instance?: Instance;
    accessTags?: AnyAccessTagSelector;
  }) {
    if (d.accessTags) {
      let accessTagFilter = await getAccessTagFilter({
        accessTags: d.accessTags,
        roles: [...consumerMagicMcpWriteRoles]
      });
      let allowed = accessTagFilter
        ? await db.magicMcpEndpoint.findFirst({
            where: {
              oid: d.endpoint.oid,
              accessTagEntities: accessTagFilter
            }
          })
        : null;

      if (!allowed) {
        throw new ServiceError(notFoundError('magic_mcp.endpoint'));
      }

      return;
    }

    if (!d.instance || d.endpoint.instanceOid !== d.instance.oid) {
      throw new ServiceError(notFoundError('magic_mcp.endpoint'));
    }
  }

  async createMagicMcpEndpoint(d: {
    instance: Instance;
    auditScope: AuditScope;
    input: {
      name?: string;
      description?: string;
      metadata?: Record<string, unknown>;
      consumerProfile?: Pick<ConsumerProfile, 'oid'>;
      skillPlugin?: { oid: bigint } | null;
      enableSkillEditing?: boolean;
      enableSkillResources?: boolean;
      skillSelection?: MagicMcpEndpointSkillSelectionInput | null;
      members?: MagicMcpEndpointMemberInput[];
      servers?: MagicMcpEndpointServerInput[];
      isSystemOwned?: boolean;
    };
    organizationActor?: OrganizationActor;
  }) {
    if (d.input.enableSkillEditing) {
      await this.assertSkillEditingAvailable({ instance: d.instance });
    }

    if (d.input.enableSkillResources) {
      await this.assertSkillsEnabled({ instance: d.instance, feature: 'Skill sharing' });
    }

    if (d.input.skillSelection && d.input.consumerProfile) {
      await this.assertSkillSelectionAvailable({ instance: d.instance });
    }

    await Fabric.fire('magic_mcp.endpoint.created:before', {
      instance: d.instance
    });

    let { servers: requestedServers, accounts: requestedAccounts } = splitMemberInputs([
      ...(d.input.members ?? []),
      ...toServerMemberInputs(d.input.servers)
    ]);
    let accounts = await this.resolveAccountMembers({
      instance: d.instance,
      consumerProfileOid: d.input.consumerProfile?.oid ?? null,
      inputs: requestedAccounts
    });
    let serverInputsById = new Map(
      requestedServers.map(server => [server.magicMcpServerId, server] as const)
    );
    let servers = requestedServers.length
      ? await db.magicMcpServer.findMany({
          where: {
            id: { in: requestedServers.map(server => server.magicMcpServerId) },
            instanceOid: d.instance.oid
          },
          select: {
            id: true,
            oid: true,
            ownerActorOid: true,
            isOwnerLocked: true,
            isOwnerOnlyVisible: true,
            isSystemOwned: true,
            status: true
          }
        })
      : [];

    if (servers.length !== requestedServers.length) {
      throw new ServiceError(notFoundError('magic_mcp.server'));
    }

    if (servers.some(server => server.status !== 'active')) {
      throw new ServiceError(
        preconditionFailedError({
          message: 'Magic MCP endpoints can only be linked to active magic MCP servers'
        })
      );
    }

    await this.assertCanUseServers({
      instance: d.instance,
      organizationActor: d.input.consumerProfile ? undefined : d.organizationActor,
      servers
    });

    let accessor = await this.getAccessor({
      instance: d.instance,
      organizationActor: d.organizationActor
    });
    let inheritedOwnerActorOid = accessor.isEnforced
      ? (servers.find(server => server.ownerActorOid)?.ownerActorOid ?? null)
      : null;
    if (!d.input.consumerProfile && inheritedOwnerActorOid) {
      await assertCanAttachCoreOwnedResources(
        accessor,
        { ownerActorOid: inheritedOwnerActorOid },
        servers,
        { resource: 'magic MCP server' }
      );
    }
    let inheritedIsOwnerOnlyVisible =
      accessor.isEnforced && servers.some(server => server.isOwnerOnlyVisible);

    let skillSelection = await buildSkillSelection(d.input.skillSelection ?? null);

    let memberRows = await Promise.all([
      ...servers.map(async server => ({
        id: await ID.generateId('magicMcpEndpointMember'),
        type: 'magic_mcp_server' as const,
        magicMcpServerOid: server.oid,
        toolFilters: toNullableJson(serverInputsById.get(server.id)?.toolFilters ?? null)
      })),
      ...accounts.map(async ({ account, input }) => ({
        id: await ID.generateId('magicMcpEndpointMember'),
        type: 'connection_account' as const,
        connectionAccountOid: account.oid,
        toolFilters: toNullableJson(input.toolFilters ?? null)
      }))
    ]);

    try {
      let magicMcpEndpoint = await withTransaction(
        async db => {
          return await db.magicMcpEndpoint.create({
            data: {
              id: await ID.generateId('magicMcpEndpoint'),
              status: 'active',
              isConsumerReconciled: true,
              instanceOid: d.instance.oid,
              consumerProfileOid: d.input.consumerProfile?.oid,
              skillPluginOid: d.input.skillPlugin?.oid,
              enableSkillEditing: d.input.enableSkillEditing ?? false,
              enableSkillResources: d.input.enableSkillResources ?? false,
              skillSelectionType: skillSelection.type,
              name: d.input.name,
              description: d.input.description,
              slug: buildSlug(d.input.name),
              metadata: d.input.metadata ?? {},
              isSystemOwned: !!d.input.isSystemOwned,
              ...(!d.input.isSystemOwned && !d.input.consumerProfile && inheritedOwnerActorOid
                ? {
                    ownerActorOid: inheritedOwnerActorOid,
                    isOwnerOnlyVisible: inheritedIsOwnerOnlyVisible
                  }
                : {}),
              members: memberRows.length ? { createMany: { data: memberRows } } : undefined,
              servers: servers.length
                ? {
                    createMany: {
                      data: servers.map(server => ({
                        magicMcpServerOid: server.oid,
                        toolFilters: toNullableJson(
                          serverInputsById.get(server.id)?.toolFilters ?? null
                        )
                      }))
                    }
                  }
                : undefined,
              skillSelections: skillSelection.rows.length
                ? { createMany: { data: skillSelection.rows } }
                : undefined
            },
            include: magicMcpEndpointInclude
          });
        },
        { ifExists: true }
      );

      try {
        magicMcpEndpoint = await applyEndpointBacking({
          instance: d.instance,
          endpoint: magicMcpEndpoint
        });
      } catch (error) {
        await db.magicMcpEndpoint.update({
          where: { oid: magicMcpEndpoint.oid },
          data: { status: 'archived', deletedAt: new Date() }
        });

        throw error;
      }

      await Fabric.fire('magic_mcp.endpoint.created:after', {
        instance: d.instance,
        magicMcpEndpoint,
        auditScope: d.auditScope
      });

      return magicMcpEndpoint;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ServiceError(
          conflictError({
            message: 'Magic MCP endpoint slug is already in use'
          })
        );
      }

      throw error;
    }
  }

  async archiveMagicMcpEndpoint(d: { endpoint: MagicMcpEndpoint; auditScope: AuditScope }) {
    if (d.endpoint.status === 'archived') {
      throw new ServiceError(
        preconditionFailedError({
          message: 'The magic MCP endpoint is already archived'
        })
      );
    }

    let magicMcpEndpoint = await withTransaction(async db => {
      return await db.magicMcpEndpoint.update({
        where: {
          id: d.endpoint.id
        },
        data: {
          status: 'archived',
          deletedAt: new Date()
        },
        include: magicMcpEndpointInclude
      });
    });

    await magicMcpEndpointDeletedQueue.add({ magicMcpEndpointId: magicMcpEndpoint.id });

    let instance = await db.instance.findUniqueOrThrow({
      where: {
        oid: d.endpoint.instanceOid
      }
    });

    await Fabric.fire('magic_mcp.endpoint.archived:after', {
      instance,
      magicMcpEndpoint,
      auditScope: d.auditScope
    });

    return magicMcpEndpoint;
  }

  async updateMagicMcpEndpoint(d: {
    endpoint: MagicMcpEndpointWithRelations;
    auditScope: AuditScope;
    organizationActor?: OrganizationActor;
    input: {
      name?: string | null;
      description?: string | null;
      metadata?: Record<string, unknown> | null;
      enableSkillEditing?: boolean;
      enableSkillResources?: boolean;
      skillSelection?: MagicMcpEndpointSkillSelectionInput | null;
      source?: 'explorer';
      isOwnerLocked?: boolean;
      isOwnerOnlyVisible?: boolean;
      members?: MagicMcpEndpointMemberInput[];
    };
  }) {
    if (d.endpoint.status !== 'active') {
      throw new ServiceError(
        preconditionFailedError({
          message: 'Cannot update a magic MCP endpoint that is not active'
        })
      );
    }

    let isOwnerLockChanged =
      d.input.isOwnerLocked !== undefined &&
      d.input.isOwnerLocked !== d.endpoint.isOwnerLocked;
    let nextIsOwnerLocked = isOwnerLockChanged
      ? !!d.input.isOwnerLocked ||
        getEndpointMemberServers(d.endpoint).some(server => server.isOwnerLocked)
      : d.endpoint.isOwnerLocked;

    if (isOwnerLockChanged && d.organizationActor) {
      let lockInstance = await db.instance.findUniqueOrThrow({
        where: { oid: d.endpoint.instanceOid }
      });
      let { tenant } = await subspaceScopeService.ensureForInstance(lockInstance);
      await assertCanChangeCoreOwnerLock(
        await getOwnershipAccessor({ tenant, organizationActor: d.organizationActor }),
        d.endpoint,
        d.input.isOwnerLocked,
        { resource: 'magic MCP endpoint' }
      );
    }

    let isOwnerOnlyVisibleChanged =
      d.input.isOwnerOnlyVisible !== undefined &&
      d.input.isOwnerOnlyVisible !== d.endpoint.isOwnerOnlyVisible;
    let nextIsOwnerOnlyVisible = isOwnerOnlyVisibleChanged
      ? !!d.input.isOwnerOnlyVisible ||
        getEndpointMemberServers(d.endpoint).some(server => server.isOwnerOnlyVisible)
      : d.endpoint.isOwnerOnlyVisible;

    if (isOwnerOnlyVisibleChanged && d.organizationActor) {
      let visibilityInstance = await db.instance.findUniqueOrThrow({
        where: { oid: d.endpoint.instanceOid }
      });
      await assertCanChangeCoreOwnerOnlyVisibility(
        await this.getAccessor({
          instance: visibilityInstance,
          organizationActor: d.organizationActor
        }),
        d.endpoint,
        d.input.isOwnerOnlyVisible,
        { resource: 'magic MCP endpoint' }
      );
    }

    if (d.input.enableSkillEditing && !d.endpoint.enableSkillEditing) {
      await this.assertSkillEditingAvailable({ instance: { oid: d.endpoint.instanceOid } });
    }

    if (d.input.enableSkillResources && !d.endpoint.enableSkillResources) {
      await this.assertSkillsEnabled({
        instance: { oid: d.endpoint.instanceOid },
        feature: 'Skill sharing'
      });
    }

    if (d.input.skillSelection && d.endpoint.consumerProfileOid) {
      await this.assertSkillSelectionAvailable({ instance: { oid: d.endpoint.instanceOid } });
    }

    let skillSelection =
      d.input.skillSelection === undefined
        ? undefined
        : await buildSkillSelection(d.input.skillSelection);

    let memberChange = d.input.members
      ? await this.changeMembers({
          endpoint: d.endpoint,
          members: d.input.members,
          replace: true,
          organizationActor: d.organizationActor
        })
      : undefined;

    let magicMcpEndpoint = await withTransaction(async db => {
      if (skillSelection) {
        await db.magicMcpEndpointSkillSelection.deleteMany({
          where: { magicMcpEndpointOid: d.endpoint.oid }
        });
      }

      return await db.magicMcpEndpoint.update({
        where: {
          id: d.endpoint.id
        },
        data: {
          name: d.input.name === undefined ? d.endpoint.name : d.input.name,
          description:
            d.input.description === undefined ? d.endpoint.description : d.input.description,
          metadata: d.input.metadata === undefined ? d.endpoint.metadata : d.input.metadata,
          enableSkillEditing: d.input.enableSkillEditing,
          enableSkillResources: d.input.enableSkillResources,
          skillSelectionType: skillSelection?.type,
          skillSelections: skillSelection?.rows.length
            ? { createMany: { data: skillSelection.rows } }
            : undefined,
          source: d.input.source,
          isOwnerLocked: nextIsOwnerLocked,
          isOwnerOnlyVisible: nextIsOwnerOnlyVisible
        },
        include: magicMcpEndpointInclude
      });
    });

    let instance = await db.instance.findUniqueOrThrow({
      where: { oid: d.endpoint.instanceOid }
    });

    magicMcpEndpoint = await applyEndpointBacking({ instance, endpoint: magicMcpEndpoint });

    if (isOwnerLockChanged && magicMcpEndpoint.hasSubspaceBacking) {
      await setMagicMcpEndpointBackingOwnerLock({
        instance,
        endpoint: magicMcpEndpoint,
        isOwnerLocked: nextIsOwnerLocked
      });
    }

    await Fabric.fire('magic_mcp.endpoint.updated:after', {
      instance,
      magicMcpEndpoint,
      previousMagicMcpEndpoint: d.endpoint,
      auditScope: d.auditScope
    });

    if (memberChange) {
      await this.fireMemberChange({
        magicMcpEndpoint,
        change: memberChange,
        auditScope: d.auditScope
      });
    }

    return magicMcpEndpoint;
  }

  private async getAccessor(d: {
    instance: Pick<Instance, 'oid'> | Instance;
    organizationActor?: OrganizationActor;
  }) {
    if (!d.organizationActor) return internalOwnershipAccessor;

    let instance = await db.instance.findUniqueOrThrow({ where: { oid: d.instance.oid } });
    let { tenant } = await subspaceScopeService.ensureForInstance(instance);

    return await getOwnershipAccessor({ tenant, organizationActor: d.organizationActor });
  }

  private async assertCanUseServers(d: {
    instance: Pick<Instance, 'oid'> | Instance;
    organizationActor?: OrganizationActor;
    servers: Pick<
      MagicMcpServer,
      'id' | 'ownerActorOid' | 'isOwnerLocked' | 'isOwnerOnlyVisible' | 'isSystemOwned'
    >[];
  }) {
    if (!d.servers.length) return;

    await assertCanUseCoreOwnedResources(await this.getAccessor(d), d.servers, {
      resource: 'magic MCP server'
    });
  }

  private async resolveAccountMembers(d: {
    instance: Pick<Instance, 'oid'>;
    consumerProfileOid: bigint | null;
    inputs: MagicMcpEndpointAccountMemberInput[];
  }) {
    if (!d.inputs.length) return [];

    if (!d.consumerProfileOid) {
      throw new ServiceError(
        badRequestError({
          message: 'Connection accounts can only be added to endpoints owned by a consumer'
        })
      );
    }

    let accounts = await db.consumerConnectionAccount.findMany({
      where: {
        id: { in: d.inputs.map(input => input.connectionAccountId) },
        connection: {
          instanceOid: d.instance.oid,
          consumerProfileOid: d.consumerProfileOid
        }
      }
    });
    if (accounts.length !== d.inputs.length) {
      throw new ServiceError(notFoundError('consumer.connection.account'));
    }

    if (accounts.some(account => account.status === 'archived')) {
      throw new ServiceError(
        preconditionFailedError({
          message: 'Magic MCP endpoints can only be linked to active connection accounts'
        })
      );
    }

    let accountsById = new Map(accounts.map(account => [account.id, account] as const));

    return d.inputs.map(input => ({
      input,
      account: accountsById.get(input.connectionAccountId)!
    }));
  }

  private async changeMembers(d: {
    endpoint: MagicMcpEndpoint;
    members: MagicMcpEndpointMemberInput[];
    removeMemberIds?: string[];
    replace?: boolean;
    organizationActor?: OrganizationActor;
  }) {
    await migrateEndpointServersToMembers({ magicMcpEndpointOid: d.endpoint.oid });

    let { servers: memberInputs, accounts: accountInputs } = splitMemberInputs(d.members);
    let accounts = await this.resolveAccountMembers({
      instance: { oid: d.endpoint.instanceOid },
      consumerProfileOid: d.endpoint.consumerProfileOid,
      inputs: accountInputs
    });
    let memberInputsByServerId = new Map(
      memberInputs.map(member => [member.magicMcpServerId, member] as const)
    );
    let servers = memberInputs.length
      ? await db.magicMcpServer.findMany({
          where: {
            id: { in: memberInputs.map(member => member.magicMcpServerId) },
            instanceOid: d.endpoint.instanceOid
          },
          select: {
            id: true,
            oid: true,
            name: true,
            status: true,
            ownerActorOid: true,
            isOwnerLocked: true,
            isOwnerOnlyVisible: true,
            isSystemOwned: true
          }
        })
      : [];

    if (servers.length !== memberInputs.length) {
      throw new ServiceError(notFoundError('magic_mcp.server'));
    }

    if (servers.some(server => server.status !== 'active')) {
      throw new ServiceError(
        preconditionFailedError({
          message: 'Magic MCP endpoints can only be linked to active magic MCP servers'
        })
      );
    }

    let existingMembers = await db.magicMcpEndpointMember.findMany({
      where: { magicMcpEndpointOid: d.endpoint.oid },
      include: {
        magicMcpServer: { select: { id: true, name: true } }
      }
    });
    let existingServerOids = new Set(
      existingMembers.flatMap(member =>
        member.magicMcpServerOid ? [member.magicMcpServerOid] : []
      )
    );
    let newServers = servers.filter(server => !existingServerOids.has(server.oid));

    await this.assertCanUseServers({
      instance: { oid: d.endpoint.instanceOid },
      organizationActor: d.organizationActor,
      servers: newServers
    });

    await assertCanAttachCoreOwnedResources(
      await this.getAccessor({
        instance: { oid: d.endpoint.instanceOid },
        organizationActor: d.organizationActor
      }),
      d.endpoint,
      newServers,
      { resource: 'magic MCP server' }
    );

    let existingAccountOids = new Set(
      existingMembers.flatMap(member =>
        member.connectionAccountOid ? [member.connectionAccountOid] : []
      )
    );
    let newAccounts = accounts.filter(({ account }) => !existingAccountOids.has(account.oid));

    let requestedServerOids = new Set(servers.map(server => server.oid));
    let requestedAccountOids = new Set(accounts.map(({ account }) => account.oid));
    let removeMemberIds = new Set(d.removeMemberIds ?? []);
    let isRequested = (member: (typeof existingMembers)[number]) =>
      member.magicMcpServerOid
        ? requestedServerOids.has(member.magicMcpServerOid)
        : !!member.connectionAccountOid &&
          requestedAccountOids.has(member.connectionAccountOid);
    let removedMembers = existingMembers.filter(member =>
      d.replace ? !isRequested(member) : removeMemberIds.has(member.id)
    );

    await withTransaction(async db => {
      for (let server of servers) {
        let memberInput = memberInputsByServerId.get(server.id);
        let toolFiltersUpdate = hasToolFiltersInput(memberInput)
          ? { toolFilters: toNullableJson(memberInput?.toolFilters) }
          : {};

        await db.magicMcpEndpointMember.upsert({
          where: {
            magicMcpEndpointOid_magicMcpServerOid: {
              magicMcpEndpointOid: d.endpoint.oid,
              magicMcpServerOid: server.oid
            }
          },
          create: {
            id: await ID.generateId('magicMcpEndpointMember'),
            type: 'magic_mcp_server',
            magicMcpEndpointOid: d.endpoint.oid,
            magicMcpServerOid: server.oid,
            toolFilters: toNullableJson(memberInput?.toolFilters ?? null)
          },
          update: toolFiltersUpdate
        });

        await mirrorServerMemberToLink({
          magicMcpEndpointOid: d.endpoint.oid,
          magicMcpServerOid: server.oid,
          toolFilters: !existingServerOids.has(server.oid)
            ? toNullableJson(memberInput?.toolFilters ?? null)
            : 'toolFilters' in toolFiltersUpdate
              ? toolFiltersUpdate.toolFilters
              : undefined
        });
      }

      for (let { account, input } of accounts) {
        let toolFiltersUpdate = hasToolFiltersInput(input)
          ? { toolFilters: toNullableJson(input.toolFilters) }
          : {};

        await db.magicMcpEndpointMember.upsert({
          where: {
            magicMcpEndpointOid_connectionAccountOid: {
              magicMcpEndpointOid: d.endpoint.oid,
              connectionAccountOid: account.oid
            }
          },
          create: {
            id: await ID.generateId('magicMcpEndpointMember'),
            type: 'connection_account',
            magicMcpEndpointOid: d.endpoint.oid,
            connectionAccountOid: account.oid,
            toolFilters: toNullableJson(input.toolFilters ?? null)
          },
          update: toolFiltersUpdate
        });
      }

      if (removedMembers.length) {
        await db.magicMcpEndpointMember.deleteMany({
          where: { oid: { in: removedMembers.map(member => member.oid) } }
        });

        await removeServerLinks({
          magicMcpEndpointOid: d.endpoint.oid,
          magicMcpServerOids: removedMembers.flatMap(member =>
            member.magicMcpServerOid ? [member.magicMcpServerOid] : []
          )
        });
      }

      if (newServers.length || newAccounts.length || removedMembers.length) {
        await db.magicMcpSession.updateMany({
          where: { magicMcpEndpointOid: d.endpoint.oid },
          data: { isConsumerReconciled: false }
        });
      }
    });

    return {
      addedServers: newServers.map(server => ({ id: server.id, name: server.name })),
      removedServers: removedMembers.flatMap(member =>
        member.magicMcpServer
          ? [{ id: member.magicMcpServer.id, name: member.magicMcpServer.name }]
          : []
      )
    };
  }

  private async fireMemberChange(d: {
    magicMcpEndpoint: MagicMcpEndpointWithRelations;
    change: Awaited<ReturnType<MagicMcpEndpointImpl['changeMembers']>>;
    auditScope: AuditScope;
  }) {
    if (d.change.addedServers.length) {
      await Fabric.fire('magic_mcp.endpoint.servers.modified:after', {
        magicMcpEndpoint: d.magicMcpEndpoint,
        operation: 'add',
        servers: d.change.addedServers,
        auditScope: d.auditScope
      });
    }

    if (d.change.removedServers.length) {
      await Fabric.fire('magic_mcp.endpoint.servers.modified:after', {
        magicMcpEndpoint: d.magicMcpEndpoint,
        operation: 'remove',
        servers: d.change.removedServers,
        auditScope: d.auditScope
      });
    }
  }

  private async applyMemberChange(d: {
    endpoint: MagicMcpEndpoint;
    change: Awaited<ReturnType<MagicMcpEndpointImpl['changeMembers']>>;
    auditScope: AuditScope;
  }) {
    let magicMcpEndpoint = await applyEndpointBacking({
      instance: await db.instance.findUniqueOrThrow({
        where: { oid: d.endpoint.instanceOid }
      }),
      endpoint: await db.magicMcpEndpoint.findUniqueOrThrow({
        where: { oid: d.endpoint.oid },
        include: magicMcpEndpointInclude
      })
    });

    await this.fireMemberChange({
      magicMcpEndpoint,
      change: d.change,
      auditScope: d.auditScope
    });

    return magicMcpEndpoint;
  }

  async addMembers(d: {
    endpoint: MagicMcpEndpoint;
    members: MagicMcpEndpointMemberInput[];
    auditScope: AuditScope;
    organizationActor?: OrganizationActor;
  }) {
    let change = await this.changeMembers(d);

    return await this.applyMemberChange({ ...d, change });
  }

  async setMembers(d: {
    endpoint: MagicMcpEndpoint;
    members: MagicMcpEndpointMemberInput[];
    auditScope: AuditScope;
    organizationActor?: OrganizationActor;
  }) {
    let change = await this.changeMembers({ ...d, replace: true });

    return await this.applyMemberChange({ ...d, change });
  }

  async removeMembers(d: {
    endpoint: MagicMcpEndpoint;
    magicMcpEndpointMemberIds?: string[];
    magicMcpServerIds?: string[];
    auditScope: AuditScope;
  }) {
    await migrateEndpointServersToMembers({ magicMcpEndpointOid: d.endpoint.oid });

    let members = await db.magicMcpEndpointMember.findMany({
      where: {
        magicMcpEndpointOid: d.endpoint.oid,
        OR: [
          { id: { in: d.magicMcpEndpointMemberIds ?? [] } },
          // Endpoints not yet converted present their server links' ids as member ids.
          { legacyEndpointServerId: { in: d.magicMcpEndpointMemberIds ?? [] } },
          { magicMcpServer: { id: { in: d.magicMcpServerIds ?? [] } } }
        ]
      },
      select: { id: true }
    });

    let change = await this.changeMembers({
      endpoint: d.endpoint,
      members: [],
      removeMemberIds: members.map(member => member.id)
    });

    return await this.applyMemberChange({ ...d, change });
  }

  async addServersToEndpoint(d: {
    endpoint: MagicMcpEndpoint;
    servers: MagicMcpEndpointServerInput[];
    auditScope: AuditScope;
    organizationActor?: OrganizationActor;
  }) {
    return await this.addMembers({ ...d, members: toServerMemberInputs(d.servers) });
  }

  async removeServersFromEndpoint(d: {
    endpoint: MagicMcpEndpoint;
    magicMcpServerIds: string[];
    auditScope: AuditScope;
  }) {
    return await this.removeMembers(d);
  }

  async listMagicMcpEndpoints(d: {
    instance: Instance;
    status?: MagicMcpEndpointStatus[];
    magicMcpServerIds?: string[];
    search?: string;
    accessTags?: AnyAccessTagSelector;
    organizationActor?: OrganizationActor;
    ownership?: OwnershipFilter;
    includeSystemOwned?: boolean;
  }) {
    let normalizedSearch = d.search?.trim();
    let ownershipWhere = ownedCoreResourceWhere(await this.getAccessor(d), {
      ownership: d.ownership,
      includeSystemOwned: d.includeSystemOwned
    });
    if (!normalizedSearch?.length) normalizedSearch = undefined;

    let serverOids = d.magicMcpServerIds?.length
      ? (
          await db.magicMcpServer.findMany({
            where: {
              id: { in: d.magicMcpServerIds },
              instanceOid: d.instance.oid
            },
            select: {
              oid: true
            }
          })
        ).map(server => server.oid)
      : undefined;
    let accessTagFilter = await getAccessTagFilter({
      accessTags: d.accessTags,
      roles: [...consumerMagicMcpReadRoles]
    });
    let statusFilter = getActiveStatusFilter({
      accessTags: d.accessTags,
      status: d.status,
      activeStatus: 'active'
    });

    return Paginator.create(({ prisma }) =>
      prisma(async opts => {
        return await db.magicMcpEndpoint.findMany({
          ...opts,
          where: {
            instanceOid: d.instance.oid,
            status: statusFilter ? { in: statusFilter } : { not: 'archived' as const },
            accessTagEntities: accessTagFilter,
            AND: [
              ownershipWhere,
              ...(serverOids
                ? [endpointHasServerMemberWhere({ oid: { in: serverOids } })]
                : [])
            ],
            OR: normalizedSearch
              ? [
                  { id: { contains: normalizedSearch, mode: 'insensitive' } },
                  { slug: { contains: normalizedSearch, mode: 'insensitive' } },
                  { name: { contains: normalizedSearch, mode: 'insensitive' } },
                  {
                    description: {
                      contains: normalizedSearch,
                      mode: 'insensitive'
                    }
                  }
                ]
              : undefined
          },
          include: magicMcpEndpointInclude
        });
      })
    );
  }
}

export let magicMcpEndpointService = Service.create(
  'magicMcpEndpoint',
  () => new MagicMcpEndpointImpl()
).build();
