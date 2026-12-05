import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import type { Prisma as SubspacePrisma } from '@metorial-subspace/db';
import type { integrationInstanceProviderPresentableInclude } from '@metorial-subspace/module-integration';
import { integrationInstanceProviderType } from '../../../types';
import { toolFilterPresenter } from '../../_shared/toolFilter';
import {
  presentProviderAuthConfigProfile,
  providerAuthConfigProfileSchema
} from '../auth/authConfigProfile';
import { v1ProviderAuthConfigPreviewPresenter } from '../auth/authConfigPreview';
import { v1ProviderConfigPreviewPresenter } from '../config/configPreview';
import { v1ProviderPreview } from '../provider';
import {
  dashboardIntegrationProviderSnapshot,
  v1IntegrationProviderSnapshot
} from './integrationProvider';

let presentToolFilter = (
  toolFilter: PrismaJson.ToolFilter | null | undefined,
  isOverrideToolFilter?: boolean
) =>
  toolFilter
    ? toolFilterPresenter({
        ...toolFilter,
        ignoreParentFilters: isOverrideToolFilter || undefined
      })
    : null;

type RawIntegrationInstanceProvider = SubspacePrisma.IntegrationInstanceProviderGetPayload<{
  include: typeof integrationInstanceProviderPresentableInclude;
}>;

let requireCurrentVersion = (provider: RawIntegrationInstanceProvider) => {
  if (!provider.currentVersion) {
    throw new Error(
      `Integration instance provider "${provider.id}" has no current version to present.`
    );
  }

  return provider.currentVersion;
};

export let v1IntegrationInstanceProviderPresenter = Presenter.create(
  integrationInstanceProviderType
)
  .presenter(async ({ integrationInstanceProvider }, opts) => {
    let version = requireCurrentVersion(integrationInstanceProvider);
    let config =
      version.config ?? integrationInstanceProvider.integrationProvider.currentVersion?.config;

    return {
      object: 'integration.instance.provider' as const,
      id: integrationInstanceProvider.id,
      status: integrationInstanceProvider.status,
      name: integrationInstanceProvider.name,
      description: integrationInstanceProvider.description,
      metadata: integrationInstanceProvider.metadata,
      integration_id: integrationInstanceProvider.integration.id,
      integration_instance_id: integrationInstanceProvider.integrationInstance.id,
      tool_filter: presentToolFilter(version.toolFilter, version.isOverrideToolFilter),
      is_override_tool_filter: version.isOverrideToolFilter,
      provider: v1ProviderPreview(integrationInstanceProvider.integrationProvider.provider),
      integration_provider: await v1IntegrationProviderSnapshot(
        integrationInstanceProvider.integrationProvider,
        version.integrationProviderVersion,
        opts
      ),
      config: config
        ? await v1ProviderConfigPreviewPresenter
            .present(
              {
                config: {
                  ...config,
                  provider: integrationInstanceProvider.integrationProvider.provider
                }
              },
              opts
            )
            .run()
        : null,
      auth_config: version.authConfig
        ? await v1ProviderAuthConfigPreviewPresenter
            .present(
              {
                authConfig: {
                  ...version.authConfig,
                  providerId: integrationInstanceProvider.integrationProvider.provider.id
                }
              },
              opts
            )
            .run()
        : null,
      profile: version.authConfig
        ? presentProviderAuthConfigProfile(version.authConfig)
        : null,
      callback_instance_id: integrationInstanceProvider.callbackInstances.at(0)?.id ?? null,
      created_at: integrationInstanceProvider.createdAt,
      updated_at: integrationInstanceProvider.updatedAt,
      archived_at: integrationInstanceProvider.archivedAt
    };
  })
  .schema(
    v.object({
      object: v.literal('integration.instance.provider', {
        description: 'String representing the object’s type.'
      }),
      id: v.string({
        description: 'Unique ID.',
        examples: ['iip_4dEfGhJkLmNpQrSt']
      }),
      status: v.enumOf(['active', 'archived', 'deleted'], {
        description: '`archived` once the entry is archived.'
      }),
      name: v.string({
        description: 'Display name.'
      }),
      description: v.nullable(
        v.string({
          description: 'Free-text description.'
        })
      ),
      metadata: v.nullable(
        v.record(v.any(), {
          description: 'Custom data you attach to identify or organize this record.'
        })
      ),
      integration_id: v.string({
        description: 'Integration the instance belongs to.',
        examples: ['int_2bCdEfGhJkLmNpQr']
      }),
      integration_instance_id: v.string({
        description: 'Integration instance this entry belongs to.',
        examples: ['ini_4dEfGhJkLmNpQrSt']
      }),
      tool_filter: v.nullable(toolFilterPresenter.schema),
      is_override_tool_filter: v.boolean({
        description: 'Replaces the integration tool filters instead of combining with them.'
      }),
      provider: v1ProviderPreview.schema,
      integration_provider: v1IntegrationProviderSnapshot.schema,
      config: v.nullable(v1ProviderConfigPreviewPresenter.schema),
      auth_config: v.nullable(v1ProviderAuthConfigPreviewPresenter.schema),
      profile: v.nullable(providerAuthConfigProfileSchema, {
        description:
          'External account the current auth config belongs to. `null` when the entry has no auth config.'
      }),
      callback_instance_id: v.nullable(
        v.string({
          name: 'callback_instance_id',
          description:
            'The active callback instance registered for this integration instance provider, if its integration provider has callbacks enabled.',
          examples: ['cbi_5gHjKlMnPqRsTuVw']
        })
      ),
      created_at: v.date({
        description: 'Creation time.'
      }),
      updated_at: v.date({
        description: 'Last update time.'
      }),
      archived_at: v.nullable(
        v.date({
          description: 'When this was archived. `null` while active.'
        })
      )
    })
  )
  .build();

export let dashboardIntegrationInstanceProviderPresenter = Presenter.create(
  integrationInstanceProviderType
)
  .presenter(async ({ integrationInstanceProvider }, opts) => {
    let version = requireCurrentVersion(integrationInstanceProvider);
    let inner = await v1IntegrationInstanceProviderPresenter
      .present({ integrationInstanceProvider }, opts)
      .run();

    return {
      ...inner,
      integration_provider: await dashboardIntegrationProviderSnapshot(
        integrationInstanceProvider.integrationProvider,
        version.integrationProviderVersion,
        opts
      )
    };
  })
  .schema(
    v.object({
      ...v1IntegrationInstanceProviderPresenter.schema.properties,
      integration_provider: v1IntegrationProviderSnapshot.schema
    }) as any
  )
  .build();
