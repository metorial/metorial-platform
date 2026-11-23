import type { ProviderConnection, ProviderConnectionStatus } from '@mtsrc/ai-gateway-db';
import { gatewayEventService } from '@mtsrc/ai-gateway-module-drains';

let healthStatuses: ProviderConnectionStatus[] = ['valid', 'invalid'];

export let isWebhookStatusChange = (d: {
  previous: ProviderConnectionStatus;
  next: ProviderConnectionStatus;
}) => {
  if (d.previous == d.next) return false;
  if (d.next == 'disabled') return true;

  return healthStatuses.includes(d.previous) && healthStatuses.includes(d.next);
};

export let recordStatusChangeEvent = async (d: {
  previous: ProviderConnection;
  connection: ProviderConnection;
}) => {
  if (!isWebhookStatusChange({ previous: d.previous.status, next: d.connection.status }))
    return;

  await gatewayEventService.recordEvent({
    instance: { oid: d.connection.instanceOid },
    type: 'ai_gateway.provider_connection.status_changed',
    payload: {
      connectionId: d.connection.id,
      previousStatus: d.previous.status,
      status: d.connection.status,
      statusMessage: d.connection.statusMessage ?? null
    }
  });
};
