import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  gateway: {
    instance: { get: vi.fn() },
    inferenceLog: { exportPage: vi.fn(), usageBreakdown: vi.fn(), usageTimeline: vi.fn() }
  },
  fire: vi.fn(),
  findInstance: vi.fn(),
  createDelegatedFile: vi.fn(),
  createFileLink: vi.fn(),
  getConsumerById: vi.fn(),
  findConsumersById: vi.fn()
}));

vi.mock('@metorial/db', () => ({
  db: { instance: { findUnique: mocks.findInstance } },
  withTransaction: async (fn: () => unknown) => await fn()
}));

vi.mock('@metorial/fabric', () => ({ Fabric: { fire: mocks.fire } }));

vi.mock('../src/lib/client', () => ({ requireAiGateway: () => mocks.gateway }));

vi.mock('@metorial/module-consumer-core', () => ({
  consumerService: {
    getConsumerById: mocks.getConsumerById,
    findConsumersById: mocks.findConsumersById
  }
}));

vi.mock('@metorial/module-file', () => ({
  aiGatewayExportFilePurposeSlug: 'ai_gateway_export',
  purposes: { ai_gateway_export: Promise.resolve({ slug: 'ai_gateway_export' }) },
  fileService: { createDelegatedFile: mocks.createDelegatedFile },
  fileLinkService: { createFileLink: mocks.createFileLink }
}));

import {
  exportLogChunks,
  logCsvColumns,
  type AiGatewayExportPage
} from '../src/lib/exportEncoding';
import {
  aiGatewayExportService,
  assertAiGatewayExportQuery,
  resolveAiGatewayExportRange
} from '../src/services/aiGatewayExport';

let dayMs = 24 * 60 * 60 * 1000;
let now = new Date('2026-11-23T12:00:00.000Z');

let instance = {
  oid: 3n,
  id: 'inst_1',
  name: 'Default',
  aiGatewayInstanceId: 'agin_1',
  organization: { oid: 1n, id: 'org_1', name: 'Acme' },
  project: { oid: 2n, id: 'proj_1', name: 'Production' }
} as any;

let auditScope = {
  organizationOid: 1n,
  instanceOid: 3n,
  actor: { type: 'member', id: 'mem_1' },
  context: {}
} as any;

let log = (overrides: Record<string, unknown> = {}) => ({
  id: 'ailog_1',
  token_id: 'agtk_1',
  consumer_id: null,
  source: 'api',
  actor_id: null,
  dialect: 'openai',
  operation: 'chat',
  request_id: 'req_1',
  requested_model: 'gpt-5',
  model: { id: 'mdl_1', slug: 'openai/gpt-5', lab_slug: 'openai' },
  virtual_model: null,
  metadata: { team: 'search' },
  route: {
    provider: 'openai',
    connection_owner: 'platform',
    connection_id: null,
    vendor_model_id: 'gpt-5'
  },
  attempts: [],
  status: 'succeeded',
  finish_reason: 'stop',
  error: null,
  usage: {
    input: { total: 120, no_cache: 100, cache_read: 20, cache_write: 0 },
    output: { total: 30, text: 25, reasoning: 5 }
  },
  cost: { total_usd: 0.002, customer_usd: 0, metorial_usd: 0.002, decision_usd: 0 },
  billed_cost: null,
  timing: {
    received_at: '2026-11-22T10:00:00.000Z',
    total_ms: 850,
    time_to_first_token_ms: 210
  },
  request: { user_agent: 'curl/8' },
  has_content: false,
  content: null,
  replay_body: null,
  expires_at: null,
  created_at: '2026-11-22T10:00:00.000Z',
  ...overrides
});

let page = (
  items: ReturnType<typeof log>[],
  nextCursor: string | null,
  tokenNames: Record<string, string> = { agtk_1: 'Backend' }
) => ({ items, tokenNames, nextCursor }) as unknown as AiGatewayExportPage;

let collect = async (chunks: AsyncIterable<string>) => {
  let text = '';
  for await (let chunk of chunks) text += chunk;
  return text;
};

