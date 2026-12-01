import type { DashboardInstanceAiGatewayProviderConnectionsListOutput } from '@metorial/dashboard-sdk';
import { metorialProviderSlug } from '../catalog/model';

export type GatewayConnection =
  DashboardInstanceAiGatewayProviderConnectionsListOutput['items'][number];

type ConnectionLike = Pick<GatewayConnection, 'id' | 'name' | 'priority' | 'status'> & {
  provider: { slug: string };
};

export type OfferingConnectionStatus<C extends ConnectionLike = ConnectionLike> =
  | { kind: 'connected' | 'checking' | 'invalid' | 'disabled'; connection: C; count: number }
  | { kind: 'not_connected' | 'unsupported' | 'managed' | 'managed_off' };

let preference: GatewayConnection['status'][] = ['valid', 'pending', 'invalid', 'disabled'];

let kinds = {
  valid: 'connected',
  pending: 'checking',
  invalid: 'invalid',
  disabled: 'disabled'
} as const;

export let sortConnectionsByPriority = <C extends ConnectionLike>(connections: C[]) =>
  [...connections].sort((a, b) => b.priority - a.priority || a.name.localeCompare(b.name));

export let getOfferingConnectionStatus = <C extends ConnectionLike>(opts: {
  providerSlug: string;
  connections: C[];
  metorialEnabled: boolean;
  providerSupported: boolean;
}): OfferingConnectionStatus<C> => {
  if (opts.providerSlug == metorialProviderSlug) {
    return { kind: opts.metorialEnabled ? 'managed' : 'managed_off' };
  }

  let own = sortConnectionsByPriority(
    opts.connections.filter(connection => connection.provider.slug == opts.providerSlug)
  );

  for (let status of preference) {
    let connection = own.find(connection => connection.status == status);
    if (connection) return { kind: kinds[status], connection, count: own.length };
  }

  return { kind: opts.providerSupported ? 'not_connected' : 'unsupported' };
};
