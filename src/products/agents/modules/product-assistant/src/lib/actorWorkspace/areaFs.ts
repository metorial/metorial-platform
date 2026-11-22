import type { FileContent, MkdirOptions, CpOptions, RmOptions } from 'just-bash';
import { posix as path } from 'node:path';
import { InMemoryFs } from '../sandbox/bash';
import {
  actorAreaMaxBytes,
  actorAreaMaxFiles,
  actorFileMaxBytes,
  actorFileMaxPathLength,
  actorFileMaxSegmentLength
} from './limits';

export class ActorWorkspaceFsError extends Error {
  constructor(
    readonly code: 'EPERM' | 'EINVAL' | 'EFBIG' | 'ENOSPC',
    message: string
  ) {
    super(`${code}: ${message}`);
  }
}

let encoder = new TextEncoder();

let byteLength = (content: FileContent) =>
  typeof content == 'string' ? encoder.encode(content).byteLength : content.byteLength;

export let normalizeActorFilePath = (value: string) => {
  let normalized = path.normalize(`/${value}`);
  return normalized.length > 1 && normalized.endsWith('/')
    ? normalized.slice(0, -1)
    : normalized;
};

let invalidSegmentPattern = /[\u0000-\u001f\u007f\\]/;

export let assertValidActorFilePath = (filePath: string) => {
  if (filePath.length > actorFileMaxPathLength) {
    throw new ActorWorkspaceFsError(
      'EINVAL',
      `path is longer than ${actorFileMaxPathLength} characters`
    );
  }

  for (let segment of filePath.split('/')) {
    if (segment.length > actorFileMaxSegmentLength) {
      throw new ActorWorkspaceFsError(
        'EINVAL',
        `path segment is longer than ${actorFileMaxSegmentLength} characters`
      );
    }
    if (invalidSegmentPattern.test(segment)) {
      throw new ActorWorkspaceFsError('EINVAL', 'path contains invalid characters');
    }
  }
};

export class ActorAreaFs extends InMemoryFs {
  async listFilePaths() {
    let filePaths: string[] = [];

    for (let entryPath of this.getAllPaths()) {
      if ((await super.stat(entryPath)).isFile) filePaths.push(entryPath);
    }

    return filePaths;
  }

  private async areaUsage() {
    let bytes = 0;
    let files = 0;

    for (let filePath of await this.listFilePaths()) {
      files += 1;
      bytes += (await super.stat(filePath)).size;
    }

    return { bytes, files };
  }

  private async assertWithinLimits(filePath: string, nextSize: number) {
    if (nextSize > actorFileMaxBytes) {
      throw new ActorWorkspaceFsError(
        'EFBIG',
        `'${filePath}' would be ${nextSize} bytes, the limit is ${actorFileMaxBytes} bytes per file`
      );
    }

    let exists = await super.exists(filePath);
    let previousSize = exists ? (await super.stat(filePath)).size : 0;
    let usage = await this.areaUsage();

    if (!exists && usage.files >= actorAreaMaxFiles) {
      throw new ActorWorkspaceFsError(
        'ENOSPC',
        `this area cannot hold more than ${actorAreaMaxFiles} files`
      );
    }

    if (usage.bytes - previousSize + nextSize > actorAreaMaxBytes) {
      throw new ActorWorkspaceFsError(
        'ENOSPC',
        `this area cannot hold more than ${actorAreaMaxBytes} bytes in total`
      );
    }
  }

  async writeFile(filePath: string, content: FileContent, options?: any) {
    let normalized = normalizeActorFilePath(filePath);
    assertValidActorFilePath(normalized);
    await this.assertWithinLimits(normalized, byteLength(content));

    await super.writeFile(normalized, content, options);
  }

  async appendFile(filePath: string, content: FileContent, options?: any) {
    let normalized = normalizeActorFilePath(filePath);
    assertValidActorFilePath(normalized);

    let existing = (await super.exists(normalized))
      ? (await super.readFileBuffer(normalized)).byteLength
      : 0;
    await this.assertWithinLimits(normalized, existing + byteLength(content));

    await super.appendFile(normalized, content, options);
  }

  async mkdir(filePath: string, options?: MkdirOptions) {
    let normalized = normalizeActorFilePath(filePath);
    assertValidActorFilePath(normalized);

    await super.mkdir(normalized, options);
  }

  async cp(src: string, dest: string, options?: CpOptions) {
    let from = normalizeActorFilePath(src);
    let to = normalizeActorFilePath(dest);
    assertValidActorFilePath(to);

    let sourceStat = await super.stat(from);
    if (sourceStat.isFile) {
      await this.writeFile(to, await super.readFileBuffer(from));
      return;
    }

    if (!options?.recursive) {
      throw new ActorWorkspaceFsError('EINVAL', `'${from}' is a directory, use cp -r`);
    }

    await super.mkdir(to, { recursive: true });
    for (let entryPath of this.getAllPaths()) {
      if (entryPath == from || !entryPath.startsWith(`${from}/`)) continue;

      let targetPath = path.join(to, entryPath.slice(from.length));
      if ((await super.stat(entryPath)).isFile) {
        await this.writeFile(targetPath, await super.readFileBuffer(entryPath));
      } else {
        await super.mkdir(targetPath, { recursive: true });
      }
    }
  }

  async mv(src: string, dest: string) {
    let to = normalizeActorFilePath(dest);
    assertValidActorFilePath(to);

    await super.mv(normalizeActorFilePath(src), to);
  }

  async rm(filePath: string, options?: RmOptions) {
    await super.rm(normalizeActorFilePath(filePath), options);
  }

  async symlink(_target: string, linkPath: string): Promise<void> {
    throw new ActorWorkspaceFsError('EPERM', `symlinks are not supported, '${linkPath}'`);
  }

  async link(_existingPath: string, newPath: string): Promise<void> {
    throw new ActorWorkspaceFsError('EPERM', `hard links are not supported, '${newPath}'`);
  }
}
