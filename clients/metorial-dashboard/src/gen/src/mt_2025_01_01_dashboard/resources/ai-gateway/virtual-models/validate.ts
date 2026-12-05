import { createMapper } from '@metorial/util-resource-mapper/compact';

export type AiGatewayVirtualModelsValidateOutput = {
  object: 'ai_gateway.virtual_model.validation';
  valid: boolean;
  errors: { path: string; message: string }[];
  warnings: {
    code: 'slug_shadows_model' | 'model_unavailable';
    message: string;
    path: string | null;
    model: string | null;
  }[];
};

export let mapAiGatewayVirtualModelsValidateOutput =
  /* @__PURE__ */ createMapper<AiGatewayVirtualModelsValidateOutput>(0);

export type AiGatewayVirtualModelsValidateBody = {
  definition: Record<string, any>;
  slug?: string | undefined;
};

export let mapAiGatewayVirtualModelsValidateBody =
  /* @__PURE__ */ createMapper<AiGatewayVirtualModelsValidateBody>(0);
