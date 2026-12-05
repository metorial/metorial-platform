import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayVirtualModelsValidateOutput = {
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

export let mapDashboardInstanceAiGatewayVirtualModelsValidateOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayVirtualModelsValidateOutput>(
    0
  );

export type DashboardInstanceAiGatewayVirtualModelsValidateBody = {
  definition: Record<string, any>;
  slug?: string | undefined;
};

export let mapDashboardInstanceAiGatewayVirtualModelsValidateBody =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayVirtualModelsValidateBody>(
    0
  );
