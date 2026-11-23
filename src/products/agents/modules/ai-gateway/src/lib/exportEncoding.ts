import { platformConnectionKey } from '@mtsrc/ai-gateway-spec';
import type { AiGateway } from './client';

export type AiGatewayExportPage = Awaited<ReturnType<AiGateway['inferenceLog']['exportPage']>>;

// Cache and guardrail summaries only exist on logs once those features write them.
export type AiGatewayExportLog = AiGatewayExportPage['items'][number] & {
  cache?: { hit?: boolean } | null;
  guardrails?: { blocked?: boolean } | null;
};

type BreakdownRow = Awaited<
  ReturnType<AiGateway['inferenceLog']['usageBreakdown']>
>['rows'][number];

type UsageLite = Awaited<
  ReturnType<AiGateway['inferenceLog']['usageTimeline']>
>['buckets'][number]['total'];

type Cell = string | number | boolean | null | undefined;

export let logCsvColumns = [
  'id',
  'received_at',
  'request_id',
  'status',
  'error_code',
  'source',
  'token_id',
  'token_name',
  'consumer_id',
  'requested_model',
  'model',
  'virtual_model',
  'rule_id',
  'provider',
  'provider_connection_id',
  'dialect',
  'operation',
  'input_tokens',
  'output_tokens',
  'cache_read_tokens',
  'reasoning_tokens',
  'cost_usd',
  'metorial_cost_usd',
  'customer_cost_usd',
  'decision_cost_usd',
  'cache_hit',
  'guardrail_blocked',
  'total_ms',
  'ttft_ms',
  'user_agent',
  'metadata'
] as const;

export let breakdownCsvColumns = [
  'key',
  'label',
  'requests',
  'succeeded',
  'failed',
  'rejected',
  'cancelled',
  'input_tokens',
  'output_tokens',
  'cache_read_tokens',
  'cache_write_tokens',
  'reasoning_tokens',
  'cost_usd',
  'metorial_cost_usd',
  'customer_cost_usd',
  'decision_cost_usd',
  'cache_hits',
  'saved_usd',
  'guardrail_blocked',
  'guardrail_flagged',
  'latency_p50_ms',
  'latency_p95_ms',
  'latency_avg_ms',
  'ttft_p50_ms',
  'ttft_avg_ms'
] as const;

export let timelineCsvColumns = [
  'start',
  'key',
  'label',
  'requests',
  'succeeded',
  'failed',
  'rejected',
  'cancelled',
  'input_tokens',
  'output_tokens',
  'cost_usd',
  'metorial_cost_usd'
] as const;

export type ExportRecord<Columns extends readonly string[]> = Record<Columns[number], Cell>;

// Spreadsheets run cells that start with these as formulas, and request ids, user agents and
// metadata come straight from API clients.
let formulaPrefixes = ['=', '+', '-', '@', '\t', '\r'];

