import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayExportsCreateOutput = {
  object: 'ai_gateway.export';
  id: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  kind: 'logs' | 'usage';
  format: 'csv' | 'jsonl';
  from: Date;
  to: Date;
  filter: {
    tokenId: string[];
    consumerId: string[];
    model: string[];
    virtualModelId: string[];
    ruleId: string[];
    provider: string[];
    providerConnectionId: string[];
    status: ('succeeded' | 'failed' | 'cancelled' | 'rejected')[];
    source: ('api' | 'playground')[];
  };
  groupBy:
    | 'model'
    | 'provider'
    | 'provider_connection'
    | 'token'
    | 'consumer'
    | 'virtual_model'
    | 'rule'
    | 'status'
    | 'error_code'
    | 'source'
    | null;
  interval: '5m' | '15m' | '1h' | '6h' | '1d' | null;
  includeContent: boolean;
  rows: number;
  bytes: number;
  truncated: boolean;
  error: string | null;
  file: {
    object: 'file';
    id: string;
    status: 'active' | 'deleted';
    fileName: string;
    fileSize: number;
    fileType: string;
    title: string;
    purpose: string;
    createdBy: {
      type: 'organization_actor' | 'consumer' | 'resource_actor';
      name: string;
      imageUrl: string | null;
      email: string | null;
      organizationActor: {
        object: 'organization.actor';
        id: string;
        type: 'member' | 'machine_access';
        organizationId: string;
        name: string;
        email: string | null;
        imageUrl: string;
        member: {
          object: 'organization.member#preview';
          id: string;
          status: 'active' | 'deleted';
          role: 'member' | 'admin';
        } | null;
        teams: {
          id: string;
          name: string;
          slug: string;
          assignmentId: string;
          createdAt: Date;
          updatedAt: Date;
        }[];
        createdAt: Date;
        updatedAt: Date;
      } | null;
      consumer: {
        object: 'consumer';
        id: string;
        name: string;
        email: string;
        imageUrl: string;
        userId: string | null;
        createdAt: Date;
        updatedAt: Date;
      } | null;
      consumerProfile:
        | ({
            object: 'consumer.profile';
            id: string;
            name: string;
            email: string;
            imageUrl: string;
            consumerId: string;
            userId: string | null;
            status: 'active' | 'invited';
            createdAt: Date;
            updatedAt: Date;
          } & {
            groups:
              | {
                  object: 'consumer.profile.group_assignment';
                  group: {
                    object: 'consumer.group';
                    id: string;
                    status: 'active' | 'archived' | 'deleted';
                    name: string;
                    description: string | null;
                    isDefault: boolean;
                    createdAt: Date;
                    updatedAt: Date;
                  };
                  assignedVia: 'default' | 'manual' | 'sso' | 'user';
                  ssoGroupIds: string[];
                }[]
              | null;
          })
        | null;
    } | null;
    createdAt: Date;
    updatedAt: Date;
  } | null;
  createdBy: { type: string; id: string };
  createdAt: Date;
  completedAt: Date | null;
  expiresAt: Date;
};

export let mapManagementInstanceAiGatewayExportsCreateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayExportsCreateOutput>(
    [
      ['from', 0, 4],
      ['to', 0, 4],
      [
        'filter',
        0,
        [
          1,
          [
            'token_id',
            'consumer_id',
            'virtual_model_id',
            'rule_id',
            'provider_connection_id'
          ]
        ]
      ],
      'group_by',
      'include_content',
      [
        'file',
        0,
        [
          1,
          [
            'file_name',
            'file_size',
            'file_type',
            [
              'created_by',
              1,
              [
                1,
                [
                  'image_url',
                  [
                    'organization_actor',
                    1,
                    [
                      1,
                      [
                        'organization_id',
                        'image_url',
                        [
                          'teams',
                          0,
                          [
                            2,
                            [1, ['assignment_id', 'created_at', 'updated_at']]
                          ]
                        ],
                        'created_at',
                        'updated_at'
                      ]
                    ]
                  ],
                  [
                    'consumer',
                    0,
                    [1, ['image_url', 'user_id', 'created_at', 'updated_at']]
                  ],
                  [
                    'consumer_profile',
                    1,
                    [
                      3,
                      [
                        [
                          0,
                          [
                            1,
                            [
                              'image_url',
                              'consumer_id',
                              'user_id',
                              'created_at',
                              'updated_at',
                              [
                                'groups',
                                0,
                                [
                                  2,
                                  [
                                    1,
                                    [
                                      [
                                        'group',
                                        0,
                                        [
                                          1,
                                          [
                                            'is_default',
                                            'created_at',
                                            'updated_at'
                                          ]
                                        ]
                                      ],
                                      'assigned_via',
                                      'sso_group_ids'
                                    ]
                                  ]
                                ]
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
            'created_at',
            'updated_at'
          ]
        ]
      ],
      'created_by',
      'created_at',
      'completed_at',
      'expires_at'
    ],
    1
  );

export type ManagementInstanceAiGatewayExportsCreateBody = {
  kind: 'logs' | 'usage';
  format: 'csv' | 'jsonl';
  from?: Date | undefined;
  to?: Date | undefined;
  tokenId?: string | string[] | undefined;
  consumerId?: string | string[] | undefined;
  model?: string | string[] | undefined;
  virtualModelId?: string | string[] | undefined;
  ruleId?: string | string[] | undefined;
  provider?: string | string[] | undefined;
  providerConnectionId?: string | string[] | undefined;
  status?:
    | 'succeeded'
    | 'failed'
    | 'cancelled'
    | 'rejected'
    | ('succeeded' | 'failed' | 'cancelled' | 'rejected')[]
    | undefined;
  source?: 'api' | 'playground' | ('api' | 'playground')[] | undefined;
  cacheHit?: boolean | undefined;
  guardrailCheck?: string | undefined;
  guardrailAction?: 'block' | 'redact' | 'flag' | undefined;
  groupBy?:
    | 'model'
    | 'provider'
    | 'provider_connection'
    | 'token'
    | 'consumer'
    | 'virtual_model'
    | 'rule'
    | 'status'
    | 'error_code'
    | 'source'
    | undefined;
  interval?: '5m' | '15m' | '1h' | '6h' | '1d' | undefined;
  includeContent?: boolean | undefined;
};

export let mapManagementInstanceAiGatewayExportsCreateBody =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayExportsCreateBody>([
    ['from', 0, 4],
    ['to', 0, 4],
    'token_id',
    'consumer_id',
    'virtual_model_id',
    'rule_id',
    'provider_connection_id',
    'cache_hit',
    'guardrail_check',
    'guardrail_action',
    'group_by',
    'include_content'
  ]);
