import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayVirtualModelsValidateOutput = {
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

export let mapManagementInstanceAiGatewayVirtualModelsValidateOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayVirtualModelsValidateOutput>(
    0
  );

export type ManagementInstanceAiGatewayVirtualModelsValidateBody = {
  definition: Record<string, any>;
  slug?: string | undefined;
};

export let mapManagementInstanceAiGatewayVirtualModelsValidateBody =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayVirtualModelsValidateBody>(
    0
  );
