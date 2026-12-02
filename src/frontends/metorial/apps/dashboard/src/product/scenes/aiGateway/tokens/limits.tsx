import { DetailsSettingsLayout } from '@metorial/details-layout';
import React from 'react';
import { useGatewayAccess } from '../common/access';
import { AddTokenLimitButton, TokenLimitsList } from '../limits/keyLimits';
import type { GatewayToken } from './shared';

export let TokenLimits = ({
  instanceId,
  token
}: {
  instanceId: string;
  token: GatewayToken;
}) => {
  let access = useGatewayAccess();
  let canWrite = access.canWrite && !token.revokedAt;

  return (
    <DetailsSettingsLayout
      title="Limits"
      description="Requests over an enforced limit are rejected. Instance limits still apply."
      actions={canWrite && <AddTokenLimitButton instanceId={instanceId} token={token} />}
    >
      <TokenLimitsList instanceId={instanceId} token={token} canWrite={canWrite} />
    </DetailsSettingsLayout>
  );
};
