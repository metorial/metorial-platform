import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { readLicenseFiles } from '../license-files';
import type { Dependency } from '../types';

type LockPackage = {
  key: string;
  name: string;
  version: string;
  workspace: boolean;
  dependencies: string[];
};

type LockWorkspace = {
  name: string;
  path: string;
  dependencies: string[];
  devDependencies: string[];
};

type ParsedLock = {
  packages: Map<string, LockPackage>;
  workspaces: LockWorkspace[];
  optionalNames: Set<string>;
};

let stripTrailingCommas = (text: string) => {
  let out = '';
  let inString = false;

  for (let i = 0; i < text.length; i++) {
    let char = text[i]!;

    if (inString) {
      out += char;
      if (char === '\\') out += text[++i] ?? '';
      else if (char === '"') inString = false;
      continue;
    }

    if (char === '"') {
      inString = true;
      out += char;
      continue;
    }

    if (char === ',') {
      let rest = text.slice(i + 1).match(/^\s*([}\]])/);
      if (rest) continue;
    }

    out += char;
  }

  return out;
};

let splitIdent = (ident: string) => {
  let at = ident.lastIndexOf('@');
  return { name: ident.slice(0, at), version: ident.slice(at + 1) };
};

export let parseBunLock = (text: string): ParsedLock => {
  let json = JSON.parse(stripTrailingCommas(text)) as {
    workspaces: Record<
      string,
      {
        name?: string;
        dependencies?: Record<string, string>;
        optionalDependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      }
    >;
    packages: Record<string, unknown[]>;
  };

  let workspaces: LockWorkspace[] = Object.entries(json.workspaces).map(([path, entry]) => ({
    name: entry.name ?? path,
    path,
    dependencies: [
      ...Object.keys(entry.dependencies ?? {}),
      ...Object.keys(entry.optionalDependencies ?? {})
    ],
    devDependencies: Object.keys(entry.devDependencies ?? {})
  }));

  let optionalNames = new Set<string>();
  for (let entry of Object.values(json.workspaces))
    for (let name of Object.keys(entry.optionalDependencies ?? {})) optionalNames.add(name);

  let packages = new Map<string, LockPackage>();
  for (let [key, value] of Object.entries(json.packages)) {
    let ident = String(value[0]);
    let { name, version } = splitIdent(ident);
    let info = value.find(item => item && typeof item === 'object' && !Array.isArray(item)) as
      | {
          dependencies?: Record<string, string>;
          optionalDependencies?: Record<string, string>;
        }
      | undefined;

    for (let name of Object.keys(info?.optionalDependencies ?? {})) optionalNames.add(name);

    packages.set(key, {
      key,
      name,
      version,
      workspace: version.startsWith('workspace:'),
      dependencies: [
        ...Object.keys(info?.dependencies ?? {}),
        ...Object.keys(info?.optionalDependencies ?? {})
      ]
    });
  }

  return { packages, workspaces, optionalNames };
};

let keySegments = (key: string) => {
  let raw = key.split('/');
  let segments: string[] = [];

  for (let i = 0; i < raw.length; i++) {
    if (raw[i]!.startsWith('@') && i + 1 < raw.length) segments.push(`${raw[i]}/${raw[++i]}`);
    else segments.push(raw[i]!);
  }

  return segments;
};

let resolveDependency = (lock: ParsedLock, fromKey: string | null, name: string) => {
  let scope = fromKey ? keySegments(fromKey) : [];

  for (let depth = scope.length; depth >= 0; depth--) {
    let key = [...scope.slice(0, depth), name].join('/');
    if (lock.packages.has(key)) return key;
  }

  return null;
};

export let productionKeys = (lock: ParsedLock) => {
  let workspaceByName = new Map(lock.workspaces.map(workspace => [workspace.name, workspace]));

  let walk = (roots: { from: string | null; names: string[] }[]) => {
    let seen = new Set<string>();
    let queue: { from: string | null; name: string }[] = roots.flatMap(root =>
      root.names.map(name => ({ from: root.from, name }))
    );

    while (queue.length) {
      let { from, name } = queue.pop()!;
      let key = resolveDependency(lock, from, name);
      if (!key || seen.has(key)) continue;
      seen.add(key);

      let pkg = lock.packages.get(key)!;
      let workspace = pkg.workspace ? workspaceByName.get(pkg.name) : undefined;
      let dependencies = workspace ? workspace.dependencies : pkg.dependencies;
      for (let dependency of dependencies) queue.push({ from: key, name: dependency });
    }

    return seen;
  };

  return walk(
    lock.workspaces.map(workspace => ({ from: workspace.name, names: workspace.dependencies }))
  );
};

let installDirectory = (lock: ParsedLock, directory: string, key: string) => {
  let workspaceByName = new Map(
    lock.workspaces.map(workspace => [workspace.name, workspace.path])
  );
  let segments = keySegments(key);

  let base = directory;
  let start = 0;
  let owner = workspaceByName.get(segments[0]!);
  if (segments.length > 1 && owner !== undefined) {
    base = join(directory, owner);
    start = 1;
  }

  let path = join(base, 'node_modules', ...segments[start]!.split('/'));
  for (let segment of segments.slice(start + 1))
    path = join(path, 'node_modules', ...segment.split('/'));

  if (existsSync(join(path, 'package.json'))) return path;

  let hoisted = join(directory, 'node_modules', ...segments.at(-1)!.split('/'));
  return segments.length === 1 && existsSync(join(hoisted, 'package.json')) ? hoisted : null;
};

let readDeclaredLicense = (manifest: Record<string, unknown>) => {
  let license = manifest.license;
  if (typeof license === 'string') return license;
  if (license && typeof (license as { type?: unknown }).type === 'string')
    return (license as { type: string }).type;

  let licenses = manifest.licenses;
  if (Array.isArray(licenses)) {
    let types = licenses
      .map(item => (typeof item === 'string' ? item : (item as { type?: string })?.type))
      .filter((item): item is string => !!item);
    if (types.length) return types.length === 1 ? types[0]! : `(${types.join(' OR ')})`;
  }

  return null;
};

let readRepository = (manifest: Record<string, unknown>) => {
  let repository = manifest.repository;
  let url =
    typeof repository === 'string'
      ? repository
      : ((repository as { url?: string } | undefined)?.url ?? null);

  return url
    ? url
        .replace(/^git\+/, '')
        .replace(/^git:\/\//, 'https://')
        .replace(/\.git$/, '')
    : typeof manifest.homepage === 'string'
      ? manifest.homepage
      : null;
};

export let collectNpm = (lockfile: string): Dependency[] => {
  let directory = dirname(lockfile);
  let lock = parseBunLock(readFileSync(lockfile, 'utf8'));
  let production = productionKeys(lock);

  let dependencies: Dependency[] = [];
  for (let pkg of lock.packages.values()) {
    if (pkg.workspace) continue;

    let path = installDirectory(lock, directory, pkg.key);
    if (!path && lock.optionalNames.has(pkg.name)) continue;

    let manifest = path
      ? (JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')) as Record<
          string,
          unknown
        >)
      : null;

    dependencies.push({
      ecosystem: 'npm',
      name: pkg.name,
      version: pkg.version,
      production: production.has(pkg.key),
      declaredLicense: manifest ? readDeclaredLicense(manifest) : null,
      repository: manifest ? readRepository(manifest) : null,
      files: path ? readLicenseFiles(path) : [],
      resolved: !!path,
      sources: [lockfile]
    });
  }

  return dependencies;
};
