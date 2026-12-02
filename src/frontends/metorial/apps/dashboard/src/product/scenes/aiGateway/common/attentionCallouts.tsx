import type {
  DashboardInstanceAiGatewayConfigGetOutput,
  DashboardInstanceAiGatewayProviderConnectionsListOutput
} from '@metorial/dashboard-sdk';
import { Paths } from '@metorial/frontend-config';
import { aiGatewayLimitsLoader } from '@metorial/state';
import { Button, Callout, Flex } from '@metorial/ui';
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { type InstanceContext, useInstanceContext } from '../../../lib/dataList';
import {
  formatLimitInterval,
  formatLimitMetric,
  formatPercent,
  formatUsd,
  type GatewayLimit
} from './format';
import { formatUsage, getUsageLevel, getUsageRatio } from './limitUsageBar';
import { connectionHref } from './links';

type Config = DashboardInstanceAiGatewayConfigGetOutput;

type Connection = DashboardInstanceAiGatewayProviderConnectionsListOutput['items'][number];

export type GatewayAttentionKind =
  'instance' | 'connections' | 'limits' | 'planLimits' | 'playground';

export type GatewayAttentionItem = {
  id: string;
  kind: GatewayAttentionKind;
  color: 'red' | 'yellow' | 'gray';
  message: string;
  action?: { label: string; href: string };
};

export let defaultAttentionKinds: GatewayAttentionKind[] = [
  'connections',
  'limits',
  'planLimits',
  'playground'
];

let maxListedConnections = 3;

let planMetricLabels = {
  requests: 'requests',
  tokens: 'tokens',
  metorial_spend_usd: 'Metorial-billed spend'
};

let describeInterval = (seconds: number) => {
  if (seconds % 86400 == 0) {
    let days = seconds / 86400;
    if (days >= 28 && days <= 31) return 'month';
    return days == 1 ? 'day' : `${days} days`;
  }
  if (seconds % 3600 == 0) return seconds == 3600 ? 'hour' : `${seconds / 3600} hours`;
  return seconds == 60 ? 'minute' : `${Math.round(seconds / 60)} minutes`;
};

export let getGatewayAttentionItems = (input: {
  config: Config | null | undefined;
  connections?: Connection[] | null;
  limits?: GatewayLimit[] | null;
  context: Pick<InstanceContext, 'organization' | 'project' | 'instance'>;
  kinds?: GatewayAttentionKind[];
}): GatewayAttentionItem[] => {
  let { config, context } = input;
  let kinds = new Set(input.kinds ?? defaultAttentionKinds);
  let items: GatewayAttentionItem[] = [];
  let pathArgs = [context.organization, context.project, context.instance] as const;

  if (kinds.has('instance') && config?.disabled) {
    items.push({
      id: 'instance-disabled',
      kind: 'instance',
      color: 'red',
      message: `The AI gateway is disabled for this instance, so every request is rejected.${config.disabled.reason ? ` ${config.disabled.reason}` : ''}`
    });
  } else if (kinds.has('instance') && config?.billingRestriction) {
    items.push({
      id: 'instance-restricted',
      kind: 'instance',
      color: 'yellow',
      message: `Requests billed through Metorial are paused for this instance.${config.billingRestriction.reason ? ` ${config.billingRestriction.reason}` : ''}`
    });
  }

  if (kinds.has('connections')) {
    let invalid = (input.connections ?? []).filter(
      connection => connection.status == 'invalid' && !connection.deletedAt
    );

    if (invalid.length > maxListedConnections) {
      items.push({
        id: 'connections-invalid',
        kind: 'connections',
        color: 'red',
        message: `${invalid.length} provider connections are invalid. Requests skip them until their credentials are fixed.`,
        action: {
          label: 'View Connections',
          href: Paths.instance.aiGateway.connections(...pathArgs)
        }
      });
    } else {
      for (let connection of invalid) {
        items.push({
          id: `connection-${connection.id}`,
          kind: 'connections',
          color: 'red',
          message: `The ${connection.name} connection (${connection.provider.name}) is invalid${connection.lastCheck?.message ? `: ${connection.lastCheck.message}` : '.'}`,
          action: { label: 'Fix', href: connectionHref(context, connection.id, 'settings') }
        });
      }
    }
  }

  if (kinds.has('limits')) {
    for (let limit of input.limits ?? []) {
      if (limit.used === null) continue;

      let level = getUsageLevel(limit.used, limit.amount);
      if (level == 'normal') continue;

      let ratio = getUsageRatio(limit.used, limit.amount);
      let reached = ratio >= 1;
      let what = `${formatLimitMetric(limit.metric)} limit per ${formatLimitInterval(limit.interval)}`;
      let consequence = reached
        ? limit.mode == 'enforce'
          ? ' Requests are rejected until it resets.'
          : ' It is monitor only, so requests continue.'
        : '';

      items.push({
        id: `limit-${limit.id}`,
        kind: 'limits',
        color: level == 'danger' ? 'red' : 'yellow',
        message: `${what} is at ${formatPercent(ratio, { precision: 0 })} (${formatUsage(limit)}).${consequence}`,
        action: { label: 'View Limits', href: Paths.instance.aiGateway.limits(...pathArgs) }
      });
    }
  }

  if (kinds.has('planLimits')) {
    for (let limit of config?.planLimits ?? []) {
      if (limit.used === null) continue;

      let level = getUsageLevel(limit.used, limit.amount);
      if (level == 'normal') continue;

      let ratio = getUsageRatio(limit.used, limit.amount);
      let amount =
        limit.metric == 'metorial_spend_usd'
          ? `${formatUsd(limit.used)} of ${formatUsd(limit.amount)}`
          : `${limit.used.toLocaleString()} of ${limit.amount.toLocaleString()}`;

      items.push({
        id: `plan-limit-${limit.metric}-${limit.intervalSeconds}`,
        kind: 'planLimits',
        color: level == 'danger' ? 'red' : 'yellow',
        message: `Your plan's ${planMetricLabels[limit.metric]} allowance per ${describeInterval(limit.intervalSeconds)} is at ${formatPercent(ratio, { precision: 0 })} (${amount}).`
      });
    }
  }

  if (kinds.has('playground') && config && !config.inferenceUrl) {
    items.push({
      id: 'playground-unavailable',
      kind: 'playground',
      color: 'gray',
      message:
        'The gateway isn’t publicly exposed on this deployment, so the playground is unavailable.'
    });
  }

  return items;
};

export let AttentionCallouts = ({
  config,
  connections,
  kinds
}: {
  config: Config | null | undefined;
  connections?: Connection[] | null;
  kinds?: GatewayAttentionKind[];
}) => {
  let { organization, project, instance, instanceId } = useInstanceContext();
  let wantsLimits = (kinds ?? defaultAttentionKinds).includes('limits');
  let query = useMemo(
    () =>
      instanceId && wantsLimits
        ? { instanceId, scope: 'instance' as const, limit: 100, order: 'asc' as const }
        : null,
    [instanceId, wantsLimits]
  );
  let limits = aiGatewayLimitsLoader.use(query);
  let items = getGatewayAttentionItems({
    config,
    connections,
    limits: limits.data?.items,
    kinds,
    context: { organization, project, instance }
  });

  if (!items.length) return null;

  return (
    <Flex direction="column" gap={8}>
      {items.map(item => (
        <Callout
          key={item.id}
          color={item.color}
          action={
            item.action && (
              <Link to={item.action.href}>
                <Button as="span" size="1" variant="outline">
                  {item.action.label}
                </Button>
              </Link>
            )
          }
        >
          {item.message}
        </Callout>
      ))}
    </Flex>
  );
};
