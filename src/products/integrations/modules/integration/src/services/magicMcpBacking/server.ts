import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import {
  db,
  type Environment,
  type IntegrationInstanceStatus,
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
  mergeResourceOwners,
  type MetorialFacing,
  resolveMetorialFacing,
  findOwnerActorOid
} from '@metorial-subspace/module-tenant';
import { integrationService } from '../integration';
import { integrationInstanceService } from '../integrationInstance';
import { integrationInstanceProviderService } from '../integrationInstanceProvider';
import { syncMagicMcpServerBacking } from '../../queues/lifecycle/magicMcpBackingSync';
import { syncMagicMcpServerProviderRows } from '../../lib/magicMcpBacking/serverProviderSync';
import {
  type BackingProviderInput,
  type MagicMcpBackingInputBase,
  type MagicMcpOwnerType,
  magicMcpProviderTemplateBackingInclude,
  magicMcpServerBackingInclude,
  resolveMagicMcpBackingPolicy,
  resolveActorOid,
  withMagicMcpBackingLock
} from './shared';
import {
  setIntegrationInstanceOwnerLock,
  setIntegrationInstanceOwnerOnlyVisibility
} from '../../lib/ownerLock';

export type MagicMcpServerBackingStatus =
  'healthy' | 'stale' | 'missing' | 'missing_providers' | 'needs_reconnect';

let getIntegrationInstanceBackingStatus = (
  status: IntegrationInstanceStatus
): MagicMcpServerBackingStatus | null => {
  if (status === 'draft') return 'missing_providers';
  if (status !== 'active') return 'needs_reconnect';
  return null;
};

type UpsertMagicMcpServerBackingParams = {
  input: MagicMcpBackingInputBase & {
    providerTemplateBackingId?: string | null;
    ownerIntegrationId?: string | null;
    ownerIntegrationInstanceId?: string | null;
    providers?: BackingProviderInput[];
    legacySessionTemplateId?: string | null;
    isReconciliation?: boolean;
  };
};

type GetMagicMcpServerBackingByIdParams = {
  magicMcpServerBackingId: string;
};

type ArchiveMagicMcpServerBackingParams = {
  magicMcpServerBackingId: string;
};

type ResolveMagicMcpServerBackingIdsByIntegrationResourceParams = {
  integrationId?: string | null;
  integrationInstanceId?: string | null;
};

type ResolveMagicMcpIntegrationResourceLinksParams = {
  integrationId?: string | null;
  integrationInstanceId?: string | null;
  backingCursor?: string | null;
  integrationInstanceCursor?: string | null;
  limit?: number | null;
  includeBackings?: boolean | null;
  includeIntegrationInstances?: boolean | null;
};

type ResolveMagicMcpServerBackingIdsForIntegrationInstanceUsageParams = {
  integrationInstanceId: string;
  ownerTypes?: MagicMcpOwnerType[];
};

class magicMcpServerBackingServiceImpl {
  private async getLegacyProvidersFromSessionTemplate(d: {
    tenant: Tenant;
    environment: Environment;
    sessionTemplateId?: string | null;
  }): Promise<BackingProviderInput[]> {
    if (!d.sessionTemplateId) return [];

    let solution = await getMetorialSolution();

    let providers = await db.sessionTemplateProvider.findMany({
      where: {
        status: 'active',
        sessionTemplate: {
          id: d.sessionTemplateId,
          tenantOid: d.tenant.oid,
          solutionOid: solution.oid,
          environmentOid: d.environment.oid
        }
      },
      include: {
        deployment: true,
        config: true,
        authConfig: true
      }
    });

    return providers.map(provider => ({
      providerDeploymentId: provider.deployment.id,
      providerConfigId: provider.config.id,
      providerAuthConfigId: provider.authConfig?.id ?? null,
      toolFilters: provider.toolFilter as PrismaJson.ToolFilter
    }));
  }

  async upsertMagicMcpServerBacking(d: MetorialFacing<UpsertMagicMcpServerBackingParams>) {
    let { instance, organizationActor, ...rest } = d;
    let scope = await resolveMetorialFacing(d);

    return this.upsertMagicMcpServerBackingInternal({
      ...rest,
      tenant: scope.tenant,
      environment: scope.environment
    });
  }

