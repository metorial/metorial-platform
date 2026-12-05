import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayProviderConnectionsDisableOutput = {
  object: 'ai_gateway.provider_connection';
  id: string;
  name: string;
  description: string | null;
  priority: number;
  provider: { id: string; slug: string; name: string };
  config: Record<string, string | number | boolean>;
  features: { zdr: boolean };
  pricingOverride: {
    multiplier: number | null;
    models: {
      model: string;
      pricing: {
        currency: 'USD';
        text: {
          input: number | null;
          output: number | null;
          cacheRead: number | null;
          cacheWrite: { ttl: string | null; price: number }[];
          reasoning: number | null;
        } | null;
        image: {
          input: number | null;
          output: number | null;
          cacheRead: number | null;
          cacheWrite: { ttl: string | null; price: number }[];
          reasoning: number | null;
        } | null;
        audio: {
          input: number | null;
          output: number | null;
          cacheRead: number | null;
          cacheWrite: { ttl: string | null; price: number }[];
          reasoning: number | null;
        } | null;
        video: {
          input: number | null;
          output: number | null;
          cacheRead: number | null;
          cacheWrite: { ttl: string | null; price: number }[];
          reasoning: number | null;
        } | null;
        contextTiers: {
          minInputTokens: number;
          input: number | null;
          output: number | null;
          cacheRead: number | null;
          cacheWrite: { ttl: string | null; price: number }[];
        }[];
        units: {
          modality: 'text' | 'image' | 'audio' | 'video';
          direction: 'input' | 'output';
          unit: string;
          price: number;
        }[];
        webSearchPer1K: number | null;
        conditions: {
          label: string;
          description: string;
          modality: 'text' | 'image' | 'audio' | 'video';
          rates: {
            input: number | null;
            output: number | null;
            cacheRead: number | null;
            cacheWrite: { ttl: string | null; price: number }[];
            reasoning: number | null;
          };
        }[];
      };
    }[];
  } | null;
  credentialHint: string | null;
  modelCount: number;
  status: 'pending' | 'valid' | 'invalid' | 'disabled';
  consecutiveFailures: number;
  lastCheck: {
    status: 'valid' | 'invalid' | 'unreachable';
    message: string | null;
    checkedAt: Date;
  } | null;
  lastValidAt: Date | null;
  nextCheckAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export let mapManagementInstanceAiGatewayProviderConnectionsDisableOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayProviderConnectionsDisableOutput>(
    [
      [
        'pricing_override',
        1,
        [
          1,
          [
            [
              'models',
              0,
              [
                2,
                [
                  1,
                  [
                    [
                      'pricing',
                      0,
                      [
                        1,
                        [
                          ['text', 0, [1, ['cache_read', 'cache_write']]],
                          ['image', 0, [1, ['cache_read', 'cache_write']]],
                          ['audio', 0, [1, ['cache_read', 'cache_write']]],
                          ['video', 0, [1, ['cache_read', 'cache_write']]],
                          [
                            'context_tiers',
                            1,
                            [
                              2,
                              [
                                1,
                                [
                                  'min_input_tokens',
                                  'cache_read',
                                  'cache_write'
                                ]
                              ]
                            ]
                          ],
                          ['web_search_per_1k', 'webSearchPer1K'],
                          [
                            'conditions',
                            0,
                            [
                              2,
                              [
                                1,
                                [
                                  [
                                    'rates',
                                    0,
                                    [1, ['cache_read', 'cache_write']]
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
          ]
        ]
      ],
      'credential_hint',
      'model_count',
      'consecutive_failures',
      ['last_check', 1, [1, ['checked_at']]],
      'last_valid_at',
      'next_check_at',
      'deleted_at',
      'created_at',
      'updated_at'
    ],
    1
  );
