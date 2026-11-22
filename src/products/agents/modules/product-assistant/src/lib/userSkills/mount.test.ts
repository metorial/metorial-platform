import { forbiddenError, ServiceError } from '@lowerdeck/error';
import type { Instance, Project } from '@metorial/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssistantAccess } from '../definitions/implementation';
import type { SkillStoreEntry } from '../skillWorkspace/skillStoreFs';
import type { ResolvedSkill } from './types';

let storeEntries = new Map<string, SkillStoreEntry[]>();
let failingStores = new Set<string>();
let seenBudgets: unknown[] = [];

vi.mock('../skillWorkspace/hydrate', () => ({
  loadSkillStoreEntries: async (d: { storeId: string; budget?: unknown }) => {
    seenBudgets.push(d.budget);
    if (failingStores.has(d.storeId)) {
      throw new ServiceError(forbiddenError({ message: 'no access' }));
    }
    return storeEntries.get(d.storeId) ?? [];
  }
}));

let { assignUserSkillSlugs, createUserSkillsMount, parseSkillFrontmatterDescription } =
  await import('./mount');

let scope = {
  project: { oid: 1n } as Project,
  instance: { oid: 1n } as Instance,
  access: { authorization: { type: 'unrestricted' } } as unknown as AssistantAccess
};

let skill = (id: string, name: string, extra: Partial<ResolvedSkill> = {}): ResolvedSkill => ({
  id,
  name,
  slug: null,
  description: null,
  storeId: `store_${id}`,
  ...extra
});

let entries = (skillMd: string, extra: SkillStoreEntry[] = []): SkillStoreEntry[] => [
  { path: '/', kind: 'directory', itemId: 'root' },
  { path: '/SKILL.md', kind: 'document', itemId: 'skill', load: async () => skillMd },
  ...extra
];

beforeEach(() => {
  storeEntries.clear();
  failingStores.clear();
  seenBudgets = [];
});

describe('assignUserSkillSlugs', () => {
  it('slugifies names and prefers the skill slug', () => {
    expect(
      assignUserSkillSlugs([
        { name: 'PDF Tools & More!', slug: null },
        { name: 'Anything', slug: 'custom-slug-ab12' }
      ])
    ).toEqual(['pdf-tools-more', 'custom-slug-ab12']);
  });

  it('de-duplicates colliding slugs in input order', () => {
    expect(
      assignUserSkillSlugs([
        { name: 'Report', slug: null },
        { name: 'report', slug: null },
        { name: 'REPORT!', slug: null }
      ])
    ).toEqual(['report', 'report-2', 'report-3']);
  });

  it('never assigns the reserved name', () => {
    expect(
      assignUserSkillSlugs([
        { name: 'user', slug: null },
        { name: 'User', slug: null }
      ])
    ).toEqual(['user-2', 'user-3']);
  });

  it('falls back for names without usable characters', () => {
    expect(
      assignUserSkillSlugs([
        { name: '!!!', slug: null },
        { name: '???', slug: null }
      ])
    ).toEqual(['skill', 'skill-2']);
  });
});

describe('parseSkillFrontmatterDescription', () => {
  it('reads plain, quoted and block descriptions', () => {
    expect(
      parseSkillFrontmatterDescription('---\nname: a\ndescription: Does things\n---\n# A')
    ).toBe('Does things');
    expect(parseSkillFrontmatterDescription('---\ndescription: "Say \\"hi\\""\n---\n')).toBe(
      'Say "hi"'
    );
    expect(parseSkillFrontmatterDescription("---\ndescription: 'it''s'\n---\n")).toBe("it's");
    expect(
      parseSkillFrontmatterDescription(
        '---\ndescription: >\n  line one\n  line two\nname: a\n---\n'
      )
    ).toBe('line one line two');
  });

  it('returns null without a description', () => {
    expect(parseSkillFrontmatterDescription('# Just markdown')).toBeNull();
    expect(parseSkillFrontmatterDescription('---\nname: a\n---\n')).toBeNull();
  });
});

