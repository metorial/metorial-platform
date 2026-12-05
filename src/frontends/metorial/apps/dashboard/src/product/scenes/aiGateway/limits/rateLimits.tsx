import { useForm } from '@metorial/data-hooks';
import {
  useCreateAiGatewayLimit,
  useDeleteAiGatewayLimit,
  useUpdateAiGatewayLimit
} from '@metorial/state';
import {
  Button,
  Callout,
  confirm,
  Dialog,
  NumberInput,
  Select,
  showModal,
  Spacer
} from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import { RiAddLine } from '@remixicon/react';
import React from 'react';
import styled from 'styled-components';
import {
  formatCount,
  formatLimitInterval,
  type GatewayLimit,
  type GatewayLimitInterval
} from '../common/format';
import { formatPlanLimitLabel, type GatewayPlanLimit } from './lib';
import { LimitListEmpty, LimitRow } from './limitList';

type RateMetric = 'requests' | 'tokens';

let rateIntervals: GatewayLimitInterval[] = ['1m', '1h', '1d'];

let maxDefaultRequestsPerMinute = 600;

let metricItems = [
  { id: 'requests', label: 'Requests' },
  { id: 'tokens', label: 'Tokens' }
];

let Fields = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px;
  align-items: start;
`;

let intervalItems = (current?: GatewayLimitInterval) =>
  [...new Set([...rateIntervals, ...(current ? [current] : [])])].map(interval => ({
    id: interval,
    label: `Per ${formatLimitInterval(interval)}`
  }));

let describePlanRate = (planLimits: GatewayPlanLimit[]) => {
  let limit = planLimits.find(item => item.metric == 'requests');
  if (!limit) return null;

  return `Your plan allows up to ${formatCount(limit.amount)} ${formatPlanLimitLabel(limit).toLowerCase()}.`;
};

let defaultRequestsPerMinute = (planLimits: GatewayPlanLimit[]) => {
  let plan = planLimits.find(item => item.metric == 'requests' && item.intervalSeconds == 60);
  if (!plan) return maxDefaultRequestsPerMinute;

  return Math.max(1, Math.min(maxDefaultRequestsPerMinute, Math.floor(plan.amount / 2)));
};

export let RateLimitsSection = ({
  instanceId,
  limits,
  planLimits,
  canWrite
}: {
  instanceId: string;
  limits: GatewayLimit[];
  planLimits: GatewayPlanLimit[];
  canWrite: boolean;
}) => {
  let planRate = describePlanRate(planLimits);

  return (
    <Box
      title="Rate Limits"
      description="Caps on all traffic in this instance. Requests over a limit get a 429."
      noPadding
      rightActions={
        canWrite && (
          <Button
            size="1"
            variant="outline"
            iconLeft={<RiAddLine />}
            onClick={() => showRateLimitDialog({ instanceId, planLimits })}
          >
            Add
          </Button>
        )
      }
    >
      {limits.length ? (
        limits.map(limit => (
          <LimitRow
            key={limit.id}
            limit={limit}
            emphasize
            onEdit={
              canWrite
                ? () => showRateLimitDialog({ instanceId, limit, planLimits })
                : undefined
            }
          />
        ))
      ) : (
        <LimitListEmpty>No rate limits.{planRate ? ` ${planRate}` : ''}</LimitListEmpty>
      )}
    </Box>
  );
};

export let showRateLimitDialog = (opts: {
  instanceId: string;
  limit?: GatewayLimit;
  planLimits: GatewayPlanLimit[];
}) =>
  showModal(({ dialogProps, close }) => {
    let { instanceId, limit } = opts;
    let create = useCreateAiGatewayLimit();
    let update = useUpdateAiGatewayLimit();
    let remove = useDeleteAiGatewayLimit();
    let mutator = limit ? update : create;
    let planRate = describePlanRate(opts.planLimits);

    let form = useForm({
      initialValues: {
        amount: (limit?.amount ?? defaultRequestsPerMinute(opts.planLimits)) as number | null,
        metric: (limit?.metric ?? 'requests') as GatewayLimit['metric'],
        interval: limit?.interval ?? ('1m' as GatewayLimitInterval)
      },
      onSubmit: async values => {
        if (!values.amount || values.amount <= 0) return;

        let [res] = limit
          ? await update.mutate({
              instanceId,
              limitId: limit.id,
              amount: values.amount,
              interval: values.interval
            })
          : await create.mutate({
              instanceId,
              scope: 'instance',
              metric: values.metric,
              amount: values.amount,
              interval: values.interval,
              mode: 'enforce'
            });

        if (res) close();
      }
    });

    let isSaving = mutator.isLoading || remove.isLoading;
    let metric = form.values.metric;

    return (
      <Dialog.Wrapper {...dialogProps} width={520}>
        <Dialog.Title>{limit ? 'Edit Rate Limit' : 'Add Rate Limit'}</Dialog.Title>
        <Dialog.Description>
          Applies to all traffic in this instance. Requests over the limit get a 429.
        </Dialog.Description>

        <form onSubmit={form.handleSubmit}>
          <Fields>
            <NumberInput
              label="Allow at Most"
              value={form.values.amount}
              min={1}
              step={1}
              unit={metric == 'spend_usd' ? 'USD' : metric}
              onChange={value => form.setFieldValue('amount', value)}
            />
            <Select
              label="Metric"
              items={
                metric == 'spend_usd'
                  ? [{ id: 'spend_usd', label: 'Spend (USD)' }]
                  : metricItems
              }
              value={metric}
              disabled={!!limit}
              onChange={value => form.setFieldValue('metric', value as RateMetric)}
            />
            <Select
              label="Per"
              items={intervalItems(limit?.interval)}
              value={form.values.interval}
              onChange={value => form.setFieldValue('interval', value as GatewayLimitInterval)}
            />
          </Fields>

          {limit?.mode == 'monitor' && (
            <>
              <Spacer size={14} />
              <Callout color="gray">
                This limit only counts usage and never blocks requests.
              </Callout>
            </>
          )}

          {planRate && !limit && (
            <>
              <Spacer size={14} />
              <Callout color="gray">{planRate}</Callout>
            </>
          )}

          <Spacer size={16} />

          <mutator.RenderError />
          <remove.RenderError />

          <Dialog.Actions>
            {limit && (
              <Button
                type="button"
                size="2"
                variant="ghost"
                color="red"
                disabled={isSaving}
                onClick={() =>
                  confirm({
                    title: 'Remove Rate Limit',
                    description: 'Requests are no longer capped by this limit.',
                    confirmText: 'Remove',
                    onConfirm: async () => {
                      let [res] = await remove.mutate({ instanceId, limitId: limit.id });
                      if (res) close();
                    }
                  })
                }
              >
                Remove
              </Button>
            )}

            <div style={{ flex: 1 }} />

            <Button
              type="button"
              size="2"
              variant="outline"
              disabled={isSaving}
              onClick={close}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="2"
              disabled={!form.values.amount || form.values.amount <= 0}
              loading={mutator.isLoading}
              success={mutator.isSuccess}
            >
              {limit ? 'Save' : 'Add Rate Limit'}
            </Button>
          </Dialog.Actions>
        </form>
      </Dialog.Wrapper>
    );
  });
