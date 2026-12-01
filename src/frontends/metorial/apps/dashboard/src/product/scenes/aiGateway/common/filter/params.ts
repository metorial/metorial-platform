import type { DashboardInstanceAiGatewayLogDrainsCreateBody } from '@metorial/dashboard-sdk';
import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  gatewayGuardrailActions,
  gatewayLogStatuses,
  gatewaySources,
  type GatewayUsageFilter,
  type GatewayUsageFilterField,
  type GatewayUsageFilterQuery,
  type GatewayUsageQuery
} from './types';

export let gatewayFilterParamKeys = {
  tokenId: 'token',
  consumerId: 'consumer',
  model: 'model',
  virtualModelId: 'vm',
  ruleId: 'rule',
  provider: 'provider',
  providerConnectionId: 'conn',
  status: 'status',
  source: 'source',
  cacheHit: 'cache',
  guardrailCheck: 'guardrail',
  guardrailAction: 'action'
} as const satisfies Record<GatewayUsageFilterField, string>;

let cacheParamValues = { hit: true, miss: false } as const;

let listFields = [
  'tokenId',
  'consumerId',
  'model',
  'virtualModelId',
  'ruleId',
  'provider',
  'providerConnectionId'
] as const;

let paginationParams = ['before', 'after'];

export type GatewayLogDrainFilter = NonNullable<
  DashboardInstanceAiGatewayLogDrainsCreateBody['filter']
>;

let readList = (params: URLSearchParams, key: string) => {
  let values = params
    .getAll(key)
    .flatMap(value => value.split(','))
    .map(value => value.trim())
    .filter(Boolean);

  return values.length ? [...new Set(values)] : undefined;
};

let readEnumList = <T extends string>(
  params: URLSearchParams,
  key: string,
  allowed: readonly T[]
) => {
  let values = readList(params, key)?.filter((value): value is T =>
    allowed.includes(value as T)
  );
  return values?.length ? values : undefined;
};

let nonEmpty = <T>(values: T[] | undefined) => (values?.length ? values : undefined);

export let parseGatewayFilter = (params: URLSearchParams): GatewayUsageFilter => {
  let filter: GatewayUsageFilter = {};

  for (let field of listFields) {
    let values = readList(params, gatewayFilterParamKeys[field]);
    if (values) filter[field] = values;
  }

  let status = readEnumList(params, gatewayFilterParamKeys.status, gatewayLogStatuses);
  if (status) filter.status = status;

  let source = readEnumList(params, gatewayFilterParamKeys.source, gatewaySources);
  if (source) filter.source = source;

  let cache = params.get(gatewayFilterParamKeys.cacheHit);
  if (cache == 'hit' || cache == 'miss') filter.cacheHit = cacheParamValues[cache];

  let check = params.get(gatewayFilterParamKeys.guardrailCheck)?.trim();
  if (check) filter.guardrailCheck = check;

  let action = readEnumList(
    params,
    gatewayFilterParamKeys.guardrailAction,
    gatewayGuardrailActions
  )?.[0];
  if (action) filter.guardrailAction = action;

  return filter;
};

export let serializeGatewayFilter = (
  filter: GatewayUsageFilter | null | undefined
): Record<string, string> => {
  let query: Record<string, string> = {};
  if (!filter) return query;

  for (let field of [...listFields, 'status', 'source'] as const) {
    let values = nonEmpty(filter[field]);
    if (values) query[gatewayFilterParamKeys[field]] = values.join(',');
  }

  if (filter.cacheHit !== undefined) {
    query[gatewayFilterParamKeys.cacheHit] = filter.cacheHit ? 'hit' : 'miss';
  }
  if (filter.guardrailCheck)
    query[gatewayFilterParamKeys.guardrailCheck] = filter.guardrailCheck;
  if (filter.guardrailAction) {
    query[gatewayFilterParamKeys.guardrailAction] = filter.guardrailAction;
  }

  return query;
};

export let applyGatewayFilter = (params: URLSearchParams, filter: GatewayUsageFilter) => {
  let next = new URLSearchParams(params);

  for (let key of [...Object.values(gatewayFilterParamKeys), ...paginationParams]) {
    next.delete(key);
  }
  for (let [key, value] of Object.entries(serializeGatewayFilter(filter))) {
    next.set(key, value);
  }

  return next;
};

