import type { DashboardInstanceAiGatewayTokensGetOutput } from '@metorial/dashboard-sdk';
import { autoMetricsInterval, type MetricsQuery } from '@metorial/metrics-page';
import { useAiGatewayToken, useAiGatewayUsageBreakdown } from '@metorial/state';
import { Button, Text, theme } from '@metorial/ui';
import { RiUser3Line } from '@remixicon/react';
import React, { useCallback, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { useGatewayAccess } from '../common/access';
import { useGatewayVirtualModelOptions } from '../common/entityOptions';
import { useGatewayRange } from '../common/filter/range';
import { gatewayPanelParams } from '../common/links';
import { ModelChip } from '../common/modelChip';
import { isModelPattern } from './lib';

let collapsedModelCount = 5;
let expandedModelCount = 20;

export type GatewayToken = DashboardInstanceAiGatewayTokensGetOutput;

export let tokenSpendQuery: MetricsQuery = {
  range: { type: 'preset', preset: '30d' },
  interval: autoMetricsInterval
};

let Chips = styled.div<{ $stacked?: boolean }>`
  display: flex;
  flex-direction: ${p => (p.$stacked ? 'column' : 'row')};
  flex-wrap: wrap;
  align-items: ${p => (p.$stacked ? 'flex-start' : 'center')};
  gap: ${p => (p.$stacked ? '8px' : '4px')};
  min-width: 0;
`;

let ModelsFooter = styled.div`
  display: flex;
  align-items: center;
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

let SecretPreview = styled.span<{ $muted?: boolean }>`
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 8px;
  border: 1px solid ${theme.colors.gray300};
  border-radius: 6px;
  background: ${theme.colors.gray100};
  color: ${({ $muted }) => ($muted ? theme.colors.gray600 : theme.colors.gray800)};
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
  white-space: nowrap;
`;

export let TokenSecretPreview = ({
  token
}: {
  token: Pick<GatewayToken, 'secretRedacted' | 'revokedAt'>;
}) => <SecretPreview $muted={!!token.revokedAt}>{token.secretRedacted}</SecretPreview>;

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
  link = true,
  stacked
}: {
  models: string[];
  virtualModelSlugs: Set<string>;
  link?: boolean;
  stacked?: boolean;
}) => {
  let [expanded, setExpanded] = useState(false);

  if (!models.length) {
    return (
      <Text size="2" color="gray600">
        All models
      </Text>
    );
  }

  let visible = models.slice(0, expanded ? expandedModelCount : collapsedModelCount);
  let hidden = models.length - visible.length;

  return (
    <Chips $stacked={stacked}>
      {visible.map(slug => (
        <ModelChip
          key={slug}
          slug={slug}
          pattern={isModelPattern(slug)}
          virtualModel={virtualModelSlugs.has(slug)}
          link={link}
        />
      ))}

      {hidden > 0 && (
        <ModelsFooter>
          {expanded ? (
            <Text size="2" color="gray600">
              +{hidden} more
            </Text>
          ) : (
            <Button
              size="1"
              variant="ghost"
              onClick={event => {
                event.stopPropagation();
                setExpanded(true);
              }}
            >
              View More
            </Button>
          )}
        </ModelsFooter>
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

export let useCurrentToken = () => {
  let access = useGatewayAccess();
  let { tokenId } = useParams();
  let token = useAiGatewayToken(access.instanceId, tokenId);

  return { access, tokenId, token };
};

export let useCreateTokenParam = () => {
  let [params, setParams] = useSearchParams();

  return {
    createRequested: params.get(gatewayPanelParams.createToken) == '1',
    clearCreate: useCallback(
      () =>
        setParams(
          current => {
            let next = new URLSearchParams(current);
            next.delete(gatewayPanelParams.createToken);
            return next;
          },
          { replace: true }
        ),
      [setParams]
    )
  };
};
