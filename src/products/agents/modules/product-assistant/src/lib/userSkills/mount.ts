import { ServiceError } from '@lowerdeck/error';
import type { Instance, Project } from '@metorial/db';
import type { IFileSystem } from 'just-bash';
import type { AssistantAccess } from '../definitions/implementation';
import { InMemoryFs, MountableFs } from '../sandbox/bash';
import { loadSkillStoreEntries } from '../skillWorkspace/hydrate';
import {
  normalizeWorkspacePath,
  skillRootDocumentPath,
  SkillWorkspaceFsError,
  WorkspaceLoadBudget
} from '../skillWorkspace/rules';
import { SkillStoreFs } from '../skillWorkspace/skillStoreFs';
import { reservedSkillsName, userSkillsMountPath } from './limits';
import type { ResolvedSkill, UserSkillEntry } from './types';

let maxDescriptionLength = 300;
let fallbackSlug = 'skill';

let mutatingMethods = new Set([
  'writeFile',
  'writeFileSync',
  'writeFileLazy',
  'appendFile',
  'mkdir',
  'mkdirSync',
  'createExclusive',
  'rm',
  'cp',
  'mv',
  'chmod',
  'symlink',
  'link',
  'utimes'
]);

let toSingleLine = (value: string) => value.replace(/\s+/g, ' ').trim();

let truncate = (value: string) =>
  value.length > maxDescriptionLength ? `${value.slice(0, maxDescriptionLength - 1)}…` : value;

export let slugifySkillName = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/, '') || fallbackSlug;

export let assignUserSkillSlugs = (skills: Pick<ResolvedSkill, 'name' | 'slug'>[]) => {
  let taken = new Set<string>([reservedSkillsName]);

  return skills.map(skill => {
    let base = slugifySkillName(skill.slug ?? skill.name);
    let slug = base;

    for (let counter = 2; taken.has(slug); counter++) slug = `${base}-${counter}`;
    taken.add(slug);

    return slug;
  });
};

export let parseSkillFrontmatterDescription = (content: string) => {
  let match = content
    .replace(/^﻿/, '')
    .match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/);
  if (!match) return null;

  let lines = (match[1] ?? '').split(/\r?\n/);
  let index = lines.findIndex(line => /^description[ \t]*:/.test(line));
  if (index == -1) return null;

  let rest = lines[index]!.replace(/^description[ \t]*:[ \t]*/, '').trim();

  if (/^[>|][+-]?\d*$/.test(rest)) {
    let block: string[] = [];
    for (let line of lines.slice(index + 1)) {
      if (line.trim() && !/^[ \t]/.test(line)) break;
      block.push(line.trim());
    }
    rest = block.join(' ');
  } else if (rest.startsWith('"') && rest.endsWith('"') && rest.length >= 2) {
    rest = rest.slice(1, -1).replace(/\\"/g, '"');
  } else if (rest.startsWith("'") && rest.endsWith("'") && rest.length >= 2) {
    rest = rest.slice(1, -1).replace(/''/g, "'");
  }

  return toSingleLine(rest) || null;
};

export let readOnlyFs = (inner: IFileSystem): IFileSystem =>
  new Proxy(inner, {
    get(target, property, receiver) {
      let value = Reflect.get(target, property, receiver);
      if (typeof value != 'function') return value;

      if (typeof property == 'string' && mutatingMethods.has(property)) {
        return (...args: unknown[]) => {
          let error = new SkillWorkspaceFsError(
            'EROFS',
            `user skills are read-only, ${property} '${String(args[0])}'`
          );
          if (property.endsWith('Sync')) throw error;
          return Promise.reject(error);
        };
      }

      return value.bind(target);
    }
  });

let loadDescription = async (skill: ResolvedSkill, skillFs: SkillStoreFs) => {
  if (skill.description?.trim()) return truncate(toSingleLine(skill.description));

  try {
    let content = await skillFs.readFile(skillRootDocumentPath);
    let described = parseSkillFrontmatterDescription(content);
    return described ? truncate(described) : null;
  } catch {
    return null;
  }
};

export let createUserSkillsMount = async (d: {
  project: Project;
  instance: Instance;
  access: AssistantAccess;
  resolved: ResolvedSkill[];
}): Promise<{ fs: IFileSystem; entries: UserSkillEntry[] }> => {
  let budget = new WorkspaceLoadBudget();
  let slugs = assignUserSkillSlugs(d.resolved);

  let loaded = await Promise.all(
    d.resolved.map(async (skill, index) => {
      let slug = slugs[index]!;

      try {
        let entries = await loadSkillStoreEntries({
          project: d.project,
          instance: d.instance,
          access: d.access,
          storeId: skill.storeId,
          budget
        });

        let skillFs = new SkillStoreFs({
          readOnly: true,
          readOnlyReason: 'user skills are read-only'
        });
        skillFs.seed(entries);

        return { skill, slug, skillFs };
      } catch (error) {
        if (error instanceof ServiceError) return undefined;
        throw error;
      }
    })
  );

  let mounted = loaded.filter(item => !!item);

  let fs = new MountableFs({
    base: new InMemoryFs(),
    mounts: mounted.map(item => ({
      mountPoint: normalizeWorkspacePath(item.slug),
      filesystem: readOnlyFs(item.skillFs)
    }))
  });

  let entries = await Promise.all(
    mounted.map(async item => ({
      slug: item.slug,
      name: truncate(toSingleLine(item.skill.name)),
      description: await loadDescription(item.skill, item.skillFs),
      path: `${userSkillsMountPath}/${item.slug}`,
      source: item.skill.source
    }))
  );

  return { fs: readOnlyFs(fs), entries };
};
