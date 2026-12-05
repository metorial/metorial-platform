import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import {
  db,
  type Environment,
  Prisma,
  snowflake,
  type Tenant,
  withTransaction
} from '@metorial-subspace/db';
import {
  ephemeralManagedSessionService,
  sessionTemplateService
} from '@metorial-subspace/module-session';
import {
  checkTenant,
  getMetorialSolution,
  type MetorialFacing,
  resolveMetorialFacing,
  findOwnerActorOid
} from '@metorial-subspace/module-tenant';
import { syncMagicMcpEndpointBacking } from '../../queues/lifecycle/magicMcpBackingSync';
import { integrationInstanceGroupService } from '../integrationInstanceGroup';
import {
  type MagicMcpBackingInputBase,
  magicMcpEndpointBackingInclude,
  resolveActorOid,
  withMagicMcpBackingLock
} from './shared';

export type MagicMcpEndpointBackingMemberInput =
  | {
      id: string;
      type: 'magic_mcp_server_backing';
      magicMcpServerBackingId: string;
      toolFilters?: PrismaJson.ToolFilter | null;
    }
  | {
      id: string;
      type: 'integration_instance_provider';
      integrationInstanceProviderId: string;
      toolFilters?: PrismaJson.ToolFilter | null;
      nameTemplate?: string | null;
    };

type UpsertMagicMcpEndpointBackingParams = {
  input: MagicMcpBackingInputBase & {
    members: MagicMcpEndpointBackingMemberInput[];
    isReconciliation?: boolean;
  };
};

export type MagicMcpEndpointBackingStatus = 'healthy' | 'stale' | 'missing';

type GetMagicMcpEndpointBackingByIdParams = {
  magicMcpEndpointBackingId: string;
};

type ArchiveMagicMcpEndpointBackingParams = {
  magicMcpEndpointBackingId: string;
};

let hasToolFiltersInput = (input: MagicMcpEndpointBackingMemberInput | undefined) =>
  !!input && Object.prototype.hasOwnProperty.call(input, 'toolFilters');

class magicMcpEndpointBackingServiceImpl {
  async upsertMagicMcpEndpointBacking(d: MetorialFacing<UpsertMagicMcpEndpointBackingParams>) {
    let { instance, organizationActor, ...rest } = d;
    let scope = await resolveMetorialFacing(d);

    return this.upsertMagicMcpEndpointBackingInternal({
      ...rest,
      tenant: scope.tenant,
      environment: scope.environment
    });
  }

