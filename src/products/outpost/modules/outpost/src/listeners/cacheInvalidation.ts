import { addAwaitedAfterTransactionHook, db } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import {
  cachedCredentialLookup,
  cachedInstanceAccessGrant,
  cachedInstanceAuthorization,
  cachedManifest,
  cachedVerificationKey,
  outpostAccessTag,
  outpostCredentialTag,
  outpostInstanceTag,
  outpostTag,
  outpostTokenKeyPairTag
} from '../lib/cache';

type TaggedCache = { clearByTagAndWait: (tag: string) => Promise<void> };

// Clearing before commit would let a concurrent lookup re-cache the old rows for the full TTL.
let clearAfterCommit = (clears: [TaggedCache, string][]) =>
  addAwaitedAfterTransactionHook(async () => {
    for (let [cache, tag] of clears) {
      await cache
        .clearByTagAndWait(tag)
        .catch(error => console.error('Outpost cache invalidation failed', error));
    }
  });

let outpostClears = (outpostId: string): [TaggedCache, string][] => [
  [cachedCredentialLookup, outpostTag(outpostId)],
  [cachedInstanceAccessGrant, outpostTag(outpostId)],
  [cachedInstanceAuthorization, outpostTag(outpostId)],
  [cachedManifest, outpostTag(outpostId)]
];

let clearOutpost = (outpostId: string) => clearAfterCommit(outpostClears(outpostId));

let clearOutpostsWithAccess = (where: {
  organizationOid?: bigint;
  projectOid?: bigint;
  instanceOid?: bigint;
}) =>
  addAwaitedAfterTransactionHook(async () => {
    let access = await db.outpostAccess.findMany({
      where,
      select: { outpost: { select: { id: true } } },
      distinct: ['outpostOid']
    });

    for (let [cache, tag] of access.flatMap(entry => outpostClears(entry.outpost.id))) {
      await cache
        .clearByTagAndWait(tag)
        .catch(error => console.error('Outpost cache invalidation failed', error));
    }
  });

let clearCredential = (credentialId: string) =>
  clearAfterCommit([
    [cachedCredentialLookup, outpostCredentialTag(credentialId)],
    [cachedInstanceAuthorization, outpostCredentialTag(credentialId)]
  ]);

let clearInstance = (outpostId: string, identifier: string) =>
  clearAfterCommit([[cachedInstanceAuthorization, outpostInstanceTag(outpostId, identifier)]]);

export let registerOutpostCacheInvalidation = () => {
  for (let event of [
    'outpost.updated:after',
    'outpost.disabled:after',
    'outpost.enabled:after',
    'outpost.deleted:after'
  ] as const) {
    Fabric.listen(event, async ({ outpost }) => clearOutpost(outpost.id));
  }

  Fabric.listen('outpost_access.updated:after', async ({ outpost }) =>
    clearAfterCommit([
      [cachedManifest, outpostAccessTag(outpost.id)],
      [cachedInstanceAccessGrant, outpostAccessTag(outpost.id)],
      [cachedInstanceAuthorization, outpostTag(outpost.id)]
    ])
  );

  Fabric.listen('outpost_credential.created:after', async ({ credential }) =>
    clearCredential(credential.id)
  );

  for (let event of [
    'outpost_credential.disabled:after',
    'outpost_credential.deleted:after',
    'outpost_credential.expired:after'
  ] as const) {
    Fabric.listen(event, async ({ credential }) => clearCredential(credential.id));
  }

  Fabric.listen('outpost_instance.registered:after', async ({ outpost, instance }) =>
    clearInstance(outpost.id, instance.identifier)
  );

  for (let event of [
    'outpost_instance.deactivated:after',
    'outpost_instance.deleted:after'
  ] as const) {
    Fabric.listen(event, async ({ outpost, instance }) =>
      clearInstance(outpost.id, instance.identifier)
    );
  }

  for (let event of [
    'outpost_token_key_pair.replaced:after',
    'outpost_token_key_pair.expired:after'
  ] as const) {
    Fabric.listen(event, async ({ keyPair }) =>
      clearAfterCommit([[cachedVerificationKey, outpostTokenKeyPairTag(keyPair.id)]])
    );
  }

  for (let event of [
    'organization.deleted:after',
    'organization.restored:after',
    'organization.banned:after',
    'organization.unbanned:after',
    'organization.purged:after'
  ] as const) {
    Fabric.listen(event, async ({ organization }) =>
      clearOutpostsWithAccess({ organizationOid: organization.oid })
    );
  }

  for (let event of [
    'organization.project.deleted:after',
    'organization.project.restored:after',
    'organization.project.purged:after'
  ] as const) {
    Fabric.listen(event, async ({ project }) =>
      clearOutpostsWithAccess({ projectOid: project.oid })
    );
  }

  for (let event of [
    'organization.project.instance.deleted:after',
    'organization.project.instance.restored:after',
    'organization.project.instance.purged:after'
  ] as const) {
    Fabric.listen(event, async ({ instance }) =>
      clearOutpostsWithAccess({ instanceOid: instance.oid })
    );
  }
};
