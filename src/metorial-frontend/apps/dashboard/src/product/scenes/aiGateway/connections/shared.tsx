import type { DashboardInstanceAiGatewayProviderConnectionsGetOutput } from '@metorial/dashboard-sdk';
import { useAiGatewayProviderConnection } from '@metorial/state';
import { useParams } from 'react-router-dom';
import { useGatewayAccess } from '../common/access';
import { GatewayStatusBadge } from '../common/statusBadge';

export type ConnectionDetail = DashboardInstanceAiGatewayProviderConnectionsGetOutput;

export let useCurrentConnection = () => {
  let access = useGatewayAccess();
  let { connectionId } = useParams();
  let connection = useAiGatewayProviderConnection(access.instanceId, connectionId);

  return { access, connectionId, connection };
};

export let getConnectionDisplayStatus = (
  connection: Pick<ConnectionDetail, 'status' | 'lastCheck'>
) =>
  connection.status == 'invalid' && connection.lastCheck?.status == 'unreachable'
    ? 'unreachable'
    : connection.status;

export let ConnectionStatusBadge = ({
  connection,
  size = '1'
}: {
  connection: Pick<ConnectionDetail, 'status' | 'lastCheck'>;
  size?: '1' | '2';
}) => <GatewayStatusBadge status={getConnectionDisplayStatus(connection)} size={size} />;