let readStream = async (stream: ReadableStream<Uint8Array>) =>
  await new Response(stream).text();

let parseCsvRow = (line: string) => {
  let cells: string[] = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < line.length; i++) {
    let char = line[i]!;
    if (quoted && char == '"' && line[i + 1] == '"') {
      cell += '"';
      i++;
    } else if (char == '"') {
      quoted = !quoted;
    } else if (char == ',' && !quoted) {
      cells.push(cell);
      cell = '';
    } else {
      cell += char;
    }
  }

  return [...cells, cell];
};

let exportFile = (ref: Record<string, unknown>) => ({
  id: 'fil_1',
  instanceOid: 3n,
  delegatorRef: ref,
  createdAt: now,
  expiresAt: new Date(now.getTime() + 7 * dayMs)
});

let logsRef = (overrides: Record<string, unknown> = {}) => ({
  instanceId: 'inst_1',
  kind: 'logs',
  format: 'csv',
  query: {
    filter: {
      from: new Date(now.getTime() - dayMs).toISOString(),
      to: now.toISOString()
    }
  },
  includeContent: false,
  createdBy: { type: 'member', id: 'mem_1' },
  ...overrides
});

describe('ai gateway export range', () => {
  it('defaults to the last 7 days up to now', () => {
    expect(resolveAiGatewayExportRange({ now, logRetentionDays: 30 })).toEqual({
      from: new Date(now.getTime() - 7 * dayMs),
      to: now
    });
  });

  it('caps the range at now and at log retention', () => {
    expect(
      resolveAiGatewayExportRange({
        from: new Date(now.getTime() - 90 * dayMs),
        to: new Date(now.getTime() + dayMs),
        now,
        logRetentionDays: 14
      })
    ).toEqual({ from: new Date(now.getTime() - 14 * dayMs), to: now });
  });

  it('rejects a range that is empty after capping', () => {
    expect(() =>
      resolveAiGatewayExportRange({
        from: new Date(now.getTime() - 60 * dayMs),
        to: new Date(now.getTime() - 40 * dayMs),
        now,
        logRetentionDays: 30
      })
    ).toThrow(/range is empty/);
  });
});

describe('ai gateway export query', () => {
  let base = { kind: 'usage', format: 'csv', canReadInferenceLogs: true } as const;

  it('requires inference log access for log exports', () => {
    expect(() =>
      assertAiGatewayExportQuery({ ...base, kind: 'logs', canReadInferenceLogs: false })
    ).toThrow(/access to inference logs/);
    expect(() =>
      assertAiGatewayExportQuery({ ...base, canReadInferenceLogs: false })
    ).not.toThrow();
  });

  it('only includes content in JSONL log exports', () => {
    expect(() =>
      assertAiGatewayExportQuery({ ...base, kind: 'logs', includeContent: true })
    ).toThrow(/JSONL log exports/);
    expect(() =>
      assertAiGatewayExportQuery({ ...base, format: 'jsonl', includeContent: true })
    ).toThrow(/JSONL log exports/);
    expect(() =>
      assertAiGatewayExportQuery({
        ...base,
        kind: 'logs',
        format: 'jsonl',
        includeContent: true
      })
    ).not.toThrow();
  });

  it('keeps grouping and intervals to usage exports', () => {
    expect(() =>
      assertAiGatewayExportQuery({ ...base, kind: 'logs', groupBy: 'model' })
    ).toThrow(/only apply to usage/);
    expect(() =>
      assertAiGatewayExportQuery({ ...base, groupBy: 'status', interval: '1h' })
    ).toThrow(/cannot be grouped by `status`/);
    expect(() =>
      assertAiGatewayExportQuery({ ...base, groupBy: 'model', interval: '1h' })
    ).not.toThrow();
  });
});

