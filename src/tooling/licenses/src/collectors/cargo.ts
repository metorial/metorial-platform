import { dirname } from 'node:path';
import { run } from '../exec';
import { readLicenseFiles } from '../license-files';
import type { Dependency } from '../types';

type CargoMetadata = {
  packages: {
    id: string;
    name: string;
    version: string;
    source: string | null;
    license: string | null;
    license_file: string | null;
    repository: string | null;
    manifest_path: string;
  }[];
  workspace_members: string[];
  resolve: {
    nodes: {
      id: string;
      deps: { pkg: string; dep_kinds: { kind: string | null }[] }[];
    }[];
  } | null;
};

export let productionPackageIds = (metadata: CargoMetadata) => {
  let nodes = new Map((metadata.resolve?.nodes ?? []).map(node => [node.id, node]));
  let seen = new Set<string>();
  let queue = [...metadata.workspace_members];

  while (queue.length) {
    let id = queue.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);

    for (let dep of nodes.get(id)?.deps ?? []) {
      if (dep.dep_kinds.some(kind => kind.kind !== 'dev')) queue.push(dep.pkg);
    }
  }

  return seen;
};

export let collectCargo = (lockfile: string): Dependency[] => {
  let directory = dirname(lockfile);
  let metadata = JSON.parse(
    run(['cargo', 'metadata', '--format-version', '1', '--locked'], directory)
  ) as CargoMetadata;

  let production = productionPackageIds(metadata);

  return metadata.packages
    .filter(pkg => pkg.source !== null)
    .map(pkg => ({
      ecosystem: 'cargo' as const,
      name: pkg.name,
      version: pkg.version,
      production: production.has(pkg.id),
      declaredLicense: pkg.license,
      repository: pkg.repository,
      files: readLicenseFiles(
        dirname(pkg.manifest_path),
        pkg.license_file ? [pkg.license_file] : []
      ),
      resolved: true,
      sources: [lockfile]
    }));
};
