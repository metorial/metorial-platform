import { existsSync, watch } from 'node:fs';
import { dirname, join } from 'node:path';
import { sortedEntries } from '../files';
import type { TurboPackage } from '../turbo';
import type { LoadedManifest, ProjectRoot } from '../types';

export let reloadRetryDelays = [2_000, 5_000, 15_000, 30_000, 60_000];

export interface WatchTarget {
  directory: string;
  recursive: boolean;
  accepts: (name: string) => boolean;
}

let definitionFile = /\.(ts|json)$/;

// The presets hold the env every manifest imports, and they live in the watched workspace's own
// source tree: the daemon is shared between checkouts, so its own location says nothing about them.
export let presetsDirectory = (project: ProjectRoot) =>
  join(project.oss, 'src', 'platform', 'packages', 'control', 'src');

export let watchTargets = (
  project: ProjectRoot,
  manifests: LoadedManifest[]
): WatchTarget[] => [
  ...[
    ...new Set([...manifests.map(loaded => dirname(loaded.path)), presetsDirectory(project)])
  ].map((directory): WatchTarget => ({
    directory,
    recursive: true,
    accepts: name => definitionFile.test(name)
  })),
  { directory: project.root, recursive: false, accepts: name => name === 'env.json' }
];

export interface PackageChanges {
  added: TurboPackage[];
  changed: TurboPackage[];
  removed: string[];
}

export let fingerprint = (pkg: TurboPackage) =>
  JSON.stringify([
    pkg.command,
    pkg.cwd,
    sortedEntries(pkg.environment),
    [...pkg.dependencies].sort()
  ]);

export let diffPackages = (
  current: Map<string, TurboPackage>,
  next: TurboPackage[]
): PackageChanges => {
  let names = new Set(next.map(item => item.name));

  return {
    added: next.filter(item => !current.has(item.name)),
    changed: next.filter(item => {
      let existing = current.get(item.name);

      return existing !== undefined && fingerprint(existing) !== fingerprint(item);
    }),
    removed: [...current.keys()].filter(name => !names.has(name))
  };
};

export let routeKey = (selected: LoadedManifest[]) =>
  JSON.stringify(selected.map(loaded => [loaded.path, loaded.manifest.endpoints]));

export let infrastructureKey = (selected: LoadedManifest[]) =>
  JSON.stringify(
    selected.map(loaded => [
      loaded.path,
      {
        ...loaded.manifest,
        run: undefined,
        env: undefined,
        endpoints: undefined,
        dependency_endpoints: undefined
      }
    ])
  );

export let watchDefinitions = (
  targets: WatchTarget[],
  onChange: (file: string) => void,
  delay = 300
) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latest = '';

  let watchers = targets
    .filter(target => existsSync(target.directory))
    .flatMap(target => {
      try {
        return [
          watch(target.directory, { recursive: target.recursive }, (_event, name) => {
            if (!name || !target.accepts(name.toString())) return;

            latest = join(target.directory, name.toString());
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => {
              timer = undefined;
              onChange(latest);
            }, delay);
          })
        ];
      } catch {
        return [];
      }
    });

  return () => {
    if (timer) clearTimeout(timer);
    timer = undefined;
    for (let watcher of watchers) watcher.close();
  };
};
