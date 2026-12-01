import { renderWithLoader } from '@metorial/data-hooks';
import { ModelRoutingPreview } from '../../../scenes/aiGateway/models/routingPreview';
import { useCurrentModel } from '../../../scenes/aiGateway/models/shared';

export let AiGatewayModelRoutingPage = () => {
  let { model } = useCurrentModel();

  return renderWithLoader({ model })(({ model }) => (
    <ModelRoutingPreview model={model.data} />
  ));
};
