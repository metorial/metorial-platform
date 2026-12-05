import { v, type ValidationTypeValue } from '@lowerdeck/validation';
import { formatSpdx, parseSpdx, spdxIds, type SpdxNode } from './spdx';
import type { Dependency, Level, Scope } from './types';

let level = v.enumOf(['allow', 'warn', 'deny']);

export let configSchema = v.object({
  ignore: v.optional(v.array(v.string())),
  defaultScope: v.optional(v.enumOf(['distributed', 'hosted'])),
  scopes: v.optional(v.record(v.enumOf(['distributed', 'hosted']))),
  includeDevDependencies: v.optional(v.boolean()),
  firstParty: v.optional(v.array(v.string())),
  rules: v.optional(
    v.array(
      v.object({
        licenses: v.array(v.string()),
        distributed: level,
        hosted: level,
        reason: v.string()
      })
    )
  ),
  unknown: v.optional(v.enumOf(['warn', 'deny'])),
  overrides: v.optional(
    v.array(
      v.object({
        ecosystem: v.enumOf(['npm', 'cargo', 'go']),
        name: v.string(),
        version: v.optional(v.string()),
        license: v.string(),
        reason: v.string(),
        approvedBy: v.string()
      })
    )
  ),
  exceptions: v.optional(
    v.array(
      v.object({
        ecosystem: v.enumOf(['npm', 'cargo', 'go']),
        name: v.string(),
        version: v.optional(v.string()),
        reason: v.string(),
        approvedBy: v.string()
      })
    )
  )
});

export type LicenseConfig = {
  ignore: string[];
  defaultScope: Scope;
  scopes: Record<string, Scope>;
  includeDevDependencies: boolean;
  firstParty: string[];
  rules: { licenses: string[]; distributed: Level; hosted: Level; reason: string }[];
  unknown: 'warn' | 'deny';
  overrides: {
    ecosystem: string;
    name: string;
    version?: string;
    license: string;
    reason: string;
    approvedBy: string;
  }[];
  exceptions: {
    ecosystem: string;
    name: string;
    version?: string;
    reason: string;
    approvedBy: string;
  }[];
};

export let defaultRules: LicenseConfig['rules'] = [
  {
    licenses: [
      'MIT',
      'MIT-0',
      'ISC',
      'BSD-*',
      '0BSD',
      'Apache-2.0',
      'Zlib',
      'Unlicense',
      'CC0-1.0',
      'Unicode-*',
      'BlueOak-1.0.0',
      'Python-2.0',
      'PSF-2.0',
      'CC-BY-3.0',
      'CC-BY-4.0',
      'WTFPL',
      'BSL-1.0',
      'OFL-1.1',
      'LicenseRef-PublicDomain',
      'Artistic-2.0',
      'NCSA',
      'CDLA-Permissive-*',
      'OpenSSL',
      'bzip2-*',
      'curl',
      'X11',
      'HPND*',
      'libpng-*',
      'AFL-*',
      'Info-ZIP',
      'ImageMagick'
    ],
    distributed: 'allow',
    hosted: 'allow',
    reason: 'Permissive license'
  },
  {
    licenses: ['LGPL-*'],
    distributed: 'warn',
    hosted: 'warn',
    reason:
      'Weak copyleft: statically linked or bundled code can pull the combined work under the LGPL'
  },
  {
    licenses: ['FSL-*'],
    distributed: 'warn',
    hosted: 'warn',
    reason:
      'Functional Source License: use is limited to non-competing purposes until it converts'
  },
  {
    licenses: ['MPL-*', 'EPL-*', 'CDDL-*', 'CC-BY-SA-*', 'OSL-*'],
    distributed: 'warn',
    hosted: 'allow',
    reason: 'File-level copyleft: modifications to these files must be shared when distributed'
  },
  {
    licenses: ['GPL-*'],
    distributed: 'deny',
    hosted: 'warn',
    reason: 'Strong copyleft: distributing a combined work requires releasing it under the GPL'
  },
  {
    licenses: [
      'AGPL-*',
      'SSPL-*',
      'BUSL-*',
      'Commons-Clause',
      'CC-BY-NC-*',
      'CC-BY-ND-*',
      'Elastic-*',
      'UNLICENSED'
    ],
    distributed: 'deny',
    hosted: 'deny',
    reason: 'Network copyleft, source-available or non-commercial license'
  }
];

