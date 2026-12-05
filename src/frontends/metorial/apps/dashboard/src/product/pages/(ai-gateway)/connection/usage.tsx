import { renderWithLoader } from '@metorial/data-hooks';
import { GatewayScopedUsage } from '../../../scenes/aiGateway/catalog/usageSummary';
import { ConnectionRecentRequests } from '../../../scenes/aiGateway/connections/recentRequests';
import { useCurrentConnection } from '../../../scenes/aiGateway/connections/shared';

export let AiGatewayConnectionUsagePage = () => {
  let { connection } = useCurrentConnection();

  return renderWithLoader({ connection })(({ connection }) => (
    <GatewayScopedUsage filter={{ providerConnectionId: [connection.data.id] }}>
      {range => <ConnectionRecentRequests connectionId={connection.data.id} range={range} />}
    </GatewayScopedUsage>
  ));
};
