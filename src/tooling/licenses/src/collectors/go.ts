import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { run } from '../exec';
import { readLicenseFiles } from '../license-files';
import type { Dependency } from '../types';

type GoModule = {
  Path: string;
  Version?: string;
  Main?: boolean;
  Dir?: string;
  Replace?: { Path: string; Version?: string; Dir?: string };
};

export let parseConcatenatedJson = <T>(text: string): T[] => {
  let items: T[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;

  for (let i = 0; i < text.length; i++) {
    let char = text[i]!;

    if (inString) {
      if (char === '\\') i++;
      else if (char === '"') inString = false;
      continue;
    }

    if (char === '"') inString = true;
    else if (char === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (char === '}') {
      depth--;
      if (depth === 0) items.push(JSON.parse(text.slice(start, i + 1)) as T);
    }
  }

  return items;
};

let linkedModules = (directory: string) => {
  try {
    let output = run(
      ['go', 'list', '-e', '-deps', '-f', '{{with .Module}}{{.Path}}{{end}}', './...'],
      directory
    );
    return new Set(output.split('\n').filter(Boolean));
  } catch {
    return null;
  }
};

let withUnchangedModuleFiles = <T>(directory: string, action: () => T) => {
  let files = ['go.mod', 'go.sum'].map(name => {
    let path = join(directory, name);
    return { path, content: existsSync(path) ? readFileSync(path, 'utf8') : null };
  });

  try {
    return action();
  } finally {
    for (let file of files) {
      if (file.content === null) rmSync(file.path, { force: true });
      else writeFileSync(file.path, file.content);
    }
  }
};

export let collectGo = (lockfile: string): Dependency[] => {
  let directory = dirname(lockfile);

  let { modules, linked } = withUnchangedModuleFiles(directory, () => {
    run(['go', 'mod', 'download'], directory);

    return {
      modules: parseConcatenatedJson<GoModule>(
        run(['go', 'list', '-m', '-json', 'all'], directory)
      ),
      linked: linkedModules(directory)
    };
  });

  return modules
    .filter(module => !module.Main)
    .filter(
      module =>
        linked === null || linked.has(module.Path) || !!(module.Replace?.Dir ?? module.Dir)
    )
    .map(module => {
      let target = module.Replace ?? module;
      let dir = module.Replace?.Dir ?? module.Dir;

      return {
        ecosystem: 'go' as const,
        name: module.Path,
        version: target.Version ?? module.Version ?? 'local',
        production: linked ? linked.has(module.Path) : true,
        declaredLicense: null,
        repository: `https://${module.Path}`,
        files: dir ? readLicenseFiles(dir) : [],
        resolved: !!dir,
        sources: [lockfile]
      };
    });
};