export let hasGatewayFilter = (filter: GatewayUsageFilter | null | undefined) =>
  Object.keys(serializeGatewayFilter(filter)).length > 0;

let filterKey = (params: URLSearchParams) =>
  new URLSearchParams(serializeGatewayFilter(parseGatewayFilter(params))).toString();

export let useGatewayFilterParams = () => {
  let [params, setParams] = useSearchParams();
  let key = filterKey(params);

  let filter = useMemo(() => parseGatewayFilter(new URLSearchParams(key)), [key]);

  let setFilter = useCallback(
    (next: GatewayUsageFilter | ((current: GatewayUsageFilter) => GatewayUsageFilter)) =>
      setParams(
        current =>
          applyGatewayFilter(
            current,
            typeof next == 'function' ? next(parseGatewayFilter(current)) : next
          ),
        { replace: true }
      ),
    [setParams]
  );

  return [filter, setFilter] as const;
};

export let toFilterQuery = (
  filter: GatewayUsageFilter | null | undefined
): GatewayUsageFilterQuery => {
  if (!filter) return {};

  let query: GatewayUsageFilterQuery = {};

  for (let field of listFields) {
    let values = nonEmpty(filter[field]);
    if (values) query[field] = values;
  }

  let status = nonEmpty(filter.status);
  if (status) query.status = status;

  let source = nonEmpty(filter.source);
  if (source) query.source = source;

  if (filter.cacheHit !== undefined) query.cacheHit = filter.cacheHit;
  if (filter.guardrailCheck) query.guardrailCheck = filter.guardrailCheck;
  if (filter.guardrailAction) query.guardrailAction = filter.guardrailAction;

  return query;
};

export let toUsageQuery = (
  filter: GatewayUsageFilter | null | undefined,
  range: { from: Date; to: Date }
): GatewayUsageQuery => ({
  from: range.from,
  to: range.to,
  ...toFilterQuery(filter)
});

export let toLogDrainFilter = (filter: GatewayUsageFilter): GatewayLogDrainFilter => {
  let drain: GatewayLogDrainFilter = {
    tokenIds: nonEmpty(filter.tokenId),
    consumerIds: nonEmpty(filter.consumerId),
    models: nonEmpty(filter.model),
    virtualModelIds: nonEmpty(filter.virtualModelId),
    ruleIds: nonEmpty(filter.ruleId),
    providers: nonEmpty(filter.provider),
    providerConnectionIds: nonEmpty(filter.providerConnectionId),
    statuses: nonEmpty(filter.status),
    sources: nonEmpty(filter.source),
    cacheHit: filter.cacheHit,
    guardrail:
      filter.guardrailCheck || filter.guardrailAction
        ? { check: filter.guardrailCheck, action: filter.guardrailAction }
        : undefined
  };

  return Object.fromEntries(
    Object.entries(drain).filter(([, value]) => value !== undefined)
  ) as GatewayLogDrainFilter;
};

type Nullable<T> = { [K in keyof T]?: T[K] | null };

type StoredDrainFilter = Omit<Nullable<GatewayLogDrainFilter>, 'guardrail'> & {
  guardrail?: Nullable<NonNullable<GatewayLogDrainFilter['guardrail']>> | null;
};

let fromNullable = <T>(values: T[] | null | undefined) => nonEmpty(values ?? undefined);

export let fromLogDrainFilter = (
  drain: StoredDrainFilter | null | undefined
): GatewayUsageFilter => {
  if (!drain) return {};

  let filter: GatewayUsageFilter = {
    tokenId: fromNullable(drain.tokenIds),
    consumerId: fromNullable(drain.consumerIds),
    model: fromNullable(drain.models),
    virtualModelId: fromNullable(drain.virtualModelIds),
    ruleId: fromNullable(drain.ruleIds),
    provider: fromNullable(drain.providers),
    providerConnectionId: fromNullable(drain.providerConnectionIds),
    status: fromNullable(drain.statuses),
    source: fromNullable(drain.sources),
    cacheHit: drain.cacheHit ?? undefined,
    guardrailCheck: drain.guardrail?.check ?? undefined,
    guardrailAction: drain.guardrail?.action ?? undefined
  };

  return Object.fromEntries(
    Object.entries(filter).filter(([, value]) => value !== undefined)
  ) as GatewayUsageFilter;
};
