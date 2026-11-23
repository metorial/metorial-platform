import { v, type ValidationTypeValue } from '@lowerdeck/validation';
import {
  exportFormats,
  exportIntervals,
  exportKinds,
  exportMimeTypes,
  exportStatuses,
  inferenceSources,
  inferenceStatuses,
  usageGroupBys
} from '@mtsrc/ai-gateway-spec';

export let aiGatewayExportDelegatorKey = 'ai-gateway-export';

export let aiGatewayExportKinds = exportKinds;

export let aiGatewayExportFormats = exportFormats;

export let aiGatewayExportIntervals = exportIntervals;

export let aiGatewayExportGroupBys = usageGroupBys;

export let aiGatewayExportStatuses = exportStatuses;

export let aiGatewayExportFilterStatuses = inferenceStatuses;

export let aiGatewayExportFilterSources = inferenceSources;

export let aiGatewayExportMimeTypes = exportMimeTypes;

export type AiGatewayExportKind = (typeof aiGatewayExportKinds)[number];

export type AiGatewayExportFormat = (typeof aiGatewayExportFormats)[number];

export let aiGatewayExportRefSchema = v.object({ exportId: v.string() });

export type AiGatewayExportRef = ValidationTypeValue<typeof aiGatewayExportRefSchema>;

export let parseAiGatewayExportRef = (value: unknown): AiGatewayExportRef | null => {
  let result = aiGatewayExportRefSchema.validate(value);
  return result.success ? result.value : null;
};
