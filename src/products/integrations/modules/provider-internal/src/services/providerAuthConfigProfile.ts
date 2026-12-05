import { Service } from '@lowerdeck/service';
import {
  addAfterTransactionHook,
  type ProviderAuthConfig,
  withTransaction
} from '@metorial-subspace/db';
import type { ProviderAuthProfile } from '@metorial-subspace/provider-utils';
import { Fabric } from '@metorial/fabric';

let MAX_APPLY_ATTEMPTS = 3;

type StoredProfile = Pick<
  ProviderAuthConfig,
  | 'profileStatus'
  | 'profileSource'
  | 'profileUid'
  | 'profileEmail'
  | 'profileName'
  | 'profileImageUrl'
  | 'profileUpdatedAt'
>;

export let getProviderAuthConfigProfileData = (profile: ProviderAuthProfile | undefined) => {
  if (!profile) return {};

  return {
    profileStatus: profile.status,
    profileSource: profile.source ?? null,
    profileUid: profile.uid ?? null,
    profileEmail: profile.email ?? null,
    profileName: profile.name ?? null,
    profileImageUrl: profile.imageUrl ?? null,
    profileUpdatedAt: new Date()
  };
};

let clearedProfileData = () => ({
  profileStatus: null,
  profileSource: null,
  profileUid: null,
  profileEmail: null,
  profileName: null,
  profileImageUrl: null,
  profileUpdatedAt: new Date()
});

let isSameProfile = (current: StoredProfile, next: ProviderAuthProfile | null) =>
  current.profileStatus === (next?.status ?? null) &&
  current.profileSource === (next?.source ?? null) &&
  current.profileUid === (next?.uid ?? null) &&
  current.profileEmail === (next?.email ?? null) &&
  current.profileName === (next?.name ?? null) &&
  current.profileImageUrl === (next?.imageUrl ?? null);

// A resolved profile is only ever replaced by another resolved one; anything else
// (pending, unsupported, failed or nothing yet) yields to whatever comes next. A new
// credentials version may belong to a different account, so its profile always wins.
export let shouldReplaceProfile = (d: {
  current: StoredProfile;
  next: ProviderAuthProfile | null;
  observedAt?: Date;
  isNewVersion?: boolean;
}) => {
  if (d.isNewVersion) return !isSameProfile(d.current, d.next);

  if (d.current.profileStatus === 'resolved' && d.next?.status !== 'resolved') return false;
  if (
    d.observedAt &&
    d.current.profileUpdatedAt &&
    d.current.profileUpdatedAt > d.observedAt
  ) {
    return false;
  }

  return !isSameProfile(d.current, d.next);
};

class ProviderAuthConfigProfileServiceImpl {
  // `observedAt` is when the caller started reading the profile from the backend. A row
  // written after that already holds something at least as fresh, so the read is dropped.
  async applyProfile(d: {
    authConfig: Pick<ProviderAuthConfig, 'oid' | 'id'>;
    profile: ProviderAuthProfile | null;
    observedAt?: Date;
    isNewVersion?: boolean;
  }) {
    return await withTransaction(async db => {
      for (let attempt = 0; ; attempt++) {
        let current = await db.providerAuthConfig.findUniqueOrThrow({
          where: { oid: d.authConfig.oid }
        });

        if (
          !shouldReplaceProfile({
            current,
            next: d.profile,
            observedAt: d.observedAt,
            isNewVersion: d.isNewVersion
          })
        ) {
          return current;
        }

        let res = await db.providerAuthConfig.updateMany({
          where: { oid: current.oid, profileUpdatedAt: current.profileUpdatedAt },
          data: d.profile ? getProviderAuthConfigProfileData(d.profile) : clearedProfileData()
        });

        if (!res.count) {
          if (attempt + 1 >= MAX_APPLY_ATTEMPTS) {
            return await db.providerAuthConfig.findUniqueOrThrow({
              where: { oid: d.authConfig.oid }
            });
          }

          continue;
        }

        let authConfig = await db.providerAuthConfig.findUniqueOrThrow({
          where: { oid: current.oid }
        });

        let integrationInstanceProviders = await db.integrationInstanceProvider.findMany({
          where: { currentVersion: { authConfigOid: authConfig.oid } },
          select: { id: true }
        });

        addAfterTransactionHook(() =>
          Fabric.fire('provider.auth_config.profile_updated:after', {
            authConfigId: authConfig.id,
            integrationInstanceProviderIds: integrationInstanceProviders.map(
              provider => provider.id
            ),
            previousProfileUid: current.profileUid,
            profileUid: authConfig.profileUid
          })
        );

        return authConfig;
      }
    });
  }
}

export let providerAuthConfigProfileService = Service.create(
  'providerAuthConfigProfileService',
  () => new ProviderAuthConfigProfileServiceImpl()
).build();
