import { createMapper } from '@metorial/util-resource-mapper/compact';

export type AiGatewayModelAccessRulesUpdateOutput = {
  object: 'ai_gateway.model_access_rule';
  id: string;
  scope: 'instance' | 'token' | 'consumer';
  token: { id: string; name: string } | null;
  consumer: {
    object: 'consumer#preview';
    id: string;
    name: string;
    email: string;
  } | null;
  target: { kind: 'lab' | 'family' | 'model' | 'provider'; slug: string };
  effect: 'allow' | 'block';
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export let mapAiGatewayModelAccessRulesUpdateOutput =
  /* @__PURE__ */ createMapper<AiGatewayModelAccessRulesUpdateOutput>(8);

export type AiGatewayModelAccessRulesUpdateBody = {
  effect?: 'allow' | 'block' | undefined;
  note?: string | null | undefined;
};

export let mapAiGatewayModelAccessRulesUpdateBody =
  /* @__PURE__ */ createMapper<AiGatewayModelAccessRulesUpdateBody>(0);
