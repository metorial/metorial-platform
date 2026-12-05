import { Paths } from '@metorial/frontend-config';
import { useAiGatewayConfig } from '@metorial/state';
import { Button, Callout, Flex } from '@metorial/ui';
import React from 'react';
import { Link } from 'react-router-dom';
import { useInstanceContext } from '../../../lib/dataList';
import { useGatewayAccess } from '../common/access';
import { GatewayNotExposedCallout } from '../common/endpointCopy';
import { useGatewayConnectionOptions } from '../common/entityOptions';

export type PlaygroundBlocker = 'not_exposed' | 'no_write' | 'no_provider';

export let usePlaygroundAvailability = () => {
  let access = useGatewayAccess();
  let connections = useGatewayConnectionOptions(access.instanceId);
  let config = access.config.data;

  let isLoading = !config || access.scopes.isLoading || connections.isLoading;

  let blocker: PlaygroundBlocker | null = null;
  if (config && !config.inferenceUrl) blocker = 'not_exposed';
  else if (!access.scopes.isLoading && !access.canWrite) blocker = 'no_write';
  else if (
    config &&
    !connections.isLoading &&
    !connections.items.length &&
    !config.settings.metorialModels.enabled
  ) {
    blocker = 'no_provider';
  }

  return { access, blocker, isLoading, inferenceUrl: config?.inferenceUrl ?? null };
};

let EnableMetorialModels = ({ instanceId }: { instanceId: string }) => {
  let config = useAiGatewayConfig(instanceId);
  let update = config.useUpdateMutator();

  return (
    <>
      <Button
        type="button"
        size="1"
        variant="outline"
        loading={update.isLoading}
        success={update.isSuccess}
        onClick={() => update.mutate({ settings: { metorialModels: { enabled: true } } })}
      >
        Enable Metorial Models
      </Button>
      <update.RenderError />
    </>
  );
};

export let PlaygroundBlockerCallout = ({
  blocker,
  instanceId,
  canWrite
}: {
  blocker: PlaygroundBlocker;
  instanceId: string;
  canWrite: boolean;
}) => {
  let { organization, project, instance } = useInstanceContext();

  if (blocker == 'not_exposed') return <GatewayNotExposedCallout />;

  if (blocker == 'no_write') {
    return (
      <Callout color="gray">
        Creating playground sessions needs write access to the AI gateway. Ask an admin of this
        organization for access to send requests from here.
      </Callout>
    );
  }

  return (
    <Callout
      color="yellow"
      action={
        <Flex gap={8} align="center">
          <Link to={Paths.instance.aiGateway.connections(organization, project, instance)}>
            <Button as="span" size="1" variant="outline">
              Connect a Provider
            </Button>
          </Link>
          {canWrite && <EnableMetorialModels instanceId={instanceId} />}
        </Flex>
      }
    >
      No model provider is available. Connect your own provider keys or turn on models billed
      through Metorial.
    </Callout>
  );
};
