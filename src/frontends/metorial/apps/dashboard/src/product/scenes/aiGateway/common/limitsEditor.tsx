import type { DashboardInstanceAiGatewayTokensCreateBody } from '@metorial/dashboard-sdk';
import { Button, Input, NumberInput, Select, Text, theme } from '@metorial/ui';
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

export type TokenLimitInput = NonNullable<
  DashboardInstanceAiGatewayTokensCreateBody['limits']
>[number];

export type LimitDraft = {
  key: string;
  name: string;
  metric: GatewayLimitMetric;
  amount: number | null;
  interval: GatewayLimitInterval;
  mode: GatewayLimitMode;
};

type SavedLimit = Pick<
  GatewayLimit,
  'id' | 'name' | 'metric' | 'amount' | 'interval' | 'mode'
>;

export let maxTokenLimits = 12;

export let maxLimitsPerOwner = 24;

export let gatewayLimitMetrics: GatewayLimitMetric[] = ['spend_usd', 'tokens', 'requests'];

export let gatewayLimitIntervals: GatewayLimitInterval[] = ['1m', '1h', '1d', '1mo'];

let metricUnits: Record<GatewayLimitMetric, string> = {
  spend_usd: 'USD',
  tokens: 'tokens',
  requests: 'requests'
};

let modeItems = [
  { id: 'enforce', label: 'Enforce' },
  { id: 'monitor', label: 'Monitor' }
];

let draftCounter = 0;

export let createLimitDraft = (draft: Partial<LimitDraft> = {}): LimitDraft => ({
  key: draft.key ?? `draft_${++draftCounter}`,
  name: draft.name ?? '',
  metric: draft.metric ?? 'spend_usd',
  amount: draft.amount ?? null,
  interval: draft.interval ?? '1mo',
  mode: draft.mode ?? 'enforce'
});

export let limitToDraft = (limit: SavedLimit): LimitDraft => ({
  key: limit.id,
  name: limit.name ?? '',
  metric: limit.metric,
  amount: limit.amount,
  interval: limit.interval,
  mode: limit.mode
});

export let isLimitDraftChanged = (draft: LimitDraft, limit: SavedLimit) =>
  draft.name.trim() != (limit.name ?? '') ||
  draft.amount != limit.amount ||
  draft.interval != limit.interval ||
  draft.mode != limit.mode;

export let getLimitDraftError = (draft: LimitDraft) => {
  if (draft.amount === null || !Number.isFinite(draft.amount)) return 'Enter an amount.';
  if (draft.amount <= 0) return 'Must be greater than 0.';
  return null;
};

export let getLimitDraftErrors = (
  drafts: LimitDraft[],
  max = maxTokenLimits
): Record<string, string> => {
  let errors: Record<string, string> = {};

  drafts.forEach((draft, index) => {
    let error = getLimitDraftError(draft);
    if (error) errors[draft.key] = error;
    else if (index >= max) errors[draft.key] = `At most ${max} limits are allowed.`;
  });

  return errors;
};

export let isLimitDraftsValid = (drafts: LimitDraft[], max = maxTokenLimits) =>
  Object.keys(getLimitDraftErrors(drafts, max)).length == 0;

let toName = (draft: LimitDraft) => draft.name.trim() || undefined;

export let toTokenLimitsBody = (
  drafts: LimitDraft[],
  max = maxTokenLimits
): TokenLimitInput[] =>
  drafts
    .filter((draft): draft is LimitDraft & { amount: number } => !getLimitDraftError(draft))
    .slice(0, max)
    .map(draft => ({
      name: toName(draft),
      metric: draft.metric,
      amount: draft.amount,
      interval: draft.interval,
      mode: draft.mode
    }));

export let toLimitCreateBody = (draft: LimitDraft & { amount: number }) => ({
  name: toName(draft),
  metric: draft.metric,
  amount: draft.amount,
  interval: draft.interval,
  mode: draft.mode
});

export let toLimitUpdateBody = (draft: LimitDraft & { amount: number }) => ({
  name: draft.name.trim() || null,
  amount: draft.amount,
  interval: draft.interval,
  mode: draft.mode
});

export let LimitList = styled.div`
  display: flex;
  flex-direction: column;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
  background: ${theme.colors.background};
`;

export let LimitCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;

  & + & {
    border-top: 1px solid ${theme.colors.gray300};
  }