  async upsertMagicMcpServerBackingInternal(
    d: { tenant: Tenant; environment: Environment } & UpsertMagicMcpServerBackingParams
  ) {
    let solution = await getMetorialSolution();

    let actorOid = await resolveActorOid({
      tenant: d.tenant,
      solution,
      environment: d.environment,
      identityActorId: d.input.identityActorId,
      identityId: d.input.identityId
    });
    let explicitOwner = {
      ownerActorOid: await findOwnerActorOid({
        tenant: d.tenant,
        environment: d.environment,
        ownerActorId: d.input.ownerActorId
      }),
      isOwnerLocked: !!d.input.isOwnerLocked,
      isOwnerOnlyVisible: !!d.input.isOwnerOnlyVisible
    };
    if (d.input.providerTemplateBackingId && d.input.ownerIntegrationId) {
      throw new ServiceError(
        notFoundError(
          'magic_mcp.server_backing',
          'Cannot assign both providerTemplateBackingId and ownerIntegrationId.'
        )
      );
    }
    let providerTemplateBacking = d.input.providerTemplateBackingId
      ? await db.providerTemplateBacking.findUnique({
          where: { id: d.input.providerTemplateBackingId },
          include: magicMcpProviderTemplateBackingInclude
        })
      : null;
    if (d.input.providerTemplateBackingId && !providerTemplateBacking) {
      throw new ServiceError(
        notFoundError('provider_template', d.input.providerTemplateBackingId)
      );
    }
    let ownerIntegration = d.input.ownerIntegrationId
      ? await integrationService.getIntegrationByIdInternal({
          tenant: d.tenant,
          environment: d.environment,
          integrationId: d.input.ownerIntegrationId
        })
      : null;
    let ownerIntegrationInstance = d.input.ownerIntegrationInstanceId
      ? await db.integrationInstance.findFirst({
          where: {
            id: d.input.ownerIntegrationInstanceId,
            tenantOid: d.tenant.oid,
            solutionOid: solution.oid,
            environmentOid: d.environment.oid,
            status: { notIn: ['deleted', 'archived'] }
          },
          include: {
            integration: true
          }
        })
      : null;
    if (d.input.ownerIntegrationInstanceId && !ownerIntegrationInstance) {
      throw new ServiceError(
        notFoundError('integration.instance', d.input.ownerIntegrationInstanceId)
      );
    }
    if (ownerIntegrationInstance && ownerIntegrationInstance.status !== 'active') {
      throw new ServiceError(
        badRequestError({
          message: 'Magic MCP server backing requires an active integration instance.',
          code: 'integration_instance_not_active',
          data: {
            integration_instance_id: ownerIntegrationInstance.id,
            status: ownerIntegrationInstance.status
          }
        })
      );
    }
    if (
      ownerIntegrationInstance &&
      providerTemplateBacking &&
      ownerIntegrationInstance.integrationOid !== providerTemplateBacking.integrationOid
    ) {
      throw new ServiceError(
        badRequestError({
          message:
            'Integration instance does not belong to the selected provider template backing.',
          code: 'integration_instance_provider_template_mismatch'
        })
      );
    }
    if (
      ownerIntegrationInstance &&
      ownerIntegration &&
      ownerIntegrationInstance.integrationOid !== ownerIntegration.oid
    ) {
      throw new ServiceError(
        badRequestError({
          message: 'Integration instance does not belong to the selected owner integration.',
          code: 'integration_instance_owner_mismatch'
        })
      );
    }
    let ownerType =
      providerTemplateBacking?.id != null
        ? ('provider_template' as const)
        : ownerIntegration?.id != null
          ? ('integration' as const)
          : ('server_owned' as const);

    let providers =
      d.input.providers ??
      (d.input.isReconciliation
        ? await this.getLegacyProvidersFromSessionTemplate({
            tenant: d.tenant,
            environment: d.environment,
            sessionTemplateId: d.input.legacySessionTemplateId
          })
        : []);

    let syncTarget = await withMagicMcpBackingLock(
      `server:${d.input.id}`,
      async () =>
        await withTransaction(async db => {
          let existing = await db.magicMcpServerBacking.findUnique({
            where: { id: d.input.id },
            include: {
              integration: true,
              integrationInstance: true,
              sessionTemplate: true,
              ephemeralManagedSession: true
            }
          });

          let integration =
            providerTemplateBacking?.integration ??
            ownerIntegration ??
            ownerIntegrationInstance?.integration ??
            existing?.integration;
          if (ownerType === 'server_owned') {
            integration = await integrationService.upsertMagicMcpIntegrationInternal({
              tenant: d.tenant,
              environment: d.environment,
              integration,
              input: {
                slug: `magic-mcp-server-${d.input.id}`,
                name: d.input.name?.trim() || d.input.id,
                description: d.input.description,
                metadata: d.input.metadata,
                privateMetadata: d.input.privateMetadata,
                canAttachCustomToolFilters: true,
                canAttachCustomProviderConfig: true,
                canOverrideToolFilters: true
              }
            });
          }
          if (!integration) {
            throw new ServiceError(notFoundError('integration'));
          }

          let integrationInstance =
            ownerIntegrationInstance ??
            (await integrationInstanceService.upsertMagicMcpIntegrationInstanceInternal({
              tenant: d.tenant,
              environment: d.environment,
              integration,
              integrationInstance: existing?.integrationInstance,
              createdByActorOid: explicitOwner?.ownerActorOid,
              input: {
                name: d.input.name?.trim() || d.input.id,
                description: d.input.description,
                metadata: d.input.metadata,
                privateMetadata: d.input.privateMetadata,
                identityActorId: d.input.identityActorId,
                identityId: d.input.identityId,
                owner: explicitOwner
              }
            }));

          let owner = mergeResourceOwners(explicitOwner, integrationInstance);

          let sessionTemplate =
            await sessionTemplateService.upsertInternalLinkedSessionTemplateInternal({
              tenant: d.tenant,
              environment: d.environment,
              sessionTemplate: existing?.sessionTemplate,
              linkAsDefault: false,
              input: {
                name: d.input.name?.trim() || d.input.id,
                description: d.input.description,
                metadata: d.input.metadata,
                privateMetadata: d.input.privateMetadata,
                integrationInstance,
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

          let backing = await db.magicMcpServerBacking.upsert({
            where: { id: d.input.id },
            create: {
              oid: snowflake.nextId(),
              id: d.input.id,
              ownerType,
              providerTemplateBackingOid: providerTemplateBacking?.oid,
              ownerIntegrationOid: ownerType === 'integration' ? integration.oid : null,
              integrationOid: ownerType === 'server_owned' ? integration.oid : null,
              integrationInstanceOid: integrationInstance.oid,
              sessionTemplateOid: sessionTemplate.oid,
              ephemeralManagedSessionOid: ephemeralManagedSession.oid,
              actorOid,
              identityOid: integrationInstance.identityOid,
              ownerActorOid: owner.ownerActorOid,
              isOwnerLocked: owner.isOwnerLocked,
              isOwnerOnlyVisible: owner.isOwnerOnlyVisible ?? false
            },
            update: {
              ownerType,
              providerTemplateBackingOid: providerTemplateBacking?.oid ?? null,
              ownerIntegrationOid: ownerType === 'integration' ? integration.oid : null,
              integrationOid: ownerType === 'server_owned' ? integration.oid : null,
              integrationInstanceOid: integrationInstance.oid,
              sessionTemplateOid: sessionTemplate.oid,
              ephemeralManagedSessionOid: ephemeralManagedSession.oid,
              actorOid,
              identityOid: integrationInstance.identityOid,
              ownerActorOid: owner.ownerActorOid,
              isOwnerLocked: owner.isOwnerLocked,
              isOwnerOnlyVisible: owner.isOwnerOnlyVisible ?? false
            }
          });

          return {
            backing,
            integration,
            integrationInstance,
            sessionTemplate,
            ephemeralManagedSession
          };
        })
    );

    if (providers.length) {
      await integrationInstanceProviderService.setMagicMcpIntegrationInstanceProvidersInternal(
        {
          tenant: d.tenant,
          environment: d.environment,
          integration: syncTarget.integration,
          integrationInstance: syncTarget.integrationInstance,
          isReconciliation: d.input.isReconciliation,
          input: providers
        }
      );
    }

    await syncMagicMcpServerBacking({
      tenant: d.tenant,
      solution,
      environment: d.environment,
      magicMcpServerBackingId: d.input.id
    });

    let { isOwnerLocked, isOwnerOnlyVisible } =
      await db.magicMcpServerBacking.findUniqueOrThrow({
        where: { oid: syncTarget.backing.oid },
        select: { isOwnerLocked: true, isOwnerOnlyVisible: true }
      });

    return {
      ...syncTarget.backing,
      isOwnerLocked,
      isOwnerOnlyVisible,
      providerTemplateBacking,
      ownerIntegration: ownerType === 'integration' ? syncTarget.integration : null,
      integration: ownerType === 'server_owned' ? syncTarget.integration : null,
      integrationInstance: syncTarget.integrationInstance,
      sessionTemplate: syncTarget.sessionTemplate,
      ephemeralManagedSession: syncTarget.ephemeralManagedSession,
      actor: null
    };
  }

  async getMagicMcpServerBackingById(d: MetorialFacing<GetMagicMcpServerBackingByIdParams>) {
    let { instance, organizationActor, ...rest } = d;
    let scope = await resolveMetorialFacing(d);

    return this.getMagicMcpServerBackingByIdInternal({
      ...rest,
      tenant: scope.tenant,
      environment: scope.environment
    });
  }

  async getMagicMcpServerBackingByIdInternal(
    d: { tenant: Tenant; environment: Environment } & GetMagicMcpServerBackingByIdParams
  ) {
    let solution = await getMetorialSolution();

    let backing = await db.magicMcpServerBacking.findFirst({
      where: {
        id: d.magicMcpServerBackingId,
        integrationInstance: {
          tenantOid: d.tenant.oid,
          solutionOid: solution.oid,
          environmentOid: d.environment.oid
        }
      },
      include: magicMcpServerBackingInclude
    });
    if (!backing) {
      throw new ServiceError(
        notFoundError('magic_mcp.server_backing', d.magicMcpServerBackingId)
      );
    }

    return backing;
  }

  async setMagicMcpServerBackingOwnerLock(
    d: MetorialFacing<GetMagicMcpServerBackingByIdParams & { isOwnerLocked: boolean }>
  ) {
    let backing = await this.getMagicMcpServerBackingById(d);

    await withTransaction(async db => {
      await db.magicMcpServerBacking.update({
        where: { oid: backing.oid },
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
      await setIntegrationInstanceOwnerLock(
        { oid: backing.integrationInstanceOid },
        d.isOwnerLocked
      );
    });
  }

  async setMagicMcpServerBackingOwnerOnlyVisibility(
    d: MetorialFacing<GetMagicMcpServerBackingByIdParams & { isOwnerOnlyVisible: boolean }>
  ) {
    let backing = await this.getMagicMcpServerBackingById(d);

    await withTransaction(async () => {
      await setIntegrationInstanceOwnerOnlyVisibility(
        { oid: backing.integrationInstanceOid },
        d.isOwnerOnlyVisible
      );
    });
  }

  async getMagicMcpServerBackingStatuses(
    d: MetorialFacing<{ magicMcpServerBackingIds: string[] }>
  ) {
    let statuses = new Map<string, MagicMcpServerBackingStatus>(
      d.magicMcpServerBackingIds.map(id => [id, 'missing'])
    );
    if (!d.magicMcpServerBackingIds.length) return statuses;

    let scope = await resolveMetorialFacing(d);
    let solution = await getMetorialSolution();

    let backings = await db.magicMcpServerBacking.findMany({
      relationLoadStrategy: 'join',
      where: {
        id: { in: d.magicMcpServerBackingIds },
        integrationInstance: {
          tenantOid: scope.tenant.oid,
          solutionOid: solution.oid,
          environmentOid: scope.environment.oid
        }
      },
      select: {
        id: true,
        sessionTemplate: { select: { status: true } },
        ephemeralManagedSession: { select: { status: true } },
        integrationInstance: { select: { status: true } }
      }
    });

    for (let backing of backings) {
      statuses.set(
        backing.id,
        getIntegrationInstanceBackingStatus(backing.integrationInstance.status) ??
          (backing.sessionTemplate.status !== 'active' ||
          backing.ephemeralManagedSession.status !== 'active'
            ? 'stale'
            : 'healthy')
      );
    }

    return statuses;
  }

  async archiveMagicMcpServerBacking(d: MetorialFacing<ArchiveMagicMcpServerBackingParams>) {
    let { instance, organizationActor, ...rest } = d;
    let scope = await resolveMetorialFacing(d);

    return this.archiveMagicMcpServerBackingInternal({
      ...rest,
      tenant: scope.tenant,
      environment: scope.environment
    });
  }

  async archiveMagicMcpServerBackingInternal(
    d: { tenant: Tenant; environment: Environment } & ArchiveMagicMcpServerBackingParams
  ) {
    let backing = await this.getMagicMcpServerBackingByIdInternal(d);
    checkTenant(d, backing.integrationInstance);

    let policy = resolveMagicMcpBackingPolicy(backing);

    if (
      policy.archivesIntegrationInstance &&
      !['archived', 'deleted'].includes(backing.integrationInstance.status)
    ) {
      await integrationInstanceService.archiveIntegrationInstanceInternal({
        tenant: d.tenant,
        environment: d.environment,
        integrationInstance: backing.integrationInstance,
        _canModifyMagicMcpBacking: true
      });
    }
    if (
      policy.archivesIntegration &&
      backing.integration &&
      !['archived', 'deleted'].includes(backing.integration.status)
    ) {
      await integrationService.archiveIntegrationInternal({
        tenant: d.tenant,
        environment: d.environment,
        integration: backing.integration,
        _canModifyMagicMcpBacking: true
      });
    }
    if (!['archived', 'deleted'].includes(backing.sessionTemplate.status)) {
      await sessionTemplateService.archiveSessionTemplateInternal({
        tenant: d.tenant,
        environment: d.environment,
        sessionTemplate: backing.sessionTemplate,
        _allowLinked: true
      });
    }

    if (!['archived', 'deleted'].includes(backing.ephemeralManagedSession.status)) {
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
    }

    await syncMagicMcpServerProviderRows({ magicMcpServerBackingOids: [backing.oid] });

    return await this.getMagicMcpServerBackingByIdInternal(d);
  }

  async resolveMagicMcpServerBackingIdsByIntegrationResource(
    d: MetorialFacing<ResolveMagicMcpServerBackingIdsByIntegrationResourceParams>
  ) {
    let { instance, organizationActor, ...rest } = d;
    let scope = await resolveMetorialFacing(d);

    return this.resolveMagicMcpServerBackingIdsByIntegrationResourceInternal({
      ...rest,
      tenant: scope.tenant,
      environment: scope.environment
    });
  }

  async resolveMagicMcpServerBackingIdsByIntegrationResourceInternal(
    d: {
      tenant: Tenant;
      environment: Environment;
    } & ResolveMagicMcpServerBackingIdsByIntegrationResourceParams
  ) {
    if (!d.integrationId && !d.integrationInstanceId) return [];

    let solution = await getMetorialSolution();

    let rows = await db.magicMcpServerBacking.findMany({
      where: {
        ownerType: 'integration',
        integrationInstance: {
          tenantOid: d.tenant.oid,
          solutionOid: solution.oid,
          environmentOid: d.environment.oid,
          id: d.integrationInstanceId ?? undefined,
          integration: d.integrationId ? { id: d.integrationId } : undefined
        }
      },
      select: {
        id: true
      }
    });

    return [...new Set(rows.map(row => row.id))].sort();
  }

  async resolveMagicMcpIntegrationResourceLinks(
    d: MetorialFacing<ResolveMagicMcpIntegrationResourceLinksParams>
  ) {
    let { instance, organizationActor, ...rest } = d;
    let scope = await resolveMetorialFacing(d);

    return this.resolveMagicMcpIntegrationResourceLinksInternal({
      ...rest,
      tenant: scope.tenant,
      environment: scope.environment
    });
  }

  async resolveMagicMcpIntegrationResourceLinksInternal(
    d: {
      tenant: Tenant;
      environment: Environment;
    } & ResolveMagicMcpIntegrationResourceLinksParams
  ) {
    let solution = await getMetorialSolution();
    let limit = Math.min(Math.max(d.limit ?? 100, 1), 500);
    let includeBackings = d.includeBackings !== false;
    let includeIntegrationInstances = d.includeIntegrationInstances !== false;

    if (!d.integrationId && !d.integrationInstanceId) {
      return {
        magicMcpServerBackingIds: [],
        integrationInstanceIds: [],
        nextBackingCursor: null,
        nextIntegrationInstanceCursor: null
      };
    }

    let integrationInstances = includeIntegrationInstances
      ? await db.integrationInstance.findMany({
          where: {
            tenantOid: d.tenant.oid,
            solutionOid: solution.oid,
            environmentOid: d.environment.oid,
            id: d.integrationInstanceId
              ? d.integrationInstanceId
              : d.integrationInstanceCursor
                ? { gt: d.integrationInstanceCursor }
                : undefined,
            integration: d.integrationId ? { id: d.integrationId } : undefined
          },
          orderBy: { id: 'asc' },
          take: limit,
          select: {
            id: true
          }
        })
      : [];

    let rows = includeBackings
      ? await db.magicMcpServerBacking.findMany({
          where: {
            integrationInstance: {
              tenantOid: d.tenant.oid,
              solutionOid: solution.oid,
              environmentOid: d.environment.oid
            },
            id: d.backingCursor ? { gt: d.backingCursor } : undefined,
            OR: [
              ...(d.integrationInstanceId
                ? [
                    {
                      integrationInstance: {
                        id: d.integrationInstanceId
                      }
                    }
                  ]
                : []),
              ...(d.integrationId
                ? [
                    {
                      integrationInstance: {
                        integration: {
                          id: d.integrationId
                        }
                      }
                    },
                    {
                      integration: {
                        id: d.integrationId
                      }
                    },
                    {
                      ownerIntegration: {
                        id: d.integrationId
                      }
                    },
                    {
                      providerTemplateBacking: {
                        integration: {
                          id: d.integrationId
                        }
                      }
                    }
                  ]
                : [])
            ]
          },
          orderBy: { id: 'asc' },
          take: limit,
          select: {
            id: true,
            integrationInstance: {
              select: {
                id: true
              }
            }
          }
        })
      : [];

    let lastBacking = rows[rows.length - 1];
    let lastIntegrationInstance = integrationInstances[integrationInstances.length - 1];

    return {
      magicMcpServerBackingIds: [...new Set(rows.map(row => row.id))].sort(),
      integrationInstanceIds: [
        ...new Set([
          ...integrationInstances.map(integrationInstance => integrationInstance.id),
          ...rows.map(row => row.integrationInstance.id)
        ])
      ].sort(),
      nextBackingCursor: rows.length === limit && lastBacking ? lastBacking.id : null,
      nextIntegrationInstanceCursor:
        integrationInstances.length === limit && lastIntegrationInstance
          ? lastIntegrationInstance.id
          : null
    };
  }

  async resolveMagicMcpServerBackingIdsForIntegrationInstanceUsage(
    d: MetorialFacing<ResolveMagicMcpServerBackingIdsForIntegrationInstanceUsageParams>
  ) {
    let { instance, organizationActor, ...rest } = d;
    let scope = await resolveMetorialFacing(d);

    return this.resolveMagicMcpServerBackingIdsForIntegrationInstanceUsageInternal({
      ...rest,
      tenant: scope.tenant,
      environment: scope.environment
    });
  }

  async resolveMagicMcpServerBackingIdsForIntegrationInstanceUsageInternal(
    d: {
      tenant: Tenant;
      environment: Environment;
    } & ResolveMagicMcpServerBackingIdsForIntegrationInstanceUsageParams
  ) {
    let solution = await getMetorialSolution();

    let integrationInstance = await db.integrationInstance.findFirst({
      where: {
        id: d.integrationInstanceId,
        tenantOid: d.tenant.oid,
        solutionOid: solution.oid,
        environmentOid: d.environment.oid
      },
      select: {
        oid: true
      }
    });
    if (!integrationInstance) {
      throw new ServiceError(notFoundError('integration.instance', d.integrationInstanceId));
    }

    let ownerTypes = d.ownerTypes?.length
      ? d.ownerTypes
      : (['server_owned', 'provider_template', 'integration'] satisfies MagicMcpOwnerType[]);

    let rows = await db.magicMcpServerBacking.findMany({
      where: {
        ownerType: { in: ownerTypes },
        integrationInstance: {
          tenantOid: d.tenant.oid,
          solutionOid: solution.oid,
          environmentOid: d.environment.oid
        },
        integrationInstanceOid: integrationInstance.oid
      },
      select: {
        id: true
      }
    });

    return [...new Set(rows.map(row => row.id))].sort();
  }
}

export let magicMcpServerBackingService = Service.create(
  'magicMcpServerBacking',
  () => new magicMcpServerBackingServiceImpl()
).build();
