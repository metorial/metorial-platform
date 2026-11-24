import { renderWithLoader } from '@metorial/data-hooks';
import { VirtualModelInsights } from '../../../scenes/aiGateway/virtualModels/insights';
import { useCurrentVirtualModel } from '../../../scenes/aiGateway/virtualModels/shared';

export let AiGatewayVirtualModelInsightsPage = () => {
  let { instanceId, virtualModel } = useCurrentVirtualModel();

  return renderWithLoader({ virtualModel })(({ virtualModel }) => (
    <VirtualModelInsights instanceId={instanceId} virtualModel={virtualModel.data} />
  ));
};
