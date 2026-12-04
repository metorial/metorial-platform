import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Ecosystem, SourceUnit } from './types';

let lockfileEcosystems: Record<string, Ecosystem> = {
  'bun.lock': 'npm',
  'Cargo.lock': 'cargo',
  'go.mod': 'go'
};

let alwaysIgnored = new Set(['node_modules', '.git', 'target', 'vendor']);

export let discoverSources = (root: string, ignore: string[]): SourceUnit[] => {
  let ignored = ignore.map(path => path.replace(/\/+$/, ''));
  let units: SourceUnit[] = [];

  let walk = (directory: string) => {
    let entries = readdirSync(directory, { withFileTypes: true });
    for (let entry of entries) {
      let path = join(directory, entry.name);
      let rel = relative(root, path);

      if (entry.isDirectory()) {
        if (alwaysIgnored.has(entry.name)) continue;
        if (ignored.some(prefix => rel === prefix || rel.startsWith(`${prefix}/`))) continue;
        walk(path);
        continue;
      }

      let ecosystem = lockfileEcosystems[entry.name];
      if (!ecosystem) continue;

      units.push({ ecosystem, directory, lockfile: path });
    }
  };

  walk(root);
  return units.sort((a, b) => a.lockfile.localeCompare(b.lockfile));
};
