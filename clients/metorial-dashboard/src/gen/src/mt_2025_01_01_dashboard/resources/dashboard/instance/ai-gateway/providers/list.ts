import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayProvidersListOutput = {
  object: 'list';
  items: {
    object: 'ai_gateway.provider';
    id: string;
    slug: string;
    name: string;
    kind:
      | 'metorial'
      | 'first_party'
      | 'cloud'
      | 'inference'
      | 'aggregator'
      | 'subscription'
      | 'decision';
    website: string | null;
    docs: string | null;
    logoUrl: string | null;
    status: 'active' | 'retired';
    supported: boolean;
    modelCount: number;
    features: { zdr: boolean };
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapDashboardInstanceAiGatewayProvidersListOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayProvidersListOutput>([
    7,
    [1, ['logo_url', 'model_count']]
  ]);

export type DashboardInstanceAiGatewayProvidersListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & { id?: string | string[] | undefined };

export let mapDashboardInstanceAiGatewayProvidersListQuery =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayProvidersListQuery>(0);
