import type { DashboardInstanceAiGatewayConfigUpdateBody } from '@metorial/dashboard-sdk';
import { Button, NumberInput, Select, Text, theme } from '@metorial/ui';
import { RiAddLine, RiDeleteBinLine } from '@remixicon/react';
import React from 'react';
import styled from 'styled-components';
import {
  formatLimitInterval,
  formatLimitMetric,
  type GatewayLimit,
  type GatewayLimitInterval,
  type GatewayLimitMetric,
  type GatewayLimitMode
} from './format';
import { LimitUsageBar } from './limitUsageBar';

export type GatewayLimitInput = NonNullable<
  DashboardInstanceAiGatewayConfigUpdateBody['limits']
>[number];

export type LimitDraft = {
  id: string;
  metric: GatewayLimitMetric;
  amount: number | null;
  interval: GatewayLimitInterval;
  mode: GatewayLimitMode;
};

export let maxGatewayLimits = 12;

export let gatewayLimitMetrics: GatewayLimitMetric[] = ['spend_usd', 'tokens', 'requests'];

export let gatewayLimitIntervals: GatewayLimitInterval[] = ['1m', '1h', '1d', '1mo'];

let limitIdPattern = /^[a-z0-9_-]{1,32}$/;

let idAlphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';

let metricUnits: Record<GatewayLimitMetric, string> = {
  spend_usd: 'USD',
  tokens: 'tokens',
  requests: 'requests'
};

let modeItems = [
  { id: 'enforce', label: 'Enforce' },
  { id: 'monitor', label: 'Monitor' }
];

export let generateLimitId = () => {
  let bytes = crypto.getRandomValues(new Uint8Array(8));
  return `lim_${Array.from(bytes, byte => idAlphabet[byte % idAlphabet.length]).join('')}`;
};

export let createLimitDraft = (draft: Partial<LimitDraft> = {}): LimitDraft => ({
  id: draft.id ?? generateLimitId(),
  metric: draft.metric ?? 'spend_usd',
  amount: draft.amount ?? null,
  interval: draft.interval ?? '1mo',
  mode: draft.mode ?? 'enforce'
});

export let limitsToDrafts = (
  limits:
    Pick<GatewayLimit, 'id' | 'metric' | 'amount' | 'interval' | 'mode'>[] | null | undefined
): LimitDraft[] =>
  (limits ?? []).map(limit => ({
    id: limit.id,
    metric: limit.metric,
    amount: limit.amount,
    interval: limit.interval,
    mode: limit.mode
  }));

export let getLimitDraftErrors = (
  drafts: LimitDraft[],
  max = maxGatewayLimits
): Record<string, string> => {
  let errors: Record<string, string> = {};
  let seen = new Set<string>();

  drafts.forEach((draft, index) => {
    if (!limitIdPattern.test(draft.id)) errors[draft.id] = 'Invalid limit ID.';
    else if (seen.has(draft.id)) errors[draft.id] = 'Duplicate limit ID.';
    else if (draft.amount === null || !Number.isFinite(draft.amount)) {
      errors[draft.id] = 'Enter an amount.';
    } else if (draft.amount <= 0) errors[draft.id] = 'Must be greater than 0.';
    else if (index >= max) errors[draft.id] = `At most ${max} limits are allowed.`;

    seen.add(draft.id);
  });

  return errors;
};

export let isLimitDraftsValid = (drafts: LimitDraft[], max = maxGatewayLimits) =>
  Object.keys(getLimitDraftErrors(drafts, max)).length == 0;

export let toLimitsBody = (
  drafts: LimitDraft[],
  max = maxGatewayLimits
): GatewayLimitInput[] =>
  drafts
    .filter(
      (draft): draft is LimitDraft & { amount: number } =>
        draft.amount !== null && Number.isFinite(draft.amount) && draft.amount > 0
    )
    .slice(0, max)
    .map(draft => ({
      id: draft.id,
      metric: draft.metric,
      amount: draft.amount,
      interval: draft.interval,
      mode: draft.mode
    }));

let List = styled.div`
  display: flex;
  flex-direction: column;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
  background: ${theme.colors.background};
`;

let Row = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;

  & + & {
    border-top: 1px solid ${theme.colors.gray300};
  }
