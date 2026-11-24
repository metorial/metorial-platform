import { renderWithLoader } from '@metorial/data-hooks';
import { ModelProvidersTable } from '../../../scenes/aiGateway/models/providersTable';
import { useCurrentModel } from '../../../scenes/aiGateway/models/shared';

export let AiGatewayModelProvidersPage = () => {
  let { model } = useCurrentModel();

  return renderWithLoader({ model })(({ model }) => (
    <ModelProvidersTable model={model.data} />
  ));
};
