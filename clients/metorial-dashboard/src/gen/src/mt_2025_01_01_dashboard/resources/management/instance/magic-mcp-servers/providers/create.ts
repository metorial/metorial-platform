import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceMagicMcpServersProvidersCreateOutput = {
  object: 'magic_mcp.server.provider';
  id: string;
  status: 'pending' | 'active' | 'archived' | 'deleted';
  magicMcpServerId: string;
  providerManagementMode:
    | 'manual'
    | 'inherited_from_provider_template'
    | 'inherited_from_integration';
  name: string;
  description: string | null;
  metadata: Record<string, any> | null;
  toolFilter:
    | { type: 'allow_all'; ignoreParentFilters: boolean }
    | {
        type: 'filter';
        filters: (
          | { type: 'tool_keys'; keys: string[] }
          | { type: 'tool_categories'; keys: string[] }
          | { type: 'tool_regex'; pattern: string }
          | { type: 'resource_regex'; pattern: string }
          | { type: 'resource_uris'; uris: string[] }
          | { type: 'prompt_keys'; keys: string[] }
          | { type: 'prompt_regex'; pattern: string }
        )[];
        ignoreParentFilters: boolean;
      }
    | null;
  provider: {
    object: 'provider#preview';
    id: string;
    name: string;
    description: string | null;
    slug: string;
    createdAt: Date;
    updatedAt: Date;
  };
  deployment: {
    object: 'provider.deployment#preview';
    id: string;
    isDefault: boolean;
    name: string | null;
    description: string | null;
    metadata: Record<string, any> | null;
    providerId: string;
    createdAt: Date;
    updatedAt: Date;
  };
  authMethod: {
    object: 'provider.capabilities.auth_method';
    id: string;
    type: 'oauth' | 'token' | 'custom';
    key: string;
    name: string;
    description: string | null;
    capabilities: Record<string, any>;
    inputSchema: { type: 'json_schema'; schema: Record<string, any> } | null;
    outputSchema: { type: 'json_schema'; schema: Record<string, any> } | null;
    scopes:
      | {
          object: 'provider.capabilities.auth_method.scope';
          id: string;
          scope: string;
          name: string;
          description: string | null;
        }[]
      | null;
    adapters: string[] | null;
    providerId: string;
    providerSpecificationId: string;
    createdAt: Date;
    updatedAt: Date;
  } | null;
  authCredentials: {
    object: 'provider.auth_credentials';
    id: string;
    type: 'oauth';
    status: 'active' | 'archived' | 'deleted';
    isDefault: boolean;
    isManaged: boolean;
    managedBy: 'metorial' | 'installation' | null;
    name: string | null;
    description: string | null;
    metadata: Record<string, any> | null;
    scopes: string[] | null;
    providerId: string;
    createdAt: Date;
    updatedAt: Date;
  } | null;
  config: {
    object: 'provider.config#preview';
    id: string;
    isDefault: boolean;
    name: string | null;
    description: string | null;
    metadata: Record<string, any> | null;
    providerId: string;
    createdAt: Date;
    updatedAt: Date;
  } | null;
  authConfig: {
    object: 'provider.auth_config#preview';
    id: string;
    isDefault: boolean;
    name: string | null;
    description: string | null;
    metadata: Record<string, any> | null;
    providerId: string;
    createdAt: Date;
    updatedAt: Date;
  } | null;
  createdAt: Date;
  updatedAt: Date;
  archivedAt: Date | null;
} & { canUpdate: boolean; canDelete: boolean };

export let mapManagementInstanceMagicMcpServersProvidersCreateOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceMagicMcpServersProvidersCreateOutput>(
    [
      3,
      [
        [
          0,
          [
            1,
            [
              'magic_mcp_server_id',
              'provider_management_mode',
              ['tool_filter', 1, [3, [[0, [1, ['ignore_parent_filters']]]]]],
              ['provider', 0, 8],
              [
                'deployment',
                0,
                [1, ['is_default', 'provider_id', 'created_at', 'updated_at']]
              ],
              [
                'auth_method',
                1,
                [
                  1,
                  [
                    'input_schema',
                    'output_schema',
                    'provider_id',
                    'provider_specification_id',
                    'created_at',
                    'updated_at'
                  ]
                ]
              ],
              [
                'auth_credentials',
                1,
                [
                  1,
                  [
                    'is_default',
                    'is_managed',
                    'managed_by',
                    'provider_id',
                    'created_at',
                    'updated_at'
                  ]
                ]
              ],
              [
                'config',
                0,
                [1, ['is_default', 'provider_id', 'created_at', 'updated_at']]
              ],
              [
                'auth_config',
                1,
                [1, ['is_default', 'provider_id', 'created_at', 'updated_at']]
              ],
              'created_at',
              'updated_at',
              'archived_at',
              'can_update',
              'can_delete'
            ]
          ]
        ]
      ]
    ],
    1
  );

export type ManagementInstanceMagicMcpServersProvidersCreateBody = {
  providerId: string;
  providerDeploymentId?: string | undefined;
  providerConfigId?: string | null | undefined;
  providerAuthConfigId?: string | null | undefined;
  toolFilters?:
    | (
        | { type: 'tool_keys'; keys: string[] }
        | { type: 'tool_categories'; keys: string[] }
        | { type: 'tool_regex'; pattern: string }
        | { type: 'resource_regex'; pattern: string }
        | { type: 'resource_uris'; uris: string[] }
        | { type: 'prompt_keys'; keys: string[] }
        | { type: 'prompt_regex'; pattern: string }
      )
    | (
        | { type: 'tool_keys'; keys: string[] }
        | { type: 'tool_categories'; keys: string[] }
        | { type: 'tool_regex'; pattern: string }
        | { type: 'resource_regex'; pattern: string }
        | { type: 'resource_uris'; uris: string[] }
        | { type: 'prompt_keys'; keys: string[] }
        | { type: 'prompt_regex'; pattern: string }
      )[]
    | null
    | undefined;
};

export let mapManagementInstanceMagicMcpServersProvidersCreateBody =
  /* @__PURE__ */ mapObject<ManagementInstanceMagicMcpServersProvidersCreateBody>(
    [
      'provider_id',
      'provider_deployment_id',
      'provider_config_id',
      'provider_auth_config_id',
      'tool_filters'
    ]
  );
