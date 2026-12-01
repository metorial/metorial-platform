import { ServiceError } from '@lowerdeck/error';
import { routeService } from '@mtsrc/ai-gateway-module-routing';
import type { GatewayPrincipal } from '@mtsrc/ai-gateway-spec';
import type { TemplateParameter, VirtualModelTemplate } from './definitions/template';

export type ResolvedSuggestion = { model: string; available: boolean };

export let canRoute = async (d: { principal: GatewayPrincipal; model: string }) =>
  await routeService
    .route({ principal: d.principal, model: d.model, allowedModelsChecked: true })
    .then(() => true)
    .catch(error => {
      if (error instanceof ServiceError) return false;
      throw error;
    });

let existsInCatalog = async (model: string) =>
  await routeService
    .resolveModel({ model })
    .then(() => true)
    .catch(() => false);

// The first suggestion the instance can route to right now (its own connections, the metorial
// models setting, billing restrictions). Without one, the first suggestion that is still in the
// catalog is returned so the virtual model can be created and fixed in the editor. Suggestions are
// hardcoded, so when none of them is in the catalog anymore, any model the instance can route to is
// used instead.
export let resolveSuggestedModel = async (d: {
  principal: GatewayPrincipal;
  parameter: TemplateParameter;
}): Promise<ResolvedSuggestion> => {
  for (let model of d.parameter.suggestedModels) {
    if (await canRoute({ principal: d.principal, model })) return { model, available: true };
  }

  for (let model of d.parameter.suggestedModels) {
    if (await existsInCatalog(model)) return { model, available: false };
  }

  let [routable] = await routeService.listAvailableModels({ principal: d.principal });
  if (routable) return { model: routable.slug, available: true };

  return { model: d.parameter.suggestedModels[0]!, available: false };
};

export let resolveTemplateSuggestions = async (d: {
  principal: GatewayPrincipal;
  template: VirtualModelTemplate;
}) =>
  new Map(
    await Promise.all(
      d.template.parameters.map(
        async parameter =>
          [
            parameter.key,
            await resolveSuggestedModel({ principal: d.principal, parameter })
          ] as const
      )
    )
  );
