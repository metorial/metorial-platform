import { describe, expect, it } from 'vitest';
import { MountableFs } from '../sandbox/bash';
import { ActorAreaFs, ActorWorkspaceFsError, normalizeAreaFilePath } from './areaFs';
import {
  actorAreaMaxBytes,
  actorAreaMaxFiles,
  areaFileMaxBytes,
  areaFileMaxPathLength
} from './limits';

let codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ActorWorkspaceFsError) return error.code;
    throw error;
  }
  return undefined;
};

describe('normalizeAreaFilePath', () => {
  it('anchors paths at the root and removes traversal and trailing slashes', () => {
    expect(normalizeAreaFilePath('notes.md')).toBe('/notes.md');
    expect(normalizeAreaFilePath('/a/../../b/./c/')).toBe('/b/c');
    expect(normalizeAreaFilePath('/')).toBe('/');
  });
});

describe('ActorAreaFs', () => {
  it('writes, appends and lists files', async () => {
    let fs = new ActorAreaFs();
    await fs.mkdir('/notes', { recursive: true });
    await fs.writeFile('/notes/a.md', 'hello');
    await fs.appendFile('/notes/a.md', ' world');

    expect(await fs.readFile('/notes/a.md')).toBe('hello world');
    expect(await fs.listFilePaths()).toEqual(['/notes/a.md']);
  });

  it('rejects files above the per-file limit', async () => {
    let fs = new ActorAreaFs();

    expect(await codeOf(fs.writeFile('/big.txt', new Uint8Array(areaFileMaxBytes + 1)))).toBe(
      'EFBIG'
    );
    await fs.writeFile('/ok.txt', new Uint8Array(areaFileMaxBytes));
    expect(await codeOf(fs.appendFile('/ok.txt', 'x'))).toBe('EFBIG');
  });

  it('rejects writes above the per-area byte limit but allows shrinking a file', async () => {
    let fs = new ActorAreaFs();
    let filesToFill = Math.floor(actorAreaMaxBytes / areaFileMaxBytes);

    for (let i = 0; i < filesToFill; i++) {
      await fs.writeFile(`/f${i}.bin`, new Uint8Array(areaFileMaxBytes));
    }

    expect(await codeOf(fs.writeFile('/extra.txt', 'x'))).toBe('ENOSPC');
    await fs.writeFile('/f0.bin', new Uint8Array(10));
    await fs.writeFile('/extra.txt', 'x');
  });

  it('rejects a new file beyond the file count limit but allows overwriting', async () => {
    let fs = new ActorAreaFs();

    for (let i = 0; i < actorAreaMaxFiles; i++) {
      await fs.writeFile(`/f${i}.txt`, 'x');
    }

    expect(await codeOf(fs.writeFile('/one-more.txt', 'x'))).toBe('ENOSPC');
    await fs.writeFile('/f0.txt', 'updated');
    expect(await fs.readFile('/f0.txt')).toBe('updated');
  });

  it('rejects invalid paths', async () => {
    let fs = new ActorAreaFs();

    expect(await codeOf(fs.writeFile(`/${'a'.repeat(areaFileMaxPathLength)}`, 'x'))).toBe(
      'EINVAL'
    );
    expect(await codeOf(fs.writeFile(`/${'a'.repeat(129)}`, 'x'))).toBe('EINVAL');
    expect(await codeOf(fs.writeFile('/bad\u0000name', 'x'))).toBe('EINVAL');
    expect(await codeOf(fs.mkdir(`/${'a'.repeat(129)}`))).toBe('EINVAL');
  });

  it('applies limits to cp and mv targets', async () => {
    let fs = new ActorAreaFs();
    await fs.writeFile('/a.txt', 'x');
    await fs.cp('/a.txt', '/b.txt');
    await fs.mv('/b.txt', '/c.txt');

    expect(await fs.listFilePaths()).toEqual(expect.arrayContaining(['/a.txt', '/c.txt']));
    expect(await fs.exists('/b.txt')).toBe(false);
    expect(await codeOf(fs.cp('/a.txt', `/${'a'.repeat(129)}`))).toBe('EINVAL');
  });

  it('does not support links', async () => {
    let fs = new ActorAreaFs();
    await fs.writeFile('/a.txt', 'x');

    expect(await codeOf(fs.symlink('/a.txt', '/s'))).toBe('EPERM');
    expect(await codeOf(fs.link('/a.txt', '/h'))).toBe('EPERM');
  });

  it('keeps its limits when mounted below another path', async () => {
    let mounted = new ActorAreaFs();
    let fs = new MountableFs({ mounts: [{ mountPoint: '/memories', filesystem: mounted }] });

    await fs.writeFile('/memories/MEMORY.md', 'index');
    await fs.mkdir('/memories/topics', { recursive: true });
    await fs.writeFile('/memories/topics/a.md', 'a');

    expect(await mounted.listFilePaths()).toEqual(
      expect.arrayContaining(['/MEMORY.md', '/topics/a.md'])
    );
    expect(
      await codeOf(fs.writeFile('/memories/big.bin', new Uint8Array(areaFileMaxBytes + 1)))
    ).toBe('EFBIG');
  });
});

describe('ActorAreaFs with custom limits', () => {
  it('enforces the configured per-file, file count and byte limits', async () => {
    let fs = new ActorAreaFs({ maxFileBytes: 8, maxBytes: 12, maxFiles: 2 });

    expect(await codeOf(fs.writeFile('/big.txt', new Uint8Array(9)))).toBe('EFBIG');

    await fs.writeFile('/a.txt', new Uint8Array(8));
    expect(await codeOf(fs.writeFile('/b.txt', new Uint8Array(5)))).toBe('ENOSPC');

    await fs.writeFile('/b.txt', new Uint8Array(4));
    expect(await codeOf(fs.writeFile('/c.txt', 'x'))).toBe('ENOSPC');
  });

  it('keeps the personal memory limits for omitted fields', async () => {
    let fs = new ActorAreaFs({ maxFiles: 1 });

    await fs.writeFile('/a.txt', new Uint8Array(areaFileMaxBytes));
    expect(await codeOf(fs.writeFile('/b.txt', 'x'))).toBe('ENOSPC');
    expect(await codeOf(fs.writeFile('/a.txt', new Uint8Array(areaFileMaxBytes + 1)))).toBe(
      'EFBIG'
    );
  });
});

describe('area limit presets', () => {
  it('matches the documented sizes', async () => {
    let limits = await import('./limits');

    expect(limits.conversationScratchLimits).toEqual({
      maxFileBytes: 256 * 1024,
      maxBytes: 1024 * 1024,
      maxFiles: 200
    });
    expect(limits.projectWorkspaceLimits).toEqual({
      maxFileBytes: 256 * 1024,
      maxBytes: 4 * 1024 * 1024,
      maxFiles: 500
    });
    expect(limits.projectMemoryLimits).toEqual({
      maxFileBytes: 256 * 1024,
      maxBytes: 2 * 1024 * 1024,
      maxFiles: 500
    });
  });
});
