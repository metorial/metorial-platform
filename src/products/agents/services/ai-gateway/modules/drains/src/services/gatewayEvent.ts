import { Service } from '@lowerdeck/service';
import { getId, withTransaction } from '@mtsrc/ai-gateway-db';
import type { GatewayEventPayloads, GatewayEventType } from '@mtsrc/ai-gateway-spec';

class GatewayEventServiceImpl {
  async recordEvent<T extends GatewayEventType>(d: {
    instance: { oid: bigint } | { id: string };
    type: T;
    payload: GatewayEventPayloads[T];
  }) {
    return await withTransaction(
      async db =>
        await db.gatewayEventOutbox.create({
          data: {
            ...getId('gatewayEvent'),
            type: d.type,
            payload: d.payload,
            instance: {
              connect: 'oid' in d.instance ? { oid: d.instance.oid } : { id: d.instance.id }
            }
          }
        }),
      { ifExists: true }
    );
  }
}

export let gatewayEventService = Service.create(
  'gatewayEventService',
  () => new GatewayEventServiceImpl()
).build();
