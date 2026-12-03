import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayModelAccessRulesUpdateOutput = {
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

export let mapDashboardInstanceAiGatewayModelAccessRulesUpdateOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayModelAccessRulesUpdateOutput>(
    8
  );

export type DashboardInstanceAiGatewayModelAccessRulesUpdateBody = {
  effect?: 'allow' | 'block' | undefined;
  note?: string | null | undefined;
};

export let mapDashboardInstanceAiGatewayModelAccessRulesUpdateBody =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayModelAccessRulesUpdateBody>(
    0
  );
