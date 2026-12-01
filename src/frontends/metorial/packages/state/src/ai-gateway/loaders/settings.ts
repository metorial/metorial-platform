import { createLoader } from '@metorial/data-hooks';
import { withAuth } from '../../user';

export type AiGatewayZdrModelCheck = { model: string; routable: boolean };

export let aiGatewayZdrCheckLoader = createLoader({
  name: 'aiGatewayZdrCheck',
  parents: [],
  fetch: (i: { instanceId: string; models: string[] }) =>
    Promise.all(
      i.models.map(async (model): Promise<AiGatewayZdrModelCheck> => {
        try {
          let preview = await withAuth(sdk =>
            sdk.aiGateway.routing.preview(i.instanceId, {
              model,
              requiredFeatures: ['zdr']
            })
          );
          return { model, routable: preview.candidates.length > 0 };
        } catch {
          return { model, routable: false };
        }
      })
    ),
  mutators: {}
});

export let useAiGatewayZdrCheck = (
  instanceId: string | null | undefined,
  models: string[] | null
) => aiGatewayZdrCheckLoader.use(instanceId && models?.length ? { instanceId, models } : null);
