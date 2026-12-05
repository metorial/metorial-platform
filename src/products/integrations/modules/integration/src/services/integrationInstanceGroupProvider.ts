import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import {
  addAfterTransactionHook,
  db,
  type Environment,
  getId,
  type IntegrationInstanceGroup,
  type IntegrationInstanceGroupProvider,
  type IntegrationInstanceGroupProviderStatus,
  Prisma,
  type Tenant,
  type TransactionDB,
  withTransaction
} from '@metorial-subspace/db';
import { Fabric } from '@metorial/fabric';
import {
  checkDeletedEdit,
  checkDeletedRelation,
  type DateFilter,
  normalizeDateFilter,
  normalizeStatusForGet,
  normalizeStatusForList,
  resolveIntegrationInstanceProviders,
  resolveIntegrationInstances,
  resolveIntegrationProviders,
  resolveIntegrations,
  resolveProviderAuthConfigs,
  resolveProviderConfigs,
  resolveProviderDeployments,
  resolveProviders,
  resolveSessionTemplates
} from '@metorial-subspace/list-utils';
import { normalizeToolFilters } from '@metorial-subspace/module-provider-internal';
import {
  checkTenant,
  getMetorialSolution,
  type MetorialFacing,
  toProviderEventBase,
  resolveMetorialFacing
} from '@metorial-subspace/module-tenant';
import {
  enqueueIntegrationInstanceGroupProviderSet,
  enqueueIntegrationInstanceGroupProvidersSet
} from '../queues/lifecycle/integrationInstanceGroupProvider';
import { isDeepStrictEqual } from 'node:util';
import { integrationInstanceGroupProviderInclude } from './integrationInstanceGroup';

export type SetIntegrationInstanceGroupProviderInput = {
  integrationInstanceProviderId: string;
  toolFilters?: PrismaJson.ToolFilter | null;
  nameTemplate?: string | null;
};

let stripToolFilterOverrideFlag = (
  toolFilter: PrismaJson.ToolFilter
): PrismaJson.ToolFilter => {
  if (toolFilter.type === 'v1.allow_all') return { type: 'v1.allow_all' };

  return {
    type: 'v1.filter',
    filters: toolFilter.filters
  };
};

export let resolveIntegrationInstanceGroupProviderToolFilterInput = (d: {
  inputToolFilters?: PrismaJson.ToolFilter | null;
  existingToolFilter?: PrismaJson.ToolFilter | null;
  existingIsOverrideToolFilter?: boolean | null;
}) => {
  let inputToolFilter =
    d.inputToolFilters === undefined
      ? undefined
      : d.inputToolFilters === null
        ? null
        : normalizeToolFilters(d.inputToolFilters);
  let isOverrideToolFilter =
    d.inputToolFilters === null
      ? false
      : (inputToolFilter?.ignoreParentFilters ?? d.existingIsOverrideToolFilter ?? false);
  let toolFilter =
    d.inputToolFilters === undefined
      ? d.existingToolFilter
        ? stripToolFilterOverrideFlag(normalizeToolFilters(d.existingToolFilter))
        : null
      : inputToolFilter
        ? stripToolFilterOverrideFlag(inputToolFilter)
        : null;

  return { toolFilter, isOverrideToolFilter };
};

let isLiveRow = (row: { status: string; archivedAt: Date | null; isParentDeleted: boolean }) =>
  row.status === 'active' && row.archivedAt === null && !row.isParentDeleted;

let jsonEqual = (a: unknown, b: unknown) => isDeepStrictEqual(a ?? null, b ?? null);

let groupProviderMatches = (
  existing: IntegrationInstanceGroupProvider,
  desired: Pick<
    IntegrationInstanceGroupProvider,
    | 'name'
    | 'description'
    | 'metadata'
    | 'privateMetadata'
    | 'integrationInstanceGroupSourceOid'
    | 'integrationOid'
    | 'integrationInstanceOid'
    | 'integrationInstanceProviderOid'
    | 'integrationProviderOid'
    | 'isOverrideToolFilter'
    | 'preferredNameTemplate'
  > & { toolFilter: PrismaJson.ToolFilter | null | undefined }
) =>
  existing.name === desired.name &&
  existing.preferredNameTemplate === desired.preferredNameTemplate &&
  existing.description === desired.description &&
  existing.integrationInstanceGroupSourceOid === desired.integrationInstanceGroupSourceOid &&
  existing.integrationOid === desired.integrationOid &&
  existing.integrationInstanceOid === desired.integrationInstanceOid &&
  existing.integrationInstanceProviderOid === desired.integrationInstanceProviderOid &&
  existing.integrationProviderOid === desired.integrationProviderOid &&
  existing.isOverrideToolFilter === desired.isOverrideToolFilter &&
  jsonEqual(existing.metadata, desired.metadata) &&
  jsonEqual(existing.privateMetadata, desired.privateMetadata) &&
  jsonEqual(existing.toolFilter, desired.toolFilter);

