import { PageHeader } from '@metorial/layout';
import { ModelCatalog } from '../../scenes/aiGateway/catalog/catalogList';
import { NoProviderCallout } from '../../scenes/aiGateway/catalog/noProviderCallout';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';

export let AiGatewayModelsPage = () => (
  <GatewayContentLayout>
    <PageHeader
      title="Model Catalog"
      description="Browse and call any model in the catalog."
    />

    <NoProviderCallout />

    <ModelCatalog />
  </GatewayContentLayout>
);
