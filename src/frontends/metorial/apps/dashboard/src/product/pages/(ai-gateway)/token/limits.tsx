import { renderWithLoader } from '@metorial/data-hooks';
import { TokenLimits } from '../../../scenes/aiGateway/tokens/limits';
import { useCurrentToken } from '../../../scenes/aiGateway/tokens/shared';

export let AiGatewayTokenLimitsPage = () => {
  let { access, token } = useCurrentToken();

  return renderWithLoader({ token })(({ token }) => (
    <TokenLimits instanceId={access.instanceId!} token={token.data} />
  ));
};
