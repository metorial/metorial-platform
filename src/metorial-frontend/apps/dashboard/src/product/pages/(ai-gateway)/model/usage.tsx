import { renderWithLoader } from '@metorial/data-hooks';
import { GatewayScopedUsage } from '../../../scenes/aiGateway/catalog/usageSummary';
import { useCurrentModel } from '../../../scenes/aiGateway/models/shared';

export let AiGatewayModelUsagePage = () => {
  let { model } = useCurrentModel();

  return renderWithLoader({ model })(({ model }) => (
    <GatewayScopedUsage filter={{ model: [model.data.slug] }} />
  ));
};
