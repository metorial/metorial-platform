import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { db, getId, withTransaction, type Instance } from '@mtsrc/ai-gateway-db';
import {
  consumerCacheTag,
  consumerGroupCacheTag,
  getCachedGatewayToken
} from '../lib/tokenCache';

let maxMembersPerSync = 10_000;
let maxListLimit = 500;

export let consumerGroupInclude = { _count: { select: { members: true } } } as const;

export type GroupMemberInput = { ref: string; parentRef: string; name: string; email: string };

let uniqueMembers = (members: GroupMemberInput[]) => [
  ...new Map(members.map(member => [member.ref, member])).values()
];

// Mirrors the platform's consumer groups so rulesets can be assigned to them. The platform owns
// the groups; the gateway only keeps the ref, name and member list it was last sent.
class ConsumerGroupServiceImpl {
  async ensureGroup(d: {
    instance: Pick<Instance, 'oid'>;
    input: { ref: string; name: string; ssoManaged?: boolean };
  }) {
    return await db.consumerGroup.upsert({
      where: { instanceOid_ref: { instanceOid: d.instance.oid, ref: d.input.ref } },
      create: {
        ...getId('consumerGroup'),
        ref: d.input.ref,
        name: d.input.name,
        ssoManaged: d.input.ssoManaged ?? false,
        instanceOid: d.instance.oid
      },
      update: { name: d.input.name, ssoManaged: d.input.ssoManaged, deletedAt: null },
      include: consumerGroupInclude
    });
  }

  async getGroupByRef(d: { instance: Pick<Instance, 'oid'>; groupRef: string }) {
    let group = await db.consumerGroup.findFirst({
      where: { instanceOid: d.instance.oid, ref: d.groupRef, deletedAt: null },
      include: consumerGroupInclude
    });
    if (!group) throw new ServiceError(notFoundError('consumer_group', d.groupRef));

    return group;
  }

  async listGroups(d: { instance: Pick<Instance, 'oid'>; refs?: string[] }) {
    return await db.consumerGroup.findMany({
      where: {
        instanceOid: d.instance.oid,
        deletedAt: null,
        ref: d.refs?.length ? { in: d.refs } : undefined
      },
      orderBy: { name: 'asc' },
      include: consumerGroupInclude
    });
  }

  // Every mirrored group across instances, for the platform's daily membership reconcile.
  async listAllGroups(d: { cursor?: string; limit?: number }) {
    let limit = Math.min(Math.max(d.limit ?? maxListLimit, 1), maxListLimit);

    let groups = await db.consumerGroup.findMany({
      where: { deletedAt: null, id: d.cursor ? { gt: d.cursor } : undefined },
      orderBy: { id: 'asc' },
      take: limit,
      include: { instance: { select: { ref: true, organization: { select: { ref: true } } } } }
    });

    return {
      items: groups,
      nextCursor: groups.length == limit ? groups[groups.length - 1]!.id : null
    };
  }

  // Replaces the member list. Members the gateway has not mirrored yet are mirrored here, so a
  // ruleset assigned to the group already applies to their first token.
  async syncMembers(d: {
    instance: Instance;
    input: { ref: string; name: string; ssoManaged?: boolean; members: GroupMemberInput[] };
  }) {
    let members = uniqueMembers(d.input.members).slice(0, maxMembersPerSync);
    let group = await this.ensureGroup({ instance: d.instance, input: d.input });

    let changed = await withTransaction(async db => {
      let consumers = await this.mirrorConsumers({ instance: d.instance, members });
      let current = await db.consumerGroupMember.findMany({
        where: { groupOid: group.oid },
        select: { consumerOid: true, consumer: { select: { ref: true } } }
      });

      let wanted = new Set(consumers.map(consumer => consumer.oid));
      let existing = new Set(current.map(member => member.consumerOid));

      let added = consumers.filter(consumer => !existing.has(consumer.oid));
      let removed = current.filter(member => !wanted.has(member.consumerOid));

      if (removed.length) {
        await db.consumerGroupMember.deleteMany({
          where: {
            groupOid: group.oid,
            consumerOid: { in: removed.map(member => member.consumerOid) }
          }
        });
      }
      if (added.length) {
        await db.consumerGroupMember.createMany({
          data: added.map(consumer => ({ groupOid: group.oid, consumerOid: consumer.oid })),
          skipDuplicates: true
        });
      }

      await db.consumerGroup.update({
        where: { oid: group.oid },
        data: { membersSyncedAt: new Date() }
      });

      return [...added.map(consumer => consumer.ref), ...removed.map(m => m.consumer.ref)];
    });

    await getCachedGatewayToken.clearByTagAndWait(consumerGroupCacheTag(group.id));
    await this.clearConsumerCaches({ instance: d.instance, consumerRefs: changed });

    return await this.getGroupByRef({ instance: d.instance, groupRef: group.ref });
  }

