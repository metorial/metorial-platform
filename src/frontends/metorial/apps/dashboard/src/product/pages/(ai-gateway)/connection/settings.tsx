import { renderWithLoader } from '@metorial/data-hooks';
import { Callout } from '@metorial/ui';
import { ConnectionSettings } from '../../../scenes/aiGateway/connections/settings';
import { useCurrentConnection } from '../../../scenes/aiGateway/connections/shared';

export let AiGatewayConnectionSettingsPage = () => {
  let { access, connection } = useCurrentConnection();

  if (access.scopes.data && !access.canWrite) {
    return (
      <Callout color="gray">
        You need write access to the AI gateway to change this connection.
      </Callout>
    );
  }

  return renderWithLoader({ connection })(({ connection }) => (
    <ConnectionSettings connection={connection.data} />
  ));
};
