import { renderWithLoader, useForm } from '@metorial/data-hooks';
import {
  useCreateAiGatewayLimit,
  useCreateAiGatewayLimitAlert,
  useDeleteAiGatewayLimit,
  useDeleteAiGatewayLimitAlert,
  useUpdateAiGatewayLimit
} from '@metorial/state';
import {
  Button,
  Checkbox,
  Combobox,
  type ComboboxItemData,
  confirm,
  Dialog,
  InputLabel,
  NumberInput,
  Select,
  showModal,
  Spacer,
  Text
} from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import { RiAddLine } from '@remixicon/react';
import { useState } from 'react';
import styled from 'styled-components';
import {
  filterGatewayOptions,
  type GatewayEntityOption,
  useGatewayConsumerOptions,
  useGatewayTokenOptions
} from '../common/entityOptions';
import {
  formatLimitInterval,
  type GatewayLimit,
  type GatewayLimitInterval,
  type GatewayLimitMetric
} from '../common/format';
import { rankLimitsByUsage } from '../tokens/lib';
import { useLimitAlerts, useTokenLimits } from './data';
import {
  alertsByLimit,
  describeLimitOwner,
  type GatewayLimitAlert,
  keyLimitAlertThresholds
} from './lib';
import { LimitListEmpty, LimitListFooter, LimitRow } from './limitList';

type KeyTarget = { scope: 'token' | 'consumer'; id: string; name: string };

let collapsedCount = 5;

let keyIntervals: GatewayLimitInterval[] = ['1m', '1h', '1d', '1mo'];

let metricItems = [
  { id: 'spend_usd', label: 'USD' },
  { id: 'tokens', label: 'Tokens' },
  { id: 'requests', label: 'Requests' }
];

let intervalItems = keyIntervals.map(interval => ({
  id: interval,
  label: `Per ${formatLimitInterval(interval)}`
}));

let units: Record<GatewayLimitMetric, string> = {
  spend_usd: 'USD',
  tokens: 'tokens',
  requests: 'requests'
};

let Fields = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px;
  align-items: start;
