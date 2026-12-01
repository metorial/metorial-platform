import { PageHeader } from '@metorial/layout';
import { Button } from '@metorial/ui';
import { RiAddLine } from '@remixicon/react';
import { useGatewayAccess } from '../../scenes/aiGateway/common/access';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';
import { useAddConnection } from '../../scenes/aiGateway/connections/createDialog';
import { ProviderConnectionsOverview } from '../../scenes/aiGateway/connections/list';

export let AiGatewayConnectionsPage = () => {
  let access = useGatewayAccess();
  let addConnection = useAddConnection();

  return (
    <GatewayContentLayout>
      <PageHeader
        title="Provider Connections"
        description="Bring your own provider keys so providers bill you directly and your rate limits apply. Your connections are tried first, by priority, then Metorial."
        actions={
          access.canWrite ? (
            <Button size="2" iconLeft={<RiAddLine />} onClick={() => addConnection()}>
              Add Connection
            </Button>
          ) : undefined
        }
      />

      <ProviderConnectionsOverview />
    </GatewayContentLayout>
  );
};
