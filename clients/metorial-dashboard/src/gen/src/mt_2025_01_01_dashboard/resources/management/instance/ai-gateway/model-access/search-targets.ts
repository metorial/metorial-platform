import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayModelAccessSearchTargetsOutput = {
  object: 'ai_gateway.model_access_target_search';
  items: {
    object: 'ai_gateway.model_access_target';
    kind: 'lab' | 'family' | 'model' | 'provider' | 'virtual_model';
    slug: string;
    name: string;
    labSlug: string | null;
    logoUrl: string | null;
    modelCount: number | null;
  }[];
};

export let mapManagementInstanceAiGatewayModelAccessSearchTargetsOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayModelAccessSearchTargetsOutput>(
    [['items', 0, [2, [1, ['lab_slug', 'logo_url', 'model_count']]]]]
  );

export type ManagementInstanceAiGatewayModelAccessSearchTargetsQuery = {
  query?: string | undefined;
  kind?:
    | 'lab'
    | 'family'
    | 'model'
    | 'provider'
    | 'virtual_model'
    | ('lab' | 'family' | 'model' | 'provider' | 'virtual_model')[]
    | undefined;
  limit?: number | undefined;
};

export let mapManagementInstanceAiGatewayModelAccessSearchTargetsQuery =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayModelAccessSearchTargetsQuery>(
    0
  );
