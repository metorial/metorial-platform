import { renderWithLoader } from '@metorial/data-hooks';
import { ConnectionModels } from '../../../scenes/aiGateway/connections/models';
import { useCurrentConnection } from '../../../scenes/aiGateway/connections/shared';

export let AiGatewayConnectionModelsPage = () => {
  let { connection } = useCurrentConnection();

  return renderWithLoader({ connection })(({ connection }) => (
    <ConnectionModels connection={connection.data} />
  ));
};
