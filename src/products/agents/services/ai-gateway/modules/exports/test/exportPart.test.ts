import { beforeEach, describe, expect, it, vi } from 'vitest';

let state = vi.hoisted(() => ({
  row: null as Record<string, any> | null,
  logs: [] as Record<string, any>[],
  exportPage: undefined as unknown as (d: {
    cursor?: string;
    limit: number;
    maxBytes?: number;
  }) => unknown,
  pageBudgets: [] as (number | undefined)[]
}));

let matches = (row: Record<string, any>, where: Record<string, any>): boolean =>
  Object.entries(where).every(([key, condition]) => {
    if (key == 'OR') return condition.some((entry: any) => matches(row, entry));
    if (condition && typeof condition == 'object' && !(condition instanceof Date)) {
      if ('in' in condition) return condition.in.includes(row[key]);
      if ('lt' in condition) return row[key] != null && row[key] < condition.lt;
    }
    return row[key] === condition;
  });

vi.mock('@mtsrc/ai-gateway-db', () => ({
  db: {
    gatewayExport: {
      updateMany: async ({ where, data }: any) => {
        let row = state.row;
        if (!row || !matches(row, where)) return { count: 0 };

        for (let [key, value] of Object.entries<any>(data)) {
          row[key] =
            value && typeof value == 'object' && 'increment' in value
              ? typeof row[key] == 'bigint'
                ? row[key] + BigInt(value.increment)
                : row[key] + value.increment
              : value;
        }
        return { count: 1 };
      },
      findUniqueOrThrow: async () => ({
        ...state.row,
        parts: [...state.row!.parts],
        instance: { oid: 1n, id: 'agin_1', organization: { id: 'agor_1' } }
      })
    }
  }
}));

vi.mock('@mtsrc/ai-gateway-module-logs', () => ({
  maxExportPageSize: 2,
  maxExportContentPageSize: 1,
  inferenceLogExportService: { exportPage: (d: any) => state.exportPage(d) },
  inferenceLogService: { usageBreakdown: vi.fn(), usageTimeline: vi.fn() }
}));

vi.mock('@lowerdeck/queue', () => ({
  createQueue: () => ({ add: vi.fn(), process: vi.fn() })
}));

vi.mock('../src/env', () => ({
  env: { service: { REDIS_URL: 'redis://test' }, storage: {}, exports: { bucket: 'test' } }
}));

import { csvLine, logCsvColumns } from '../src/lib/encode';
import { runExportPart } from '../src/queues/exportPart';
import { ExportUploadNotFoundError, type ExportStore } from '../src/lib/store';

let memoryStore = () => {
  let uploads = new Map<string, Map<number, Buffer>>();
  let objects = new Map<string, Buffer>();
  let count = 0;

  let store: ExportStore = {
    start: async () => {
      let uploadId = `up_${++count}`;
      uploads.set(uploadId, new Map());
      return uploadId;
    },
    uploadPart: async (_key, uploadId, part, data) => {
      let parts = uploads.get(uploadId);
      if (!parts) throw new ExportUploadNotFoundError('no upload');
      parts.set(part, data);
      return { etag: `etag_${part}`, size: data.length };
    },
    complete: async (key, uploadId, parts) => {
      let uploaded = uploads.get(uploadId);
      if (!uploaded) throw new ExportUploadNotFoundError('no upload');
      objects.set(key, Buffer.concat(parts.map(part => uploaded.get(part.part)!)));
      uploads.delete(uploadId);
    },
    abort: async (_key, uploadId) => void uploads.delete(uploadId),
    put: async (key, data) => void objects.set(key, Buffer.from(data)),
    get: async key => objects.get(key) ?? null,
    head: async key => (objects.has(key) ? { size: objects.get(key)!.length } : null),
    delete: async key => void objects.delete(key),
    listUploads: async () => [],
    downloadUrl: async key => `memory://${key}`
  };

  return { store, uploads, objects };
};

let log = (index: number, metadata: Record<string, string> = {}) => ({
  id: `agil_${index}`,
  token_id: 'agtk_1',
  consumer_id: null,
  source: 'api',
  dialect: 'openai_chat',
  operation: 'generate',
  request_id: `req_${index}`,
  requested_model: 'openai/gpt-5',
  model: null,
  virtual_model: null,
  route: null,
  status: 'succeeded',
  error: null,
  usage: null,
  cost: { total_usd: 0.01, customer_usd: 0, metorial_usd: 0.01, decision_usd: 0 },
  timing: { received_at: '2026-11-22T10:00:00.000Z', total_ms: 10 },
  request: { user_agent: 'test' },
  metadata
});

let exportRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'agex_1',
  status: 'queued',
  kind: 'logs',
  format: 'csv',
  rangeFrom: new Date('2026-11-22T00:00:00.000Z'),
  rangeTo: new Date('2026-11-23T00:00:00.000Z'),
  filter: {},
  groupBy: null,
  interval: null,
  includeContent: false,
  objectKey: 'exports/agin_1/agex_1.csv',
  uploadId: null,
  parts: [],
  cursor: null,
  carry: null,
  carryKey: null,
  readComplete: false,
  rows: 0n,
  bytes: 0n,
  truncated: false,
  leaseOwner: null,
  leaseExpiresAt: null,
  attempts: 0,
  error: null,
  completedAt: null,
  ...overrides
});

let pageThrough = (d: { cursor?: string; limit: number; maxBytes?: number }) => {
  state.pageBudgets.push(d.maxBytes);

  let start = d.cursor ? Number(d.cursor) : 0;
  let items: Record<string, any>[] = [];
  let size = 0;
  for (let item of state.logs.slice(start, start + d.limit)) {
    if (items.length && size >= (d.maxBytes ?? Infinity)) break;
    items.push(item);
    size += JSON.stringify(item).length;
  }
  let end = start + items.length;

  return {
    items,
    tokenNames: { agtk_1: 'Backend' },
    consumers: {},
    nextCursor: end < state.logs.length ? String(end) : null
  };
};

// CSV log rows are a few hundred bytes, so parts cut through rows.
let partBytes = 256;

let runToEnd = async (
  store: ExportStore,
  options: { maxRows?: number; partBytes?: number } = {}
) => {
  let outcomes: string[] = [];
  for (let i = 0; i < 50; i++) {
    let result = await runExportPart({ exportId: 'agex_1', store, partBytes, ...options });
    outcomes.push(result.outcome);
    if (result.outcome != 'continue') break;
  }
  return outcomes;
};

let csvRows = (text: string) =>
  text
    .trim()
    .split('\n')
    .filter(line => !line.startsWith('id,'));

let partSizes = () => state.row!.parts.map((part: { size: number }) => part.size);

beforeEach(() => {
  state.row = exportRow();
  state.pageBudgets = [];
  state.logs = Array.from({ length: 5 }, (_, index) => log(index));
  state.exportPage = pageThrough;
});