export let resolveConfig = (
  input: ValidationTypeValue<typeof configSchema>
): LicenseConfig => ({
  ignore: input.ignore ?? [],
  defaultScope: input.defaultScope ?? 'distributed',
  scopes: input.scopes ?? {},
  includeDevDependencies: input.includeDevDependencies ?? false,
  firstParty: input.firstParty ?? [],
  rules: input.rules ?? defaultRules,
  unknown: input.unknown ?? 'deny',
  overrides: input.overrides ?? [],
  exceptions: input.exceptions ?? []
});

let severity: Record<Level, number> = { allow: 0, warn: 1, deny: 2 };

let worst = (a: Level, b: Level): Level => (severity[a] >= severity[b] ? a : b);

let globToRegex = (glob: string) =>
  new RegExp(`^${glob.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`, 'i');

export type Verdict = { level: Level; reason: string };

let licenseVerdict = (config: LicenseConfig, scope: Scope, id: string): Verdict => {
  let rule = config.rules.find(item => item.licenses.some(glob => globToRegex(glob).test(id)));
  if (!rule) {
    return {
      level: config.unknown,
      reason: `Unrecognized license "${id}" is not covered by any rule`
    };
  }

  return { level: rule[scope], reason: `${id}: ${rule.reason}` };
};

let evaluateNode = (config: LicenseConfig, scope: Scope, node: SpdxNode): Verdict => {
  if (node.type === 'id') return licenseVerdict(config, scope, node.id);

  if (node.type === 'with') {
    let base = evaluateNode(config, scope, node.license);
    return base.level === 'deny'
      ? {
          level: 'warn',
          reason: `${base.reason} (exception ${node.exception} applies, review)`
        }
      : base;
  }

  let left = evaluateNode(config, scope, node.left);
  let right = evaluateNode(config, scope, node.right);

  if (node.type === 'or') return severity[left.level] <= severity[right.level] ? left : right;

  let level = worst(left.level, right.level);
  return severity[left.level] >= severity[right.level]
    ? { ...left, level }
    : { ...right, level };
};

export let evaluateLicense = (config: LicenseConfig, scope: Scope, expression: string) =>
  evaluateNode(config, scope, parseSpdx(expression));

export let isFirstParty = (config: LicenseConfig, name: string) =>
  config.firstParty.some(glob => globToRegex(glob).test(name));

export let scopeFor = (config: LicenseConfig, source: string, root: string) => {
  let rel = source.startsWith(root) ? source.slice(root.length).replace(/^\/+/, '') : source;

  let match = Object.keys(config.scopes)
    .filter(prefix => rel === prefix || rel.startsWith(`${prefix.replace(/\/+$/, '')}/`))
    .sort((a, b) => b.length - a.length)[0];

  return match ? config.scopes[match]! : config.defaultScope;
};

export type Finding = {
  dependency: Dependency;
  license: string;
  level: Level;
  reason: string;
  excepted: boolean;
};

let matches = (
  entry: { ecosystem: string; name: string; version?: string },
  dependency: Dependency
) =>
  entry.ecosystem === dependency.ecosystem &&
  (entry.name === dependency.name || globToRegex(entry.name).test(dependency.name)) &&
  (entry.version === undefined || entry.version === dependency.version);

export let auditDependency = (
  config: LicenseConfig,
  scope: Scope,
  dependency: Dependency,
  license: string | null
): Finding => {
  let override = config.overrides.find(entry => matches(entry, dependency));
  let effective = override?.license ?? license;

  if (!effective) {
    let excepted =
      dependency.resolved && config.exceptions.some(entry => matches(entry, dependency));
    let reason = dependency.resolved
      ? 'No license could be determined from the package metadata or license files'
      : 'Package is not installed, so its license could not be read (run the package manager install first)';

    return {
      dependency,
      license: 'UNKNOWN',
      level: excepted ? 'allow' : dependency.resolved ? config.unknown : 'warn',
      reason: excepted ? `Approved exception. ${reason}` : reason,
      excepted
    };
  }

  let verdict: Verdict;
  let display = effective;
  try {
    let node = parseSpdx(effective);
    verdict = evaluateNode(config, scope, node);
    display = formatSpdx(node);
    if (spdxIds(node).length === 0) throw new Error('empty');
  } catch {
    verdict = {
      level: config.unknown,
      reason: `Cannot parse license expression "${effective}"`
    };
  }

  let excepted =
    verdict.level !== 'allow' && config.exceptions.some(entry => matches(entry, dependency));

  return {
    dependency,
    license: display,
    level: excepted ? 'allow' : verdict.level,
    reason: excepted ? `Approved exception. ${verdict.reason}` : verdict.reason,
    excepted
  };
};

export let combineLevels = (levels: Level[]) => levels.reduce(worst, 'allow' as Level);
