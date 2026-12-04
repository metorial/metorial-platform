import { Service } from '@lowerdeck/service';
import {
  addAfterTransactionHook,
  type ProviderAuthConfig,
  withTransaction
} from '@metorial-subspace/db';
import type { ProviderAuthProfile } from '@metorial-subspace/provider-utils';
import { Fabric } from '@metorial/fabric';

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

class ProviderAuthConfigProfileServiceImpl {
  async applyProfile(d: {
    authConfig: Pick<ProviderAuthConfig, 'oid' | 'id'>;
    profile: ProviderAuthProfile;
  }) {
    return await withTransaction(async db => {
      let previous = await db.providerAuthConfig.findUniqueOrThrow({
        where: { oid: d.authConfig.oid },
        select: { profileUid: true }
      });

      let authConfig = await db.providerAuthConfig.update({
        where: { oid: d.authConfig.oid },
        data: getProviderAuthConfigProfileData(d.profile)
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
          previousProfileUid: previous.profileUid,
          profileUid: authConfig.profileUid
        })
      );

      return authConfig;
    });
  }
}

export let providerAuthConfigProfileService = Service.create(
  'providerAuthConfigProfileService',
  () => new ProviderAuthConfigProfileServiceImpl()
).build();
