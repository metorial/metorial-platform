import {
  extractGatewayToken,
  gatewayCredentialService
} from '@mtsrc/ai-gateway-module-access';
import { inferenceService } from '@mtsrc/ai-gateway-module-inference';
import { limitsService } from '@mtsrc/ai-gateway-module-limits';
import { routeService } from '@mtsrc/ai-gateway-module-routing';
import { getInstanceVirtualModels } from '@mtsrc/ai-gateway-module-virtual-models';
import { createInferenceApp } from './app';
import type { ListedModel } from './lib/models';

export { createInferenceApp, type InferenceDependencies } from './app';

let virtualModelOwner = 'virtual';

inferenceService.setLimiter(limitsService);

export let inferenceApp = createInferenceApp({
  authenticate: d => gatewayCredentialService.verify(d),
  extractToken: extractGatewayToken,
  run: request => inferenceService.run(request),
  listModels: async d => {
    let [catalogModels, virtualModels] = await Promise.all([
      routeService.listAvailableModels(d),
      getInstanceVirtualModels({ instanceId: d.principal.instance.id })
    ]);

    let accessible = await Promise.all(
      virtualModels.map(virtualModel =>
        routeService.isVirtualModelAccessible({
          principal: d.principal,
          slug: virtualModel.slug
        })
      )
    );

    let listed: ListedModel[] = [
      ...virtualModels
        .filter((_, index) => accessible[index]!.allowed)
        .map(virtualModel => ({
          slug: virtualModel.slug,
          name: virtualModel.name,
          labSlug: virtualModelOwner,
          releaseDate: null,
          createdAt: virtualModel.createdAt
        })),
      ...catalogModels.map(model => ({
        slug: model.slug,
        name: model.name,
        labSlug: model.lab.slug,
        releaseDate: model.releaseDate,
        createdAt: model.createdAt
      }))
    ];

    return listed;
  }
});

export let inferenceFetch = inferenceApp.fetch;