export type ListIntegrationInstanceGroupProvidersParams = {
  includeMagicMcpBackings?: boolean;

  status?: IntegrationInstanceGroupProviderStatus[];
  allowDeleted?: boolean;

  ids?: string[];
  integrationInstanceGroupIds?: string[];
  integrationIds?: string[];
  integrationInstanceIds?: string[];
  integrationInstanceProviderIds?: string[];
  providerIds?: string[];
  integrationProviderIds?: string[];
  providerDeploymentIds?: string[];
  providerConfigIds?: string[];
  providerAuthConfigIds?: string[];
  sessionTemplateIds?: string[];

  createdAt?: DateFilter;
  updatedAt?: DateFilter;
};

export type GetIntegrationInstanceGroupProviderByIdParams = {
  integrationInstanceGroupProviderId: string;
  allowDeleted?: boolean;
};

export type SetIntegrationInstanceGroupProviderParams = {
  integrationInstanceGroup: IntegrationInstanceGroup;
  input: SetIntegrationInstanceGroupProviderInput;
};

export type ArchiveIntegrationInstanceGroupProviderParams = {
  integrationInstanceGroupProvider: IntegrationInstanceGroupProvider;
};

class integrationInstanceGroupProviderServiceImpl {
  async listIntegrationInstanceGroupProviders(
    d: MetorialFacing<ListIntegrationInstanceGroupProvidersParams>
  ) {
    let { instance, organizationActor, ...rest } = d;
    let scope = await resolveMetorialFacing(d);

    return this.listIntegrationInstanceGroupProvidersInternal({
      ...rest,
      tenant: scope.tenant,
      environment: scope.environment
    });
  }

