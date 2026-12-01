import type { DashboardInstanceAiGatewayTokensGetOutput } from '@metorial/dashboard-sdk';
import { autoMetricsInterval, type MetricsQuery } from '@metorial/metrics-page';
import { useAiGatewayUsageBreakdown } from '@metorial/state';
import { Badge, Text, theme } from '@metorial/ui';
import { RiUser3Line } from '@remixicon/react';
import React, { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { useGatewayVirtualModelOptions } from '../common/entityOptions';
import { useGatewayRange } from '../common/filter/range';
import { gatewayPanelParams } from '../common/links';
import { LimitUsageBar } from '../common/limitUsageBar';
import { ModelChip } from '../common/modelChip';
import { isModelPattern } from './lib';

export type GatewayToken = DashboardInstanceAiGatewayTokensGetOutput;

export let tokenSpendQuery: MetricsQuery = {
  range: { type: 'preset', preset: '30d' },
  interval: autoMetricsInterval
};

let Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  min-width: 0;
`;

let PatternChip = styled.span`
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 8px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 6px;
  background: ${theme.colors.gray100};
  color: ${theme.colors.gray800};
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
`;

let ConsumerName = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;

  svg {
    flex-shrink: 0;
    width: 14px;
    height: 14px;
    color: ${theme.colors.gray600};
  }
`;

let LimitCell = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 150px;
`;

export let useTokenSpendRange = () => useGatewayRange(tokenSpendQuery);

export let useTokenUsage = (instanceId: string | null | undefined, tokenIds: string[]) => {
  let range = useTokenSpendRange();
  let key = tokenIds.join(',');

  let query = useMemo(
    () =>
      key
        ? {
            from: range.from,
            to: range.to,
            groupBy: 'token' as const,
            tokenId: key.split(','),
            limit: key.split(',').length
          }
        : null,
    [key, range.from, range.to]
  );

  let breakdown = useAiGatewayUsageBreakdown(instanceId, query);

  let byToken = useMemo(() => {
    let map = new Map<string, { requests: number; costUsd: number }>();
    for (let row of breakdown.data?.rows ?? []) {
      if (row.key) map.set(row.key, { requests: row.requests, costUsd: row.costUsd });
    }
    return map;
  }, [breakdown.data]);

  return {
    byToken,
    isLoading: breakdown.isLoading && !breakdown.data,
    error: breakdown.error
  };
};

export let useVirtualModelSlugs = (instanceId: string | null | undefined) => {
  let virtualModels = useGatewayVirtualModelOptions(instanceId, { value: 'slug' });
  return useMemo(
    () => new Set(virtualModels.items.map(item => item.id)),
    [virtualModels.items]
  );
};

export let AllowedModels = ({
  models,
  virtualModelSlugs,
  link = true
}: {
  models: string[];
  virtualModelSlugs: Set<string>;
  link?: boolean;
}) => {
  if (!models.length) {
    return (
      <Text size="2" color="gray600">
        All models
      </Text>
    );
  }

  return (
    <Chips>
      {models.map(slug =>
        isModelPattern(slug) ? (
          <PatternChip key={slug}>{slug}</PatternChip>
        ) : (
          <ModelChip
            key={slug}
            slug={slug}
            virtualModel={virtualModelSlugs.has(slug)}
            link={link}
          />
        )
      )}
    </Chips>
  );
};

export let TokenConsumer = ({ consumer }: { consumer: GatewayToken['consumer'] }) =>
  consumer ? (
    <ConsumerName>
      <RiUser3Line />
      <Text as="span" size="2">
        {consumer.name || consumer.email}
      </Text>
    </ConsumerName>
  ) : (
    <Text size="2" color="gray600">
      —
    </Text>
  );

export let TokenLimitSummary = ({ limits }: { limits: GatewayToken['limits'] }) => {
  let [first, ...rest] = limits;

  if (!first) {
    return (
      <Text size="2" color="gray600">
        No limit
      </Text>
    );
  }

  return (
    <LimitCell>
      <LimitUsageBar limit={first} showPercent />
      {rest.length > 0 && (
        <Badge color="gray" size="1">
          +{rest.length}
        </Badge>
      )}
    </LimitCell>
  );
};

export let useTokenPanelParams = () => {
  let [params, setParams] = useSearchParams();

  let update = useCallback(
    (patch: Record<string, string | null>, opts: { replace?: boolean } = {}) =>
      setParams(
        current => {
          let next = new URLSearchParams(current);
          for (let [key, value] of Object.entries(patch)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: opts.replace ?? true }
      ),
    [setParams]
  );

  return {
    tokenId: params.get(gatewayPanelParams.token),
    createRequested: params.get(gatewayPanelParams.createToken) == '1',
    status: params.get('status'),
    openToken: useCallback(
      (tokenId: string | null) =>
        update({ [gatewayPanelParams.token]: tokenId }, { replace: !tokenId }),
      [update]
    ),
    clearCreate: useCallback(
      () => update({ [gatewayPanelParams.createToken]: null }),
      [update]
    ),
    setStatus: useCallback(
      (status: string) => update({ status: status == 'active' ? null : status }),
      [update]
    )
  };
};
