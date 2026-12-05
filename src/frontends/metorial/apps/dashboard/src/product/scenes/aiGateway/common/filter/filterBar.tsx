import { FilterToolbar, type TableFilter, type TableFilterState } from '@metorial/ui-product';
import { useCurrentInstance } from '@metorial/state';
import React, { type SetStateAction, useEffect, useMemo, useRef, useState } from 'react';
import { defineEntityFilter, type EntityListQuery } from '../../../entityFilters';
import {
  filterGatewayOptions,
  type GatewayEntityOptions,
  useGatewayConnectionOptions,
  useGatewayConsumerOptions,
  useGatewayModelOptions,
  useGatewayProviderOptions,
  useGatewayRuleOptions,
  useGatewayTokenOptions,
  useGatewayVirtualModelOptions
} from '../entityOptions';
import { gatewayFilterParamKeys } from './params';
import {
  gatewayGuardrailActions,
  gatewayGuardrailChecks,
  gatewayLogStatuses,
  gatewaySources,
  type GatewayUsageFilter,
  type GatewayUsageFilterField
} from './types';

export let defaultGatewayFilterFields: GatewayUsageFilterField[] = [
  'model',
  'provider',
  'status',
  'tokenId',
  'consumerId',
  'virtualModelId',
  'providerConnectionId',
  'source',
  'cacheHit'
];

let statusLabels = {
  succeeded: 'Succeeded',
  failed: 'Failed',
  rejected: 'Rejected',
  cancelled: 'Cancelled'
};

let sourceLabels = { api: 'API', playground: 'Playground' };

let guardrailCheckLabels = { pii: 'PII', secrets: 'Secrets', blocked_terms: 'Blocked Terms' };

let guardrailActionLabels = { block: 'Block', redact: 'Redact', flag: 'Flag' };

let listFields = [
  'tokenId',
  'consumerId',
  'model',
  'virtualModelId',
  'ruleId',
  'provider',
  'providerConnectionId',
  'status',
  'source'
] as const;

type ListField = (typeof listFields)[number];

let isListField = (field: GatewayUsageFilterField): field is ListField =>
  (listFields as readonly string[]).includes(field);

let fieldByKey = Object.fromEntries(
  Object.entries(gatewayFilterParamKeys).map(([field, key]) => [key, field])
) as Record<string, GatewayUsageFilterField>;

let select = (
  field: GatewayUsageFilterField,
  label: string,
  options: { id: string; label: string }[]
): TableFilter<any> => {
  let key = gatewayFilterParamKeys[field];
  return {
    id: key,
    fields: [key],
    label,
    description: `Filter by ${label.toLowerCase()}`,
    type: 'select',
    options
  };
};

let toOptions = <T extends string>(values: readonly T[], labels: Record<T, string>) =>
  values.map(value => ({ id: value, label: labels[value] }));

let recent =
  (useOptions: (instanceId: string | undefined) => GatewayEntityOptions) =>
  (q: EntityListQuery | null) => {
    let instance = useCurrentInstance();
    let options = useOptions(q ? instance.data?.id : undefined);
    let idsKey = q?.ids?.join(',');

    return useMemo(
      () => ({
        items: filterGatewayOptions(options.items, { ids: idsKey?.split(',') }),
        isLoading: options.isLoading
      }),
      [options, idsKey]
    );
  };

let buildFilter = (
  field: GatewayUsageFilterField,
  providers: { id: string; label: string }[]
): TableFilter<any> | undefined => {
  let key = gatewayFilterParamKeys[field];

  switch (field) {
    case 'model':
      return defineEntityFilter({
        id: key,
        label: 'Model',
        noun: 'models',
        mode: 'search',
        useList: q => {
          let instance = useCurrentInstance();
          return useGatewayModelOptions(q ? instance.data?.id : undefined, {
            search: q?.search,
            slugs: q?.ids
          });
        }
      })();

    case 'consumerId':
      return defineEntityFilter({
        id: key,
        label: 'Consumer',
        noun: 'consumers',
        mode: 'search',
        useList: q => {
          let instance = useCurrentInstance();
          return useGatewayConsumerOptions(q ? instance.data?.id : undefined, {
            search: q?.search,
            ids: q?.ids
          });
        }
      })();

    case 'tokenId':
      return defineEntityFilter({
        id: key,
        label: 'Token',
        noun: 'tokens',
        mode: 'recent',
        useList: recent(useGatewayTokenOptions)
      })();

    case 'virtualModelId':
      return defineEntityFilter({
        id: key,
        label: 'Virtual Model',
        noun: 'virtual models',
        mode: 'recent',
        useList: recent(instanceId => useGatewayVirtualModelOptions(instanceId))
      })();

    case 'ruleId':
      return defineEntityFilter({
        id: key,
        label: 'Routing Rule',
        noun: 'routing rules',
        mode: 'recent',
        useList: recent(useGatewayRuleOptions)
      })();

    case 'provider':
      return select(field, 'Provider', providers);

    case 'providerConnectionId':
      return defineEntityFilter({
        id: key,
        label: 'Connection',
        noun: 'connections',
        mode: 'recent',
        useList: recent(instanceId =>
          useGatewayConnectionOptions(instanceId, { includeMetorial: true })
        )
      })();

    case 'status':
      return select(field, 'Status', toOptions(gatewayLogStatuses, statusLabels));

    case 'source':
      return select(field, 'Source', toOptions(gatewaySources, sourceLabels));

    case 'cacheHit':
      return select(field, 'Cache', [
        { id: 'hit', label: 'Hit' },
        { id: 'miss', label: 'Miss' }
      ]);

    case 'guardrailCheck':
      return select(
        field,
        'Guardrail',
        toOptions(gatewayGuardrailChecks, guardrailCheckLabels)
      );

    case 'guardrailAction':
      return select(
        field,
        'Guardrail Action',
        toOptions(gatewayGuardrailActions, guardrailActionLabels)
      );
  }
};

