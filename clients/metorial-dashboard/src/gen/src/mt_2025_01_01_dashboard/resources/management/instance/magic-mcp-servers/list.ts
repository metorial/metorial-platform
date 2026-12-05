import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceMagicMcpServersListOutput = {
  object: 'list';
  items: ({
    object: 'magic_mcp.server';
    id: string;
    status: 'active' | 'archived' | 'deleted';
    source: 'manual' | 'consumer_provider_template' | 'explorer';
    providerManagementMode:
      | 'manual'
      | 'inherited_from_provider_template'
      | 'inherited_from_integration';
    endpoints: { id: string; alias: string; url: string }[];
    providerTemplateId: string | null;
    providers: {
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
    }[];
    name: string | null;
    description: string | null;
    metadata: Record<string, any>;
    access: {
      source: 'explorer' | null;
      type: 'public' | 'owner_locked';
      visibility: 'anyone' | 'owner';
      owner: {
        type: 'person' | 'agent' | 'consumer' | 'organization_member';
        name: string | null;
        imageUrl: string | null;
        email: string | null;
        organizationMember?: { id: string } | undefined;
        consumer?:
          | { id: string; profileId: string; portalId: string | null }
          | undefined;
      } | null;
    };
    createdAt: Date;
    updatedAt: Date;
  } & {
    integrationId: string | null;
    integrationInstanceId: string | null;
    backingStatus: 'healthy' | 'needs_reconnect';
    consumerOwners: {
      consumerIntegrationId: string | null;
      consumerId: string;
      consumerProfileId: string;
      consumerName: string;
      consumerEmail: string;
      consumerProfileName: string;
      consumerProfileEmail: string;
    }[];
    providers: ({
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
    } & { canUpdate: boolean; canDelete: boolean })[];
  })[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapManagementInstanceMagicMcpServersListOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceMagicMcpServersListOutput>(
    [
      7,
      [
        3,
        [
          [
            0,
            [
              1,
              [
                'provider_management_mode',
                'provider_template_id',
                [
                  'providers',
                  0,
                  [
                    2,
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
                              [
                                'tool_filter',
                                1,
                                [3, [[0, [1, ['ignore_parent_filters']]]]]
                              ],
                              ['provider', 0, 8],
                              [
                                'deployment',
                                0,
                                [
                                  1,
                                  [
                                    'is_default',
                                    'provider_id',
                                    'created_at',
                                    'updated_at'
                                  ]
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
                              ],
                              [
                                'config',
                                0,
                                [
                                  1,
                                  [
                                    'is_default',
                                    'provider_id',
                                    'created_at',
                                    'updated_at'
                                  ]
                                ]
                              ],
                              [
                                'auth_config',
                                1,
                                [
                                  1,
                                  [
                                    'is_default',
                                    'provider_id',
                                    'created_at',
                                    'updated_at'
                                  ]
                                ]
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
                    ]
                  ]
                ],
                [
                  'access',
                  0,
                  [
                    1,
                    [
                      [
                        'owner',
                        0,
                        [
                          1,
                          [
                            'image_url',
                            'organization_member',
                            ['consumer', 0, [1, ['profile_id', 'portal_id']]]
                          ]
                        ]
                      ]
                    ]
                  ]
                ],
                'created_at',
                'updated_at',
                'integration_id',
                'integration_instance_id',
                'backing_status',
                [
                  'consumer_owners',
                  1,
                  [
                    2,
                    [
                      1,
                      [
                        'consumer_integration_id',
                        'consumer_id',
                        'consumer_profile_id',
                        'consumer_name',
                        'consumer_email',
                        'consumer_profile_name',
                        'consumer_profile_email'
                      ]
                    ]
                  ]
                ]
              ]
            ]
          ]
        ]
      ]
    ],
    1
  );

export type ManagementInstanceMagicMcpServersListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {
  ownership?: 'shared' | 'usable' | 'all' | undefined;
  status?:
    | 'active'
    | 'archived'
    | 'deleted'
    | ('active' | 'archived' | 'deleted')[]
    | undefined;
  magicMcpGroupId?: string | string[] | undefined;
  providerTemplateId?: string | string[] | undefined;
  integrationInstanceId?: string | string[] | undefined;
  owner?:
    'organization' | 'consumer' | ('organization' | 'consumer')[] | undefined;
  providerId?: string | string[] | undefined;
  consumerId?: string | string[] | undefined;
  consumerProfileId?: string | string[] | undefined;
  search?: string | undefined;
  id?: string | string[] | undefined;
  preconfiguredOnly?: boolean | undefined;
};

export let mapManagementInstanceMagicMcpServersListQuery =
  /* @__PURE__ */ createMapper<ManagementInstanceMagicMcpServersListQuery>([
    3,
    [
      [
        0,
        [
          1,
          [
            'magic_mcp_group_id',
            'provider_template_id',
            'integration_instance_id',
            'provider_id',
            'consumer_id',
            'consumer_profile_id',
            'preconfigured_only'
          ]
        ]
      ]
    ]
  ]);
