import type { PurgeModelRule } from '@metorial/db-purge';

let CARGO_REFERENCE_CHECK_DELAY_MS = 5 * 60 * 1000;

let collectKeys = (rows: Record<string, unknown>[], field: string) =>
  rows.flatMap(row => {
    let value = row[field];
    return typeof value === 'string' && value ? [value] : [];
  });

// Cargo objects are content-addressed and shared, and the guarded delete skips any key that an
// active File still references. The rows of this page are still active when the hook runs, so the
// check is deferred until after they are gone instead of being run inline.
let cargoFile: PurgeModelRule['beforeDelete'] = async rows => {
  let keys = [...new Set(collectKeys(rows, 'storeId'))];
  if (!keys.length) return;

  let { cargoObjectDelete, getCargoFilesBucketName } = await import('@metorial/module-file');
  await cargoObjectDelete.queue.add(
    { bucket: getCargoFilesBucketName(), keys },
    { delay: CARGO_REFERENCE_CHECK_DELAY_MS }
  );
};

let systemEvent: PurgeModelRule['beforeDelete'] = async rows => {
  let keys = collectKeys(rows, 'payloadStorageKey');
  if (!keys.length) return;

  let { auditingObjectDelete, getEventPayloadsBucketName } =
    await import('@metorial/module-event-tracker');
  await auditingObjectDelete.enqueue(getEventPayloadsBucketName(), keys);
};

let eventDeliveryAttempt: PurgeModelRule['beforeDelete'] = async rows => {
  let keys = collectKeys(rows, 'detailsStorageKey');
  if (!keys.length) return;

  let [{ auditingObjectDelete }, { getDeliveryPayloadsBucketName }] = await Promise.all([
    import('@metorial/module-event-tracker'),
    import('@metorial/module-event-delivery')
  ]);
  await auditingObjectDelete.enqueue(getDeliveryPayloadsBucketName(), keys);
};

let chatEvent: PurgeModelRule['beforeDelete'] = async rows => {
  let keys = collectKeys(rows, 'payloadStorageKey');
  if (!keys.length) return;

  let { auditingObjectDelete, getChatEventPayloadsBucketName } =
    await import('@metorial/module-event-tracker');
  await auditingObjectDelete.enqueue(getChatEventPayloadsBucketName(), keys);
};

let sessionMessage: PurgeModelRule['beforeDelete'] = async rows => {
  let keys = rows.flatMap(row =>
    row.isOffloadedToStorage && typeof row.id === 'string' ? [`msg/${row.id}/data`] : []
  );
  if (!keys.length) return;

  let [{ tenantLogRetentionStorageCleanupQueue }, { sessionMessageBucketRecord }] =
    await Promise.all([
      import('@metorial-subspace/module-tenant'),
      import('@metorial-subspace/connection-utils')
    ]);
  await tenantLogRetentionStorageCleanupQueue.enqueue(sessionMessageBucketRecord.bucket, keys);
};

export let coreObjectRules: Record<string, PurgeModelRule> = {
  File: { beforeDelete: cargoFile },
  SystemEvent: { beforeDelete: systemEvent },
  EventDeliveryAttempt: { beforeDelete: eventDeliveryAttempt }
};

export let integrationsObjectRules: Record<string, PurgeModelRule> = {
  SessionMessage: { beforeDelete: sessionMessage },
  ChatEvent: { beforeDelete: chatEvent }
};
