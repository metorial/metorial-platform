import { renderWithLoader } from '@metorial/data-hooks';
import { useCurrentToken } from '../../../scenes/aiGateway/tokens/shared';
import { TokenSettings } from '../../../scenes/aiGateway/tokens/settings';

export let AiGatewayTokenSettingsPage = () => {
  let { access, token } = useCurrentToken();

  return renderWithLoader({ token })(({ token }) => (
    <TokenSettings instanceId={access.instanceId!} token={token.data} />
  ));
};
