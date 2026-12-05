import type { ExportRecord } from '@mtsrc/telemetry-export-spec';
import { gunzipSync, gzipSync } from 'node:zlib';

export let encodeChunk = (records: ExportRecord[]) => {
  let ndjson = records.map(record => JSON.stringify(record)).join('\n');
  let raw = Buffer.from(ndjson, 'utf8');

  return { data: new Uint8Array(gzipSync(raw)), byteSize: raw.byteLength };
};

export let decodeChunk = (data: Uint8Array): ExportRecord[] => {
  let ndjson = gunzipSync(data).toString('utf8');
  if (!ndjson) return [];

  return ndjson.split('\n').map(line => JSON.parse(line) as ExportRecord);
};
