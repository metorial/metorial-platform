import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { presentOwnerActor, presentResourceSource, resourceAccessSchema } from '../../_shared';
import { providerAuthConfigType } from '../../../types';
import { toolFilterPresenter } from '../../_shared/toolFilter';
import {
  presentProviderAuthConfigProfile,
  providerAuthConfigProfileSchema
} from './authConfigProfile';
import { v1ProviderAuthCredentialsPresenter } from './authCredentials';
import { v1ProviderAuthMethodPresenter } from './authMethod';
import { v1ProviderDeploymentPreviewPresenter } from '../config/deploymentPreview';
import { presentRawProviderAuthMethod, presentRawProviderDeploymentPreview } from './_raw';

export let v1ProviderAuthConfigPresenter = Presenter.create(providerAuthConfigType)
  .presenter(async ({ authConfig }, opts) => ({
    object: 'provider.auth_config' as const,

    id: authConfig.id,
    type: authConfig.type,
    source: authConfig.source,
    status: authConfig.status,

    is_default: authConfig.isDefault,

    provider_id: authConfig.provider.id,

    name: authConfig.name,
    description: authConfig.description,
    metadata: authConfig.metadata,
    tool_filter: toolFilterPresenter(authConfig.toolFilter),

    profile: presentProviderAuthConfigProfile(authConfig),

    deployment: authConfig.deployment
      ? await v1ProviderDeploymentPreviewPresenter
          .present(
            {
              deployment: presentRawProviderDeploymentPreview(
                authConfig.deployment,
                authConfig.provider
              )
            },
            opts
          )
          .run()
      : null,

    credentials: authConfig.authCredentials
      ? await v1ProviderAuthCredentialsPresenter
          .present(
            {
              authCredentials: {
                ...authConfig.authCredentials,
                provider: authConfig.provider
              }
            },
            opts
          )
          .run()
      : null,

    auth_method: await v1ProviderAuthMethodPresenter
      .present(
        {
          authMethod: presentRawProviderAuthMethod(authConfig.authMethod, authConfig.provider)
        },
        opts
      )
      .run(),

    access: {
      source: presentResourceSource(authConfig.source),
      type: authConfig.isOwnerLocked ? ('owner_locked' as const) : ('public' as const),
      visibility: authConfig.isOwnerOnlyVisible ? ('owner' as const) : ('anyone' as const),
      owner: presentOwnerActor(authConfig.ownerActor)
    },

    created_at: authConfig.createdAt,
    updated_at: authConfig.updatedAt
  }))
  .schema(
    v.object({
      object: v.literal('provider.auth_config', {
        description: 'String representing the object’s type.'
      }),
      id: v.string({
        name: 'id',
        description: 'Unique ID.',
        examples: ['pac_8pQrStUvWxYzAbCd']
      }),
      type: v.enumOf(['manual', 'oauth_automated', 'oauth_manual'], {
        name: 'type',
        description:
          'How the auth config was created. `oauth_automated` configs are created automatically and cannot be updated.'
      }),
      source: v.enumOf(['manual', 'setup_session', 'system', 'explorer'], {
        name: 'source',
        description: 'Where the auth config was created.'
      }),
      status: v.enumOf(['active', 'archived', 'deleted'], {
        name: 'status',
        description:
          'Archived once the auth config is archived. Archived auth configs stay listable.'
      }),
      is_default: v.boolean({
        name: 'is_default',
        description: "Used when a request doesn't name an auth config."
      }),
      provider_id: v.string({
        name: 'provider_id',
        description: 'Provider this auth config belongs to.',
        examples: ['pro_5gHjKlMnPqRsTuVw']
      }),
      name: v.nullable(
        v.string({
          name: 'name',
          description: 'Display name.',
          examples: ['GitHub OAuth Token']
        })
      ),
      description: v.nullable(
        v.string({
          name: 'description',
          description: 'Free-text description.',
          examples: ['OAuth token for GitHub API access']
        })
      ),
      metadata: v.nullable(
        v.record(v.any(), {
          name: 'metadata',
          description: 'Custom data you attach to identify or organize this record.',
          examples: [{ connected_by: 'alex@company.com', purpose: 'ci-pipeline' }]
        })
      ),
      tool_filter: toolFilterPresenter.schema,
      profile: providerAuthConfigProfileSchema,
      deployment: v.nullable(v1ProviderDeploymentPreviewPresenter.schema),
      credentials: v.nullable(v1ProviderAuthCredentialsPresenter.schema),
      auth_method: v1ProviderAuthMethodPresenter.schema,
      access: resourceAccessSchema,
      created_at: v.date({
        name: 'created_at',
        description: 'Creation time.',
        examples: [new Date('2025-09-15T10:30:00Z')]
      }),
      updated_at: v.date({
        name: 'updated_at',
        description: 'Last update time.',
        examples: [new Date('2026-01-10T14:45:00Z')]
      })
    })
  )
  .build();

export let dashboardProviderAuthConfigPresenter = Presenter.create(providerAuthConfigType)
  .presenter(async ({ authConfig }, opts) => {
    let inner = await v1ProviderAuthConfigPresenter.present({ authConfig }, opts).run({});

    return {
      ...inner,

      public_mcp_server_id: authConfig.ownerPublicMcpServer?.id ?? null
    };
  })
  .schema(
    v.intersection([
      v1ProviderAuthConfigPresenter.schema,
      v.object({
        public_mcp_server_id: v.nullable(
          v.string({
            name: 'public_mcp_server_id',
            description:
              "ID of the public MCP server this resource belongs to. Such resources hold an end user's credentials and are read-only.",
            examples: ['pmsv_1aBcDeFgHjKlMnPq']
          })
        )
      })
    ])
  )
  .build();