  async listIntegrationInstanceGroupProvidersInternal(
    d: {
      tenant: Tenant;
      environment: Environment;
    } & ListIntegrationInstanceGroupProvidersParams
  ) {
    let solution = await getMetorialSolution();
    let ts = { tenant: d.tenant, environment: d.environment, solution };

    let integrations = await resolveIntegrations(ts, d.integrationIds);
    let integrationInstances = await resolveIntegrationInstances(ts, d.integrationInstanceIds);
    let integrationInstanceProviders = await resolveIntegrationInstanceProviders(
      ts,
      d.integrationInstanceProviderIds
    );
    let providers = await resolveProviders(ts, d.providerIds);
    let integrationProviders = await resolveIntegrationProviders(ts, d.integrationProviderIds);
    let deployments = await resolveProviderDeployments(ts, d.providerDeploymentIds);
    let configs = await resolveProviderConfigs(ts, d.providerConfigIds);
    let authConfigs = await resolveProviderAuthConfigs(ts, d.providerAuthConfigIds);
    let sessionTemplates = await resolveSessionTemplates(ts, d.sessionTemplateIds);

    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.integrationInstanceGroupProvider.findMany({
            ...opts,
            where: {
              tenantOid: d.tenant.oid,
              solutionOid: solution.oid,
              environmentOid: d.environment.oid,
              integrationInstanceGroup: d.includeMagicMcpBackings
                ? undefined
                : { isMagicMcpBacking: false },

              ...normalizeStatusForList(d).hasParent,

              AND: [
                d.ids ? { id: { in: d.ids } } : undefined!,
                d.integrationInstanceGroupIds
                  ? {
                      integrationInstanceGroup: {
                        id: { in: d.integrationInstanceGroupIds }
                      }
                    }
                  : undefined!,
                integrations ? { integrationOid: integrations.in } : undefined!,
                integrationInstances
                  ? { integrationInstanceOid: integrationInstances.in }
                  : undefined!,
                integrationInstanceProviders
                  ? { integrationInstanceProviderOid: integrationInstanceProviders.in }
                  : undefined!,
                providers
                  ? { integrationProvider: { providerOid: providers.in } }
                  : undefined!,
                integrationProviders
                  ? { integrationProviderOid: integrationProviders.in }
                  : undefined!,
                deployments
                  ? {
                      integrationInstanceProvider: {
                        currentVersion: {
                          integrationProviderVersion: { deploymentOid: deployments.in }
                        }
                      }
                    }
                  : undefined!,
                configs
                  ? {
                      integrationInstanceProvider: {
                        currentVersion: { configOid: configs.in }
                      }
                    }
                  : undefined!,
                authConfigs
                  ? {
                      integrationInstanceProvider: {
                        currentVersion: { authConfigOid: authConfigs.in }
                      }
                    }
                  : undefined!,
                sessionTemplates
                  ? {
                      sessionTemplateProviders: {
                        some: { sessionTemplateOid: sessionTemplates.in }
                      }
                    }
                  : undefined!,
                d.createdAt ? { createdAt: normalizeDateFilter(d.createdAt) } : undefined!,
                d.updatedAt ? { updatedAt: normalizeDateFilter(d.updatedAt) } : undefined!
              ].filter(Boolean)
            },
            include: integrationInstanceGroupProviderInclude
          })
      )
    );
  }

  async getIntegrationInstanceGroupProviderById(
    d: MetorialFacing<GetIntegrationInstanceGroupProviderByIdParams>
  ) {
    let { instance, organizationActor, ...rest } = d;
    let scope = await resolveMetorialFacing(d);

    return this.getIntegrationInstanceGroupProviderByIdInternal({
      ...rest,
      tenant: scope.tenant,
      environment: scope.environment
    });
  }

  async getIntegrationInstanceGroupProviderByIdInternal(
    d: {
      tenant: Tenant;
      environment: Environment;
    } & GetIntegrationInstanceGroupProviderByIdParams
  ) {
    let solution = await getMetorialSolution();

    let provider = await db.integrationInstanceGroupProvider.findFirst({
      where: {
        id: d.integrationInstanceGroupProviderId,
        tenantOid: d.tenant.oid,
        solutionOid: solution.oid,
        environmentOid: d.environment.oid,
        ...normalizeStatusForGet(d).hasParent
      },
      include: integrationInstanceGroupProviderInclude
    });
    if (!provider) {
      throw new ServiceError(
        notFoundError(
          'integration.instance.group.provider',
          d.integrationInstanceGroupProviderId
        )
      );
    }

    return provider;
  }

  async setIntegrationInstanceGroupProvidersInternal(d: {
    tenant: Tenant;
    environment: Environment;
    integrationInstanceGroup: IntegrationInstanceGroup;
    input: SetIntegrationInstanceGroupProviderInput[];
  }) {
    return await this.upsertIntegrationInstanceGroupProviders(
      d,
      async (db, groupProviders) => {
        let providerOids = groupProviders.map(provider => provider.oid);

        let providers = await db.integrationInstanceGroupProvider.findMany({
          where: { oid: { in: providerOids } },
          include: integrationInstanceGroupProviderInclude
        });
        let providersByOid = new Map(providers.map(provider => [provider.oid, provider]));
        let orderedProviders = providerOids.map(oid => providersByOid.get(oid)!);

        await addAfterTransactionHook(async () =>
          enqueueIntegrationInstanceGroupProvidersSet(
            orderedProviders.map(provider => ({
              integrationInstanceGroupId: d.integrationInstanceGroup.id,
              integrationInstanceGroupProviderId: provider.id
            }))
          )
        );

        return orderedProviders;
      }
    );
  }

  private async upsertIntegrationInstanceGroupProviders<T>(
    d: {
      tenant: Tenant;
      environment: Environment;
      integrationInstanceGroup: IntegrationInstanceGroup;
      input: SetIntegrationInstanceGroupProviderInput[];
      _allowMagicMcpBacking?: boolean;
    },
    finalize: (
      db: TransactionDB,
      groupProviders: IntegrationInstanceGroupProvider[]
    ) => Promise<T[]>
  ): Promise<T[]> {
    let solution = await getMetorialSolution();

    checkTenant(d, d.integrationInstanceGroup);
    checkDeletedRelation(d.integrationInstanceGroup);
    if (d.integrationInstanceGroup.isMagicMcpBacking && !d._allowMagicMcpBacking) {
      throw new ServiceError(
        badRequestError({
          message:
            'Magic MCP backed integration instance group providers cannot be updated directly.',
          code: 'magic_mcp_backing_integration_group_provider_update_blocked'
        })
      );
    }

    if (d.input.length === 0) return [];

    let sourceProviders = await db.integrationInstanceProvider.findMany({
      where: {
        id: { in: d.input.map(input => input.integrationInstanceProviderId) },
        tenantOid: d.tenant.oid,
        solutionOid: solution.oid,
        environmentOid: d.environment.oid,
        status: 'active',
        isParentDeleted: false
      },
      include: {
        integration: true,
        integrationInstance: true,
        integrationProvider: true,
        currentVersion: {
          include: {
            integrationProviderVersion: true,
            config: true,
            authConfig: true
          }
        }
      }
    });
    let sourceProvidersById = new Map(
      sourceProviders.map(provider => [provider.id, provider])
    );

    let orderedSourceProviders = d.input.map(input => {
      let sourceProvider = sourceProvidersById.get(input.integrationInstanceProviderId);
      if (!sourceProvider) {
        throw new ServiceError(
          notFoundError('integration.instance.provider', input.integrationInstanceProviderId)
        );
      }
      if (!sourceProvider.currentVersion?.configOid) {
        throw new ServiceError(
          badRequestError({
            message:
              'Integration instance provider does not have a configured provider config.',
            code: 'integration_instance_provider_config_required'
          })
        );
      }

      return sourceProvider;
    });

    let seenIntegrationProviderOids = new Set<string>();
    let seenIntegrationInstanceProviderOids = new Set<string>();
    for (let sourceProvider of orderedSourceProviders) {
      let integrationProviderOid = sourceProvider.integrationProviderOid.toString();
      if (seenIntegrationProviderOids.has(integrationProviderOid)) {
        throw new ServiceError(
          badRequestError({
            message:
              'Integration instance group provider inputs contain duplicate integration providers.',
            code: 'duplicate_integration_instance_group_provider'
          })
        );
      }
      seenIntegrationProviderOids.add(integrationProviderOid);

      let sourceProviderOid = sourceProvider.oid.toString();
      if (seenIntegrationInstanceProviderOids.has(sourceProviderOid)) {
        throw new ServiceError(
          badRequestError({
            message:
              'Integration instance group provider inputs contain duplicate source providers.',
            code: 'duplicate_integration_instance_group_source_provider'
          })
        );
      }
      seenIntegrationInstanceProviderOids.add(sourceProviderOid);
    }

    let existingSources = await db.integrationInstanceGroupSource.findMany({
      where: {
        integrationInstanceGroupOid: d.integrationInstanceGroup.oid,
        integrationInstanceOid: {
          in: orderedSourceProviders.map(provider => provider.integrationInstanceOid)
        }
      }
    });
    let existingSourcesByIntegrationInstanceOid = new Map(
      existingSources.map(source => [source.integrationInstanceOid, source])
    );

    let existingGroupProviders = await db.integrationInstanceGroupProvider.findMany({
      where: {
        integrationInstanceGroupOid: d.integrationInstanceGroup.oid,
        integrationProviderOid: {
          in: orderedSourceProviders.map(provider => provider.integrationProviderOid)
        }
      }
    });
    let existingByIntegrationProviderOid = new Map(
      existingGroupProviders.map(provider => [provider.integrationProviderOid, provider])
    );

    return await withTransaction(async db => {
      let groupProviders: IntegrationInstanceGroupProvider[] = [];

      for (let [idx, sourceProvider] of orderedSourceProviders.entries()) {
        let existingSource = existingSourcesByIntegrationInstanceOid.get(
          sourceProvider.integrationInstanceOid
        );

        let source =
          existingSource && isLiveRow(existingSource)
            ? existingSource
            : await db.integrationInstanceGroupSource.upsert({
                where: {
                  integrationInstanceGroupOid_integrationInstanceOid: {
                    integrationInstanceGroupOid: d.integrationInstanceGroup.oid,
                    integrationInstanceOid: sourceProvider.integrationInstanceOid
                  }
                },
                create: {
                  ...getId('integrationInstanceGroupSource'),
                  status: 'active',
                  integrationInstanceGroupOid: d.integrationInstanceGroup.oid,
                  integrationInstanceOid: sourceProvider.integrationInstanceOid,
                  tenantOid: d.tenant.oid,
                  projectOid: d.tenant.projectOid,
                  solutionOid: solution.oid,
                  environmentOid: d.environment.oid,
                  instanceOid: d.environment.instanceOid
                },
                update: {
                  status: 'active',
                  archivedAt: null,
                  isParentDeleted: false
                }
              });
        existingSourcesByIntegrationInstanceOid.set(
          sourceProvider.integrationInstanceOid,
          source
        );

        let input = d.input[idx]!;
        let existing = existingByIntegrationProviderOid.get(
          sourceProvider.integrationProviderOid
        );
        let { toolFilter, isOverrideToolFilter } =
          resolveIntegrationInstanceGroupProviderToolFilterInput({
            inputToolFilters: input.toolFilters,
            existingToolFilter: existing?.toolFilter as PrismaJson.ToolFilter | null,
            existingIsOverrideToolFilter: existing?.isOverrideToolFilter
          });

        let desired = {
          name: sourceProvider.name,
          description: sourceProvider.description,
          metadata: sourceProvider.metadata,
          privateMetadata: sourceProvider.privateMetadata,
          integrationInstanceGroupSourceOid: source.oid,
          integrationOid: sourceProvider.integrationOid,
          integrationInstanceOid: sourceProvider.integrationInstanceOid,
          integrationInstanceProviderOid: sourceProvider.oid,
          integrationProviderOid: sourceProvider.integrationProviderOid,
          toolFilter,
          isOverrideToolFilter,
          preferredNameTemplate:
            input.nameTemplate === undefined
              ? (existing?.preferredNameTemplate ?? null)
              : input.nameTemplate
        };

        if (existing && isLiveRow(existing) && groupProviderMatches(existing, desired)) {
          groupProviders.push(existing);
          continue;
        }

        let groupProvider = await db.integrationInstanceGroupProvider.upsert({
          where: {
            integrationInstanceGroupOid_integrationProviderOid: {
              integrationInstanceGroupOid: d.integrationInstanceGroup.oid,
              integrationProviderOid: sourceProvider.integrationProviderOid
            }
          },
          create: {
            ...getId('integrationInstanceGroupProvider'),
            status: 'active',
            name: sourceProvider.name,
            description: sourceProvider.description,
            metadata: sourceProvider.metadata,
            privateMetadata: sourceProvider.privateMetadata,
            integrationInstanceGroupOid: d.integrationInstanceGroup.oid,
            integrationInstanceGroupSourceOid: source.oid,
            integrationOid: sourceProvider.integrationOid,
            integrationInstanceOid: sourceProvider.integrationInstanceOid,
            integrationInstanceProviderOid: sourceProvider.oid,
            integrationProviderOid: sourceProvider.integrationProviderOid,
            toolFilter: toolFilter ?? Prisma.JsonNull,
            isOverrideToolFilter,
            preferredNameTemplate: desired.preferredNameTemplate,
            tenantOid: d.tenant.oid,
            projectOid: d.tenant.projectOid,
            solutionOid: solution.oid,
            environmentOid: d.environment.oid,
            instanceOid: d.environment.instanceOid
          },
          update: {
            status: 'active',
            archivedAt: null,
            isParentDeleted: false,
            name: sourceProvider.name,
            description: sourceProvider.description,
            metadata: sourceProvider.metadata,
            privateMetadata: sourceProvider.privateMetadata,
            integrationInstanceGroupSourceOid: source.oid,
            integrationOid: sourceProvider.integrationOid,
            integrationInstanceOid: sourceProvider.integrationInstanceOid,
            integrationInstanceProviderOid: sourceProvider.oid,
            integrationProviderOid: sourceProvider.integrationProviderOid,
            toolFilter: toolFilter ?? Prisma.JsonNull,
            isOverrideToolFilter,
            preferredNameTemplate: desired.preferredNameTemplate
          }
        });

        groupProviders.push(groupProvider);
      }

      if (d.integrationInstanceGroup.status !== 'active') {
        await db.integrationInstanceGroup.update({
          where: { oid: d.integrationInstanceGroup.oid },
          data: { status: 'active' }
        });
      }

      return await finalize(db, groupProviders);
    });
  }

  async setIntegrationInstanceGroupProvider(
    d: MetorialFacing<SetIntegrationInstanceGroupProviderParams>
  ) {
    let { instance, organizationActor, ...rest } = d;
    let scope = await resolveMetorialFacing(d);

    let eventBase = toProviderEventBase(d);
    await Fabric.fire('provider.integration_instance_group_provider.set:before', eventBase);

    let integrationInstanceGroupProvider =
      await this.setIntegrationInstanceGroupProviderInternal({
        ...rest,
        tenant: scope.tenant,
        environment: scope.environment
      });

    await Fabric.fire('provider.integration_instance_group_provider.set:after', {
      ...eventBase,
      integrationInstanceGroupProvider
    });

    return integrationInstanceGroupProvider;
  }

  async setIntegrationInstanceGroupProviderInternal(
    d: {
      tenant: Tenant;
      environment: Environment;
    } & SetIntegrationInstanceGroupProviderParams
  ) {
    let [provider] = await this.setIntegrationInstanceGroupProvidersInternal({
      ...d,
      input: [d.input]
    });

    if (!provider) {
      throw new ServiceError(
        badRequestError({
          message: 'Integration instance group provider could not be set.',
          code: 'integration_instance_group_provider_not_set'
        })
      );
    }

    return provider;
  }

  async syncMagicMcpIntegrationInstanceGroupProvidersInternal(d: {
    tenant: Tenant;
    environment: Environment;
    integrationInstanceGroup: IntegrationInstanceGroup;
    isReconciliation?: boolean;
    input: SetIntegrationInstanceGroupProviderInput[];
  }) {
    let providers = await this.upsertIntegrationInstanceGroupProviders(
      { ...d, _allowMagicMcpBacking: true },
      async (_db, groupProviders) => groupProviders
    );

    await withTransaction(async db => {
      await db.integrationInstanceGroupProvider.updateMany({
        where: {
          integrationInstanceGroupOid: d.integrationInstanceGroup.oid,
          integrationInstanceProviderOid: {
            notIn: providers.map(provider => provider.integrationInstanceProviderOid)
          },
          status: 'active'
        },
        data: {
          status: 'archived',
          archivedAt: new Date()
        }
      });

      await db.integrationInstanceGroup.update({
        where: { oid: d.integrationInstanceGroup.oid },
        data: { status: d.input.length ? 'active' : 'draft' }
      });
    });

    return providers;
  }

  async archiveIntegrationInstanceGroupProvider(
    d: MetorialFacing<ArchiveIntegrationInstanceGroupProviderParams>
  ) {
    let { instance, organizationActor, ...rest } = d;
    let scope = await resolveMetorialFacing(d);

    let eventBase = toProviderEventBase(d);
    await Fabric.fire(
      'provider.integration_instance_group_provider.deleted:before',
      eventBase
    );

    let integrationInstanceGroupProvider =
      await this.archiveIntegrationInstanceGroupProviderInternal({
        ...rest,
        tenant: scope.tenant,
        environment: scope.environment
      });

    await Fabric.fire('provider.integration_instance_group_provider.deleted:after', {
      ...eventBase,
      integrationInstanceGroupProvider
    });

    return integrationInstanceGroupProvider;
  }

  async archiveIntegrationInstanceGroupProviderInternal(
    d: {
      tenant: Tenant;
      environment: Environment;
    } & ArchiveIntegrationInstanceGroupProviderParams
  ) {
    let solution = await getMetorialSolution();

    checkTenant(d, d.integrationInstanceGroupProvider);
    checkDeletedEdit(d.integrationInstanceGroupProvider, 'archive');
    let integrationInstanceGroup = await db.integrationInstanceGroup.findUnique({
      where: { oid: d.integrationInstanceGroupProvider.integrationInstanceGroupOid },
      select: { isMagicMcpBacking: true }
    });
    if (integrationInstanceGroup?.isMagicMcpBacking) {
      throw new ServiceError(
        badRequestError({
          message:
            'Magic MCP backed integration instance group providers cannot be deleted directly.',
          code: 'magic_mcp_backing_integration_group_provider_delete_blocked'
        })
      );
    }

    return await withTransaction(async db => {
      let provider = await db.integrationInstanceGroupProvider.update({
        where: {
          oid: d.integrationInstanceGroupProvider.oid,
          tenantOid: d.tenant.oid,
          solutionOid: solution.oid,
          environmentOid: d.environment.oid
        },
        data: {
          status: 'archived',
          archivedAt: new Date()
        },
        include: integrationInstanceGroupProviderInclude
      });

      await addAfterTransactionHook(async () =>
        enqueueIntegrationInstanceGroupProviderSet({
          integrationInstanceGroupId: provider.integrationInstanceGroup.id,
          integrationInstanceGroupProviderId: provider.id
        })
      );

      return provider;
    });
  }
}

export let integrationInstanceGroupProviderService = Service.create(
  'integrationInstanceGroupProvider',
  () => new integrationInstanceGroupProviderServiceImpl()
).build();
