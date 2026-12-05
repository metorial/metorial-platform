import { useForm } from '@metorial/data-hooks';
import {
  refetchAiGatewayRulesets,
  useCreateAiGatewayLimit,
  useDeleteAiGatewayLimit,
  useUpdateAiGatewayLimit
} from '@metorial/state';
import {
  Button,
  confirm,
  Dialog,
  NumberInput,
  OptionToggle,
  Select,
  showModal,
  Spacer,
  Switch
} from '@metorial/ui';
import styled from 'styled-components';
import {
  formatLimitInterval,
  type GatewayLimit,
  type GatewayLimitInterval
} from '../common/format';

let intervals: GatewayLimitInterval[] = ['1m', '1h', '1d', '1mo'];

type LimitPool = NonNullable<GatewayLimit['pool']>;

let metricItems: { id: GatewayLimit['metric']; label: string }[] = [
  { id: 'spend_usd', label: 'Spend (USD)' },
  { id: 'requests', label: 'Requests' },
  { id: 'tokens', label: 'Tokens' }
];

let poolItems: { id: LimitPool; label: string }[] = [
  { id: 'member', label: 'Each Person' },
  { id: 'shared', label: 'Shared' }
];

let poolDescriptions: Record<LimitPool, string> = {
  member: 'Everyone the ruleset applies to gets their own allowance.',
  shared: 'One allowance for everyone the ruleset applies to together.'
};

let Fields = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px;
  align-items: start;
`;

export let showRulesetLimitDialog = (opts: {
  instanceId: string;
  rulesetId: string;
  limit?: GatewayLimit;
}) =>
  showModal(({ dialogProps, close }) => {
    let { instanceId, rulesetId, limit } = opts;
    let create = useCreateAiGatewayLimit();
    let update = useUpdateAiGatewayLimit();
    let remove = useDeleteAiGatewayLimit();
    let mutator = limit ? update : create;

    let form = useForm({
      initialValues: {
        amount: (limit?.amount ?? null) as number | null,
        metric: limit?.metric ?? ('spend_usd' as GatewayLimit['metric']),
        interval: limit?.interval ?? ('1mo' as GatewayLimitInterval),
        pool: (limit?.pool ?? 'member') as LimitPool,
        enforced: limit?.enforced ?? true,
        monitorOnly: limit?.mode == 'monitor'
      },
      onSubmit: async values => {
        if (!values.amount || values.amount <= 0) return;

        let mode = values.monitorOnly ? ('monitor' as const) : ('enforce' as const);
        let [res] = limit
          ? await update.mutate({
              instanceId,
              limitId: limit.id,
              amount: values.amount,
              interval: values.interval,
              mode,
              enforced: values.enforced
            })
          : await create.mutate({
              instanceId,
              scope: 'ruleset',
              rulesetId,
              metric: values.metric,
              amount: values.amount,
              interval: values.interval,
              pool: values.pool,
              mode,
              enforced: values.enforced
            });

        if (res) {
          refetchAiGatewayRulesets();
          close();
        }
      }
    });

    let { values } = form;

    return (
      <Dialog.Wrapper {...dialogProps} width={560}>
        <Dialog.Title>{limit ? 'Edit Limit' : 'Add Limit'}</Dialog.Title>
        <Dialog.Description>{poolDescriptions[values.pool]}</Dialog.Description>

        <form onSubmit={form.handleSubmit}>
          <OptionToggle
            ariaLabel="Who shares the limit"
            size="2"
            items={poolItems}
            value={values.pool}
            disabled={!!limit}
            onChange={value => form.setFieldValue('pool', value as LimitPool)}
          />

          <Spacer size={14} />

          <Fields>
            <NumberInput
              label="Allow at Most"
              value={values.amount}
              min={0.01}
              unit={values.metric == 'spend_usd' ? 'USD' : values.metric}
              onChange={value => form.setFieldValue('amount', value)}
            />
            <Select
              label="Metric"
              items={metricItems}
              value={values.metric}
              disabled={!!limit}
              onChange={value => form.setFieldValue('metric', value as GatewayLimit['metric'])}
            />
            <Select
              label="Per"
              items={intervals.map(interval => ({
                id: interval,
                label: formatLimitInterval(interval)
              }))}
              value={values.interval}
              onChange={value => form.setFieldValue('interval', value as GatewayLimitInterval)}
            />
          </Fields>

          <Spacer size={14} />

          <Switch
            label="Only count usage, never block requests"
            checked={values.monitorOnly}
            onCheckedChange={checked => form.setFieldValue('monitorOnly', checked)}
          />

          <Spacer size={10} />

          {limit && (
            <>
              <Switch
                label="Enforced"
                description="Token and person rulesets can't change this rule."
                checked={values.enforced}
                onCheckedChange={checked => form.setFieldValue('enforced', checked)}
              />

              <Spacer size={16} />
            </>
          )}

          <mutator.RenderError />
          <remove.RenderError />

          <Dialog.Actions>
            {limit && (
              <Button
                type="button"
                size="2"
                variant="ghost"
                color="red"
                onClick={() =>
                  confirm({
                    title: 'Remove Limit',
                    description: 'Requests are no longer capped by this limit.',
                    confirmText: 'Remove',
                    onConfirm: async () => {
                      let [res] = await remove.mutate({ instanceId, limitId: limit.id });
                      if (res) {
                        refetchAiGatewayRulesets();
                        close();
                      }
                    }
                  })
                }
              >
                Remove
              </Button>
            )}

            <div style={{ flex: 1 }} />

            <Button type="button" size="2" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="2"
              disabled={!values.amount || values.amount <= 0}
              loading={mutator.isLoading}
            >
              {limit ? 'Save' : 'Add Limit'}
            </Button>
          </Dialog.Actions>
        </form>
      </Dialog.Wrapper>
    );
  });