`;

let Fields = styled.div<{ $removable: boolean }>`
  display: grid;
  grid-template-columns: ${p =>
    p.$removable
      ? 'minmax(120px, 1.2fr) minmax(130px, 1.2fr) minmax(140px, 1.3fr) minmax(110px, 1fr) minmax(110px, 1fr) auto'
      : 'minmax(120px, 1.2fr) minmax(130px, 1.2fr) minmax(140px, 1.3fr) minmax(110px, 1fr) minmax(110px, 1fr)'};
  gap: 8px;
  align-items: start;

  @media (max-width: 720px) {
    grid-template-columns: 1fr 1fr;
  }
`;

export let LimitEmpty = styled.div`
  padding: 20px 12px;
  text-align: center;
`;

export let LimitFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 10px;
`;

export let LimitFields = ({
  draft,
  onChange,
  onRemove,
  lockMetric,
  disabled,
  size = '2',
  error
}: {
  draft: LimitDraft;
  onChange: (patch: Partial<LimitDraft>) => void;
  onRemove?: () => void;
  lockMetric?: boolean;
  disabled?: boolean;
  size?: '1' | '2' | '3';
  error?: string | null;
}) => {
  let metricItems = gatewayLimitMetrics.map(metric => ({
    id: metric,
    label: formatLimitMetric(metric)
  }));
  let intervalItems = gatewayLimitIntervals.map(interval => ({
    id: interval,
    label: `Per ${formatLimitInterval(interval)}`
  }));

  return (
    <Fields $removable={!!onRemove}>
      <Input
        label="Name"
        hideLabel
        size={size}
        placeholder="Name (optional)"
        value={draft.name}
        disabled={disabled}
        onChange={event => onChange({ name: event.target.value })}
      />

      <Select
        label="Metric"
        hideLabel
        size={size}
        items={metricItems}
        value={draft.metric}
        disabled={disabled || lockMetric}
        onChange={metric => onChange({ metric: metric as GatewayLimitMetric })}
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
        error={error ?? undefined}
        onChange={amount => onChange({ amount })}
      />

      <Select
        label="Interval"
        hideLabel
        size={size}
        items={intervalItems}
        value={draft.interval}
        disabled={disabled}
        onChange={interval => onChange({ interval: interval as GatewayLimitInterval })}
      />

      <Select
        label="Mode"
        hideLabel
        size={size}
        items={modeItems}
        value={draft.mode}
        disabled={disabled}
        onChange={mode => onChange({ mode: mode as GatewayLimitMode })}
      />

      {onRemove && (
        <Button
          type="button"
          variant="ghost"
          size={size}
          icon={<RiDeleteBinLine />}
          aria-label="Remove Limit"
          title="Remove Limit"
          disabled={disabled}
          onClick={onRemove}
        />
      )}
    </Fields>
  );
};

export let LimitsEditor = ({
  value,
  onChange,
  max = maxTokenLimits,
  disabled,
  size = '2',
  emptyMessage = 'No limits configured.'
}: {
  value: LimitDraft[];
  onChange: (value: LimitDraft[]) => void;
  max?: number;
  disabled?: boolean;
  size?: '1' | '2' | '3';
  emptyMessage?: string;
}) => {
  let errors = getLimitDraftErrors(value, max);

  let update = (key: string, patch: Partial<LimitDraft>) =>
    onChange(value.map(draft => (draft.key == key ? { ...draft, ...patch } : draft)));

  return (
    <div>
      <LimitList>
        {value.length == 0 && (
          <LimitEmpty>
            <Text size="2" color="gray600">
              {emptyMessage}
            </Text>
          </LimitEmpty>
        )}

        {value.map(draft => (
          <LimitCard key={draft.key}>
            <LimitFields
              draft={draft}
              size={size}
              disabled={disabled}
              error={errors[draft.key]}
              onChange={patch => update(draft.key, patch)}
              onRemove={() => onChange(value.filter(item => item.key != draft.key))}
            />
          </LimitCard>
        ))}
      </LimitList>

      <LimitFooter>
        <Button
          type="button"
          variant="outline"
          size={size}
          iconLeft={<RiAddLine />}
          disabled={disabled || value.length >= max}
          onClick={() => onChange([...value, createLimitDraft()])}
        >
          Add Limit
        </Button>

        <Text size="1" color="gray600">
          {value.length} of {max}
        </Text>
      </LimitFooter>
    </div>
  );
};
