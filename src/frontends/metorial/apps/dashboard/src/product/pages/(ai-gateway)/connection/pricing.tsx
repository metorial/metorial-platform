import { renderWithLoader } from '@metorial/data-hooks';
import { ConnectionPricingEditor } from '../../../scenes/aiGateway/connections/pricingEditor';
import { useCurrentConnection } from '../../../scenes/aiGateway/connections/shared';

export let AiGatewayConnectionPricingPage = () => {
  let { connection } = useCurrentConnection();

  return renderWithLoader({ connection })(({ connection }) => (
    <ConnectionPricingEditor connection={connection.data} />
  ));
};
