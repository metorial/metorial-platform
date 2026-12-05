import { describe, expect, it } from 'vitest';
import {
  chunkArray,
  isSlateProfileResolvable,
  shouldApplyProfile,
  type StoredProfileState,
  toProviderAuthProfile
} from './profileMapping';

let emptyStored: StoredProfileState = {
  profileStatus: null,
  profileSource: null,
  profileUid: null,
  profileEmail: null,
  profileName: null,
  profileImageUrl: null
};

let resolvedStored: StoredProfileState = {
  profileStatus: 'resolved',
  profileSource: 'slates',
  profileUid: 'u_1',
  profileEmail: 'a@example.com',
  profileName: 'A',
  profileImageUrl: null
};

describe('toProviderAuthProfile', () => {
  it('maps a resolved slates profile with source slates', () => {
    expect(
      toProviderAuthProfile({
        profileStatus: 'resolved',
        profile: { id: 'u_1', email: 'a@example.com', name: 'A', imageUrl: null }
      })
    ).toEqual({
      status: 'resolved',
      source: 'slates',
      uid: 'u_1',
      email: 'a@example.com',
      name: 'A',
      imageUrl: undefined
    });
  });

  it('passes through non-resolved statuses without identity fields', () => {
    for (let status of ['pending', 'unsupported', 'failed'] as const) {
      expect(
        toProviderAuthProfile({
          profileStatus: status,
          profile: { id: 'stale', email: null, name: null, imageUrl: null }
        })
      ).toEqual({ status, source: 'slates' });
    }
  });

  it('treats a resolved status without profile data as pending', () => {
    expect(toProviderAuthProfile({ profileStatus: 'resolved', profile: null })).toEqual({
      status: 'pending',
      source: 'slates'
    });
  });
});

describe('isSlateProfileResolvable', () => {
  it('only resolves pending and failed configs', () => {
    expect(isSlateProfileResolvable('pending')).toBe(true);
    expect(isSlateProfileResolvable('failed')).toBe(true);
    expect(isSlateProfileResolvable('resolved')).toBe(false);
    expect(isSlateProfileResolvable('unsupported')).toBe(false);
  });
});

describe('shouldApplyProfile', () => {
  it('applies any status to an unbackfilled row', () => {
    expect(shouldApplyProfile(emptyStored, { status: 'pending', source: 'slates' })).toBe(
      true
    );
  });

  it('propagates status changes from pending', () => {
    let pending = {
      ...emptyStored,
      profileStatus: 'pending' as const,
      profileSource: 'slates'
    };

    expect(shouldApplyProfile(pending, { status: 'unsupported', source: 'slates' })).toBe(
      true
    );
    expect(shouldApplyProfile(pending, { status: 'failed', source: 'slates' })).toBe(true);
    expect(
      shouldApplyProfile(pending, { status: 'resolved', source: 'slates', uid: 'u_1' })
    ).toBe(true);
  });

  it('never downgrades a resolved profile', () => {
    for (let status of ['pending', 'unsupported', 'failed'] as const) {
      expect(shouldApplyProfile(resolvedStored, { status, source: 'slates' })).toBe(false);
    }
  });

  it('skips identical profiles and applies changed display fields', () => {
    let same = {
      status: 'resolved' as const,
      source: 'slates' as const,
      uid: 'u_1',
      email: 'a@example.com',
      name: 'A'
    };

    expect(shouldApplyProfile(resolvedStored, same)).toBe(false);
    expect(shouldApplyProfile(resolvedStored, { ...same, email: 'b@example.com' })).toBe(true);
  });
});

describe('chunkArray', () => {
  it('splits into fixed-size chunks', () => {
    expect(chunkArray([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunkArray([], 2)).toEqual([]);
  });
});
