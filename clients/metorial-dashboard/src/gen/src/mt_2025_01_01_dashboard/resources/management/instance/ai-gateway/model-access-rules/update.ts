import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayModelAccessRulesUpdateOutput = {
  object: 'ai_gateway.model_access_rule';
  id: string;
  scope: 'instance' | 'token' | 'consumer' | 'ruleset';
  ruleset: {
    id: string;
    kind: 'global' | 'shared' | 'custom';
    name: string | null;
  };
  token: { id: string; name: string } | null;
  consumer: {
    object: 'consumer#preview';
    id: string;
    name: string;
    email: string;
  } | null;
  target: {
    kind: 'lab' | 'family' | 'model' | 'provider' | 'virtual_model';
    slug: string;
  };
  effect: 'allow' | 'block';
  enforced: boolean;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export let mapManagementInstanceAiGatewayModelAccessRulesUpdateOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayModelAccessRulesUpdateOutput>(
    8
  );

export type ManagementInstanceAiGatewayModelAccessRulesUpdateBody = {
  effect?: 'allow' | 'block' | undefined;
  enforced?: boolean | undefined;
  note?: string | null | undefined;
};

export let mapManagementInstanceAiGatewayModelAccessRulesUpdateBody =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayModelAccessRulesUpdateBody>(
    0
  );
