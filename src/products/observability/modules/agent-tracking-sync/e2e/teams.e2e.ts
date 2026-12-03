import { eventually, useOrganization } from '@metorial/e2e';
import {
  createConsumerGroup,
  setGroupMembership,
  teamMemberIds,
  trackedConsumer,
  trackedTeam
} from '@metorial/agent-tracking-e2e';
import { loadOrganizationFixture } from '@metorial/e2e/db';
import { consumerGroupService } from '@metorial/module-consumer-core';
import { describe, expect, it } from 'vitest';
import '../src';

let waitOpts = { timeoutMs: 90_000, intervalMs: 1_000 };

describe('module-agent-tracking-sync teams', () => {
  let org = useOrganization();

  it('syncs a group as a team, keeps its members in step and archives it with the group', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    let { consumerSurface, consumerGroup, members } = await createConsumerGroup(fixture, {
      members: 2
    });
    let [kept, removed] = members;

    for (let member of members) {
      await setGroupMembership(fixture, {
        consumerGroup,
        consumerProfile: member.consumerProfile,
        member: true
      });
    }

    let userIds = async (consumers: { id: string }[]) =>
      (await Promise.all(consumers.map(consumer => trackedConsumer(org.ids, consumer.id))))
        .map(user => user.id)
        .sort();

    let team = await eventually(async () => {
      let team = await trackedTeam(org.ids, consumerGroup.id);
      expect(team).toMatchObject({
        kind: 'team',
        name: consumerGroup.name,
        status: 'managed'
      });
      expect(await teamMemberIds(org.ids, team.id)).toEqual(
        await userIds([kept!.consumer, removed!.consumer])
      );

      return team;
    }, waitOpts);

    await setGroupMembership(fixture, {
      consumerGroup,
      consumerProfile: removed!.consumerProfile,
      member: false
    });

    await eventually(
      async () =>
        expect(await teamMemberIds(org.ids, team.id)).toEqual(await userIds([kept!.consumer])),
      waitOpts
    );

    await consumerGroupService.deleteConsumerGroup({
      organization: fixture.organization,
      consumerSurface,
      consumerGroup,
      auditScope: fixture.auditScope
    });

    await eventually(async () => {
      expect((await trackedTeam(org.ids, consumerGroup.id)).status).toBe('archived');
      expect(await teamMemberIds(org.ids, team.id)).toEqual([]);
    }, waitOpts);
  }, 300_000);
});
