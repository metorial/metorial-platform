import { Service } from '@lowerdeck/service';
import { withTransaction, type Instance } from '@mtsrc/ai-gateway-db';
import { Events } from '@mtsrc/ai-gateway-events';
import type { GatewayLimit } from '@mtsrc/ai-gateway-spec';
import { consumerCacheTag, getCachedGatewayToken } from '../lib/tokenCache';
import { consumerService } from './consumer';

class ConsumerLimitsServiceImpl {
  async getConsumerLimits(d: { instance: Instance; consumerRef: string }) {
    let consumer = await consumerService.findConsumerByRef(d);

    return {
      consumerRef: d.consumerRef.trim(),
      limits: consumer?.limits ?? [],
      updatedAt: consumer?.updatedAt ?? null
    };
  }

  async setConsumerLimits(d: {
    instance: Instance;
    consumerRef: string;
    limits: GatewayLimit[];
  }) {
    let consumer = await consumerService.getConsumerByRef(d);

    let updated = await withTransaction(async db => {
      let updated = await db.consumer.update({
        where: { oid: consumer.oid },
        data: { limits: d.limits }
      });

      await Events.fire('limits.list.changed:after', {
        owner: { scope: 'consumer', instanceOid: d.instance.oid, consumerOid: consumer.oid },
        previousLimits: consumer.limits,
        limits: d.limits
      });

      return updated;
    });

    await getCachedGatewayToken.clearByTagAndWait(
      consumerCacheTag({ instanceId: d.instance.id, consumerRef: consumer.ref })
    );

    return { consumerRef: updated.ref, limits: updated.limits, updatedAt: updated.updatedAt };
  }
}

export let consumerLimitsService = Service.create(
  'consumerLimitsService',
  () => new ConsumerLimitsServiceImpl()
).build();
