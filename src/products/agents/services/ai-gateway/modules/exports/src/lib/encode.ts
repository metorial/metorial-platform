import type {
  PublicInferenceLog,
  UsageRow,
  UsageRowLite
} from '@mtsrc/ai-gateway-module-logs';
import { platformConnectionKey, type ExportFormat } from '@mtsrc/ai-gateway-spec';

type Cell = string | number | boolean | null | undefined;

export type ExportConsumerNames = Record<string, { name: string; email: string }>;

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
  'consumer_name',
  'consumer_email',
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
  'cache_write_tokens',
  'cache_write_5m_tokens',
  'cache_write_1h_tokens',
  'cache_write_30m_tokens',
  'cache_write_12h_tokens',
  'reasoning_tokens',
  'cost_usd',
  'metorial_cost_usd',
  'customer_cost_usd',
  'decision_cost_usd',
  'priced',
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
  'served_input_tokens',
  'served_output_tokens',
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

export let recordLines = <Columns extends readonly string[]>(d: {
  format: ExportFormat;
  columns: Columns;
  records: ExportRecord<Columns>[];
  header: boolean;
}) =>
  d.format == 'csv'
    ? [
        ...(d.header ? [csvLine(d.columns)] : []),
        ...d.records.map(record => csvRecordLine(d.columns, record))
      ].join('')
    : d.records.map(record => jsonLine(record)).join('');

export let truncationLine = (d: { format: ExportFormat; rows: number }) => {
  let message = `The export stopped after ${d.rows} rows. Narrow the time range or filters to export the rest.`;

  return d.format == 'csv'
    ? `# truncated: ${message}\n`
    : jsonLine({ truncated: true, message });
};

let iso = (value: Date | string | null | undefined) =>
  value ? new Date(value).toISOString() : null;

let cacheWriteTokens = (log: PublicInferenceLog, ttl: string) =>
  log.usage?.input.cache_write.by_ttl
    .filter(write => write.ttl == ttl)
    .reduce((sum, write) => sum + write.tokens, 0);

export let logToRecord = (d: {
  log: PublicInferenceLog;
  tokenNames: Record<string, string>;
  consumers: ExportConsumerNames;
}): ExportRecord<typeof logCsvColumns> => {
  let { log } = d;
  let consumer = log.consumer_id ? d.consumers[log.consumer_id] : undefined;

  return {
    id: log.id,
    received_at: iso(log.timing.received_at),
    request_id: log.request_id,
    status: log.status,
    error_code: log.error?.code,
    source: log.source,
    token_id: log.token_id,
    token_name: d.tokenNames[log.token_id],
    consumer_id: log.consumer_id,
    consumer_name: consumer?.name,
    consumer_email: consumer?.email,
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
    cache_write_tokens: log.usage?.input.cache_write.total,
    cache_write_5m_tokens: cacheWriteTokens(log, '5m'),
    cache_write_1h_tokens: cacheWriteTokens(log, '1h'),
    cache_write_30m_tokens: cacheWriteTokens(log, '30m'),
    cache_write_12h_tokens: cacheWriteTokens(log, '12h'),
    reasoning_tokens: log.usage?.output.reasoning,
    cost_usd: log.cost.total_usd,
    metorial_cost_usd: log.cost.metorial_usd,
    customer_cost_usd: log.cost.customer_usd,
    decision_cost_usd: log.cost.decision_usd,
    priced: log.billed_cost?.priced,
    cache_hit: log.cache?.hit ?? false,
    guardrail_blocked: log.guardrails?.blocked ?? false,
    total_ms: log.timing.total_ms,
    ttft_ms: log.timing.time_to_first_token_ms,
    user_agent: log.request.user_agent,
    metadata: JSON.stringify(log.metadata ?? {})
  };
};

export let logLines = (d: {
  format: ExportFormat;
  logs: PublicInferenceLog[];
  tokenNames: Record<string, string>;
  consumers: ExportConsumerNames;
  header: boolean;
}) => {
  if (d.format == 'csv') {
    return recordLines({
      format: 'csv',
      columns: logCsvColumns,
      records: d.logs.map(log => logToRecord({ ...d, log })),
      header: d.header
    });
  }

  return d.logs
    .map(log => {
      let consumer = log.consumer_id ? d.consumers[log.consumer_id] : undefined;

      return jsonLine({
        ...log,
        token_name: d.tokenNames[log.token_id] ?? null,
        consumer_name: consumer?.name ?? null,
        consumer_email: consumer?.email ?? null
      });
    })
    .join('');
};

export let breakdownRowToRecord = (
  row: UsageRow,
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
  served_input_tokens: row.servedInputTokens,
  served_output_tokens: row.servedOutputTokens,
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
  usage: UsageRowLite;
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
