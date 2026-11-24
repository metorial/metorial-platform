import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceConversationsMessagesListOutput = {
  object: 'list';
  items: {
    object: 'assistant.message';
    id: string;
    conversationItemId: string;
    type: 'root' | 'user' | 'assistant';
    status:
      'pending' | 'waiting_for_user' | 'completed' | 'failed' | 'cancelled';
    assistantId: string | null;
    parentMessageId: string | null;
    model: {
      object: 'assistant.model';
      id: string;
      slug: string;
      name: string;
      contextWindow: number;
      provider: {
        object: 'assistant.model_provider';
        id: string;
        slug: string;
        name: string;
        imageUrl: string;
      };
    } | null;
    request: {
      object: 'assistant.request';
      id: string;
      status:
        'pending' | 'waiting_for_user' | 'completed' | 'cancelled' | 'failed';
      actor: {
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
      context: {
        mode: string;
        requestedMode: string;
        canWrite: boolean;
      } | null;
      createdAt: Date;
      updatedAt: Date;
    };
    latestRequest: {
      object: 'assistant.request';
      id: string;
      status:
        'pending' | 'waiting_for_user' | 'completed' | 'cancelled' | 'failed';
      createdAt: Date;
      updatedAt: Date;
    };
    run: {
      object: 'assistant.run';
      id: string;
      status:
        | 'pending'
        | 'running'
        | 'waiting_for_user'
        | 'completed'
        | 'cancelled'
        | 'failed';
      startedAt: Date | null;
      completedAt: Date | null;
      failedAt: Date | null;
      cancelledAt: Date | null;
      durationMs: number | null;
      activeDurationMs: number | null;
      error: { message: string } | null;
    } | null;
    myFeedback: {
      object: 'assistant.message.feedback';
      id: string;
      rating: 'positive' | 'negative';
      reasons: (
        | 'incorrect'
        | 'ignored_instructions'
        | 'missed_context'
        | 'too_long'
        | 'too_slow'
      )[];
      comment: string | null;
      createdAt: Date;
      updatedAt: Date;
    } | null;
    items: Record<string, any>[];
    createdAt: Date;
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapManagementInstanceConversationsMessagesListOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceConversationsMessagesListOutput>(
    [
      7,
      [
        1,
        [
          'conversation_item_id',
          'assistant_id',
          'parent_message_id',
          [
            'model',
            0,
            [1, ['context_window', ['provider', 0, [1, ['image_url']]]]]
          ],
          [
            'request',
            0,
            [
              1,
              [
                [
                  'actor',
                  0,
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
                                [
                                  1,
                                  ['assignment_id', 'created_at', 'updated_at']
                                ]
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
                        [
                          1,
                          ['image_url', 'user_id', 'created_at', 'updated_at']
                        ]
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
                ['context', 0, [1, ['requested_mode', 'can_write']]],
                'created_at',
                'updated_at'
              ]
            ]
          ],
          ['latest_request', 1, 8],
          [
            'run',
            0,
            [
              1,
              [
                'started_at',
                'completed_at',
                'failed_at',
                'cancelled_at',
                'duration_ms',
                'active_duration_ms'
              ]
            ]
          ],
          ['my_feedback', 1, 8],
          'created_at'
        ]
      ]
    ],
    1
  );

export type ManagementInstanceConversationsMessagesListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {};

export let mapManagementInstanceConversationsMessagesListQuery =
  /* @__PURE__ */ createMapper<ManagementInstanceConversationsMessagesListQuery>(
    0
  );
