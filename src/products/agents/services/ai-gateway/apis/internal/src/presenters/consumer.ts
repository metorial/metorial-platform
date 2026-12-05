import type { Consumer } from '@mtsrc/ai-gateway-db';

export let consumerPresenter = (consumer: Consumer) => ({
  object: 'ai_gateway#consumer',

  id: consumer.id,
  ref: consumer.ref,
  parentRef: consumer.parentRef,
  name: consumer.name,
  email: consumer.email,

  deletedAt: consumer.deletedAt,
  createdAt: consumer.createdAt,
  updatedAt: consumer.updatedAt
});

export let consumerListItemPresenter = (
  consumer: Consumer & { instance: { ref: string; organization: { ref: string } } }
) => ({
  ...consumerPresenter(consumer),

  instanceRef: consumer.instance.ref,
  organizationRef: consumer.instance.organization.ref
});
