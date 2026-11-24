import { Button, Callout, Spacer } from '@metorial/ui';
import { useGatewayAccess } from '../common/access';
import { useAddConnection } from '../connections/createDialog';
import { useAllProviderConnections } from '../connections/data';

export let NoProviderCallout = () => {
  let access = useGatewayAccess();
  let addConnection = useAddConnection();
  let connections = useAllProviderConnections(access.instanceId);

  let metorialEnabled = access.config.data?.settings.metorialModels.enabled;
  let hasValidConnection = connections.data?.items.some(
    connection => connection.status == 'valid'
  );

  if (metorialEnabled !== false || !connections.data || hasValidConnection) return null;

  return (
    <>
      <Callout
        color="yellow"
        action={
          access.canWrite ? (
            <Button size="1" variant="outline" onClick={() => addConnection()}>
              Add Connection
            </Button>
          ) : undefined
        }
      >
        <strong>No provider can serve these models yet.</strong> Add a connection with your own
        key, or turn on “Use models billed via Metorial”.
      </Callout>
      <Spacer height={16} />
    </>
  );
};
