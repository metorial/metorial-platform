import type { ConsumerGroup } from '@mtsrc/ai-gateway-db';

export let consumerGroupPresenter = (
  group: ConsumerGroup & { _count: { members: number } }
) => ({
  object: 'ai_gateway#consumer_group',

  id: group.id,
  ref: group.ref,
  name: group.name,
  ssoManaged: group.ssoManaged,
  memberCount: group._count.members,
  membersSyncedAt: group.membersSyncedAt,

  createdAt: group.createdAt,
  updatedAt: group.updatedAt
});
