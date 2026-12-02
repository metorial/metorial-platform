import { renderWithLoader } from '@metorial/data-hooks';
import { TokenGuardrails } from '../../../scenes/aiGateway/tokens/guardrails';
import { useCurrentToken } from '../../../scenes/aiGateway/tokens/shared';

export let AiGatewayTokenGuardrailsPage = () => {
  let { access, token } = useCurrentToken();

  return renderWithLoader({ token })(({ token }) => (
    <TokenGuardrails instanceId={access.instanceId!} token={token.data} />
  ));
};
