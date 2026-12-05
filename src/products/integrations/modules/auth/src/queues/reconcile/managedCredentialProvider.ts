import { createBackfill } from '@lowerdeck/backfill';
import { QueueRetryError, createQueue } from '@lowerdeck/queue';
import { db } from '@metorial-subspace/db';
import { env } from '../../env';
import { reconcileAllTenantsManagedBackingsQueue } from './tenantManagedBackings';

let managedCredentialProviderWhere = { providerOid: null };

let getManagedCredentialProviderReconcileUpdate = (managedCredentials: {
  providerOid: bigint | null;
  providerAuthMethodGlobalOid: bigint | null;
  name: string | null;
  description: string | null;
  metadata: unknown;
  initialProviderAuthMethod: {
    providerOid: bigint;
    globalOid: bigint;
  };
  providerAuthCredentials: {
    name: string | null;
    description: string | null;
    metadata: unknown;
  } | null;
}) => {
  let updateData: {
    providerOid?: bigint;
    providerAuthMethodGlobalOid?: bigint;
    name?: string | null;
    description?: string | null;
    metadata?: unknown;
  } = {};

  if (!managedCredentials.providerOid) {
    updateData.providerOid = managedCredentials.initialProviderAuthMethod.providerOid;
  }

  if (!managedCredentials.providerAuthMethodGlobalOid) {
    updateData.providerAuthMethodGlobalOid =
      managedCredentials.initialProviderAuthMethod.globalOid;
  }

  if (
    managedCredentials.name == null &&
    managedCredentials.providerAuthCredentials?.name != null
  ) {
    updateData.name = managedCredentials.providerAuthCredentials.name;
  }

  if (
    managedCredentials.description == null &&
    managedCredentials.providerAuthCredentials?.description != null
  ) {
    updateData.description = managedCredentials.providerAuthCredentials.description;
  }

  if (
    managedCredentials.metadata == null &&
    managedCredentials.providerAuthCredentials?.metadata != null
  ) {
    updateData.metadata = managedCredentials.providerAuthCredentials.metadata;
  }

  return Object.keys(updateData).length > 0 ? updateData : null;
};

let reconcileManagedCredentialProvider = async (managedProviderAuthCredentialsId: string) => {
  let managedCredentials = await db.managedProviderAuthCredentials.findUnique({
    where: { id: managedProviderAuthCredentialsId },
    include: {
      solution: { select: { id: true } },
      initialProviderAuthMethod: true,
      providerAuthCredentials: true
    }
  });
  if (!managedCredentials) throw new QueueRetryError();

  let updateData = getManagedCredentialProviderReconcileUpdate(managedCredentials);

  if (updateData) {
    await db.managedProviderAuthCredentials.update({
      where: { oid: managedCredentials.oid },
      data: updateData
    });
  }

  await reconcileAllTenantsManagedBackingsQueue.add(
    { solutionId: managedCredentials.solution.id },
    { id: `all-tenants-${managedCredentials.id}` }
  );
};

export let reconcileManagedCredentialProviderSingleQueue = createQueue<{
  managedProviderAuthCredentialsId: string;
}>({
  name: 'sub/auth/reconcile/mng/provider/single',
  redisUrl: env.service.REDIS_URL,
  workerOpts: {
    concurrency: 10
  }
});

export let reconcileManagedCredentialProviderSingleQueueProcessor =
  reconcileManagedCredentialProviderSingleQueue.process(async data => {
    await reconcileManagedCredentialProvider(data.managedProviderAuthCredentialsId);
  });

export let reconcileManagedCredentialProviderBackfill = createBackfill({
  db,
  key: 'sub/auth/reconcile/mng/provider/v1',
  redisUrl: env.service.REDIS_URL,
  start: 'manual',
  item: { concurrency: 10 },
  scan: async ({ cursor, take }) => ({
    items: await db.managedProviderAuthCredentials.findMany({
      where: {
        ...managedCredentialProviderWhere,
        id: cursor ? { gt: cursor } : undefined
      },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    })
  }),
  count: () =>
    db.managedProviderAuthCredentials.count({ where: managedCredentialProviderWhere }),
  remaining: () =>
    db.managedProviderAuthCredentials.count({ where: managedCredentialProviderWhere }),
  process: async item => {
    await reconcileManagedCredentialProvider(item.id);
  }
});

export let startManagedCredentialProviderReconciliation = () =>
  reconcileManagedCredentialProviderBackfill.start();
