import { renderWithLoader } from '@metorial/data-hooks';
import { DetailsOverviewLayout } from '@metorial/details-layout';
import { GatewayScopedUsage } from '../../../scenes/aiGateway/catalog/usageSummary';
import { useCurrentToken } from '../../../scenes/aiGateway/tokens/shared';

export let AiGatewayTokenOverviewPage = () => {
  let { token } = useCurrentToken();

  return renderWithLoader({ token })(({ token }) => (
    <DetailsOverviewLayout>
      <GatewayScopedUsage filter={{ tokenId: [token.data.id] }} hideInterval hideTokens />
    </DetailsOverviewLayout>
  ));
};