let toValues = (filter: GatewayUsageFilter, field: GatewayUsageFilterField): string[] => {
  if (isListField(field)) return filter[field] ?? [];
  if (field == 'cacheHit') {
    return filter.cacheHit === undefined ? [] : [filter.cacheHit ? 'hit' : 'miss'];
  }

  let single = filter[field];
  return single ? [single] : [];
};

export let toGatewayFilterState = (
  filter: GatewayUsageFilter,
  filters: TableFilter<any>[]
): TableFilterState[] =>
  filters.flatMap(definition => {
    let field = fieldByKey[definition.id];
    let value = field ? toValues(filter, field) : [];
    if (!value.length || (definition.type != 'select' && definition.type != 'entity'))
      return [];

    return [
      {
        id: definition.id,
        fields: definition.fields.map(String),
        type: definition.type,
        operation: 'eq' as const,
        value
      }
    ];
  });

export let fromGatewayFilterState = (
  states: TableFilterState[],
  base: GatewayUsageFilter = {}
): GatewayUsageFilter => {
  let next: GatewayUsageFilter = { ...base };

  for (let state of states) {
    let field = fieldByKey[state.id];
    if (!field || !Array.isArray(state.value)) continue;

    let values = state.value.filter((value): value is string => typeof value == 'string');
    let last = values[values.length - 1];

    if (isListField(field)) {
      (next as Record<ListField, string[]>)[field] = values;
    } else if (field == 'cacheHit') {
      next.cacheHit = last === undefined ? undefined : last == 'hit';
    } else if (field == 'guardrailCheck') {
      next.guardrailCheck = last;
    } else if (field == 'guardrailAction') {
      next.guardrailAction = gatewayGuardrailActions.find(action => action == last);
    }
  }

  return Object.fromEntries(
    Object.entries(next).filter(
      ([, value]) => value !== undefined && !(Array.isArray(value) && !value.length)
    )
  ) as GatewayUsageFilter;
};

let filterKey = (filter: GatewayUsageFilter) =>
  JSON.stringify(Object.entries(filter).sort(([a], [b]) => a.localeCompare(b)));

export let GatewayFilterBar = ({
  value,
  onChange,
  fields = defaultGatewayFilterFields,
  searchState,
  placeholder = 'Filter…',
  end,
  barEnd,
  size
}: {
  value: GatewayUsageFilter;
  onChange: (value: GatewayUsageFilter) => void;
  fields?: GatewayUsageFilterField[];
  searchState?: readonly [string, React.Dispatch<SetStateAction<string>>];
  placeholder?: string;
  end?: React.ReactNode;
  barEnd?: React.ReactNode;
  size?: '1' | '2' | '3';
}) => {
  let instance = useCurrentInstance();
  let fieldsKey = fields.join(',');
  let providers = useGatewayProviderOptions(
    fields.includes('provider') ? instance.data?.id : null
  ).items;

  let filters = useMemo(
    () =>
      fieldsKey
        .split(',')
        .map(field => buildFilter(field as GatewayUsageFilterField, providers))
        .filter((filter): filter is TableFilter<any> => !!filter),
    [fieldsKey, providers]
  );

  let valueKey = filterKey(value);
  let [pending, setPending] = useState<{ filter: GatewayUsageFilter; baseKey: string } | null>(
    null
  );

  let displayed = pending?.filter ?? value;
  let state = useMemo(() => toGatewayFilterState(displayed, filters), [displayed, filters]);

  let latest = useRef({ state, value, fields });
  latest.current = { state, value, fields };

  useEffect(() => {
    if (!pending) return;
    if (valueKey == filterKey(pending.filter) || valueKey != pending.baseKey) setPending(null);
  }, [valueKey, pending]);

  let setState = (action: SetStateAction<TableFilterState[]>) => {
    let current = latest.current;
    let nextState = typeof action == 'function' ? action(current.state) : action;
    let hidden = Object.fromEntries(
      Object.entries(current.value).filter(
        ([field]) => !current.fields.includes(field as GatewayUsageFilterField)
      )
    );

    let nextFilter = fromGatewayFilterState(nextState, hidden);
    let nextDisplayed = toGatewayFilterState(nextFilter, filters);
    latest.current = { ...current, state: nextDisplayed };

    setPending(prev => ({
      filter: nextFilter,
      baseKey: prev?.baseKey ?? filterKey(current.value)
    }));
    onChange(nextFilter);
  };

  return (
    <FilterToolbar
      filters={filters}
      filterState={[state, setState]}
      searchState={searchState}
      placeholder={placeholder}
      end={end}
      barEnd={barEnd}
      size={size}
    />
  );
};
