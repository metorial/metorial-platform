import type { LanguageModelV4StreamPart } from '@ai-sdk/provider';

let transientParts = new Set(['raw', 'error', 'ping', 'stream-start', 'response-metadata']);

export let isStoredPart = (part: LanguageModelV4StreamPart) => !transientParts.has(part.type);

export let encodePart = (part: LanguageModelV4StreamPart) => {
  if (
    (part.type == 'file' || part.type == 'reasoning-file') &&
    part.data.type == 'data' &&
    typeof part.data.data != 'string'
  ) {
    return JSON.stringify({
      ...part,
      data: { type: 'data', data: Buffer.from(part.data.data).toString('base64') }
    });
  }

  return JSON.stringify(part);
};

export let decodePart = (line: string): LanguageModelV4StreamPart => JSON.parse(line);

export let readParts = (body: ReadableStream<Uint8Array>) => {
  let abort = new AbortController();
  let source = body as ReadableStream<BufferSource>;
  let decoded = source
    .pipeThrough(new DecompressionStream('gzip'), { signal: abort.signal })
    .pipeThrough(new TextDecoderStream(), { signal: abort.signal });
  let reader = decoded.getReader();
  let release = () => abort.abort();

  let parts = (async function* () {
    let line = '';

    try {
      while (true) {
        let chunk = await reader.read();
        if (chunk.done) break;

        let lines = chunk.value.split('\n');
        lines[0] = line + lines[0];
        line = lines.pop()!;

        for (let complete of lines) yield decodePart(complete);
      }

      if (line) yield decodePart(line);
    } finally {
      reader.releaseLock();
      release();
    }
  })();

  return { parts, release };
};
