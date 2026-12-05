import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayPlaygroundSessionsCreateOutput = {
  object: 'ai_gateway.playground_session';
  token: string;
  expiresAt: Date;
  inferenceUrl: string;
  dialects: {
    dialect: 'openai_chat' | 'open_responses' | 'anthropic_messages';
    path: '/v1/chat/completions' | '/v1/responses' | '/v1/messages';
  }[];
  createdAt: Date;
};

export let mapManagementInstanceAiGatewayPlaygroundSessionsCreateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayPlaygroundSessionsCreateOutput>(
    ['expires_at', 'inference_url', 'created_at'],
    1
  );

export type ManagementInstanceAiGatewayPlaygroundSessionsCreateBody = {
  virtualModelId?: string | undefined;
  versionId?: string | undefined;
  draftDefinition?:
    | {
        decision?:
          | {
              model: 'clef-flash' | 'clef' | 'jev';
              connectionId?: string | undefined;
              timeoutMs?: number | undefined;
              onError?: 'default' | 'fail' | undefined;
              context?:
                | {
                    priorTurns?: number | undefined;
                    maxChars?: number | undefined;
                    includeSystem?: boolean | undefined;
                    includeToolNames?: boolean | undefined;
                  }
                | undefined;
            }
          | undefined;
        signals?:
          | Record<
              string,
              | { type: 'boolean'; instructions: string }
              | {
                  type: 'choice';
                  instructions: string;
                  options: Record<string, string>;
                }
              | { type: 'score'; instructions: string; levels: string[] }
            >
          | undefined;
        rules: {
          id: string;
          description?: string | undefined;
          when: string;
          models: { model: string; weight?: number | undefined }[];
          overrides?:
            | {
                reasoningEffort?:
                  'minimal' | 'low' | 'medium' | 'high' | undefined;
                maxOutputTokens?: number | undefined;
                temperature?: number | undefined;
              }
            | undefined;
        }[];
        default: {
          models: { model: string; weight?: number | undefined }[];
          overrides?:
            | {
                reasoningEffort?:
                  'minimal' | 'low' | 'medium' | 'high' | undefined;
                maxOutputTokens?: number | undefined;
                temperature?: number | undefined;
              }
            | undefined;
        };
        stickiness?:
          { metadataKey: string; ttlSeconds?: number | undefined } | undefined;
      }
    | undefined;
  forcedSignals?:
    | Record<
        string,
        | { type: 'boolean'; value: boolean }
        | { type: 'choice'; choice: string }
        | { type: 'score'; level: number | string }
      >
    | undefined;
  metadata?: Record<string, string> | undefined;
};

export let mapManagementInstanceAiGatewayPlaygroundSessionsCreateBody =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayPlaygroundSessionsCreateBody>(
    [
      'virtual_model_id',
      'version_id',
      [
        'draft_definition',
        1,
        [
          1,
          [
            [
              'decision',
              0,
              [
                1,
                [
                  'connection_id',
                  'timeout_ms',
                  'on_error',
                  [
                    'context',
                    0,
                    [
                      1,
                      [
                        'prior_turns',
                        'max_chars',
                        'include_system',
                        'include_tool_names'
                      ]
                    ]
                  ]
                ]
              ]
            ],
            [
              'rules',
              0,
              [
                2,
                [
                  1,
                  [
                    [
                      'overrides',
                      0,
                      [1, ['reasoning_effort', 'max_output_tokens']]
                    ]
                  ]
                ]
              ]
            ],
            [
              'default',
              0,
              [
                1,
                [
                  [
                    'overrides',
                    0,
                    [1, ['reasoning_effort', 'max_output_tokens']]
                  ]
                ]
              ]
            ],
            ['stickiness', 0, [1, ['metadata_key', 'ttl_seconds']]]
          ]
        ]
      ],
      'forced_signals'
    ]
  );
