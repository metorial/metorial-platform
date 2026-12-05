import { PageHeader } from '@metorial/layout';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';
import { GatewaySettings } from '../../scenes/aiGateway/settings/gatewaySettings';

export let AiGatewaySettingsPage = () => (
  <GatewayContentLayout>
    <PageHeader
      title="Settings"
      description="Routing, privacy and logging for this instance's gateway."
    />

    <GatewaySettings />
  </GatewayContentLayout>
);