describe('ai gateway export log chunks', () => {
  it('writes a CSV header and one flattened row per log', async () => {
    let fetchPage = vi.fn().mockResolvedValue(page([log()], null));

    let text = await collect(
      await exportLogChunks({ format: 'csv', pageSize: 2000, maxRows: 100, fetchPage })
    );
    let [header, row, rest] = text.split('\n');

    expect(header).toBe(logCsvColumns.join(','));
    expect(rest).toBe('');

    let record = Object.fromEntries(
      logCsvColumns.map((column, i) => [column, parseCsvRow(row!)[i]])
    );
    expect(record).toMatchObject({
      id: 'ailog_1',
      received_at: '2026-11-22T10:00:00.000Z',
      token_name: 'Backend',
      model: 'openai/gpt-5',
      provider_connection_id: 'metorial',
      input_tokens: '120',
      cache_read_tokens: '20',
      reasoning_tokens: '5',
      cost_usd: '0.002',
      metorial_cost_usd: '0.002',
      cache_hit: 'false',
      guardrail_blocked: 'false',
      ttft_ms: '210',
      metadata: '{"team":"search"}'
    });
  });

  it('quotes CSV cells and defuses spreadsheet formulas', async () => {
    let fetchPage = vi.fn().mockResolvedValue(
      page(
        [
          log({
            request_id: '=HYPERLINK("https://evil.test")',
            request: { user_agent: 'agent, "quoted"\nnext' }
          })
        ],
        null
      )
    );

    let text = await collect(
      await exportLogChunks({ format: 'csv', pageSize: 2000, maxRows: 100, fetchPage })
    );
    let body = text.slice(text.indexOf('\n') + 1);
    let cells = parseCsvRow(body.slice(0, -1));

    expect(cells[logCsvColumns.indexOf('request_id')]).toBe(
      `'=HYPERLINK("https://evil.test")`
    );
    expect(cells[logCsvColumns.indexOf('user_agent')]).toBe('agent, "quoted"\nnext');
    expect(cells).toHaveLength(logCsvColumns.length);
  });

  it('writes the public log shape as JSONL and follows the cursor', async () => {
    let fetchPage = vi
      .fn()
      .mockResolvedValueOnce(page([log({ id: 'ailog_1' })], 'cur_1'))
      .mockResolvedValueOnce(page([log({ id: 'ailog_2' })], null));

    let text = await collect(
      await exportLogChunks({ format: 'jsonl', pageSize: 1, maxRows: 100, fetchPage })
    );
    let lines = text
      .trimEnd()
      .split('\n')
      .map(line => JSON.parse(line));

    expect(lines).toEqual([log({ id: 'ailog_1' }), log({ id: 'ailog_2' })]);
    expect(fetchPage.mock.calls).toEqual([[{ limit: 1 }], [{ cursor: 'cur_1', limit: 1 }]]);
  });

  it.each([
    ['csv', /^# truncated: The export stopped after 3 rows\./],
    ['jsonl', /^\{"truncated":true,"message":"The export stopped after 3 rows\./]
  ] as const)('stops at the row cap with a %s marker', async (format, marker) => {
    let fetchPage = vi.fn().mockImplementation(async ({ limit }: { limit: number }) =>
      page(
        Array.from({ length: limit }, (_, i) => log({ id: `ailog_${i}` })),
        'cur_next'
      )
    );

    let text = await collect(
      await exportLogChunks({ format, pageSize: 2, maxRows: 3, fetchPage })
    );
    let lines = text.trimEnd().split('\n');

    expect(fetchPage.mock.calls.map(([call]) => call.limit)).toEqual([2, 1]);
    expect(lines).toHaveLength(format == 'csv' ? 5 : 4);
    expect(lines.at(-1)).toMatch(marker);
  });

  it('ends without a marker when the last page fills the cap exactly', async () => {
    let fetchPage = vi.fn().mockResolvedValue(page([log(), log()], null));

    let text = await collect(
      await exportLogChunks({ format: 'jsonl', pageSize: 2, maxRows: 2, fetchPage })
    );

    expect(text).not.toContain('truncated');
  });
});

describe('ai gateway export service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ now, toFake: ['Date'] });

    mocks.gateway.instance.get.mockResolvedValue({ logRetentionDays: 30 });
    mocks.findInstance.mockResolvedValue(instance);
    mocks.getConsumerById.mockImplementation(async ({ consumerId }) => ({ id: consumerId }));
    mocks.findConsumersById.mockResolvedValue([]);
    mocks.createDelegatedFile.mockImplementation(async d => ({
      ...exportFile(d.delegatorRef),
      status: 'active',
      purpose: { slug: 'ai_gateway_export', canHaveLinks: true },
      expiresAt: d.input.expiresAt
    }));
    mocks.createFileLink.mockImplementation(async d => ({
      id: 'flk_1',
      key: 'key_1',
      expiresAt: d.input.expiresAt,
      file: d.file
    }));
  });

  it('stores the frozen query in the delegated file and audits the export', async () => {
    let created = await aiGatewayExportService.create({
      instance,
      auditScope,
      canReadInferenceLogs: true,
      input: {
        kind: 'logs',
        format: 'jsonl',
        filter: { consumerIds: ['con_1'], statuses: ['failed'] },
        includeContent: true
      }
    });

    let expiresAt = new Date(now.getTime() + 7 * dayMs);
    let from = new Date(now.getTime() - 7 * dayMs);
    let ref = {
      instanceId: 'inst_1',
      kind: 'logs',
      format: 'jsonl',
      query: {
        filter: { statuses: ['failed'], consumerRefs: ['con_1'], from, to: now },
        groupBy: undefined,
        interval: undefined
      },
      includeContent: true,
      createdBy: { type: 'member', id: 'mem_1' }
    };

    expect(mocks.createDelegatedFile).toHaveBeenCalledWith({
      project: instance.project,
      instance,
      purpose: 'ai_gateway_export',
      delegatorKey: 'ai-gateway-export',
      delegatorRef: ref,
      input: {
        name: 'ai-gateway-logs-20261116T1200Z-20261123T1200Z.jsonl',
        mimeType: 'application/x-ndjson',
        size: 0,
        expiresAt
      }
    });
    expect(mocks.createFileLink).toHaveBeenCalledWith(
      expect.objectContaining({ input: { expiresAt } })
    );
    expect(created).toMatchObject({
      id: 'fil_1',
      kind: 'logs',
      includeContent: true,
      fileLink: { id: 'flk_1', key: 'key_1', expiresAt },
      expiresAt
    });
    expect(mocks.fire).toHaveBeenCalledWith('ai_gateway.export.created:after', {
      auditScope,
      instance,
      export: {
        id: 'fil_1',
        kind: 'logs',
        format: 'jsonl',
        from,
        to: now,
        query: ref.query,
        includeContent: true,
        expiresAt
      }
    });
  });

  it('refuses log exports without inference log access before touching the gateway', async () => {
    await expect(
      aiGatewayExportService.create({
        instance,
        auditScope,
        canReadInferenceLogs: false,
        input: { kind: 'logs', format: 'csv', filter: {} }
      })
    ).rejects.toMatchObject({ data: { status: 403 } });

    expect(mocks.gateway.instance.get).not.toHaveBeenCalled();
    expect(mocks.createDelegatedFile).not.toHaveBeenCalled();
  });

  it('requests content only for JSONL exports created with it', async () => {
    mocks.gateway.inferenceLog.exportPage.mockResolvedValue(page([log()], null));

    let jsonl = await aiGatewayExportService.open({
      file: exportFile(logsRef({ format: 'jsonl', includeContent: true }))
    });
    await readStream(jsonl.stream);

    let csv = await aiGatewayExportService.open({
      file: exportFile(logsRef({ format: 'csv', includeContent: true }))
    });
    await readStream(csv.stream);

    expect(jsonl.mimeType).toBe('application/x-ndjson');
    expect(csv.mimeType).toBe('text/csv; charset=utf-8');
    expect(mocks.gateway.inferenceLog.exportPage.mock.calls).toEqual([
      [expect.objectContaining({ includeContent: true, limit: 100 })],
      [expect.objectContaining({ includeContent: false, limit: 2000 })]
    ]);
    expect(mocks.gateway.inferenceLog.exportPage).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org_1',
        instanceId: 'inst_1',
        filter: {
          from: new Date(now.getTime() - dayMs),
          to: now
        }
      })
    );
  });

  it('fails before streaming when the file does not belong to the ref instance', async () => {
    mocks.findInstance.mockResolvedValue({ ...instance, id: 'inst_other' });

    await expect(
      aiGatewayExportService.open({ file: exportFile(logsRef()) })
    ).rejects.toMatchObject({ data: { status: 412 } });
    expect(mocks.gateway.inferenceLog.exportPage).not.toHaveBeenCalled();
  });

  it('encodes a grouped usage breakdown with consumer names and the other row', async () => {
    let row = (key: string | null, label: string | null, costUsd: number) => ({
      key,
      label,
      requests: 2,
      succeeded: 2,
      failed: 0,
      rejected: 0,
      cancelled: 0,
      inputTokens: 10,
      outputTokens: 5,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      reasoningTokens: 0,
      costUsd,
      metorialCostUsd: costUsd,
      customerCostUsd: 0,
      decisionCostUsd: 0,
      cacheHits: 0,
      savedUsd: 0,
      guardrailBlocked: 0,
      guardrailFlagged: 0,
      latencyMs: { p50: 100, p95: 200, avg: 120 },
      ttftMs: { p50: 50, avg: 60 }
    });

    mocks.gateway.inferenceLog.usageBreakdown.mockResolvedValue({
      rows: [row('con_1', null, 0.5)],
      other: { ...row('other', null, 0.1), label: undefined },
      total: row(null, null, 0.6)
    });
    mocks.findConsumersById.mockResolvedValue([{ id: 'con_1', name: 'Jane' }]);

    let opened = await aiGatewayExportService.open({
      file: exportFile(
        logsRef({
          kind: 'usage',
          format: 'jsonl',
          query: { ...logsRef().query, groupBy: 'consumer' }
        })
      )
    });
    let lines = (await readStream(opened.stream))
      .trimEnd()
      .split('\n')
      .map(line => JSON.parse(line));

    expect(mocks.gateway.inferenceLog.usageBreakdown).toHaveBeenCalledWith(
      expect.objectContaining({ groupBy: 'consumer', limit: 100 })
    );
    expect(lines).toEqual([
      expect.objectContaining({
        key: 'con_1',
        label: 'Jane',
        cost_usd: 0.5,
        latency_p95_ms: 200
      }),
      expect.objectContaining({ key: 'other', label: null, cost_usd: 0.1 })
    ]);
  });

  it('encodes a usage timeline as one CSV row per bucket and series', async () => {
    let lite = (requests: number) => ({
      requests,
      succeeded: requests,
      failed: 0,
      rejected: 0,
      cancelled: 0,
      inputTokens: 1,
      outputTokens: 1,
      costUsd: 0.01,
      metorialCostUsd: 0
    });

    mocks.gateway.inferenceLog.usageTimeline.mockResolvedValue({
      interval: '1h',
      buckets: [
        {
          start: new Date('2026-11-23T10:00:00.000Z'),
          total: lite(3),
          series: { 'openai/gpt-5': lite(2), other: lite(1) }
        }
      ],
      keys: [
        { key: 'openai/gpt-5', label: 'GPT-5' },
        { key: 'other', label: null }
      ]
    });

    let opened = await aiGatewayExportService.open({
      file: exportFile(
        logsRef({
          kind: 'usage',
          query: { ...logsRef().query, groupBy: 'model', interval: '1h' }
        })
      )
    });
    let lines = (await readStream(opened.stream)).trimEnd().split('\n');

    expect(lines).toEqual([
      'start,key,label,requests,succeeded,failed,rejected,cancelled,input_tokens,output_tokens,cost_usd,metorial_cost_usd',
      '2026-11-23T10:00:00.000Z,openai/gpt-5,GPT-5,2,2,0,0,0,1,1,0.01,0',
      '2026-11-23T10:00:00.000Z,other,,1,1,0,0,0,1,1,0.01,0'
    ]);
  });
});
