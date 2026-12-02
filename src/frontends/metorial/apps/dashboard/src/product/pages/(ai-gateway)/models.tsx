import { PageHeader } from '@metorial/layout';
import { ModelCatalog } from '../../scenes/aiGateway/catalog/catalogList';
import { NoProviderCallout } from '../../scenes/aiGateway/catalog/noProviderCallout';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';

export let AiGatewayModelsPage = () => (
  <GatewayContentLayout>
    <PageHeader
      title="Model Catalog"
      description="Every model the gateway can route to, with prices, limits and capabilities. Call any of them by slug on any of the gateway’s APIs."
    />

    <NoProviderCallout />

    <ModelCatalog />
  </GatewayContentLayout>
);
