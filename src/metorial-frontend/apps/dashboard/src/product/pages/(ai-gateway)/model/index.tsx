import { renderWithLoader } from '@metorial/data-hooks';
import { DetailsOverviewLayout } from '@metorial/details-layout';
import { ModelOverview } from '../../../scenes/aiGateway/models/overview';
import { useCurrentModel } from '../../../scenes/aiGateway/models/shared';

export let AiGatewayModelOverviewPage = () => {
  let { model } = useCurrentModel();

  return renderWithLoader({ model })(({ model }) => (
    <DetailsOverviewLayout>
      <ModelOverview model={model.data} />
    </DetailsOverviewLayout>
  ));
};
