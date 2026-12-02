import { PageHeader } from '@metorial/layout';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';
import { ProviderConnectionsOverview } from '../../scenes/aiGateway/connections/list';

export let AiGatewayConnectionsPage = () => (
  <GatewayContentLayout>
    <PageHeader
      title="Provider Connections"
      description="Connect your own provider API keys to call models directly."
    />

    <ProviderConnectionsOverview />
  </GatewayContentLayout>
);
