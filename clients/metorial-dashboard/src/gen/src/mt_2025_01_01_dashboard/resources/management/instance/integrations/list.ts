import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceIntegrationsListOutput = {
  object: 'list';
  items: {
    object: 'integration';
    id: string;
    status: 'active' | 'archived' | 'deleted';
    slug: string;
    name: string;
    description: string | null;
    metadata: Record<string, any> | null;
    configuration: {
      canAttachCustomToolFilters: boolean;
      canAttachCustomProviderConfig: boolean;
      canOverrideToolFilters: boolean;
      enableCallbackTools: boolean;
      useIntegrationNameInToolNames: boolean | null;
    };
    implementation:
      | { type: 'provider_template'; providerTemplateId: string }
      | { type: 'magic_mcp_server'; magicMcpServerId: string }
      | null;
    providers: {
      object: 'integration.provider';
      id: string;
      status: 'active' | 'archived' | 'deleted';
      integrationId: string;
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
      providerId: string;
      deploymentId: string;
      authMethodId: string | null;
      authCredentialsId: string | null;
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
      callbacks: {
        object: 'integration.provider.callbacks';
        status: 'enabled' | 'disabled';
        callbackId: string | null;
        callback: {
          object: 'callback';
          id: string;
          status: 'active' | 'archived' | 'deleted';
          name: string;
          description: string | null;
          metadata: Record<string, any> | null;
          integrationId: string;
          integrationProviderId: string;
          provider: {
            object: 'provider#preview';
            id: string;
            name: string;
            description: string | null;
            slug: string;
            createdAt: Date;
            updatedAt: Date;
          };
          triggerGroupSelections: Record<string, Record<string, any>> | null;
          triggerGroups: {
            object: 'callback.trigger_group';
            key: string;
            name: string;
            description: string | null;
            selectionSchema: Record<string, any>;
            status: 'active' | 'selection_required';
          }[];
          createdAt: Date;
          updatedAt: Date;
          authCredentialsId: string | null;
          authCredentialsIsManaged: boolean;
          sync: {
            object: 'callback.sync';
            status: 'pending' | 'synced' | 'failed';
            error: {
              object: 'callback.sync.error';
              code: string;
              message: string | null;
            } | null;
            syncedAt: Date | null;
          };
        } | null;
      };
      createdAt: Date;
      updatedAt: Date;
      archivedAt: Date | null;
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
        inputSchema: {
          type: 'json_schema';
          schema: Record<string, any>;
        } | null;
        outputSchema: {
          type: 'json_schema';
          schema: Record<string, any>;
        } | null;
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
    }[];
    createdAt: Date;
    updatedAt: Date;
    archivedAt: Date | null;
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapManagementInstanceIntegrationsListOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceIntegrationsListOutput>(
    [
      7,
      [
        1,
        [
          [
            'configuration',
            0,
            [
              1,
              [
                'can_attach_custom_tool_filters',
                'can_attach_custom_provider_config',
                'can_override_tool_filters',
                'enable_callback_tools',
                'use_integration_name_in_tool_names'
              ]
            ]
          ],
          [
            'implementation',
            0,
            [3, [[0, [1, ['provider_template_id', 'magic_mcp_server_id']]]]]
          ],
          [
            'providers',
            0,
            [
              2,
              [
                1,
                [
                  'integration_id',
                  [
                    'tool_filter',
                    1,
                    [3, [[0, [1, ['ignore_parent_filters']]]]]
                  ],
                  'provider_id',
                  'deployment_id',
                  'auth_method_id',
                  'auth_credentials_id',
                  [
                    'config',
                    0,
                    [
                      1,
                      ['is_default', 'provider_id', 'created_at', 'updated_at']
                    ]
                  ],
                  [
                    'callbacks',
                    0,
                    [
                      1,
                      [
                        'callback_id',
                        [
                          'callback',
                          0,
                          [
                            1,
                            [
                              'integration_id',
                              'integration_provider_id',
                              ['provider', 0, 8],
                              'trigger_group_selections',
                              [
                                'trigger_groups',
                                1,
                                [2, [1, ['selection_schema']]]
                              ],
                              'created_at',
                              'updated_at',
                              'auth_credentials_id',
                              'auth_credentials_is_managed',
                              ['sync', 0, [1, ['synced_at']]]
                            ]
                          ]
                        ]
                      ]
                    ]
                  ],
                  'created_at',
                  'updated_at',
                  'archived_at',
                  ['provider', 0, 8],
                  [
                    'deployment',
                    0,
                    [
                      1,
                      ['is_default', 'provider_id', 'created_at', 'updated_at']
                    ]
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
                  ]
                ]
              ]
            ]
          ],
          'created_at',
          'updated_at',
          'archived_at'
        ]
      ]
    ],
    1
  );

export type ManagementInstanceIntegrationsListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {
  search?: string | undefined;
  status?:
    | 'active'
    | 'archived'
    | 'deleted'
    | ('active' | 'archived' | 'deleted')[]
    | undefined;
  id?: string | string[] | undefined;
  providerId?: string | string[] | undefined;
  integrationProviderId?: string | string[] | undefined;
  createdAt?: { gt?: Date | undefined; lt?: Date | undefined } | undefined;
  updatedAt?: { gt?: Date | undefined; lt?: Date | undefined } | undefined;
};

export let mapManagementInstanceIntegrationsListQuery =
  /* @__PURE__ */ createMapper<ManagementInstanceIntegrationsListQuery>([
    3,
    [
      [
        0,
        [
          1,
          [
            'provider_id',
            'integration_provider_id',
            ['created_at', 1, 5],
            ['updated_at', 1, 5]
          ]
        ]
      ]
    ]
  ]);