let csvCell = (value: Cell) => {
  if (value === null || value === undefined) return '';
  if (typeof value != 'string') return String(value);

  let text = formulaPrefixes.some(prefix => value.startsWith(prefix)) ? `'${value}` : value;

  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export let csvLine = (cells: readonly Cell[]) => `${cells.map(csvCell).join(',')}\n`;

export let csvRecordLine = <Columns extends readonly string[]>(
  columns: Columns,
  record: ExportRecord<Columns>
) => csvLine(columns.map(column => record[column as Columns[number]]));

export let jsonLine = (value: unknown) => `${JSON.stringify(value)}\n`;

export let truncationLine = (d: { format: 'csv' | 'jsonl'; maxRows: number }) => {
  let message = `The export stopped after ${d.maxRows} rows. Narrow the time range or filters to export the rest.`;

  return d.format == 'csv'
    ? `# truncated: ${message}\n`
    : jsonLine({ truncated: true, message });
};

let iso = (value: Date | string | null | undefined) =>
  value ? new Date(value).toISOString() : null;

export let logToRecord = (
  log: AiGatewayExportLog,
  tokenNames: Record<string, string>
): ExportRecord<typeof logCsvColumns> => ({
  id: log.id,
  received_at: iso(log.timing.received_at),
  request_id: log.request_id,
  status: log.status,
  error_code: log.error?.code,
  source: log.source,
  token_id: log.token_id,
  token_name: tokenNames[log.token_id],
  consumer_id: log.consumer_id,
  requested_model: log.requested_model,
  model: log.model?.slug,
  virtual_model: log.virtual_model?.slug,
  rule_id: log.virtual_model?.rule_id,
  provider: log.route?.provider,
  provider_connection_id:
    log.route?.connection_owner == 'platform'
      ? platformConnectionKey
      : log.route?.connection_id,
  dialect: log.dialect,
  operation: log.operation,
  input_tokens: log.usage?.input.total,
  output_tokens: log.usage?.output.total,
  cache_read_tokens: log.usage?.input.cache_read,
  reasoning_tokens: log.usage?.output.reasoning,
  cost_usd: log.cost.total_usd,
  metorial_cost_usd: log.cost.metorial_usd,
  customer_cost_usd: log.cost.customer_usd,
  decision_cost_usd: log.cost.decision_usd,
  cache_hit: log.cache?.hit ?? false,
  guardrail_blocked: log.guardrails?.blocked ?? false,
  total_ms: log.timing.total_ms,
  ttft_ms: log.timing.time_to_first_token_ms,
  user_agent: log.request.user_agent,
  metadata: JSON.stringify(log.metadata ?? {})
});

export let breakdownRowToRecord = (
  row: Omit<BreakdownRow, 'label'>,
  label: string | null
): ExportRecord<typeof breakdownCsvColumns> => ({
  key: row.key,
  label,
  requests: row.requests,
  succeeded: row.succeeded,
  failed: row.failed,
  rejected: row.rejected,
  cancelled: row.cancelled,
  input_tokens: row.inputTokens,
  output_tokens: row.outputTokens,
  cache_read_tokens: row.cacheReadTokens,
  cache_write_tokens: row.cacheWriteTokens,
  reasoning_tokens: row.reasoningTokens,
  cost_usd: row.costUsd,
  metorial_cost_usd: row.metorialCostUsd,
  customer_cost_usd: row.customerCostUsd,
  decision_cost_usd: row.decisionCostUsd,
  cache_hits: row.cacheHits,
  saved_usd: row.savedUsd,
  guardrail_blocked: row.guardrailBlocked,
  guardrail_flagged: row.guardrailFlagged,
  latency_p50_ms: row.latencyMs.p50,
  latency_p95_ms: row.latencyMs.p95,
  latency_avg_ms: row.latencyMs.avg,
  ttft_p50_ms: row.ttftMs.p50,
  ttft_avg_ms: row.ttftMs.avg
});

export let timelineRowToRecord = (d: {
  start: Date | string;
  key: string | null;
  label: string | null;
  usage: UsageLite;
}): ExportRecord<typeof timelineCsvColumns> => ({
  start: iso(d.start),
  key: d.key,
  label: d.label,
  requests: d.usage.requests,
  succeeded: d.usage.succeeded,
  failed: d.usage.failed,
  rejected: d.usage.rejected,
  cancelled: d.usage.cancelled,
  input_tokens: d.usage.inputTokens,
  output_tokens: d.usage.outputTokens,
  cost_usd: d.usage.costUsd,
  metorial_cost_usd: d.usage.metorialCostUsd
});

let encoder = new TextEncoder();

// Pulled one chunk at a time, so a slow client slows the export down instead of buffering it.
export let toByteStream = (chunks: AsyncIterable<string>) => {
  let iterator = chunks[Symbol.asyncIterator]();

  return new ReadableStream<Uint8Array>({
    pull: async controller => {
      let next = await iterator.next();
      if (next.done) controller.close();
      else controller.enqueue(encoder.encode(next.value));
    },
    cancel: async () => {
      await iterator.return?.();
    }
  });
};

export let exportLogChunks = async (d: {
  format: 'csv' | 'jsonl';
  pageSize: number;
  maxRows: number;
  fetchPage: (page: { cursor?: string; limit: number }) => Promise<AiGatewayExportPage>;
}) => {
  let firstPage = await d.fetchPage({ limit: Math.min(d.pageSize, d.maxRows) });

  return (async function* () {
    if (d.format == 'csv') yield csvLine(logCsvColumns);

    let page = firstPage;
    let rows = 0;

    while (true) {
      rows += page.items.length;

      yield page.items
        .map(item => {
          let log = item as AiGatewayExportLog;
          return d.format == 'csv'
            ? csvRecordLine(logCsvColumns, logToRecord(log, page.tokenNames))
            : jsonLine(log);
        })
        .join('');

      if (!page.nextCursor) return;

      if (rows >= d.maxRows) {
        yield truncationLine({ format: d.format, maxRows: d.maxRows });
        return;
      }

      page = await d.fetchPage({
        cursor: page.nextCursor,
        limit: Math.min(d.pageSize, d.maxRows - rows)
      });
    }
  })();
};
