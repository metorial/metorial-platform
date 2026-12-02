import { Paths } from '@metorial/frontend-config';
import { type MetricsQuery, serializeMetricsQuery } from '@metorial/metrics-page';
import { useCallback, useMemo } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { type InstanceContext, useInstanceContext } from '../../../lib/dataList';
import { serializeGatewayFilter } from './filter/params';
import type { GatewayUsageFilter } from './filter/types';

export type GatewayLinkContext = Pick<
  InstanceContext,
  'organization' | 'project' | 'instance'
>;

export type GatewayLinkRange = MetricsQuery | { from: Date; to: Date };

export type GatewayQueryParams = Record<string, string | number | boolean | null | undefined>;

export let gatewayPanelParams = {
  request: 'request',
  createToken: 'create'
} as const;

export let withGatewayQuery = (path: string, params: GatewayQueryParams) => {
  if (path == '#') return path;

  let [base, existing = ''] = path.split('?');
  let search = new URLSearchParams(existing);

  for (let [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === '' || value === false) {
      search.delete(key);
    } else search.set(key, String(value));
  }

  let query = search.toString();
  return query ? `${base}?${query}` : base;
};

export let gatewayRangeParams = (range: GatewayLinkRange | null | undefined) => {
  if (!range) return {};

  let query: MetricsQuery =
    'range' in range
      ? range
      : { range: { type: 'custom', from: range.from, to: range.to }, interval: 'auto' };

  return serializeMetricsQuery(query);
};

let args = (ctx: GatewayLinkContext) => [ctx.organization, ctx.project, ctx.instance] as const;

export let usageFor = (
  ctx: GatewayLinkContext,
  filter?: GatewayUsageFilter | null,
  range?: GatewayLinkRange | null
) =>
  withGatewayQuery(Paths.instance.aiGateway.usage(...args(ctx)), {
    ...gatewayRangeParams(range),
    ...serializeGatewayFilter(filter)
  });

export let requestsFor = (
  ctx: GatewayLinkContext,
  filter?: GatewayUsageFilter | null,
  range?: GatewayLinkRange | null
) =>
  withGatewayQuery(Paths.instance.aiGateway.requests(...args(ctx)), {
    ...gatewayRangeParams(range),
    ...serializeGatewayFilter(filter)
  });

export let requestHref = (
  ctx: GatewayLinkContext,
  inferenceLogId: string | null | undefined
) => Paths.instance.aiGateway.request(...args(ctx), inferenceLogId);

export let modelHref = (
  ctx: GatewayLinkContext,
  modelSlug: string | null | undefined,
  ...subPages: string[]
) => Paths.instance.aiGateway.model(...args(ctx), modelSlug, ...subPages);

export let virtualModelHref = (
  ctx: GatewayLinkContext,
  virtualModelIdOrSlug: string | null | undefined,
  ...subPages: string[]
) => Paths.instance.aiGateway.virtualModel(...args(ctx), virtualModelIdOrSlug, ...subPages);

export let connectionHref = (
  ctx: GatewayLinkContext,
  connectionId: string | null | undefined,
  ...subPages: string[]
) => Paths.instance.aiGateway.connection(...args(ctx), connectionId, ...subPages);

export let tokenHref = (
  ctx: GatewayLinkContext,
  tokenId: string | null | undefined,
  ...subPages: string[]
) => Paths.instance.aiGateway.token(...args(ctx), tokenId, ...subPages);

export let createTokenHref = (ctx: GatewayLinkContext) =>
  withGatewayQuery(Paths.instance.aiGateway.tokens(...args(ctx)), {
    [gatewayPanelParams.createToken]: 1
  });

export let useGatewayLinks = () => {
  let { organization, project, instance } = useInstanceContext();

  return useMemo(() => {
    let ctx = { organization, project, instance };

    return {
      usageFor: (filter?: GatewayUsageFilter | null, range?: GatewayLinkRange | null) =>
        usageFor(ctx, filter, range),
      requestsFor: (filter?: GatewayUsageFilter | null, range?: GatewayLinkRange | null) =>
        requestsFor(ctx, filter, range),
      requestHref: (inferenceLogId: string | null | undefined) =>
        requestHref(ctx, inferenceLogId),
      modelHref: (modelSlug: string | null | undefined, ...subPages: string[]) =>
        modelHref(ctx, modelSlug, ...subPages),
      virtualModelHref: (idOrSlug: string | null | undefined, ...subPages: string[]) =>
        virtualModelHref(ctx, idOrSlug, ...subPages),
      connectionHref: (connectionId: string | null | undefined, ...subPages: string[]) =>
        connectionHref(ctx, connectionId, ...subPages),
      tokenHref: (tokenId: string | null | undefined, ...subPages: string[]) =>
        tokenHref(ctx, tokenId, ...subPages),
      createTokenHref: () => createTokenHref(ctx)
    };
  }, [organization, project, instance]);
};

export let useRequestPanelParam = () => {
  let [params, setParams] = useSearchParams();
  let requestId = params.get(gatewayPanelParams.request);

  let setRequestId = useCallback(
    (id: string | null) =>
      setParams(current => {
        let next = new URLSearchParams(current);
        if (id) next.set(gatewayPanelParams.request, id);
        else next.delete(gatewayPanelParams.request);
        return next;
      }),
    [setParams]
  );

  return [requestId, setRequestId] as const;
};

export let useOpenRequest = (opts: { hostsPanel?: boolean } = {}) => {
  let { organization, project, instance } = useInstanceContext();
  let location = useLocation();
  let navigate = useNavigate();
  let [, setRequestId] = useRequestPanelParam();

  let requestsPath = new URL(
    Paths.instance.aiGateway.requests(organization, project, instance),
    window.location.origin
  ).pathname;
  let hostsPanel = opts.hostsPanel ?? location.pathname.replace(/\/+$/, '') == requestsPath;

  return useCallback(
    (inferenceLogId: string) => {
      if (hostsPanel) return setRequestId(inferenceLogId);
      navigate(requestHref({ organization, project, instance }, inferenceLogId));
    },
    [hostsPanel, setRequestId, navigate, organization, project, instance]
  );
};
