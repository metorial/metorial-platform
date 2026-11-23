import { badRequestError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { db, snowflake, withTransaction, type Instance } from '@mtsrc/ai-gateway-db';
import { Events } from '@mtsrc/ai-gateway-events';
import type { GatewayLimit } from '@mtsrc/ai-gateway-spec';
import { consumerCacheTag, getCachedGatewayToken } from '../lib/tokenCache';

class ConsumerLimitsServiceImpl {
  async getConsumerLimits(d: { instance: Instance; consumerRef: string }) {
    let consumerRef = this.normalizeRef(d.consumerRef);
    let row = await db.consumerLimits.findUnique({
      where: { instanceOid_consumerRef: { instanceOid: d.instance.oid, consumerRef } }
    });

    return { consumerRef, limits: row?.limits ?? [], updatedAt: row?.updatedAt ?? null };
  }

  async setConsumerLimits(d: {
    instance: Instance;
    consumerRef: string;
    limits: GatewayLimit[];
  }) {
    let consumerRef = this.normalizeRef(d.consumerRef);
    let where = { instanceOid_consumerRef: { instanceOid: d.instance.oid, consumerRef } };

    let result = await withTransaction(async db => {
      let previous = await db.consumerLimits.findUnique({ where });

      let row = d.limits.length
        ? await db.consumerLimits.upsert({
            where,
            create: {
              oid: snowflake.nextId(),
              consumerRef,
              limits: d.limits,
              instanceOid: d.instance.oid
            },
            update: { limits: d.limits }
          })
        : null;
      if (!row && previous) await db.consumerLimits.delete({ where });

      await Events.fire('limits.list.changed:after', {
        owner: { scope: 'consumer', instanceOid: d.instance.oid, consumerRef },
        previousLimits: previous?.limits ?? [],
        limits: d.limits
      });

      return { consumerRef, limits: row?.limits ?? [], updatedAt: row?.updatedAt ?? null };
    });

    await getCachedGatewayToken.clearByTagAndWait(
      consumerCacheTag({ instanceId: d.instance.id, consumerRef })
    );

    return result;
  }

  private normalizeRef(consumerRef: string) {
    let ref = consumerRef.trim();
    if (!ref) {
      throw new ServiceError(badRequestError({ message: 'A consumer ref is required.' }));
    }

    return ref;
  }
}

export let consumerLimitsService = Service.create(
  'consumerLimitsService',
  () => new ConsumerLimitsServiceImpl()
).build();
