import { expect, test } from 'bun:test';
import { productionPackageIds } from '../src/collectors/cargo';
import { parseConcatenatedJson } from '../src/collectors/go';
import { parseBunLock, productionKeys } from '../src/collectors/npm';

let lockfile = `{
  "lockfileVersion": 3,
  "workspaces": {
    "": { "name": "root", "dependencies": { "app": "workspace:*", "left-pad": "^1.0.0", }, "devDependencies": { "tester": "^1", }, },
    "packages/app": { "name": "app", "dependencies": { "shared": "^2", "native": "^1" }, "optionalDependencies": { "native-darwin": "^1" }, },
  },
  "packages": {
    "app": ["app@workspace:packages/app"],
    "left-pad": ["left-pad@1.3.0", "", {}, "sha512-x"],
    "tester": ["tester@1.0.0", "", { "dependencies": { "dev-helper": "^1" } }, "sha512-y"],
    "dev-helper": ["dev-helper@1.0.0", "", {}, "sha512-z"],
    "shared": ["shared@2.0.0", "", { "dependencies": { "inner": "^1" } }, "sha512-a"],
    "inner": ["inner@1.0.0", "", {}, "sha512-b"],
    "shared/inner": ["inner@1.1.0", "", {}, "sha512-c"],
    "native": ["native@1.0.0", "", { "optionalDependencies": { "native-darwin": "^1" } }, "sha512-d"],
    "native-darwin": ["native-darwin@1.0.0", "", {}, "sha512-e"],
  }
}`;

test('walks production dependencies, honouring nested resolutions and excluding dev-only packages', () => {
  let lock = parseBunLock(lockfile);
  let keys = productionKeys(lock);

  expect(keys.has('left-pad')).toBe(true);
  expect(keys.has('shared')).toBe(true);
  expect(keys.has('shared/inner')).toBe(true);
  expect(keys.has('inner')).toBe(false);
  expect(keys.has('tester')).toBe(false);
  expect(keys.has('dev-helper')).toBe(false);
});

test('collects names that are only ever optional', () => {
  expect(parseBunLock(lockfile).optionalNames.has('native-darwin')).toBe(true);
});

test('parses strings that contain commas and braces', () => {
  let lock = parseBunLock(
    `{ "workspaces": { "": { "name": "r", }, }, "packages": { "a": ["a@1.0.0", "", { "bin": { "a": "x,]" }, }, "h"], } }`
  );
  expect(lock.packages.get('a')!.version).toBe('1.0.0');
});

test('cargo production closure skips dev-only edges', () => {
  let ids = productionPackageIds({
    packages: [],
    workspace_members: ['app'],
    resolve: {
      nodes: [
        {
          id: 'app',
          deps: [
            { pkg: 'serde', dep_kinds: [{ kind: null }] },
            { pkg: 'criterion', dep_kinds: [{ kind: 'dev' }] },
            { pkg: 'cc', dep_kinds: [{ kind: 'build' }] }
          ]
        },
        { id: 'criterion', deps: [{ pkg: 'plotters', dep_kinds: [{ kind: null }] }] }
      ]
    }
  });

  expect([...ids].sort()).toEqual(['app', 'cc', 'serde']);
});

test('splits concatenated JSON objects from go list', () => {
  expect(
    parseConcatenatedJson<{ Path: string }>(
      '{"Path":"a","Note":"}{"}\n{"Path":"b","Sub":{"x":1}}'
    )
  ).toEqual([{ Path: 'a', Note: '}{' } as never, { Path: 'b', Sub: { x: 1 } } as never]);
});