  async upsertMagicMcpEndpointBackingInternal(
    d: { tenant: Tenant; environment: Environment } & UpsertMagicMcpEndpointBackingParams
  ) {
    let solution = await getMetorialSolution();

    let actorOid = await resolveActorOid({
      tenant: d.tenant,
      solution,
      environment: d.environment,
      identityActorId: d.input.identityActorId,
      identityId: d.input.identityId
    });
    let ownerActorOid = await findOwnerActorOid({
      tenant: d.tenant,
      environment: d.environment,
      ownerActorId: d.input.ownerActorId
    });

    let syncTarget = await withMagicMcpBackingLock(
      [`endpoint:${d.input.id}`],
      async () =>
        await withTransaction(async db => {
          let serverBackingIds = d.input.members.flatMap(member =>
            member.type === 'magic_mcp_server_backing' ? [member.magicMcpServerBackingId] : []
          );
          let instanceProviderIds = d.input.members.flatMap(member =>
            member.type === 'integration_instance_provider'
              ? [member.integrationInstanceProviderId]
              : []
          );

          let serverBackings = serverBackingIds.length
            ? await db.magicMcpServerBacking.findMany({
                where: {
                  id: { in: serverBackingIds },
                  integrationInstance: {
                    tenantOid: d.tenant.oid,
                    solutionOid: solution.oid,
                    environmentOid: d.environment.oid
                  }
                },
                include: {
                  integrationInstance: {
                    include: {
                      identityActor: true,
                      identity: true
                    }
                  }
                }
              })
            : [];
          let serverBackingsById = new Map(
            serverBackings.map(backing => [backing.id, backing])
          );

          let instanceProviders = instanceProviderIds.length
            ? await db.integrationInstanceProvider.findMany({
                where: {
                  id: { in: instanceProviderIds },
                  tenantOid: d.tenant.oid,
                  solutionOid: solution.oid,
                  environmentOid: d.environment.oid
                },
                include: {
                  integrationInstance: {
                    include: {
                      identityActor: true,
                      identity: true
                    }
                  }
                }
              })
            : [];
          let instanceProvidersById = new Map(
            instanceProviders.map(provider => [provider.id, provider])
          );

          for (let input of d.input.members) {
            if (
              input.type === 'magic_mcp_server_backing' &&
              !serverBackingsById.has(input.magicMcpServerBackingId)
            ) {
              throw new ServiceError(
                notFoundError('magic_mcp.server_backing', input.magicMcpServerBackingId)
              );
            }

            if (
              input.type === 'integration_instance_provider' &&
              !instanceProvidersById.has(input.integrationInstanceProviderId)
            ) {
              throw new ServiceError(
                notFoundError(
                  'integration.instance.provider',
                  input.integrationInstanceProviderId
                )
              );
            }
          }

          let existing = await db.magicMcpEndpointBacking.findUnique({
            where: { id: d.input.id },
            include: {
              integrationGroup: true,
              sessionTemplate: true,
              ephemeralManagedSession: true
            }
          });

          let owner = {
            ownerActorOid,
            isOwnerLocked:
              !!d.input.isOwnerLocked ||
              serverBackings.some(serverBacking => serverBacking.isOwnerLocked),
            isOwnerOnlyVisible:
              !!d.input.isOwnerOnlyVisible ||
              serverBackings.some(serverBacking => serverBacking.isOwnerOnlyVisible)
          };

          let group =
            await integrationInstanceGroupService.upsertMagicMcpIntegrationInstanceGroupInternal(
              {
                tenant: d.tenant,
                environment: d.environment,
                integrationInstanceGroup: existing?.integrationGroup,
                input: {
                  name: d.input.name?.trim() || d.input.id,
                  description: d.input.description,
                  metadata: d.input.metadata,
                  privateMetadata: d.input.privateMetadata,
                  identityActorId: d.input.identityActorId,
                  identityId: d.input.identityId,
                  identitySourceIntegrationInstances: [
                    ...serverBackings.map(backing => backing.integrationInstance),
                    ...instanceProviders.map(provider => provider.integrationInstance)
                  ],
                  owner
                }
              }
            );

          let sessionTemplate =
            await sessionTemplateService.upsertInternalLinkedSessionTemplateInternal({
              tenant: d.tenant,
              environment: d.environment,
              sessionTemplate: existing?.sessionTemplate,
              input: {
                name: d.input.name?.trim() || d.input.id,
                description: d.input.description,
                metadata: d.input.metadata,
                privateMetadata: d.input.privateMetadata,
                integrationInstanceGroup: group,
                owner
              }
            });

          let ephemeralManagedSession =
            await ephemeralManagedSessionService.upsertPlaceholderEphemeralManagedSessionInternal(
              {
                tenant: d.tenant,
                environment: d.environment,
                ephemeralManagedSession: existing?.ephemeralManagedSession,
                sessionTemplate,
                input: {
                  maxSessionDurationInMinutes: d.input.maxSessionDurationInMinutes,
                  actorOid,
                  owner,
                  isReconciling: false
                }
              }
            );

          let backing = await db.magicMcpEndpointBacking.upsert({
            where: { id: d.input.id },
            create: {
              oid: snowflake.nextId(),
              id: d.input.id,
              integrationGroupOid: group.oid,
              sessionTemplateOid: sessionTemplate.oid,
              ephemeralManagedSessionOid: ephemeralManagedSession.oid,
              actorOid,
              ownerActorOid: owner.ownerActorOid,
              isOwnerLocked: owner.isOwnerLocked,
              isOwnerOnlyVisible: owner.isOwnerOnlyVisible
            },
            update: {
              integrationGroupOid: group.oid,
              sessionTemplateOid: sessionTemplate.oid,
              ephemeralManagedSessionOid: ephemeralManagedSession.oid,
              actorOid,
              ownerActorOid: owner.ownerActorOid,
              isOwnerLocked: owner.isOwnerLocked,
              isOwnerOnlyVisible: owner.isOwnerOnlyVisible
            }
          });

          let serverMemberInputs = d.input.members.flatMap(member =>
            member.type === 'magic_mcp_server_backing' ? [member] : []
          );

          // Server members are mirrored as legacy server rows so code that predates members
          // (a rollback, or old pods mid-deploy) still builds the same provider set.
          await db.magicMcpEndpointServerBacking.deleteMany({
            where: {
              magicMcpEndpointBackingOid: backing.oid,
              id: { notIn: serverMemberInputs.map(member => member.id) }
            }
          });
          for (let serverInput of serverMemberInputs) {
            let magicMcpServerBackingOid = serverBackingsById.get(
              serverInput.magicMcpServerBackingId
            )!.oid;
            let toolFiltersUpdate = hasToolFiltersInput(serverInput)
              ? { toolFilters: serverInput.toolFilters ?? Prisma.JsonNull }
              : {};

            await db.magicMcpEndpointServerBacking.upsert({
              where: { id: serverInput.id },
              create: {
                oid: snowflake.nextId(),
                id: serverInput.id,
                magicMcpEndpointBackingOid: backing.oid,
                magicMcpServerBackingOid,
                toolFilters: serverInput.toolFilters ?? Prisma.JsonNull
              },
              update: {
                magicMcpEndpointBackingOid: backing.oid,
                magicMcpServerBackingOid,
                ...toolFiltersUpdate
              }
            });
          }
          await db.magicMcpEndpointBackingMember.deleteMany({
            where: {
              magicMcpEndpointBackingOid: backing.oid,
              id: { notIn: d.input.members.map(member => member.id) }
            }
          });

          let members = [];
          for (let memberInput of d.input.members) {
            let target =
              memberInput.type === 'magic_mcp_server_backing'
                ? {
                    type: memberInput.type,
                    magicMcpServerBackingOid: serverBackingsById.get(
                      memberInput.magicMcpServerBackingId
                    )!.oid,
                    integrationInstanceProviderOid: null,
                    nameTemplate: null
                  }
                : {
                    type: memberInput.type,
                    magicMcpServerBackingOid: null,
                    integrationInstanceProviderOid: instanceProvidersById.get(
                      memberInput.integrationInstanceProviderId
                    )!.oid,
                    nameTemplate: memberInput.nameTemplate ?? null
                  };
            let toolFiltersUpdate = hasToolFiltersInput(memberInput)
              ? { toolFilters: memberInput.toolFilters ?? Prisma.JsonNull }
              : {};

            members.push(
              await db.magicMcpEndpointBackingMember.upsert({
                where: { id: memberInput.id },
                create: {
                  oid: snowflake.nextId(),
                  id: memberInput.id,
                  magicMcpEndpointBackingOid: backing.oid,
                  toolFilters: memberInput.toolFilters ?? Prisma.JsonNull,
                  ...target
                },
                update: {
                  magicMcpEndpointBackingOid: backing.oid,
                  ...target,
                  ...toolFiltersUpdate
                }
              })
            );
          }

          return { backing, group, sessionTemplate, ephemeralManagedSession, members };
        })
    );

    await syncMagicMcpEndpointBacking({
      tenant: d.tenant,
      solution,
      environment: d.environment,
      magicMcpEndpointBackingId: d.input.id
    });

    return {
      ...syncTarget.backing,
      integrationGroup: syncTarget.group,
      sessionTemplate: syncTarget.sessionTemplate,
      ephemeralManagedSession: syncTarget.ephemeralManagedSession,
      actor: null,
      members: syncTarget.members
    };
  }

