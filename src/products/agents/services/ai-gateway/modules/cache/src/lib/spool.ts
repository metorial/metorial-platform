import { appendFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let memoryLimit = 1024 * 1024;
let responseLimit = 50 * memoryLimit;

export let createCacheSpool = () => {
  let pending: Buffer[] = [];
  let buffered = 0;
  let size = 0;
  let directory: string | undefined;
  let path: string | undefined;

  let flush = () => {
    directory ??= mkdtempSync(join(tmpdir(), 'ai-gateway-response-'));
    path ??= join(directory, 'response.ndjson');
    appendFileSync(path, Buffer.concat(pending, buffered), { mode: 0o600 });
    pending = [];
    buffered = 0;
  };

  return {
    add(line: string) {
      let chunk = Buffer.from(line + '\n');
      size += chunk.length;
      if (size > responseLimit) return false;

      pending.push(chunk);
      buffered += chunk.length;
      if (buffered > memoryLimit) flush();

      return true;
    },

    body() {
      if (!path) {
        let bytes = Buffer.concat(pending, buffered);
        return new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
      }

      if (buffered) flush();

      return Bun.file(path).stream().pipeThrough(new CompressionStream('gzip'));
    },

    discard() {
      pending = [];
      buffered = 0;

      if (directory) rmSync(directory, { recursive: true, force: true });
    }
  };
};
