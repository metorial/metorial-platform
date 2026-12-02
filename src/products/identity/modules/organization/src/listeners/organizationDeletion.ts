import { Fabric } from '@metorial/fabric';
import { organizationDeletionEmailManyQueue } from '../queues/organizationDeletionEmail';

Fabric.listen('organization.deleted:after', async event => {
  await organizationDeletionEmailManyQueue.add({
    organizationId: event.organization.id,
    kind: 'deleted'
  });
});

Fabric.listen('organization.restored:after', async event => {
  await organizationDeletionEmailManyQueue.add({
    organizationId: event.organization.id,
    kind: 'restored'
  });
});
