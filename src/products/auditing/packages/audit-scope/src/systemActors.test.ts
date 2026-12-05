import { describe, expect, it } from 'vitest';
import {
  getLegacySystemActorIds,
  isSystemActorKey,
  resolveSystemActor,
  systemActors
} from './systemActors';

describe('systemActors', () => {
  it('uses snake_case keys that never expose internal service names', () => {
    for (let key of Object.keys(systemActors)) {
      expect(key).toMatch(/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/);
      expect(key).not.toContain('subspace');
      expect(key).not.toContain('cargo');
    }
  });

  it('gives every actor a display name', () => {
    for (let actor of Object.values(systemActors)) {
      expect(actor.name.length).toBeGreaterThan(0);
      expect(actor.name.toLowerCase()).not.toContain('subspace');
    }
  });

  it('never reuses a legacy id across actors or as a key', () => {
    let seen = new Set<string>();
    for (let actor of Object.values(systemActors)) {
      for (let legacyId of (actor as { legacyIds?: string[] }).legacyIds ?? []) {
        expect(seen.has(legacyId)).toBe(false);
        expect(isSystemActorKey(legacyId)).toBe(false);
        seen.add(legacyId);
      }
    }
    expect(Object.keys(getLegacySystemActorIds()).sort()).toEqual([...seen].sort());
  });

  it('resolves keys, legacy ids and unknown ids', () => {
    expect(resolveSystemActor('managed_credentials_sync')).toEqual({
      key: 'managed_credentials_sync',
      name: 'Managed credentials sync'
    });
    expect(resolveSystemActor('subspace/managedProviderAuthCredentials').key).toBe(
      'managed_credentials_sync'
    );
    expect(resolveSystemActor('admin/portal').key).toBe('metorial_support');
    expect(resolveSystemActor('usr_123').key).toBe('system');
    expect(resolveSystemActor(null).key).toBe('system');
    expect(resolveSystemActor('toString').key).toBe('system');
  });
});
