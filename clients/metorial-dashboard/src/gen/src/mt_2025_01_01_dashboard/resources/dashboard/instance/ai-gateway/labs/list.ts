import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayLabsListOutput = {
  object: 'list';
  items: {
    object: 'ai_gateway.lab';
    id: string;
    slug: string;
    name: string;
    description: string | null;
    website: string | null;
    logoUrl: string | null;
    status: 'active' | 'retired';
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapDashboardInstanceAiGatewayLabsListOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayLabsListOutput>([
    7,
    [1, ['logo_url']]
  ]);

export type DashboardInstanceAiGatewayLabsListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & { id?: string | string[] | undefined };

export let mapDashboardInstanceAiGatewayLabsListQuery =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayLabsListQuery>(0);
