import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayModelAccessSearchTargetsOutput = {
  object: 'ai_gateway.model_access_target_search';
  items: {
    object: 'ai_gateway.model_access_target';
    kind: 'lab' | 'family' | 'model' | 'provider';
    slug: string;
    name: string;
    labSlug: string | null;
    logoUrl: string | null;
    modelCount: number | null;
  }[];
};

export let mapDashboardInstanceAiGatewayModelAccessSearchTargetsOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayModelAccessSearchTargetsOutput>(
    [['items', 0, [2, [1, ['lab_slug', 'logo_url', 'model_count']]]]]
  );

export type DashboardInstanceAiGatewayModelAccessSearchTargetsQuery = {
  query?: string | undefined;
  kind?:
    | 'lab'
    | 'family'
    | 'model'
    | 'provider'
    | ('lab' | 'family' | 'model' | 'provider')[]
    | undefined;
  limit?: number | undefined;
};

export let mapDashboardInstanceAiGatewayModelAccessSearchTargetsQuery =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayModelAccessSearchTargetsQuery>(
    0
  );
