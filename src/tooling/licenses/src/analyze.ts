import { classifyLicenseText } from './classify';
import {
  auditDependency,
  combineLevels,
  isFirstParty,
  scopeFor,
  type Finding,
  type LicenseConfig
} from './policy';
import { displaySpdx, parseSpdx } from './spdx';
import type { Dependency, Level } from './types';

let unusableDeclarations = /^(see license in .*|unlicensed|none|custom|proprietary)$/i;

export let effectiveLicense = (dependency: Dependency) => {
  let declared = dependency.declaredLicense?.trim();

  if (declared && !unusableDeclarations.test(declared)) {
    try {
      parseSpdx(declared);
      return displaySpdx(declared);
    } catch {}
  }

  if (declared?.toUpperCase() === 'UNLICENSED') return 'UNLICENSED';

  let ids = [
    ...new Set(
      dependency.files
        .filter(file => file.kind === 'license')
        .map(file => classifyLicenseText(file.text))
        .filter((id): id is string => !!id)
    )
  ];

  if (!ids.length) return null;
  return ids.length === 1 ? ids[0]! : `(${ids.join(' AND ')})`;
};

export let mergeDependencies = (dependencies: Dependency[], config: LicenseConfig) => {
  let merged = new Map<string, Dependency>();

  for (let dependency of dependencies) {
    if (isFirstParty(config, dependency.name)) continue;

    let key = `${dependency.ecosystem}:${dependency.name}@${dependency.version}`;
    let existing = merged.get(key);

    if (!existing) {
      merged.set(key, { ...dependency, sources: [...dependency.sources] });
      continue;
    }

    existing.production = existing.production || dependency.production;
    existing.sources.push(...dependency.sources);

    if (!existing.resolved && dependency.resolved) {
      existing.resolved = true;
      existing.files = dependency.files;
      existing.declaredLicense = dependency.declaredLicense;
      existing.repository = dependency.repository;
    }
  }

  return [...merged.values()].sort(
    (a, b) =>
      a.ecosystem.localeCompare(b.ecosystem) ||
      a.name.localeCompare(b.name) ||
      a.version.localeCompare(b.version)
  );
};

export let auditAll = (config: LicenseConfig, root: string, dependencies: Dependency[]) =>
  dependencies.map((dependency): Finding => {
    let license = effectiveLicense(dependency);
    let scopes = [
      ...new Set(dependency.sources.map(source => scopeFor(config, source, root)))
    ];

    let findings = scopes.map(scope => auditDependency(config, scope, dependency, license));
    let level = combineLevels(findings.map(finding => finding.level));
    let chosen = findings.find(finding => finding.level === level) ?? findings[0]!;

    let relevant = dependency.production || config.includeDevDependencies;
    let capped: Level = relevant ? level : level === 'deny' ? 'warn' : level;

    return { ...chosen, level: capped };
  });
