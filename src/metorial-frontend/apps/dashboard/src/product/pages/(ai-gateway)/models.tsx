import { PageHeader } from '@metorial/layout';
import { Spacer, Text } from '@metorial/ui';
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

    <Spacer height={16} />

    <Text size="1" color="gray600">
      Prices are list prices per million tokens. Requests through your own connections are
      billed by the provider; requests through Metorial are billed by Metorial at these prices.
    </Text>
  </GatewayContentLayout>
);