`;

let Fields = styled.div`
  display: grid;
  grid-template-columns:
    minmax(120px, 1.1fr) minmax(140px, 1.3fr) minmax(110px, 1fr) minmax(110px, 1fr)
    auto;
  gap: 8px;
  align-items: start;

  @media (max-width: 720px) {
    grid-template-columns: 1fr 1fr;
  }
`;

let Empty = styled.div`
  padding: 20px 12px;
  text-align: center;
`;

let Footer = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 10px;
`;

let usageFor = (draft: LimitDraft, usage: GatewayLimit[] | undefined) => {
  let current = usage?.find(limit => limit.id == draft.id);
  if (!current || current.metric != draft.metric || current.interval != draft.interval) return;
  return current;
};

export let LimitsEditor = ({
  value,
  onChange,
  usage,
  max = maxGatewayLimits,
  metrics = gatewayLimitMetrics,
  intervals = gatewayLimitIntervals,
  showErrors = true,
  disabled,
  size = '2',
  emptyMessage = 'No limits configured.'
}: {
  value: LimitDraft[];
  onChange: (value: LimitDraft[]) => void;
  usage?: GatewayLimit[];
  max?: number;
  metrics?: GatewayLimitMetric[];
  intervals?: GatewayLimitInterval[];
  showErrors?: boolean;
  disabled?: boolean;
  size?: '1' | '2' | '3';
  emptyMessage?: string;
}) => {
  let errors = showErrors ? getLimitDraftErrors(value, max) : {};
  let metricItems = metrics.map(metric => ({ id: metric, label: formatLimitMetric(metric) }));
  let intervalItems = intervals.map(interval => ({
    id: interval,
    label: `Per ${formatLimitInterval(interval)}`
  }));

  let update = (id: string, patch: Partial<LimitDraft>) =>
    onChange(value.map(draft => (draft.id == id ? { ...draft, ...patch } : draft)));

  let remove = (id: string) => onChange(value.filter(draft => draft.id != id));

  let add = () =>
    onChange([
      ...value,
      createLimitDraft({
        metric: metrics[0],
        interval: intervals.includes('1mo') ? '1mo' : intervals[0]
      })
    ]);

  return (
    <div>
      <List>
        {value.length == 0 && (
          <Empty>
            <Text size="2" color="gray600">
              {emptyMessage}
            </Text>
          </Empty>
        )}

        {value.map(draft => {
          let current = usageFor(draft, usage);

          return (
            <Row key={draft.id}>
              <Fields>
                <Select
                  label="Metric"
                  hideLabel
                  size={size}
                  items={metricItems}
                  value={draft.metric}
                  disabled={disabled}
                  onChange={metric =>
                    update(draft.id, { metric: metric as GatewayLimitMetric })
                  }
                />

                <NumberInput
                  label="Amount"
                  hideLabel
                  size={size}
                  value={draft.amount}
                  min={0}
                  step={1}
                  unit={metricUnits[draft.metric]}
                  placeholder="Amount"
                  disabled={disabled}
                  error={errors[draft.id]}
                  onChange={amount => update(draft.id, { amount })}
                />

                <Select
                  label="Interval"
                  hideLabel
                  size={size}
                  items={intervalItems}
                  value={draft.interval}
                  disabled={disabled}
                  onChange={interval =>
                    update(draft.id, { interval: interval as GatewayLimitInterval })
                  }
                />

                <Select
                  label="Mode"
                  hideLabel
                  size={size}
                  items={modeItems}
                  value={draft.mode}
                  disabled={disabled}
                  onChange={mode => update(draft.id, { mode: mode as GatewayLimitMode })}
                />

                <Button
                  type="button"
                  variant="ghost"
                  size={size}
                  icon={<RiDeleteBinLine />}
                  aria-label="Remove Limit"
                  title="Remove Limit"
                  disabled={disabled}
                  onClick={() => remove(draft.id)}
                />
              </Fields>

              {current && draft.amount !== null && draft.amount > 0 && (
                <LimitUsageBar
                  limit={{ ...current, amount: draft.amount, mode: draft.mode }}
                  showPercent
                />
              )}
            </Row>
          );
        })}
      </List>

      <Footer>
        <Button
          type="button"
          variant="outline"
          size={size}
          iconLeft={<RiAddLine />}
          disabled={disabled || value.length >= max}
          onClick={add}
        >
          Add Limit
        </Button>

        <Text size="1" color="gray600">
          {value.length} of {max}
        </Text>
      </Footer>
    </div>
  );
};
