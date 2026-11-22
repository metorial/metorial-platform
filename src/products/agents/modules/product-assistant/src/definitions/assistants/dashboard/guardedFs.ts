import type { IFileSystem } from 'just-bash';

let MUTATING_METHODS = new Set([
  'writeFile',
  'writeFileSync',
  'writeFileLazy',
  'appendFile',
  'mkdir',
  'createExclusive',
  'rm',
  'cp',
  'mv',
  'chmod',
  'symlink',
  'link',
  'utimes'
]);

export class ProtectedPathError extends Error {
  code = 'EROFS';

  constructor(path: string) {
    super(`EROFS: read-only file system, '${path}'`);
  }
}

let normalize = (path: string) => {
  let parts: string[] = [];
  for (let part of path.split('/')) {
    if (!part || part == '.') continue;
    if (part == '..') parts.pop();
    else parts.push(part);
  }
  return '/' + parts.join('/');
};

export let protectPaths = (inner: IFileSystem, protectedPaths: string[]): IFileSystem => {
  let roots = protectedPaths.map(normalize);
  let isProtected = (path: unknown) => {
    if (typeof path != 'string') return false;
    let normalized = normalize(path);
    return roots.some(root => normalized == root || normalized.startsWith(root + '/'));
  };

  return new Proxy(inner, {
    get(target, property, receiver) {
      let value = Reflect.get(target, property, receiver);
      if (typeof value != 'function') return value;

      if (typeof property == 'string' && MUTATING_METHODS.has(property)) {
        return async (...args: unknown[]) => {
          let written = property == 'cp' ? args.slice(1, 2) : args;
          let blocked = written.find(isProtected);
          if (blocked !== undefined) throw new ProtectedPathError(String(blocked));
          return await value.apply(target, args);
        };
      }

      return value.bind(target);
    }
  });
};
