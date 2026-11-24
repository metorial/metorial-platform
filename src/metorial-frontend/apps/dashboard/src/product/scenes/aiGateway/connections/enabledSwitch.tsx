import { useSetAiGatewayProviderConnectionEnabled } from '@metorial/state';
import { Switch } from '@metorial/ui';
import React from 'react';
import type { GatewayConnection } from '../models/offeringStatus';

export let ConnectionEnabledSwitch = ({
  instanceId,
  connection,
  disabled
}: {
  instanceId: string;
  connection: Pick<GatewayConnection, 'id' | 'name' | 'status'>;
  disabled?: boolean;
}) => {
  let setEnabled = useSetAiGatewayProviderConnectionEnabled();
  let enabled = connection.status != 'disabled';
  let checked = setEnabled.isLoading && setEnabled.input ? setEnabled.input.enabled : enabled;

  return (
    <span
      onClick={event => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <Switch
        label={enabled ? `Disable ${connection.name}` : `Enable ${connection.name}`}
        hideLabel
        checked={checked}
        disabled={disabled || setEnabled.isLoading}
        onCheckedChange={value =>
          setEnabled.mutate({ instanceId, connectionId: connection.id, enabled: value })
        }
      />
    </span>
  );
};
