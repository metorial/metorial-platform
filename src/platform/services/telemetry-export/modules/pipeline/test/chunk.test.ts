import type { ExportRecord } from '@mtsrc/telemetry-export-spec';
import { describe, expect, it } from 'vitest';
import { decodeChunk, encodeChunk } from '../src/lib/chunk';

let record = (id: string, attributes: Record<string, unknown> = {}): ExportRecord => ({
  id,
  source: 'audit_logs',
  type: 'organization.update',
  signal: 'log',
  timestamp: '2026-08-13T10:00:00.000Z',
  message: 'organization.update',
  organizationId: 'org_1',
  sourceKey: id,
  attributes
});

describe('chunk codec', () => {
  it('round-trips records in order', () => {
    let records = [record('1', { a: 1 }), record('2', { text: 'line\nbreak €' }), record('3')];

    expect(decodeChunk(encodeChunk(records).data)).toEqual(records);
  });

  it('reports the uncompressed size and compresses repetitive data', () => {
    let records = Array.from({ length: 200 }, (_, i) =>
      record(String(i), { pad: 'x'.repeat(200) })
    );
    let chunk = encodeChunk(records);

    expect(chunk.byteSize).toBe(
      Buffer.byteLength(records.map(r => JSON.stringify(r)).join('\n'))
    );
    expect(chunk.data.byteLength).toBeLessThan(chunk.byteSize / 5);
  });
});
