import { createMapper } from '@metorial/util-resource-mapper/compact';

export type AiGatewayLabsListOutput = {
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

export let mapAiGatewayLabsListOutput =
  /* @__PURE__ */ createMapper<AiGatewayLabsListOutput>([7, [1, ['logo_url']]]);

export type AiGatewayLabsListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & { id?: string | string[] | undefined };

export let mapAiGatewayLabsListQuery =
  /* @__PURE__ */ createMapper<AiGatewayLabsListQuery>(0);