`;

let encodeTarget = (scope: KeyTarget['scope'], id: string) => `${scope}:${id}`;

let decodeTarget = (value: string | null) => {
  if (!value) return null;

  let [scope, ...rest] = value.split(':');
  return { scope: scope as KeyTarget['scope'], id: rest.join(':') };
};

let toItem = (
  scope: KeyTarget['scope'],
  option: GatewayEntityOption
): ComboboxItemData<GatewayEntityOption> => ({
  id: encodeTarget(scope, option.id),
  label: option.label,
  description: option.description,
  data: option
});

let TargetPicker = ({
  instanceId,
  value,
  valueLabel,
  onChange
}: {
  instanceId: string;
  value: string | null;
  valueLabel: string | undefined;
  onChange: (value: string | null, label: string | undefined) => void;
}) => {
  let tokens = useGatewayTokenOptions(instanceId);

  return (
    <Combobox<GatewayEntityOption>
      label="Token or Consumer"
      placeholder="Search tokens and consumers"
      value={value}
      valueLabel={valueLabel}
      onChange={(next, item) => onChange(next, item?.label)}
      provider={({ searchQuery }) => {
        let consumers = useGatewayConsumerOptions(instanceId, { search: searchQuery });
        let matchingTokens = filterGatewayOptions(tokens.items, { search: searchQuery });

        return {
          items: [
            ...(matchingTokens.length
              ? [
                  {
                    label: 'Tokens',
                    items: matchingTokens.map(token => toItem('token', token))
                  }
                ]
              : []),
            ...(consumers.items.length
              ? [
                  {
                    label: 'Consumers',
                    items: consumers.items.map(consumer => toItem('consumer', consumer))
                  }
                ]
              : [])
          ],
          isLoading: tokens.isLoading || consumers.isLoading,
          empty: searchQuery
            ? 'No matching tokens or consumers.'
            : 'No tokens or consumers yet.'
        };
      }}
    />
  );
};

export let showKeyLimitDialog = (opts: {
  instanceId: string;
  limit?: GatewayLimit;
  alerts?: GatewayLimitAlert[];
  target?: KeyTarget;
}) =>
  showModal(({ dialogProps, close }) => {
    let { instanceId, limit } = opts;
    let alerts = opts.alerts ?? [];
    let create = useCreateAiGatewayLimit();
    let update = useUpdateAiGatewayLimit();
    let remove = useDeleteAiGatewayLimit();
    let createAlert = useCreateAiGatewayLimitAlert();
    let deleteAlert = useDeleteAiGatewayLimitAlert();
    let mutator = limit ? update : create;

    let fixedTarget =
      opts.target ??
      (limit && (limit.scope == 'token' || limit.scope == 'consumer')
        ? {
            scope: limit.scope,
            id: (limit.scope == 'token' ? limit.token?.id : limit.consumer?.id) ?? '',
            name: describeLimitOwner(limit) ?? ''
          }
        : null);

    let [targetLabel, setTargetLabel] = useState<string | undefined>();

    let form = useForm({
      initialValues: {
        target: fixedTarget
          ? encodeTarget(fixedTarget.scope, fixedTarget.id)
          : (null as string | null),
        amount: (limit?.amount ?? 100) as number | null,
        metric: limit?.metric ?? ('spend_usd' as GatewayLimitMetric),
        interval: limit?.interval ?? ('1d' as GatewayLimitInterval),
        notify: limit ? alerts.length > 0 : true
      },
      onSubmit: async values => {
        let target = decodeTarget(values.target);
        if (!target || !values.amount || values.amount <= 0) return;

        let limitId = limit?.id;

        if (limit) {
          let [res] = await update.mutate({
            instanceId,
            limitId: limit.id,
            amount: values.amount,
            interval: values.interval
          });
          if (!res) return;
        } else {
          let [res] = await create.mutate({
            instanceId,
            scope: target.scope,
            tokenId: target.scope == 'token' ? target.id : undefined,
            consumerId: target.scope == 'consumer' ? target.id : undefined,
            metric: values.metric,
            amount: values.amount,
            interval: values.interval,
            mode: 'enforce'
          });
          if (!res) return;
          limitId = res.id;
        }

        if (values.notify && !alerts.length && limitId) {
          let [res] = await createAlert.mutate({
            instanceId,
            limitId,
            thresholds: keyLimitAlertThresholds
          });
          if (!res) return;
        }

        if (!values.notify && alerts.length) {
          let results = await Promise.all(
            alerts.map(alert => deleteAlert.mutate({ instanceId, limitAlertId: alert.id }))
          );
          if (!results.every(([res]) => res)) return;
        }

        close();
      }
    });

    let isSaving =
      mutator.isLoading || createAlert.isLoading || deleteAlert.isLoading || remove.isLoading;
    let canSubmit = !!form.values.target && !!form.values.amount && form.values.amount > 0;

    return (
      <Dialog.Wrapper {...dialogProps} width={540}>
        <Dialog.Title>{limit ? 'Edit Limit' : 'Limit a Token or Consumer'}</Dialog.Title>
        <Dialog.Description>
          Stops one token or consumer from using up the budget. The budget and rate limits
          still apply.
        </Dialog.Description>

        <form onSubmit={form.handleSubmit}>
          {fixedTarget ? (
            <div>
              <InputLabel>{fixedTarget.scope == 'consumer' ? 'Consumer' : 'Token'}</InputLabel>
              <Text size="2" weight="medium">
                {fixedTarget.name}
              </Text>
            </div>
          ) : (
            <TargetPicker
              instanceId={instanceId}
              value={form.values.target}
              valueLabel={targetLabel}
              onChange={(value, label) => {
                form.setFieldValue('target', value);
                setTargetLabel(label);
              }}
            />
          )}

          <Spacer size={16} />

          <Fields>
            <NumberInput
              label="Limit"
              value={form.values.amount}
              min={1}
              step={form.values.metric == 'spend_usd' ? 0.01 : 1}
              unit={units[form.values.metric]}
              onChange={value => form.setFieldValue('amount', value)}
            />
            <Select
              label="Metric"
              items={metricItems}
              value={form.values.metric}
              disabled={!!limit}
              onChange={value => form.setFieldValue('metric', value as GatewayLimitMetric)}
            />
            <Select
              label="Per"
              items={intervalItems}
              value={form.values.interval}
              onChange={value => form.setFieldValue('interval', value as GatewayLimitInterval)}
            />
          </Fields>

          <Spacer size={16} />

          <Checkbox
            label="Email when it’s reached"
            checked={form.values.notify}
            onCheckedChange={value => form.setFieldValue('notify', value)}
          />

          <Spacer size={16} />

          <mutator.RenderError />
          <createAlert.RenderError />
          <deleteAlert.RenderError />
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
                    title: 'Remove Limit',
                    description: `${describeLimitOwner(limit)} is no longer capped by this limit.`,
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
              disabled={!canSubmit}
              loading={isSaving}
              success={mutator.isSuccess}
            >
              {limit ? 'Save' : 'Add Limit'}
            </Button>
          </Dialog.Actions>
        </form>
      </Dialog.Wrapper>
    );
  });

let KeyLimitRows = ({
  instanceId,
  limits,
  alerts,
  canWrite,
  withOwner
}: {
  instanceId: string;
  limits: GatewayLimit[];
  alerts: Map<string, GatewayLimitAlert[]>;
  canWrite: boolean;
  withOwner?: boolean;
}) => (
  <>
    {limits.map(limit => (
      <LimitRow
        key={limit.id}
        limit={limit}
        withOwner={withOwner}
        onEdit={
          canWrite
            ? () =>
                showKeyLimitDialog({ instanceId, limit, alerts: alerts.get(limit.id) ?? [] })
            : undefined
        }
      />
    ))}
  </>
);

export let KeyLimitsSection = ({
  instanceId,
  limits,
  alerts,
  canWrite
}: {
  instanceId: string;
  limits: GatewayLimit[];
  alerts: Map<string, GatewayLimitAlert[]>;
  canWrite: boolean;
}) => {
  let [showAll, setShowAll] = useState(false);
  let ranked = rankLimitsByUsage(limits, limits.length);
  let visible = showAll ? ranked : ranked.slice(0, collapsedCount);
  let hidden = ranked.length - visible.length;

  return (
    <Box
      title="Per-Key Limits"
      description="Stop one token or consumer from using up the whole budget. Closest to their limit first."
      noPadding
      rightActions={
        canWrite && (
          <Button
            size="1"
            variant="outline"
            iconLeft={<RiAddLine />}
            onClick={() => showKeyLimitDialog({ instanceId })}
          >
            Add
          </Button>
        )
      }
    >
      {visible.length ? (
        <KeyLimitRows
          instanceId={instanceId}
          limits={visible}
          alerts={alerts}
          canWrite={canWrite}
          withOwner
        />
      ) : (
        <LimitListEmpty>No token or consumer has its own limit.</LimitListEmpty>
      )}

      {hidden > 0 && (
        <LimitListFooter>
          <Button size="1" variant="ghost" onClick={() => setShowAll(true)}>
            Show {hidden} More
          </Button>
        </LimitListFooter>
      )}
    </Box>
  );
};

let FlushList = styled.div`
  > * {
    padding-left: 0;
    padding-right: 0;
  }
`;

type TokenLimitsTarget = {
  instanceId: string;
  token: { id: string; name: string };
};

export let AddTokenLimitButton = ({ instanceId, token }: TokenLimitsTarget) => (
  <Button
    size="2"
    iconLeft={<RiAddLine />}
    onClick={() =>
      showKeyLimitDialog({
        instanceId,
        target: { scope: 'token', id: token.id, name: token.name }
      })
    }
  >
    Add Limit
  </Button>
);

export let TokenLimitsList = ({
  instanceId,
  token,
  canWrite
}: TokenLimitsTarget & { canWrite: boolean }) => {
  let limits = useTokenLimits(instanceId, token.id);
  let alerts = useLimitAlerts(instanceId);

  return renderWithLoader({ limits, alerts })(({ limits, alerts }) => (
    <FlushList>
      {limits.data.items.length ? (
        <KeyLimitRows
          instanceId={instanceId}
          limits={limits.data.items}
          alerts={alertsByLimit(alerts.data.items)}
          canWrite={canWrite}
        />
      ) : (
        <LimitListEmpty>
          No limits of its own. The instance budget still applies.
        </LimitListEmpty>
      )}
    </FlushList>
  ));
};
