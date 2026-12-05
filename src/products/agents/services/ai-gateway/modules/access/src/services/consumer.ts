import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { db, getId, withTransaction, type Instance } from '@mtsrc/ai-gateway-db';
import { Events } from '@mtsrc/ai-gateway-events';
import { consumerCacheTag, getCachedGatewayToken } from '../lib/tokenCache';

let maxListLimit = 500;

class ConsumerServiceImpl {
  async upsertConsumer(d: {
    instance: Instance;
    input: { ref: string; parentRef: string; name: string; email: string };
  }) {
    return await db.consumer.upsert({
      where: { instanceOid_ref: { instanceOid: d.instance.oid, ref: d.input.ref } },
      create: {
        ...getId('consumer'),
        ref: d.input.ref,
        parentRef: d.input.parentRef,
        name: d.input.name,
        email: d.input.email,
        instanceOid: d.instance.oid
      },
      update: {
        parentRef: d.input.parentRef,
        name: d.input.name,
        email: d.input.email,
        deletedAt: null
      }
    });
  }

  async updateConsumer(d: {
    instance: Instance;
    input: { ref: string; parentRef: string; name: string; email: string };
  }) {
    let result = await db.consumer.updateMany({
      where: { instanceOid: d.instance.oid, ref: d.input.ref, deletedAt: null },
      data: { parentRef: d.input.parentRef, name: d.input.name, email: d.input.email }
    });

    return { updated: result.count };
  }

  async getConsumerByRef(d: { instance: Pick<Instance, 'oid'>; consumerRef: string }) {
    let consumer = await this.findConsumerByRef(d);
    if (!consumer) throw new ServiceError(notFoundError('consumer', d.consumerRef));

    return consumer;
  }

  async findConsumerByRef(d: { instance: Pick<Instance, 'oid'>; consumerRef: string }) {
    return await db.consumer.findFirst({
      where: { instanceOid: d.instance.oid, ref: d.consumerRef.trim(), deletedAt: null }
    });
  }

  async listConsumers(d: { parentRef?: string; cursor?: string; limit?: number }) {
    let limit = Math.min(Math.max(d.limit ?? maxListLimit, 1), maxListLimit);

    let consumers = await db.consumer.findMany({
      where: {
        deletedAt: null,
        parentRef: d.parentRef,
        id: d.cursor ? { gt: d.cursor } : undefined
      },
      orderBy: { id: 'asc' },
      take: limit,
      include: { instance: { select: { ref: true, organization: { select: { ref: true } } } } }
    });

    return {
      items: consumers,
      nextCursor: consumers.length == limit ? consumers[consumers.length - 1]!.id : null
    };
  }

  // Revokes the consumer's tokens and, through the event, disables its spend alerts. The row stays
  // so logs and exports keep the name.
  async deleteConsumerByRef(d: { instance: Instance; consumerRef: string }) {
    let deleted = await withTransaction(async db => {
      let consumers = await db.consumer.findMany({
        where: { instanceOid: d.instance.oid, ref: d.consumerRef, deletedAt: null },
        include: { instance: { select: { id: true } } }
      });
      if (!consumers.length) return [];

      let consumerOids = consumers.map(consumer => consumer.oid);
      let now = new Date();

      await db.consumer.updateMany({
        where: { oid: { in: consumerOids } },
        data: { deletedAt: now }
      });
      await db.gatewayToken.updateMany({
        where: { consumerOid: { in: consumerOids }, revokedAt: null },
        data: { revokedAt: now }
      });

      await Events.fire('access.consumers.deleted:after', { consumerOids });

      return consumers;
    });

    for (let consumer of deleted) {
      await getCachedGatewayToken.clearByTagAndWait(
        consumerCacheTag({ instanceId: consumer.instance.id, consumerRef: consumer.ref })
      );
    }

    return { deleted: deleted.length };
  }
}

export let consumerService = Service.create(
  'consumerService',
  () => new ConsumerServiceImpl()
).build();
