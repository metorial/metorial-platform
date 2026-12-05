import type { ProviderAuthProfile } from '@metorial-subspace/provider-utils';

export type SlateProfileStatus = 'pending' | 'resolved' | 'unsupported' | 'failed';

export interface SlateProfileState {
  profileStatus: SlateProfileStatus;
  profile: {
    id: string | null;
    email: string | null;
    name: string | null;
    imageUrl: string | null;
  } | null;
}

export interface StoredProfileState {
  profileStatus: SlateProfileStatus | null;
  profileSource: string | null;
  profileUid: string | null;
  profileEmail: string | null;
  profileName: string | null;
  profileImageUrl: string | null;
}

export let isSlateProfileResolvable = (status: SlateProfileStatus) =>
  status === 'pending' || status === 'failed';

// A hub deployed before profiles existed sends no status; nothing is stored then, so the
// profile backfill picks the config up later.
export let toStoredProviderAuthProfile = (config: Partial<SlateProfileState>) =>
  config.profileStatus ? toProviderAuthProfile(config as SlateProfileState) : undefined;

export let toProviderAuthProfile = (config: SlateProfileState): ProviderAuthProfile => {
  if (config.profileStatus !== 'resolved' || !config.profile) {
    return {
      status: config.profileStatus === 'resolved' ? 'pending' : config.profileStatus,
      source: 'slates'
    };
  }

  return {
    status: 'resolved',
    source: 'slates',
    uid: config.profile.id ?? undefined,
    email: config.profile.email ?? undefined,
    name: config.profile.name ?? undefined,
    imageUrl: config.profile.imageUrl ?? undefined
  };
};

export let isSameProfile = (current: StoredProfileState, next: ProviderAuthProfile) =>
  current.profileStatus === next.status &&
  current.profileSource === (next.source ?? null) &&
  current.profileUid === (next.uid ?? null) &&
  current.profileEmail === (next.email ?? null) &&
  current.profileName === (next.name ?? null) &&
  current.profileImageUrl === (next.imageUrl ?? null);

export let isProfileDowngrade = (current: StoredProfileState, next: ProviderAuthProfile) =>
  current.profileStatus === 'resolved' && next.status !== 'resolved';

export let shouldApplyProfile = (current: StoredProfileState, next: ProviderAuthProfile) =>
  !isProfileDowngrade(current, next) && !isSameProfile(current, next);

export let chunkArray = <T>(items: T[], size: number) => {
  let chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
};
