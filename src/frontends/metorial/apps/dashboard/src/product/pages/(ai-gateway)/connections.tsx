import { PageHeader } from '@metorial/layout';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';
import { ProviderConnectionsOverview } from '../../scenes/aiGateway/connections/list';

export let AiGatewayConnectionsPage = () => (
  <GatewayContentLayout>
    <PageHeader
      title="Provider Connections"
      description="Bring your own provider keys so providers bill you directly and your rate limits apply. Your connections are tried first, by priority, then Metorial."
    />

    <ProviderConnectionsOverview />
  </GatewayContentLayout>
);