  async getMagicMcpEndpointBackingById(
    d: MetorialFacing<GetMagicMcpEndpointBackingByIdParams>
  ) {
    let { instance, organizationActor, ...rest } = d;
    let scope = await resolveMetorialFacing(d);

    return this.getMagicMcpEndpointBackingByIdInternal({
      ...rest,
      tenant: scope.tenant,
      environment: scope.environment
    });
  }

  async getMagicMcpEndpointBackingByIdInternal(
    d: { tenant: Tenant; environment: Environment } & GetMagicMcpEndpointBackingByIdParams
  ) {
    let solution = await getMetorialSolution();

    let backing = await db.magicMcpEndpointBacking.findFirst({
      where: {
        id: d.magicMcpEndpointBackingId,
        integrationGroup: {
          tenantOid: d.tenant.oid,
          solutionOid: solution.oid,
          environmentOid: d.environment.oid
        }
      },
      include: magicMcpEndpointBackingInclude
    });
    if (!backing) {
      throw new ServiceError(
        notFoundError('magic_mcp.endpoint_backing', d.magicMcpEndpointBackingId)
      );
    }

    return backing;
  }

  async setMagicMcpEndpointBackingOwnerLock(
    d: MetorialFacing<GetMagicMcpEndpointBackingByIdParams & { isOwnerLocked: boolean }>
  ) {
    let backing = await this.getMagicMcpEndpointBackingById(d);

    await withTransaction(async db => {
      await db.magicMcpEndpointBacking.update({
        where: { oid: backing.oid },
        data: { isOwnerLocked: d.isOwnerLocked }
      });
      await db.integrationInstanceGroup.update({
        where: { oid: backing.integrationGroupOid },
        data: { isOwnerLocked: d.isOwnerLocked }
      });
      await db.sessionTemplate.update({
        where: { oid: backing.sessionTemplateOid },
        data: { isOwnerLocked: d.isOwnerLocked }
      });
      await db.ephemeralManagedSession.update({
        where: { oid: backing.ephemeralManagedSessionOid },
        data: { isOwnerLocked: d.isOwnerLocked }
      });
    });
  }

