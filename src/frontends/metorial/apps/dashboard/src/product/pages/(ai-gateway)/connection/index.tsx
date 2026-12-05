import { renderWithLoader } from '@metorial/data-hooks';
import { DetailsOverviewLayout } from '@metorial/details-layout';
import { ConnectionOverview } from '../../../scenes/aiGateway/connections/overview';
import { useCurrentConnection } from '../../../scenes/aiGateway/connections/shared';

export let AiGatewayConnectionOverviewPage = () => {
  let { connection } = useCurrentConnection();

  return renderWithLoader({ connection })(({ connection }) => (
    <DetailsOverviewLayout>
      <ConnectionOverview connection={connection.data} />
    </DetailsOverviewLayout>
  ));
};
