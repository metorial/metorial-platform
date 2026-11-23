import { v, type ValidationTypeValue } from '@lowerdeck/validation';
import {
  inferenceSources,
  inferenceStatuses,
  usageFilterSchema,
  usageGroupBys
} from '@mtsrc/ai-gateway-spec';

export let aiGatewayExportDelegatorKey = 'ai-gateway-export';

export let aiGatewayExportKinds = ['logs', 'usage'] as const;

export let aiGatewayExportFormats = ['csv', 'jsonl'] as const;

export let aiGatewayExportIntervals = ['5m', '15m', '1h', '6h', '1d'] as const;

export let aiGatewayExportGroupBys = usageGroupBys;

export let aiGatewayExportStatuses = inferenceStatuses;

export let aiGatewayExportSources = inferenceSources;

export type AiGatewayExportKind = (typeof aiGatewayExportKinds)[number];

export type AiGatewayExportFormat = (typeof aiGatewayExportFormats)[number];

// The file's `delegatorRef`. It is the whole record of an export: the file module stores it, and the
// content delegate re-runs it on every download.
export let aiGatewayExportRefSchema = v.object({
  instanceId: v.string(),
  kind: v.enumOf(aiGatewayExportKinds),
  format: v.enumOf(aiGatewayExportFormats),
  query: v.object({
    filter: usageFilterSchema,
    groupBy: v.optional(v.enumOf(aiGatewayExportGroupBys)),
    interval: v.optional(v.enumOf(aiGatewayExportIntervals))
  }),
  includeContent: v.boolean(),
  createdBy: v.object({ type: v.string(), id: v.string() })
});

export type AiGatewayExportRef = ValidationTypeValue<typeof aiGatewayExportRefSchema>;

export let parseAiGatewayExportRef = (value: unknown): AiGatewayExportRef | null => {
  let result = aiGatewayExportRefSchema.validate(value);
  return result.success ? result.value : null;
};
