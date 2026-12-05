import type { GatewayExport } from '@mtsrc/ai-gateway-db';
import type {
  ExportFormat,
  ExportInterval,
  ExportKind,
  UsageGroupBy
} from '@mtsrc/ai-gateway-spec';

export let exportPresenter = (gatewayExport: GatewayExport) => ({
  object: 'ai_gateway#export',

  id: gatewayExport.id,
  status: gatewayExport.status,
  kind: gatewayExport.kind as ExportKind,
  format: gatewayExport.format as ExportFormat,

  from: gatewayExport.rangeFrom,
  to: gatewayExport.rangeTo,
  filter: gatewayExport.filter,
  groupBy: gatewayExport.groupBy as UsageGroupBy | null,
  interval: gatewayExport.interval as ExportInterval | null,
  includeContent: gatewayExport.includeContent,

  rows: Number(gatewayExport.rows),
  bytes: Number(gatewayExport.bytes),
  parts: gatewayExport.parts.length,
  truncated: gatewayExport.truncated,
  error: gatewayExport.error,

  fileRef: gatewayExport.fileRef,
  createdBy: gatewayExport.createdBy,

  completedAt: gatewayExport.completedAt,
  expiresAt: gatewayExport.expiresAt,
  createdAt: gatewayExport.createdAt
});