describe('createUserSkillsMount', () => {
  it('mounts one directory per skill and describes them', async () => {
    storeEntries.set(
      'store_a',
      entries('---\ndescription: From frontmatter\n---\n# A', [
        { path: '/docs/', kind: 'directory', itemId: 'docs' },
        { path: '/docs/guide.md', kind: 'document', itemId: 'g', load: async () => 'Guide' }
      ])
    );
    storeEntries.set('store_b', entries('# B'));

    let { fs, entries: mounted } = await createUserSkillsMount({
      ...scope,
      resolved: [skill('a', 'Alpha'), skill('b', 'Beta', { description: 'Given' })]
    });

    expect(mounted).toEqual([
      {
        slug: 'alpha',
        name: 'Alpha',
        description: 'From frontmatter',
        path: '/skills/user/alpha'
      },
      { slug: 'beta', name: 'Beta', description: 'Given', path: '/skills/user/beta' }
    ]);
    expect(await fs.readFile('/alpha/docs/guide.md')).toBe('Guide');
    expect(await fs.readFile('/beta/SKILL.md')).toBe('# B');
    expect((await fs.readdir('/')).sort()).toEqual(['alpha', 'beta']);
  });

  it('is read-only everywhere', async () => {
    storeEntries.set('store_a', entries('# A'));

    let { fs } = await createUserSkillsMount({ ...scope, resolved: [skill('a', 'Alpha')] });

    await expect(fs.writeFile('/alpha/SKILL.md', 'x')).rejects.toThrow(/EROFS/);
    await expect(fs.writeFile('/alpha/new.md', 'x')).rejects.toThrow(/EROFS/);
    await expect(fs.writeFile('/loose.md', 'x')).rejects.toThrow(/EROFS/);
    await expect(fs.appendFile('/alpha/SKILL.md', 'x')).rejects.toThrow(/EROFS/);
    await expect(fs.mkdir('/alpha/dir')).rejects.toThrow(/EROFS/);
    await expect(fs.rm('/alpha/SKILL.md')).rejects.toThrow(/EROFS/);
    await expect(fs.mv('/alpha/SKILL.md', '/alpha/OTHER.md')).rejects.toThrow(/EROFS/);
    await expect(fs.cp('/alpha/SKILL.md', '/copy.md')).rejects.toThrow(/EROFS/);
    await expect(fs.chmod('/alpha/SKILL.md', 0o777)).rejects.toThrow(/EROFS/);
    expect(await fs.readFile('/alpha/SKILL.md')).toBe('# A');
  });

  it('shares one load budget across skills', async () => {
    await createUserSkillsMount({
      ...scope,
      resolved: [skill('a', 'Alpha'), skill('b', 'Beta')]
    });

    expect(seenBudgets).toHaveLength(2);
    expect(seenBudgets[0]).toBeDefined();
    expect(seenBudgets[0]).toBe(seenBudgets[1]);
  });

  it('reads oversized files as empty without failing the mount', async () => {
    let { SkippedContentError } = await import('../skillWorkspace/rules');
    storeEntries.set(
      'store_a',
      entries('# A', [
        {
          path: '/big.md',
          kind: 'document',
          itemId: 'big',
          load: async () => {
            throw new SkippedContentError('big.md is over the limit');
          }
        }
      ])
    );

    let { fs } = await createUserSkillsMount({ ...scope, resolved: [skill('a', 'Alpha')] });

    expect(await fs.readFile('/alpha/big.md')).toBe('');
    expect(await fs.readFile('/alpha/SKILL.md')).toBe('# A');
  });

  it('skips skills whose store can no longer be read', async () => {
    storeEntries.set('store_a', entries('# A'));
    failingStores.add('store_b');

    let { entries: mounted } = await createUserSkillsMount({
      ...scope,
      resolved: [skill('b', 'Beta'), skill('a', 'Alpha')]
    });

    expect(mounted.map(entry => entry.slug)).toEqual(['alpha']);
  });

  it('collapses multi-line names and descriptions to one line', async () => {
    storeEntries.set('store_a', entries('# A'));

    let { entries: mounted } = await createUserSkillsMount({
      ...scope,
      resolved: [skill('a', 'Al\npha', { description: 'one\n\ntwo   three' })]
    });

    expect(mounted[0]).toMatchObject({ name: 'Al pha', description: 'one two three' });
  });
});

describe('createUserSkillsMount with merged project skills', () => {
  it('keeps the source of each skill and gives project skills the first slugs', async () => {
    storeEntries.set('store_p', entries('# P'));
    storeEntries.set('store_c', entries('# C'));

    let { entries: mounted, fs } = await createUserSkillsMount({
      ...scope,
      resolved: [
        skill('p', 'Report', { source: 'project' }),
        skill('c', 'Report', { source: 'conversation' })
      ]
    });

    expect(mounted.map(item => [item.slug, item.source])).toEqual([
      ['report', 'project'],
      ['report-2', 'conversation']
    ]);
    expect(await fs.readFile('/report/SKILL.md')).toBe('# P');
    expect(await fs.readFile('/report-2/SKILL.md')).toBe('# C');
  });
});
