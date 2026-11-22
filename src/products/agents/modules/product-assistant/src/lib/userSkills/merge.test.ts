import { describe, expect, it } from 'vitest';
import { mergeUserSkills } from './merge';
import type { ResolvedSkill } from './types';

let skill = (id: string, extra: Partial<ResolvedSkill> = {}): ResolvedSkill => ({
  id,
  name: id,
  slug: id,
  description: null,
  storeId: `store_${id}`,
  ...extra
});

describe('mergeUserSkills', () => {
  it('returns the conversation skills unchanged when there is no project', () => {
    let result = mergeUserSkills({
      conversation: {
        available: [skill('a')],
        unavailable: [{ skillId: 'x', reason: 'deleted', name: 'X' }]
      }
    });

    expect(result.available.map(item => [item.id, item.source])).toEqual([
      ['a', 'conversation']
    ]);
    expect(result.unavailable).toEqual([
      { skillId: 'x', reason: 'deleted', name: 'X', source: 'conversation' }
    ]);
  });

  it('lists project skills first and marks the source of each', () => {
    let result = mergeUserSkills({
      project: { available: [skill('p1'), skill('p2')], unavailable: [] },
      conversation: { available: [skill('c1')], unavailable: [] }
    });

    expect(result.available.map(item => [item.id, item.source])).toEqual([
      ['p1', 'project'],
      ['p2', 'project'],
      ['c1', 'conversation']
    ]);
  });

  it('keeps one entry when the same skill is attached to both, preferring the project', () => {
    let result = mergeUserSkills({
      project: { available: [skill('shared')], unavailable: [] },
      conversation: { available: [skill('shared'), skill('c1')], unavailable: [] }
    });

    expect(result.available.map(item => [item.id, item.source])).toEqual([
      ['shared', 'project'],
      ['c1', 'conversation']
    ]);
  });

  it('dedupes unavailable skills and hides ones that are available through the other side', () => {
    let result = mergeUserSkills({
      project: {
        available: [skill('ok')],
        unavailable: [
          { skillId: 'gone', reason: 'deleted', name: 'Gone' },
          { skillId: 'locked', reason: 'no_access' }
        ]
      },
      conversation: {
        available: [],
        unavailable: [
          { skillId: 'gone', reason: 'deleted', name: 'Gone' },
          { skillId: 'ok', reason: 'no_access' },
          { skillId: 'other', reason: 'no_access' }
        ]
      }
    });

    expect(result.unavailable.map(item => [item.skillId, item.source])).toEqual([
      ['gone', 'project'],
      ['locked', 'project'],
      ['other', 'conversation']
    ]);
  });

  it('does not mutate its inputs', () => {
    let projectSkill = skill('p1');
    mergeUserSkills({
      project: { available: [projectSkill], unavailable: [] },
      conversation: { available: [], unavailable: [] }
    });

    expect(projectSkill.source).toBeUndefined();
  });
});
