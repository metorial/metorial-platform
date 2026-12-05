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
  isSlateProfileResolvable,
  type SlateProfileState,
  toStoredProviderAuthProfile
} from './profileMapping';

let GET_MANY_CHUNK_SIZE = 100;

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

      if (isSlateProfileResolvable(config.profileStatus)) {
        await slates.slateAuthConfig.resolveProfile({
          tenantId: slateTenantId,
          slateAuthConfigId: config.id,
          timeoutMs: 0
        });
      }

      fetched.set(authConfigId, stored);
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
