import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

let exec = promisify(execFile);

export let providerLogosBaseUrl = 'https://provider-logos.metorial-cdn.com/ai';

let repoUrl = 'https://github.com/metorial/provider-logos.git';

export type LogoKind = 'labs' | 'providers';

export interface ProviderLogos {
  urlFor: (kind: LogoKind, ids: string[]) => string | null;
}

export let noProviderLogos: ProviderLogos = { urlFor: () => null };

export let ensureProviderLogosRepo = async (opts: { repoPath?: string; cacheDir: string }) => {
  if (opts.repoPath) return opts.repoPath;

  let target = path.join(opts.cacheDir, 'provider-logos');
  if (existsSync(path.join(target, '.git'))) {
    await exec('git', ['-C', target, 'fetch', '--depth', '1', 'origin', 'HEAD']);
    await exec('git', ['-C', target, 'reset', '--hard', 'FETCH_HEAD']);
  } else {
    await exec('git', ['clone', '--depth', '1', '--quiet', repoUrl, target]);
  }

  return target;
};

let listFiles = async (dir: string) =>
  existsSync(dir) ? (await readdir(dir)).filter(file => !file.startsWith('.')) : [];

export let readProviderLogos = async (root: string): Promise<ProviderLogos> => {
  let files: Record<LogoKind, Map<string, string>> = {
    labs: new Map(),
    providers: new Map()
  };

  for (let kind of ['labs', 'providers'] as const)
    for (let file of await listFiles(path.join(root, 'ai', kind)))
      files[kind].set(path.parse(file).name, file);

  return {
    urlFor: (kind, ids) => {
      for (let id of ids) {
        let file = files[kind].get(id);
        if (file) return `${providerLogosBaseUrl}/${kind}/${encodeURIComponent(file)}`;
      }
      return null;
    }
  };
};
