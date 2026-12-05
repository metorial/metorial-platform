import { db } from '@mtsrc/ai-gateway-db';
import { Events } from '@mtsrc/ai-gateway-events';

Events.listen('access.consumers.deleted:after', async ({ consumerOids }) => {
  await db.limitAlert.updateMany({
    where: {
      limit: { ruleset: { ownerConsumerOid: { in: consumerOids } } },
      enabled: true
    },
    data: { enabled: false }
  });
});

Events.listen('limits.limit.updated:after', async ({ limitOid }) => {
  await db.limitAlert.updateMany({
    where: { limitOid },
    data: { nextEvaluateAt: null }
  });
});