  async setMagicMcpEndpointBackingOwnerOnlyVisibility(
    d: MetorialFacing<GetMagicMcpEndpointBackingByIdParams & { isOwnerOnlyVisible: boolean }>
  ) {
    let backing = await this.getMagicMcpEndpointBackingById(d);

    await withTransaction(async db => {
      await db.magicMcpEndpointBacking.update({
        where: { oid: backing.oid },
        data: { isOwnerOnlyVisible: d.isOwnerOnlyVisible }
      });
      await db.integrationInstanceGroup.update({
        where: { oid: backing.integrationGroupOid },
        data: { isOwnerOnlyVisible: d.isOwnerOnlyVisible }
      });
      await db.sessionTemplate.update({
        where: { oid: backing.sessionTemplateOid },
        data: { isOwnerOnlyVisible: d.isOwnerOnlyVisible }
      });
      await db.ephemeralManagedSession.update({
        where: { oid: backing.ephemeralManagedSessionOid },
        data: { isOwnerOnlyVisible: d.isOwnerOnlyVisible }
      });
    });
  }

  async getMagicMcpEndpointBackingStatus(
    d: MetorialFacing<{ magicMcpEndpointBackingId: string }>
  ): Promise<MagicMcpEndpointBackingStatus> {
    let scope = await resolveMetorialFacing(d);
    let solution = await getMetorialSolution();

    let backing = await db.magicMcpEndpointBacking.findFirst({
      where: {
        id: d.magicMcpEndpointBackingId,
        integrationGroup: {
          tenantOid: scope.tenant.oid,
          solutionOid: solution.oid,
          environmentOid: scope.environment.oid
        }
      },
      select: {
        sessionTemplate: { select: { status: true } },
        ephemeralManagedSession: { select: { status: true } }
      }
    });
    if (!backing) return 'missing';

    return backing.sessionTemplate.status !== 'active' ||
      backing.ephemeralManagedSession.status !== 'active'
      ? 'stale'
      : 'healthy';
  }

  async archiveMagicMcpEndpointBacking(
    d: MetorialFacing<ArchiveMagicMcpEndpointBackingParams>
  ) {
    let { instance, organizationActor, ...rest } = d;
    let scope = await resolveMetorialFacing(d);

    return this.archiveMagicMcpEndpointBackingInternal({
      ...rest,
      tenant: scope.tenant,
      environment: scope.environment
    });
  }

  async archiveMagicMcpEndpointBackingInternal(
    d: { tenant: Tenant; environment: Environment } & ArchiveMagicMcpEndpointBackingParams
  ) {
    let backing = await this.getMagicMcpEndpointBackingByIdInternal(d);
    checkTenant(d, backing.integrationGroup);

    await integrationInstanceGroupService.archiveIntegrationInstanceGroupInternal({
      tenant: d.tenant,
      environment: d.environment,
      integrationInstanceGroup: backing.integrationGroup,
      _canModifyMagicMcpBacking: true
    });
    await sessionTemplateService.archiveSessionTemplateInternal({
      tenant: d.tenant,
      environment: d.environment,
      sessionTemplate: backing.sessionTemplate,
      _allowLinked: true
    });
    await ephemeralManagedSessionService.archiveEphemeralManagedSessionInternal({
      tenant: d.tenant,
      environment: d.environment,
      ephemeralManagedSession:
        await ephemeralManagedSessionService.getEphemeralManagedSessionByIdInternal({
          tenant: d.tenant,
          environment: d.environment,
          ephemeralManagedSessionId: backing.ephemeralManagedSession.id
        })
    });

    return await this.getMagicMcpEndpointBackingByIdInternal(d);
  }
}

export let magicMcpEndpointBackingService = Service.create(
  'magicMcpEndpointBacking',
  () => new magicMcpEndpointBackingServiceImpl()
).build();