  // Sets which mirrored groups one consumer belongs to, after the platform changed that person's
  // groups. `groupRefs` may name groups the gateway doesn't mirror; those are ignored.
  async setConsumerMemberships(d: {
    instance: Instance;
    consumer: GroupMemberInput;
    groupRefs: string[];
  }) {
    let groups = d.groupRefs.length
      ? await db.consumerGroup.findMany({
          where: { instanceOid: d.instance.oid, ref: { in: d.groupRefs }, deletedAt: null },
          select: { oid: true }
        })
      : [];

    let consumer = await db.consumer.findUnique({
      where: { instanceOid_ref: { instanceOid: d.instance.oid, ref: d.consumer.ref } },
      select: { oid: true }
    });
    if (!consumer && !groups.length) return { changed: false };

    let changed = await withTransaction(async db => {
      let [mirrored] = consumer
        ? [consumer]
        : await this.mirrorConsumers({ instance: d.instance, members: [d.consumer] });
      let wanted = new Set(groups.map(group => group.oid));

      let current = await db.consumerGroupMember.findMany({
        where: { consumerOid: mirrored!.oid },
        select: { groupOid: true }
      });
      let existing = new Set(current.map(member => member.groupOid));

      let removed = current.filter(member => !wanted.has(member.groupOid));
      let added = groups.filter(group => !existing.has(group.oid));

      if (removed.length) {
        await db.consumerGroupMember.deleteMany({
          where: {
            consumerOid: mirrored!.oid,
            groupOid: { in: removed.map(member => member.groupOid) }
          }
        });
      }
      if (added.length) {
        await db.consumerGroupMember.createMany({
          data: added.map(group => ({ groupOid: group.oid, consumerOid: mirrored!.oid })),
          skipDuplicates: true
        });
      }

      return removed.length + added.length > 0;
    });

    if (changed) {
      await this.clearConsumerCaches({ instance: d.instance, consumerRefs: [d.consumer.ref] });
    }

    return { changed };
  }

  // Soft-deletes the group so its assignments stop applying but can be told apart in history.
  async deleteGroup(d: { instance: Instance; groupRef: string }) {
    let group = await db.consumerGroup.findFirst({
      where: { instanceOid: d.instance.oid, ref: d.groupRef, deletedAt: null }
    });
    if (!group) return null;

    await db.consumerGroup.update({
      where: { oid: group.oid },
      data: { deletedAt: new Date() }
    });
    await getCachedGatewayToken.clearByTagAndWait(consumerGroupCacheTag(group.id));

    return group;
  }

  // Creates the consumers the gateway hasn't seen; existing ones are kept up to date by the
  // consumer sync, not here.
  private async mirrorConsumers(d: {
    instance: Pick<Instance, 'oid'>;
    members: GroupMemberInput[];
  }) {
    if (!d.members.length) return [];

    let refs = d.members.map(member => member.ref);
    let existing = await db.consumer.findMany({
      where: { instanceOid: d.instance.oid, ref: { in: refs } },
      select: { ref: true }
    });
    let known = new Set(existing.map(consumer => consumer.ref));

    let missing = d.members.filter(member => !known.has(member.ref));
    if (missing.length) {
      await db.consumer.createMany({
        data: missing.map(member => ({
          ...getId('consumer'),
          ref: member.ref,
          parentRef: member.parentRef,
          name: member.name,
          email: member.email,
          instanceOid: d.instance.oid
        })),
        skipDuplicates: true
      });
    }

    return await db.consumer.findMany({
      where: { instanceOid: d.instance.oid, ref: { in: refs }, deletedAt: null },
      select: { oid: true, ref: true }
    });
  }

  private async clearConsumerCaches(d: {
    instance: Pick<Instance, 'id'>;
    consumerRefs: string[];
  }) {
    // Cached tokens of new members don't carry the group's tag yet.
    for (let consumerRef of d.consumerRefs) {
      await getCachedGatewayToken.clearByTagAndWait(
        consumerCacheTag({ instanceId: d.instance.id, consumerRef })
      );
    }
  }
}

export let consumerGroupService = Service.create(
  'consumerGroupService',
  () => new ConsumerGroupServiceImpl()
).build();
