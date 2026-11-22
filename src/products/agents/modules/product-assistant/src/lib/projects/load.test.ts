import { ServiceError, forbiddenError } from '@lowerdeck/error';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({ findFirst: vi.fn(), loadReadableSkill: vi.fn() }));

vi.mock('@metorial/db', () => ({
  db: { productAssistantProject: { findFirst: mocks.findFirst } }
}));
vi.mock('../skillAccess', () => ({ loadReadableSkill: mocks.loadReadableSkill }));

import { loadProjectContext, resolveProjectSkills } from './load';

let conversation = {
  assistantProjectOid: 5n,
  projectOid: 1n,
  instanceOid: 2n,
  createdByResourceActorOid: 3n
};

describe('loadProjectContext', () => {
  beforeEach(() => {
    mocks.findFirst.mockReset();
  });

  it('returns null for a conversation outside a project without querying', async () => {
    expect(
      await loadProjectContext({
        conversation: { ...conversation, assistantProjectOid: null }
      })
    ).toBeNull();
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it('only matches an active project owned by the conversation creator in the same scope', async () => {
    mocks.findFirst.mockResolvedValue(null);

    expect(await loadProjectContext({ conversation })).toBeNull();
    expect(mocks.findFirst.mock.calls[0]![0].where).toEqual({
      oid: 5n,
      status: 'active',
      projectOid: 1n,
      instanceOid: 2n,
      createdByResourceActorOid: 3n
    });
  });

  it('splits the project row from its files and skills', async () => {
    mocks.findFirst.mockResolvedValue({
      oid: 5n,
      name: 'P',
      files: [{ id: 'f1' }],
      skills: [{ id: 's1' }]
    });

    expect(await loadProjectContext({ conversation })).toEqual({
      project: { oid: 5n, name: 'P' },
      files: [{ id: 'f1' }],
      skills: [{ id: 's1' }]
    });
  });
});

describe('resolveProjectSkills', () => {
  let skillRecord = (id: string, status = 'active', name = id) => ({
    skill: { id, status, name }
  });
  let resolve = (skills: unknown[]) =>
    resolveProjectSkills({
      project: { oid: 1n } as any,
      instance: { oid: 2n } as any,
      access: { authorization: { type: 'unrestricted' } } as any,
      context: { skills: skills as any }
    });

  beforeEach(() => {
    mocks.loadReadableSkill.mockReset();
  });

  it('resolves readable skills with the project marker', async () => {
    mocks.loadReadableSkill.mockImplementation(async (d: { skillId: string }) => ({
      skill: {
        id: d.skillId,
        name: `Name ${d.skillId}`,
        slug: `slug-${d.skillId}`,
        description: 'desc'
      },
      store: { id: `store-${d.skillId}` }
    }));

    expect(await resolve([skillRecord('a'), skillRecord('b')])).toEqual({
      available: [
        {
          id: 'a',
          name: 'Name a',
          slug: 'slug-a',
          description: 'desc',
          storeId: 'store-a',
          source: 'project'
        },
        {
          id: 'b',
          name: 'Name b',
          slug: 'slug-b',
          description: 'desc',
          storeId: 'store-b',
          source: 'project'
        }
      ],
      unavailable: []
    });
  });

  it('checks access per skill and omits the name when access is denied', async () => {
    mocks.loadReadableSkill.mockImplementation(async (d: { skillId: string }) => {
      if (d.skillId == 'locked') {
        throw new ServiceError(forbiddenError({ message: 'no' }));
      }

      return {
        skill: { id: d.skillId, name: d.skillId, slug: d.skillId, description: null },
        store: { id: 's' }
      };
    });

    let result = await resolve([skillRecord('ok'), skillRecord('locked', 'active', 'Secret')]);

    expect(result.available.map(item => item.id)).toEqual(['ok']);
    expect(result.unavailable).toEqual([
      { skillId: 'locked', reason: 'no_access', source: 'project' }
    ]);
    expect(mocks.loadReadableSkill).toHaveBeenCalledTimes(2);
  });

  it('reports archived or deleted skills by name without an access check', async () => {
    let result = await resolve([skillRecord('old', 'archived', 'Old skill')]);

    expect(result.unavailable).toEqual([
      { skillId: 'old', name: 'Old skill', reason: 'deleted', source: 'project' }
    ]);
    expect(mocks.loadReadableSkill).not.toHaveBeenCalled();
  });

  it('rethrows unexpected errors', async () => {
    mocks.loadReadableSkill.mockRejectedValue(new Error('db down'));

    await expect(resolve([skillRecord('a')])).rejects.toThrow('db down');
  });
});
