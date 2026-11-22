import { vendoredSkills } from './bundle.generated';
import type {
  BundledSkill,
  ReferencedToolKey,
  SkillSurface,
  ToolEffect,
  VendoredSkill
} from './types';

export type { BundledSkill, ReferencedToolKey, SkillSurface, ToolEffect } from './types';

let localSkillSurfaces: Record<string, SkillSurface> = {
  'metorial-dashboard-agent': 'member',
  'metorial-consumer-agent': 'consumer'
};

// None of the upstream skills fit the consumer API: they document metorial-admin operations
// (deployments, integrations, portals, sandboxes, ...) that a consumer token cannot call.
let consumerUpstreamSkills: string[] = [];

let toolKeyPattern = /^[a-zA-Z0-9_-]{1,64}$/;
let toolEffects: ToolEffect[] = ['read', 'write', 'destructive'];

let isOnSurface = (skill: VendoredSkill, surface: SkillSurface) => {
  if (skill.source == 'local') return localSkillSurfaces[skill.name] == surface;
  if (surface == 'member') return true;

  return consumerUpstreamSkills.includes(skill.name);
};

export let getBundledSkills = (surface: SkillSurface): BundledSkill[] => {
  let skills = Object.values(vendoredSkills).filter(skill => isOnSurface(skill, surface));
  let ordered = [
    ...skills.filter(skill => skill.source == 'local'),
    ...skills.filter(skill => skill.source == 'upstream')
  ];

  return ordered.map(skill => ({
    name: skill.name,
    description: skill.description,
    files: { ...skill.files }
  }));
};

let splitTableRow = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map(cell => cell.trim());

let isSeparatorRow = (line: string | undefined) =>
  !!line && /^\|(\s*:?-{3,}:?\s*\|)+\s*$/.test(line.trim());

// Command tables (generated upstream from the metorial-admin catalog) have the columns
// `CLI command | MCP tool | Effect | Summary | Required inputs | API`. Rows without an API path are
// metorial-admin-only helpers (call_endpoint, get_account_context, ...) with no agent tool.
export let parseCommandTables = (skill: string, markdown: string): ReferencedToolKey[] => {
  let lines = markdown.split('\n');
  let found: ReferencedToolKey[] = [];

  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trim().startsWith('|') || !isSeparatorRow(lines[i + 1])) continue;

    let header = splitTableRow(lines[i]).map(cell => cell.toLowerCase());
    let keyColumn = header.indexOf('mcp tool');
    let effectColumn = header.indexOf('effect');
    let apiColumn = header.indexOf('api');
    if (keyColumn == -1) continue;

    for (i += 2; i < lines.length && lines[i].trim().startsWith('|'); i++) {
      let cells = splitTableRow(lines[i]);
      let key = cells[keyColumn]?.match(/^`([^`]+)`$/)?.[1];
      if (!key || !toolKeyPattern.test(key)) continue;
      if (apiColumn != -1 && !cells[apiColumn]) continue;

      let effect = toolEffects.find(e => e == cells[effectColumn]);
      found.push(effect ? { skill, key, effect } : { skill, key });
    }
  }

  return found;
};

let referencedToolKeys: ReferencedToolKey[] | undefined;

export let getReferencedToolKeys = (): ReferencedToolKey[] => {
  if (!referencedToolKeys) {
    let seen = new Set<string>();
    referencedToolKeys = [];

    for (let skill of Object.values(vendoredSkills)) {
      for (let content of Object.values(skill.files)) {
        for (let ref of parseCommandTables(skill.name, content)) {
          let id = `${ref.skill}:${ref.key}`;
          if (seen.has(id)) continue;

          seen.add(id);
          referencedToolKeys.push(ref);
        }
      }
    }
  }

  return referencedToolKeys.map(ref => ({ ...ref }));
};
