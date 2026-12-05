import { logDrainFilterSchema, type LogDrainFilter } from './logDrain';

export let exportKinds = ['logs', 'usage'] as const;
export let exportFormats = ['csv', 'jsonl'] as const;
export let exportIntervals = ['5m', '15m', '1h', '6h', '1d'] as const;
export let exportStatuses = ['queued', 'running', 'completed', 'failed', 'cancelled'] as const;

export type ExportKind = (typeof exportKinds)[number];
export type ExportFormat = (typeof exportFormats)[number];
export type ExportInterval = (typeof exportIntervals)[number];
export type ExportStatus = (typeof exportStatuses)[number];

export type GatewayExportFilter = LogDrainFilter;

export let exportFilterSchema = logDrainFilterSchema;

export type GatewayExportPart = { number: number; etag: string; size: number; rows: number };

export type GatewayExportActor = { type: string; id: string };

export let exportRetentionDays = 7;
export let maxActiveExportsPerInstance = 3;
export let exportMaxRows = 10_000_000;
export let exportMaxBytes = 5 * 1024 * 1024 * 1024;

export let exportMimeTypes: Record<ExportFormat, string> = {
  csv: 'text/csv; charset=utf-8',
  jsonl: 'application/x-ndjson'
};