describe('runExportPart', () => {
  it('cuts every part but the last at exactly the part size, with one CSV header', async () => {
    let { store, uploads, objects } = memoryStore();

    let outcomes = await runToEnd(store);
    expect(outcomes.at(-1)).toBe('completed');
    expect(outcomes.slice(0, -1).every(outcome => outcome == 'continue')).toBe(true);

    let file = objects.get('exports/agin_1/agex_1.csv')!.toString();
    expect(file.match(/^id,received_at,/gm)).toHaveLength(1);
    expect(csvRows(file).map(line => line.split(',')[0])).toEqual([
      'agil_0',
      'agil_1',
      'agil_2',
      'agil_3',
      'agil_4'
    ]);
    expect(state.row).toMatchObject({
      status: 'completed',
      rows: 5n,
      bytes: BigInt(Buffer.byteLength(file)),
      uploadId: null,
      leaseOwner: null,
      attempts: 0,
      truncated: false
    });
    let sizes = partSizes();
    expect(sizes.length).toBeGreaterThan(2);
    expect(sizes.slice(0, -1).every((size: number) => size == partBytes)).toBe(true);
    expect(sizes.at(-1)).toBeLessThanOrEqual(partBytes);
    expect(state.row!.parts.map((part: { number: number }) => part.number)).toEqual(
      sizes.map((_: number, index: number) => index + 1)
    );
    expect(uploads.size).toBe(0);
    expect([...objects.keys()]).toEqual(['exports/agin_1/agex_1.csv']);
  });

  it('reads pages within the room left in the part', async () => {
    let { store } = memoryStore();

    await runExportPart({ exportId: 'agex_1', store, partBytes: 1000 });

    let header = Buffer.byteLength(csvLine(logCsvColumns));
    expect(state.pageBudgets[0]).toBe(1000 - header);
    expect(state.pageBudgets.slice(1).every(budget => budget! < 1000 - header)).toBe(true);
  });

  it('keeps the carry on the export row', async () => {
    let { store, objects } = memoryStore();
    let mib = 1024 * 1024;
    state.logs = [log(0, { blob: 'x'.repeat(3 * mib) })];
    state.row = exportRow({ format: 'jsonl', objectKey: 'exports/agin_1/agex_1.jsonl' });

    expect(await runExportPart({ exportId: 'agex_1', store, partBytes: mib })).toEqual({
      outcome: 'continue',
      nextPart: 2
    });
    expect(state.row!.carryKey).toBeNull();
    expect(state.row!.carry.length).toBeGreaterThan(mib);

    expect(await runToEnd(store, { partBytes: mib })).toEqual([
      'continue',
      'continue',
      'completed'
    ]);

    let file = objects.get('exports/agin_1/agex_1.jsonl')!;
    expect(JSON.parse(file.toString()).metadata.blob).toHaveLength(3 * mib);
    expect(partSizes().slice(0, 3)).toEqual([mib, mib, mib]);
    expect([...objects.keys()]).toEqual(['exports/agin_1/agex_1.jsonl']);
    expect(state.row).toMatchObject({ rows: 1n, carry: null, carryKey: null });
  });

  it('stores a very large carry in object storage', async () => {
    let { store, objects } = memoryStore();
    let mib = 1024 * 1024;
    state.logs = [log(0, { blob: 'x'.repeat(3 * mib) })];
    state.row = exportRow({ format: 'jsonl', objectKey: 'exports/agin_1/agex_1.jsonl' });

    expect(
      await runExportPart({
        exportId: 'agex_1',
        store,
        partBytes: mib,
        inlineCarryBytes: 1024
      })
    ).toEqual({ outcome: 'continue', nextPart: 2 });
    expect(state.row).toMatchObject({
      carry: null,
      carryKey: 'exports/agin_1/agex_1.jsonl.carry-0'
    });
    expect(objects.has('exports/agin_1/agex_1.jsonl.carry-0')).toBe(true);
  });

  it('rebuilds the same part and carry after a worker died before recording them', async () => {
    let { store, objects } = memoryStore();
    let mib = 1024 * 1024;
    state.logs = [log(0, { blob: 'x'.repeat(3 * mib) }), log(1)];
    state.row = exportRow({ format: 'jsonl', objectKey: 'exports/agin_1/agex_1.jsonl' });

    await expect(
      runExportPart({
        exportId: 'agex_1',
        store,
        partBytes: mib,
        onStep: step => {
          if (step == 'carrySaved') throw new Error('worker died');
        }
      })
    ).rejects.toThrow('worker died');
    expect(state.row).toMatchObject({ parts: [], carryKey: null, rows: 0n });

    expect((await runToEnd(store, { partBytes: mib })).at(-1)).toBe('completed');

    let lines = objects.get('exports/agin_1/agex_1.jsonl')!.toString().trim().split('\n');
    expect(lines.map(line => JSON.parse(line).id)).toEqual(['agil_0', 'agil_1']);
  });

  it('fails an export whose carried bytes are gone', async () => {
    let { store } = memoryStore();
    state.row = exportRow({
      status: 'running',
      uploadId: 'up_gone',
      parts: [{ number: 1, etag: 'etag_1', size: partBytes, rows: 2 }],
      cursor: '2',
      carryKey: 'exports/agin_1/agex_1.csv.carry-0'
    });

    expect(await runExportPart({ exportId: 'agex_1', store, partBytes })).toEqual({
      outcome: 'failed'
    });
    expect(state.row).toMatchObject({
      status: 'failed',
      error: 'The data buffered for the next part was lost.',
      carryKey: null
    });
  });

  it('writes an export without rows in one put, since parts cannot be empty', async () => {
    let { store, objects } = memoryStore();
    state.logs = [];
    state.row = exportRow({ format: 'jsonl', objectKey: 'exports/agin_1/agex_1.jsonl' });

    expect(await runToEnd(store)).toEqual(['completed']);
    expect(objects.get('exports/agin_1/agex_1.jsonl')!.length).toBe(0);
    expect(state.row).toMatchObject({ status: 'completed', rows: 0n, parts: [] });
  });

  it('stops at the row cap and ends the file with a truncation marker', async () => {
    let { store, objects } = memoryStore();

    expect((await runToEnd(store, { maxRows: 3 })).at(-1)).toBe('completed');

    let lines = objects.get('exports/agin_1/agex_1.csv')!.toString().trim().split('\n');
    expect(lines.at(-1)).toMatch(/^# truncated: The export stopped after 3 rows/);
    expect(csvRows(lines.join('\n')).filter(line => !line.startsWith('#'))).toHaveLength(3);
    expect(state.row).toMatchObject({ status: 'completed', rows: 3n, truncated: true });
  });

  it('leaves an export alone while another worker holds its lease', async () => {
    let { store } = memoryStore();
    state.row = exportRow({
      status: 'running',
      leaseOwner: 'other',
      leaseExpiresAt: new Date(Date.now() + 60_000)
    });

    expect(await runExportPart({ exportId: 'agex_1', store, partBytes })).toEqual({
      outcome: 'busy'
    });
    expect(state.row).toMatchObject({ leaseOwner: 'other', parts: [] });
  });

  it('records nothing once its lease was taken over mid-part', async () => {
    let { store } = memoryStore();

    let result = await runExportPart({
      exportId: 'agex_1',
      store,
      partBytes,
      onStep: step => {
        if (step == 'partUploaded') state.row!.leaseOwner = 'other';
      }
    });

    expect(result).toEqual({ outcome: 'lost' });
    expect(state.row).toMatchObject({
      leaseOwner: 'other',
      parts: [],
      rows: 0n,
      cursor: null
    });
  });

  it('uploads the same part again after a worker died before recording it', async () => {
    let { store, objects } = memoryStore();

    await expect(
      runExportPart({
        exportId: 'agex_1',
        store,
        partBytes,
        onStep: step => {
          if (step == 'partUploaded') throw new Error('worker died');
        }
      })
    ).rejects.toThrow('worker died');
    expect(state.row).toMatchObject({ leaseOwner: null, parts: [], rows: 0n });
    expect(state.row!.uploadId).toBeTruthy();

    expect((await runToEnd(store)).at(-1)).toBe('completed');

    let file = objects.get('exports/agin_1/agex_1.csv')!.toString();
    expect(file.match(/^id,received_at,/gm)).toHaveLength(1);
    expect(csvRows(file)).toHaveLength(5);
  });

  it('treats an upload that was completed but not recorded as done', async () => {
    let { store, objects } = memoryStore();

    await runToEnd(store);
    let file = objects.get('exports/agin_1/agex_1.csv')!;
    state.row = {
      ...state.row!,
      status: 'running',
      uploadId: 'up_gone',
      completedAt: null,
      leaseOwner: null,
      leaseExpiresAt: null,
      cursor: null
    };
    state.logs = [];

    expect(await runExportPart({ exportId: 'agex_1', store, partBytes })).toEqual({
      outcome: 'completed'
    });
    expect(objects.get('exports/agin_1/agex_1.csv')).toBe(file);
  });

  it('fails an export whose upload is gone and whose file does not match', async () => {
    let { store } = memoryStore();
    state.row = exportRow({
      status: 'running',
      uploadId: 'up_gone',
      parts: [{ number: 1, etag: 'etag_1', size: 400, rows: 2 }],
      cursor: '2',
      rows: 2n,
      bytes: 400n
    });
    state.logs = state.logs.slice(0, 2);

    expect(await runExportPart({ exportId: 'agex_1', store, partBytes })).toEqual({
      outcome: 'failed'
    });
    expect(state.row).toMatchObject({
      status: 'failed',
      error: 'The upload was lost before it could be completed.'
    });
  });

  it('gives up on an export that keeps getting claimed without progress', async () => {
    let { store } = memoryStore();
    state.row = exportRow({ attempts: 5 });

    expect(await runExportPart({ exportId: 'agex_1', store, partBytes })).toEqual({
      outcome: 'failed'
    });
    expect(state.row).toMatchObject({ status: 'failed', leaseOwner: null });
  });
});
