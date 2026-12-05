import { Badge, Progress, type ProgressColor, Tooltip } from '@metorial/ui';
import React from 'react';
import styled from 'styled-components';
import { formatRelativeTime, toDate } from '../../../lib/formatDate';
import {
  formatLimitValue,
  formatPercent,
  type GatewayLimitInterval,
  type GatewayLimitMetric,
  type GatewayLimitMode
} from './format';

export type GatewayUsageLevel = 'normal' | 'warning' | 'danger';

export type LimitUsage = {
  metric?: GatewayLimitMetric | 'metorial_spend_usd';
  amount: number;
  used: number | null;
  interval?: GatewayLimitInterval;
  mode?: GatewayLimitMode;
  resetsAt?: Date | string | null;
};

let levelColors: Record<GatewayUsageLevel, ProgressColor> = {
  normal: 'blue',
  warning: 'orange',
  danger: 'red'
};

let Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  min-width: 0;
`;

let LabelRow = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
`;

export let getUsageRatio = (used: number | null | undefined, amount: number) =>
  amount > 0 ? Math.max(0, used ?? 0) / amount : 0;

export let getUsageLevel = (
  used: number | null | undefined,
  amount: number
): GatewayUsageLevel => {
  let ratio = getUsageRatio(used, amount);
  if (ratio >= 0.9) return 'danger';
  if (ratio >= 0.75) return 'warning';
  return 'normal';
};

let metricOf = (limit: Pick<LimitUsage, 'metric'>): GatewayLimitMetric =>
  !limit.metric || limit.metric == 'metorial_spend_usd' ? 'spend_usd' : limit.metric;

export let formatUsage = (limit: Pick<LimitUsage, 'metric' | 'amount' | 'used'>) => {
  if (limit.used === null) return 'Usage unavailable';

  let metric = metricOf(limit);
  return `${formatLimitValue(metric, limit.used)} of ${formatLimitValue(metric, limit.amount)}`;
};

export let LimitUsageBar = ({
  limit,
  label,
  showPercent,
  size = '1'
}: {
  limit: LimitUsage;
  label?: React.ReactNode;
  showPercent?: boolean;
  size?: '1' | '2';
}) => {
  let unavailable = limit.used === null;
  let usage = formatUsage(limit);
  let percent = formatPercent(getUsageRatio(limit.used, limit.amount), { precision: 0 });
  let monitor = limit.mode == 'monitor';
  let resetsAt = toDate(limit.resetsAt);

  let header =
    label || monitor ? (
      <LabelRow>
        {label}
        {monitor && (
          <Badge color="gray" size="1">
            Monitor Only
          </Badge>
        )}
      </LabelRow>
    ) : undefined;

  let bar = (
    <Wrapper>
      <Progress
        value={unavailable ? 0 : Math.max(0, limit.used ?? 0)}
        max={limit.amount > 0 ? limit.amount : 1}
        size={size}
        color={unavailable ? 'gray' : levelColors[getUsageLevel(limit.used, limit.amount)]}
        label={header}
        valueLabel={showPercent && !unavailable ? `${usage} · ${percent}` : usage}
        aria-label={header ? undefined : usage}
      />
    </Wrapper>
  );

  if (!resetsAt) return bar;

  return (
    <Tooltip
      content={`Resets ${formatRelativeTime(resetsAt)} · ${resetsAt.toLocaleString()}`}
      side="top"
    >
      {bar}
    </Tooltip>
  );
};
