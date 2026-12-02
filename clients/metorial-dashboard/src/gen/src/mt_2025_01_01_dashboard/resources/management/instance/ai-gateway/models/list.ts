import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayModelsListOutput = {
  object: 'list';
  items: {
    object: 'ai_gateway.model';
    id: string;
    slug: string;
    name: string;
    description: string | null;
    kind: string;
    status: 'preview' | 'active' | 'deprecated' | 'retired';
    lab: { id: string; slug: string; name: string };
    familySlug: string | null;
    releaseDate: Date | null;
    openWeights: boolean;
    contextWindow: number | null;
    maxOutputTokens: number | null;
    modalities: { input: string[]; output: string[] };
    capabilities: {
      tools: boolean;
      toolChoice: string[] | null;
      structuredOutput: boolean;
      reasoning: { toggle: boolean; effort: string[] | null } | null;
      temperature: boolean;
      promptCaching: {
        implicit: boolean;
        explicit: boolean;
        ttls: string[];
      } | null;
      attachments: boolean;
    };
    availability: { via: ('connection' | 'metorial')[]; providers: string[] };
    pricing: {
      currency: 'USD';
      input: number | null;
      output: number | null;
      provider: string;
      available: boolean;
    } | null;
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapManagementInstanceAiGatewayModelsListOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayModelsListOutput>([
    7,
    [
      1,
      [
        'family_slug',
        ['release_date', 1, 4],
        'open_weights',
        'context_window',
        'max_output_tokens',
        [
          'capabilities',
          0,
          [1, ['tool_choice', 'structured_output', 'prompt_caching']]
        ]
      ]
    ]
  ]);

export type ManagementInstanceAiGatewayModelsListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {
  id?: string | string[] | undefined;
  lab?: string | string[] | undefined;
  kind?: string | string[] | undefined;
  search?: string | undefined;
  capability?:
    | 'tools'
    | 'structured_output'
    | 'reasoning'
    | 'prompt_caching'
    | 'attachments'
    | 'temperature'
    | (
        | 'tools'
        | 'structured_output'
        | 'reasoning'
        | 'prompt_caching'
        | 'attachments'
        | 'temperature'
      )[]
    | undefined;
  inputModality?:
    | 'text'
    | 'image'
    | 'audio'
    | 'video'
    | 'pdf'
    | 'file'
    | ('text' | 'image' | 'audio' | 'video' | 'pdf' | 'file')[]
    | undefined;
  provider?: string | string[] | undefined;
  available?: boolean | undefined;
  orderBy?:
    | 'recommended'
    | 'name'
    | 'context'
    | 'released'
    | 'input_price'
    | 'output_price'
    | undefined;
};

export let mapManagementInstanceAiGatewayModelsListQuery =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayModelsListQuery>([
    3,
    [[0, [1, ['input_modality', 'order_by']]]]
  ]);
