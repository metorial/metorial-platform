import { v, type ValidationTypeValue } from '@lowerdeck/validation';
import type { ExportRecord } from './record';

export let sourceFilterSchema = v.object({
  projectIds: v.optional(v.array(v.string())),
  instanceIds: v.optional(v.array(v.string())),
  types: v.optional(v.array(v.string()))
});

export type SourceFilter = ValidationTypeValue<typeof sourceFilterSchema>;

let isEmpty = (list: string[] | undefined) => !list || list.length == 0;

export let normalizeSourceFilter = (filter: SourceFilter | null | undefined): SourceFilter => {
  let normalized: SourceFilter = {};

  if (!isEmpty(filter?.projectIds)) normalized.projectIds = [...new Set(filter!.projectIds)];
  if (!isEmpty(filter?.instanceIds))
    normalized.instanceIds = [...new Set(filter!.instanceIds)];
  if (!isEmpty(filter?.types)) normalized.types = [...new Set(filter!.types)];

  return normalized;
};

export let matchesSourceFilter = (
  record: Pick<ExportRecord, 'projectId' | 'instanceId' | 'type'>,
  filter: SourceFilter | null | undefined
) => {
  if (!filter) return true;

  if (!isEmpty(filter.types) && !filter.types!.includes(record.type)) return false;

  if (!isEmpty(filter.projectIds)) {
    if (!record.projectId || !filter.projectIds!.includes(record.projectId)) return false;
  }

  if (!isEmpty(filter.instanceIds)) {
    if (!record.instanceId || !filter.instanceIds!.includes(record.instanceId)) return false;
  }

  return true;
};
