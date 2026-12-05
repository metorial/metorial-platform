import { renderWithLoader } from '@metorial/data-hooks';
import { TokenModelAccess } from '../../../scenes/aiGateway/modelAccess/token';
import { useCurrentToken } from '../../../scenes/aiGateway/tokens/shared';

export let AiGatewayTokenModelAccessPage = () => {
  let { access, token } = useCurrentToken();

  return renderWithLoader({ token })(({ token }) => (
    <TokenModelAccess
      instanceId={access.instanceId!}
      token={token.data}
      canWrite={access.canWrite && !token.data.revokedAt}
    />
  ));
};
