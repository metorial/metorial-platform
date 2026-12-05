import { delay } from '@lowerdeck/delay';
import { db } from '@metorial-subspace/db';
import type {
  ProviderAuthConfigProfilesParam,
  ProviderAuthConfigProfilesRes,
  ProviderAuthProfile
} from '@metorial-subspace/provider-utils';
import { getTenantForSlates, slates } from '../client';
import {
  chunkArray,
  isProfileDowngrade,
  type SlateProfileState,
  toProviderAuthProfile,
  toStoredProviderAuthProfile
} from './profileMapping';

let RESOLVE_PROFILE_TIMEOUT_MS = 3000;
let RESOLVE_PROFILE_DEADLINE_MS = 4500;
let GET_MANY_CHUNK_SIZE = 100;
let MAX_INLINE_RESOLVES_PER_BATCH = 10;

type SlateAuthConfigRecord = Awaited<ReturnType<typeof slates.slateAuthConfig.get>>;

let tryResolveProfile = async (d: {
  slateTenantId: string;
  slateAuthConfigId: string;
}): Promise<SlateAuthConfigRecord | null> => {
  try {
    return await Promise.race([
      slates.slateAuthConfig.resolveProfile({
        tenantId: d.slateTenantId,
        slateAuthConfigId: d.slateAuthConfigId,
        timeoutMs: RESOLVE_PROFILE_TIMEOUT_MS
      }),
      delay(RESOLVE_PROFILE_DEADLINE_MS).then(() => null)
    ]);
  } catch (err) {
    console.warn(`SLATES.profile.resolve.failed cfg:${d.slateAuthConfigId}`, err);
    return null;
  }
};

// Entries that can't be read from Slates are left out, so the caller keeps the row
// unbackfilled and picks it up again on a later run.
export let getManySlateAuthConfigProfiles = async (
  data: ProviderAuthConfigProfilesParam
): Promise<ProviderAuthConfigProfilesRes> => {
  let profiles = new Map<string, ProviderAuthProfile>();
  let startedAt = new Date();

  let slateAuthConfigOids = data.authConfigs
    .map(entry => entry.authConfigVersion.slateAuthConfigOid)
    .filter((oid): oid is bigint => oid !== null && oid !== undefined);
  if (!slateAuthConfigOids.length) return { profiles };

  let slateRows = await db.slateAuthConfig.findMany({
    where: { oid: { in: slateAuthConfigOids } },
    select: { oid: true, id: true }
  });
  let slateIdByOid = new Map(slateRows.map(row => [row.oid, row.id]));

  let authConfigIdBySlateId = new Map<string, string>();
  for (let entry of data.authConfigs) {
    let oid = entry.authConfigVersion.slateAuthConfigOid;
    let slateId = oid ? slateIdByOid.get(oid) : undefined;
    if (slateId) authConfigIdBySlateId.set(slateId, entry.authConfig.id);
  }
  if (!authConfigIdBySlateId.size) return { profiles };

  let slateTenantId = (await getTenantForSlates(data.tenant)).id;

  let fetched = new Map<string, ProviderAuthProfile>();
  let inlineResolves = 0;

  for (let slateAuthConfigIds of chunkArray(
    [...authConfigIdBySlateId.keys()],
    GET_MANY_CHUNK_SIZE
  )) {
    let configs = await slates.slateAuthConfig.getMany({
      tenantId: slateTenantId,
      slateAuthConfigIds
    });

    for (let config of configs) {
      let authConfigId = authConfigIdBySlateId.get(config.id);
      if (!authConfigId) continue;

      // Skipping would leave the row unbackfilled for good; failing retries it once the hub
      // reports profiles.
      let stored = toStoredProviderAuthProfile(config);
      if (!stored) throw new Error('Slates hub does not report auth config profiles yet');

      if (config.profileStatus !== 'pending' || inlineResolves >= MAX_INLINE_RESOLVES_PER_BATCH) {
        fetched.set(authConfigId, stored);
        continue;
      }
      inlineResolves++;

      // Still pending afterwards is stored as pending; the hub's profile_updated event
      // delivers the result once it has one.
      let resolved = await tryResolveProfile({ slateTenantId, slateAuthConfigId: config.id });
      fetched.set(authConfigId, resolved ? toProviderAuthProfile(resolved) : stored);
    }
  }
  if (!fetched.size) return { profiles };

  // Anything written after this read started (creation, a profile_updated event) is at
  // least as fresh as what we fetched, so it wins.
  let current = await db.providerAuthConfig.findMany({
    where: { id: { in: [...fetched.keys()] } },
    select: {
      id: true,
      profileStatus: true,
      profileSource: true,
      profileUid: true,
      profileEmail: true,
      profileName: true,
      profileImageUrl: true,
      profileUpdatedAt: true
    }
  });

  for (let row of current) {
    let profile = fetched.get(row.id);
    if (!profile) continue;
    if (row.profileUpdatedAt && row.profileUpdatedAt >= startedAt) continue;
    if (isProfileDowngrade(row, profile)) continue;

    profiles.set(row.id, profile);
  }

  return { profiles };
};
