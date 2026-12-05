import type { ProviderAuthProfile } from '@metorial-subspace/provider-utils';

export interface ShuttleAuthConfigProfileFields {
  profile?: {
    id: string;
    source: 'userinfo' | 'id_token' | 'access_token' | null;
    email: string | null;
    name: string | null;
    imageUrl: string | null;
  } | null;
  profileStatus?: 'resolved' | 'unsupported';
}

// A Shuttle deployed before profiles existed sends neither field. Nothing is stored then, so
// the profile backfill still picks the config up once Shuttle reports it.
export let mapShuttleAuthConfigProfile = (
  config: ShuttleAuthConfigProfileFields
): ProviderAuthProfile | undefined => {
  if (config.profileStatus === undefined) return undefined;

  let uid = config.profile?.id?.trim();
  if (config.profileStatus != 'resolved' || !config.profile || !uid) {
    return { status: 'unsupported' };
  }

  return {
    status: 'resolved',
    source: config.profile.source ?? 'userinfo',
    uid,
    email: config.profile.email ?? undefined,
    name: config.profile.name ?? undefined,
    imageUrl: config.profile.imageUrl ?? undefined
  };
};
