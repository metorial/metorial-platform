import type {
  DashboardInstanceAiGatewayExportsCreateBody,
  DashboardInstanceAiGatewayExportsGetOutput
} from '@metorial/dashboard-sdk';
import { toFilterQuery } from '../common/filter/params';
import type { GatewayUsageFilter } from '../common/filter/types';

export type GatewayExport = DashboardInstanceAiGatewayExportsGetOutput;
export type GatewayExportBody = DashboardInstanceAiGatewayExportsCreateBody;
export type GatewayExportKind = GatewayExportBody['kind'];
export type GatewayExportFormat = GatewayExportBody['format'];
export type GatewayExportGroupBy = NonNullable<GatewayExportBody['groupBy']>;
export type GatewayExportInterval = NonNullable<GatewayExportBody['interval']>;

export let maxActiveExports = 3;

export let exportKindLabels: Record<GatewayExportKind, string> = {
  logs: 'Request Logs',
  usage: 'Usage'
};

export let exportFormatLabels: Record<GatewayExportFormat, string> = {
  csv: 'CSV',
  jsonl: 'JSONL'
};

export let exportGroupByLabels: Record<GatewayExportGroupBy, string> = {
  model: 'Model',
  provider: 'Provider',
  provider_connection: 'Connection',
  token: 'Token',
  consumer: 'Consumer',
  virtual_model: 'Virtual Model',
  rule: 'Rule',
  status: 'Status',
  error_code: 'Error Code',
  source: 'Source'
};

export let exportIntervalLabels: Record<GatewayExportInterval, string> = {
  '5m': '5 Minutes',
  '15m': '15 Minutes',
  '1h': 'Hourly',
  '6h': '6 Hours',
  '1d': 'Daily'
};

let timelineIncompatibleGroupBys: GatewayExportGroupBy[] = ['status', 'error_code'];

export let isGroupByAllowed = (
  groupBy: GatewayExportGroupBy,
  interval: GatewayExportInterval | null
) => !interval || !timelineIncompatibleGroupBys.includes(groupBy);

export let isExportActive = (status: GatewayExport['status']) =>
  status == 'queued' || status == 'running';

export type ExportDraft = {
  kind: GatewayExportKind;
  format: GatewayExportFormat;
  from: Date;
  to: Date;
  filter: GatewayUsageFilter;
  groupBy: GatewayExportGroupBy | null;
  interval: GatewayExportInterval | null;
  includeContent: boolean;
};

export let canIncludeContent = (draft: Pick<ExportDraft, 'kind' | 'format'>) =>
  draft.kind == 'logs' && draft.format == 'jsonl';

export let toExportBody = (draft: ExportDraft): GatewayExportBody => {
  let body: GatewayExportBody = {
    kind: draft.kind,
    format: draft.format,
    from: draft.from,
    to: draft.to,
    ...toFilterQuery(draft.filter)
  };

  if (draft.kind == 'usage') {
    if (draft.interval) body.interval = draft.interval;
    if (draft.groupBy && isGroupByAllowed(draft.groupBy, draft.interval)) {
      body.groupBy = draft.groupBy;
    }
  }

  if (canIncludeContent(draft) && draft.includeContent) body.includeContent = true;

  return body;
};

let plural = (count: number, noun: string) => `${count} ${noun}${count == 1 ? '' : 's'}`;

let listOrCount = (values: string[], noun: string) =>
  values.length <= 2 ? values.join(', ') : plural(values.length, noun);

let titleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

export let summarizeExportFilter = (filter: GatewayExport['filter']) => {
  let parts = [
    filter.tokenId.length ? plural(filter.tokenId.length, 'token') : null,
    filter.consumerId.length ? plural(filter.consumerId.length, 'consumer') : null,
    filter.model.length ? listOrCount(filter.model, 'model') : null,
    filter.virtualModelId.length
      ? plural(filter.virtualModelId.length, 'virtual model')
      : null,
    filter.ruleId.length ? plural(filter.ruleId.length, 'rule') : null,
    filter.provider.length ? listOrCount(filter.provider, 'provider') : null,
    filter.providerConnectionId.length
      ? plural(filter.providerConnectionId.length, 'connection')
      : null,
    filter.status.length ? filter.status.map(titleCase).join(', ') : null,
    filter.source.length ? filter.source.map(titleCase).join(', ') : null
  ].filter((part): part is string => !!part);

  return parts.length ? parts.join(' · ') : 'All requests';
};

let filterFieldLabels: [keyof GatewayExport['filter'], string][] = [
  ['tokenId', 'Tokens'],
  ['consumerId', 'Consumers'],
  ['model', 'Models'],
  ['virtualModelId', 'Virtual models'],
  ['ruleId', 'Rules'],
  ['provider', 'Providers'],
  ['providerConnectionId', 'Connections'],
  ['status', 'Statuses'],
  ['source', 'Sources']
];

export let describeExportFilter = (filter: GatewayExport['filter']) =>
  filterFieldLabels
    .filter(([field]) => filter[field].length > 0)
    .map(([field, label]) => `${label}: ${(filter[field] as string[]).join(', ')}`);

export let summarizeExportShape = (
  gatewayExport: Pick<GatewayExport, 'kind' | 'groupBy' | 'interval' | 'includeContent'>
) => {
  if (gatewayExport.kind == 'logs') {
    return gatewayExport.includeContent
      ? 'One row per request, with content'
      : 'One row per request';
  }

  let parts = [
    gatewayExport.groupBy
      ? `By ${exportGroupByLabels[gatewayExport.groupBy].toLowerCase()}`
      : null,
    gatewayExport.interval ? exportIntervalLabels[gatewayExport.interval].toLowerCase() : null
  ].filter((part): part is string => !!part);

  return parts.length ? parts.join(', ') : 'Totals for the range';
};

let rangeDateFormat: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit'
};

export let formatExportRange = (from: Date | string, to: Date | string) => {
  let start = new Date(from);
  let end = new Date(to);
  let withYear = start.getFullYear() != end.getFullYear();
  let options = withYear ? { ...rangeDateFormat, year: 'numeric' as const } : rangeDateFormat;

  return `${start.toLocaleString(undefined, options)} – ${end.toLocaleString(undefined, options)}`;
};

let nameDateFormat: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };

export let formatExportName = (
  gatewayExport: Pick<GatewayExport, 'kind' | 'groupBy' | 'from' | 'to'>
) => {
  let start = new Date(gatewayExport.from);
  let end = new Date(gatewayExport.to);
  let withYear = start.getFullYear() != end.getFullYear();
  let options = withYear ? { ...nameDateFormat, year: 'numeric' as const } : nameDateFormat;

  let startLabel = start.toLocaleDateString(undefined, options);
  let endLabel = end.toLocaleDateString(undefined, options);
  let range = startLabel == endLabel ? startLabel : `${startLabel} – ${endLabel}`;

  let label =
    gatewayExport.kind == 'usage' && gatewayExport.groupBy
      ? `${exportKindLabels.usage} by ${exportGroupByLabels[gatewayExport.groupBy]}`
      : exportKindLabels[gatewayExport.kind];

  return `${label} · ${range}`;
};

export type ExportActorNames = Map<string, string>;

export let exportCreatedByLabel = (
  createdBy: GatewayExport['createdBy'],
  names: ExportActorNames
) => {
  let name = names.get(createdBy.id);
  if (name) return name;

  if (createdBy.type == 'org_actor' || createdBy.type == 'fine_grained_token')
    return 'API key';
  if (createdBy.type == 'system') return 'Metorial';

  return titleCase(createdBy.type.replace(/_/g, ' '));
};
