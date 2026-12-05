import { useForm } from '@metorial/data-hooks';
import {
  useCreateAiGatewayLimit,
  useCreateAiGatewayLimitAlert,
  useDeleteAiGatewayLimit,
  useUpdateAiGatewayLimit,
  useUpdateAiGatewayLimitAlert
} from '@metorial/state';
import {
  Badge,
  Button,
  Callout,
  confirm,
  Dialog,
  NumberInput,
  OptionToggle,
  showModal,
  Spacer,
  Text,
  theme,
  toast
} from '@metorial/ui';
import {
  RiErrorWarningLine,
  RiForbidLine,
  RiLineChartLine,
  RiMailLine,
  RiNotification3Line,
  RiPencilLine,
  RiTimeLine
} from '@remixicon/react';
import React, { useEffect } from 'react';
import styled from 'styled-components';
import { formatRelativeTime } from '../../../lib/formatDate';
import {
  formatUsd,
  formatUsdWhole,
  type GatewayLimit,
  type GatewayLimitMode
} from '../common/format';
import { useRecentSpend } from './data';
import {
  type BudgetStatus,
  defaultWarnAt,
  type GatewayLimitAlert,
  type GatewayPlanLimit,
  getBudgetStatus,
  getWarnAt,
  projectSpend,
  suggestBudget,
  toBudgetThresholds
} from './lib';

type BudgetInterval = '1mo' | '1d';

type Tone = 'normal' | 'warning' | 'danger';

let tones: Record<BudgetStatus, Tone> = {
  on_track: 'normal',
  over_pace: 'warning',
  reached: 'danger'
};

let borders: Record<Tone, string> = {
  normal: theme.colors.gray400,
  warning: theme.colors.orange400,
  danger: theme.colors.red400
};

let backgrounds: Record<Tone, string> = {
  normal: theme.colors.background,
  warning: theme.colors.orange100,
  danger: theme.colors.red100
};

let fills: Record<Tone, string> = {
  normal: theme.colors.gray800,
  warning: theme.colors.orange900,
  danger: theme.colors.red700
};

let projectionFills: Record<Tone, string> = {
  normal: theme.colors.gray450,
  warning: theme.colors.orange400,
  danger: theme.colors.red400
};

let modeItems = [
  { id: 'enforce', label: 'Block Requests' },
  { id: 'monitor', label: 'Only Notify' }
];

let modeDescriptions: Record<GatewayLimitMode, string> = {
  enforce: 'When the budget is reached, new requests get a 429 until it resets.',
  monitor: 'Nothing is ever blocked. Useful while you find the right number.'
};

let intervalItems = [
  { id: '1mo', label: 'Month' },
  { id: '1d', label: 'Day' }
];

let Card = styled.div<{ $tone: Tone }>`
  border: 1px solid ${p => borders[p.$tone]};
  background: ${p => backgrounds[p.$tone]};
  border-radius: 14px;
  padding: 20px 22px;
`;

let Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

let HeaderLabel = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

let Amount = styled.div`
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-top: 6px;
  font-size: 34px;
  font-weight: 600;
  letter-spacing: -0.02em;

  span {
    font-size: 18px;
    font-weight: 500;
    letter-spacing: 0;
    color: ${theme.colors.gray650};
  }
`;

let Track = styled.div<{ $tone: Tone }>`
  position: relative;
  height: 12px;
  margin: 30px 0 12px;
  border-radius: 99px;
  background: ${p => (p.$tone == 'normal' ? theme.colors.gray300 : theme.colors.gray350)};
`;

let Fills = styled.div`
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 99px;
`;

let Fill = styled.div`
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  min-width: 12px;
  border-radius: 99px;
`;

let Tick = styled.div`
  position: absolute;
  top: -5px;
  bottom: -5px;
  width: 2px;
  margin-left: -1px;
  border-radius: 2px;
  background: ${theme.colors.gray600};

  span {
    position: absolute;
    bottom: calc(100% + 3px);
    left: 50%;
    transform: translateX(-50%);
    font-size: 11px;
    color: ${theme.colors.gray650};
    white-space: nowrap;
  }
`;

let Meta = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
  font-size: 13px;
  color: ${theme.colors.gray700};

  span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  svg {
    width: 15px;
    height: 15px;
    color: ${theme.colors.gray600};
  }
`;

let Notice = styled.div<{ $tone: Tone }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 16px;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid ${p => borders[p.$tone]};
  background: ${theme.colors.background};
  font-size: 13.5px;

  & > div:first-child {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  svg {
    flex-shrink: 0;
    width: 18px;
    height: 18px;
    color: ${p => fills[p.$tone]};
  }
`;

let Actions = styled.div`
  display: flex;
  flex-shrink: 0;
  gap: 8px;
`;

let SetupCard = styled.div`
  border: 1px solid ${theme.colors.gray400};
  border-radius: 14px;
  padding: 24px;
`;

let Fields = styled.div`
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-width: 520px;
  margin-top: 20px;
`;

let NotifyLine = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  background: ${theme.colors.gray150};
  font-size: 13px;
  color: ${theme.colors.gray700};

  svg {
    flex-shrink: 0;
    width: 16px;
    height: 16px;
    color: ${theme.colors.gray600};
  }
`;

let formatDay = (value: Date | string) =>
  new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

let periodNoun = (interval: GatewayLimit['interval']) =>
  interval == '1d' ? 'today' : interval == '1mo' ? 'this month' : 'this period';

let budgetTitle = (interval: GatewayLimit['interval']) =>
  interval == '1d' ? 'Daily Budget' : interval == '1mo' ? 'Monthly Budget' : 'Budget';

export let joinNames = (names: string[]) => {
  if (names.length <= 2) return names.join(' and ');
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
};

let describeAlerts = (warnAt: number | null, hasAlert: boolean, recipients: string[]) => {
  if (!hasAlert) return 'No email alerts';

  let who = recipients.length ? joinNames(recipients) : 'nobody yet';
  return warnAt ? `Emails ${who} at ${warnAt}% and 100%` : `Emails ${who} when it’s reached`;
};

let findPlanSpendCap = (planLimits: GatewayPlanLimit[]) =>
  planLimits.find(
    limit =>
      limit.metric == 'metorial_spend_usd' &&
      limit.intervalSeconds >= 28 * 24 * 60 * 60 &&
      limit.intervalSeconds <= 31 * 24 * 60 * 60
  ) ?? null;

let PlanCapCallout = ({
  amount,
  interval,
  planLimits
}: {
  amount: number | null;
  interval: BudgetInterval;
  planLimits: GatewayPlanLimit[];
}) => {
  let cap = findPlanSpendCap(planLimits);
  if (!cap || interval != '1mo' || !amount || amount <= cap.amount) return null;

  return (
    <Callout color="gray">
      Your plan caps Metorial-billed spend at {formatUsdWhole(cap.amount)} per month. Traffic
      on your own provider keys isn’t affected by that cap.
    </Callout>
  );
};

let ModeField = ({
  value,
  onChange
}: {
  value: GatewayLimitMode;
  onChange: (value: GatewayLimitMode) => void;
}) => (
  <OptionToggle
    label="When the Budget Is Reached"
    description={modeDescriptions[value]}
    items={modeItems}
    value={value}
    size="2"
    onChange={next => onChange(next as GatewayLimitMode)}
  />
);

let AmountField = ({
  instanceId,
  value,
  onChange,
  label
}: {
  instanceId: string;
  value: number | null;
  onChange: (value: number | null) => void;
  label: string;
}) => {
  let recent = useRecentSpend(instanceId);
  let suggestion = recent.isLoading ? null : suggestBudget(recent.spend);

  return (
    <NumberInput
      label={label}
      description={
        recent.spend === null
          ? undefined
          : `You spent ${formatUsd(recent.spend)} in the last 30 days.`
      }
      value={value}
      min={1}
      step={0.01}
      unit="USD"
      presets={
        suggestion && suggestion != value
          ? [{ label: `${formatUsdWhole(suggestion)} (suggested)`, value: suggestion }]
          : undefined
      }
      onChange={onChange}
    />
  );
};

export let BudgetSetup = ({
  instanceId,
  recipients
}: {
  instanceId: string;
  recipients: string[];
}) => {
  let create = useCreateAiGatewayLimit();
  let recent = useRecentSpend(instanceId);

  let form = useForm({
    initialValues: {
      amount: null as number | null,
      mode: 'enforce' as GatewayLimitMode
    },
    onSubmit: async values => {
      if (!values.amount || values.amount <= 0) return;

      let [res] = await create.mutate({
        instanceId,
        scope: 'instance',
        metric: 'spend_usd',
        amount: values.amount,
        interval: '1mo',
        mode: values.mode
      });
      if (res) toast.success('Budget set');
    }
  });

  let suggestion = recent.isLoading ? null : suggestBudget(recent.spend);
  let amount = form.values.amount;

  useEffect(() => {
    if (suggestion && form.values.amount === null) form.setFieldValue('amount', suggestion);
  }, [suggestion]);

  return (
    <SetupCard>
      <Text size="4" weight="strong">
        Set a Monthly Budget
      </Text>
      <Spacer size={4} />
      <Text size="2" color="gray650">
        One number protects you from surprise bills. It counts all gateway spend, on Metorial’s
        keys and your own.
      </Text>

      <form onSubmit={form.handleSubmit}>
        <Fields>
          <AmountField
            instanceId={instanceId}
            label="Budget per Month"
            value={amount}
            onChange={value => form.setFieldValue('amount', value)}
          />

          <ModeField
            value={form.values.mode}
            onChange={value => form.setFieldValue('mode', value)}
          />

          <NotifyLine>
            <RiMailLine />
            {recipients.length
              ? `We’ll email ${joinNames(recipients)} at ${defaultWarnAt}% and when it’s reached.`
              : `We’ll email you at ${defaultWarnAt}% and when it’s reached.`}
          </NotifyLine>

          <div>
            <Button
              type="submit"
              size="3"
              disabled={!amount || amount <= 0}
              loading={create.isLoading}
              success={create.isSuccess}
            >
              Set Budget
            </Button>
          </div>
        </Fields>
      </form>

      <create.RenderError />
    </SetupCard>
  );
};

let BudgetNotice = ({
  instanceId,
  budget,
  status,
  reachedAt,
  canWrite,
  onEdit
}: {
  instanceId: string;
  budget: GatewayLimit;
  status: BudgetStatus;
  reachedAt: Date | null;
  canWrite: boolean;
  onEdit: () => void;
}) => {
  let update = useUpdateAiGatewayLimit();
  let tone = tones[status];
  if (status == 'on_track') return null;

  let resets = budget.resetsAt ? ` until it resets on ${formatDay(budget.resetsAt)}` : '';

  let message =
    status == 'over_pace' ? (
      <span>
        At the current pace you’ll reach the budget around{' '}
        <strong>{reachedAt ? formatDay(reachedAt) : 'soon'}</strong>
        {budget.mode == 'enforce' ? ', and requests will be blocked after that.' : '.'}
      </span>
    ) : budget.mode == 'enforce' ? (
      <span>
        <strong>Budget reached.</strong> New requests get a 429{resets}.
      </span>
    ) : (
      <span>
        <strong>Over budget.</strong> Nothing is blocked because the budget only notifies.
      </span>
    );

  return (
    <Notice $tone={tone}>
      <div>
        {status == 'reached' && budget.mode == 'enforce' ? (
          <RiForbidLine />
        ) : (
          <RiErrorWarningLine />
        )}
        {message}
      </div>

      {canWrite && (
        <Actions>
          {status == 'reached' && budget.mode == 'enforce' && (
            <Button
              size="2"
              variant="outline"
              loading={update.isLoading}
              onClick={() =>
                confirm({
                  title: 'Switch to Notify Only',
                  description:
                    'Requests are no longer blocked by the budget. You still get emails when it’s reached.',
                  confirmText: 'Switch to Notify Only',
                  onConfirm: () =>
                    update.mutate({ instanceId, limitId: budget.id, mode: 'monitor' })
                })
              }
            >
              Switch to Notify Only
            </Button>
          )}
          <Button size="2" onClick={onEdit}>
            Raise Budget
          </Button>
        </Actions>
      )}
    </Notice>
  );
};

export let BudgetCard = ({
  instanceId,
  budget,
  alert,
  recipients,
  planLimits,
  canWrite
}: {
  instanceId: string;
  budget: GatewayLimit;
  alert: GatewayLimitAlert | null;
  recipients: string[];
  planLimits: GatewayPlanLimit[];
  canWrite: boolean;
}) => {
  let projection = projectSpend(budget);
  let status = getBudgetStatus(budget, projection);
  let tone = tones[status];
  let used = budget.used ?? 0;
  let usedShare = Math.min(100, (used / budget.amount) * 100);
  let projectedShare = Math.min(100, ((projection.projected ?? 0) / budget.amount) * 100);
  let warnAt = getWarnAt(alert);

  let edit = () => showBudgetDialog({ instanceId, budget, alert, planLimits });

  return (
    <Card $tone={tone}>
      <Header>
        <HeaderLabel>
          <Text size="2" weight="medium" color="gray700">
            {budgetTitle(budget.interval)}
          </Text>
          {status == 'reached' ? (
            <Badge color={budget.mode == 'enforce' ? 'red' : 'orange'} size="1">
              {budget.mode == 'enforce' ? 'Blocking Requests' : 'Over Budget'}
            </Badge>
          ) : status == 'over_pace' ? (
            <Badge color="orange" size="1">
              On Pace to Go Over
            </Badge>
          ) : (
            <Badge color="green" size="1">
              On Track
            </Badge>
          )}
        </HeaderLabel>

        {canWrite && (
          <Button size="2" variant="outline" iconLeft={<RiPencilLine />} onClick={edit}>
            Edit
          </Button>
        )}
      </Header>

      <Amount>
        {budget.used === null ? '—' : formatUsdWhole(Math.round(used))}
        <span>of {formatUsdWhole(budget.amount)}</span>
      </Amount>

      <Track $tone={tone}>
        <Fills>
          {projectedShare > usedShare && (
            <Fill style={{ width: `${projectedShare}%`, background: projectionFills[tone] }} />
          )}
          {usedShare > 0 && (
            <Fill style={{ width: `${usedShare}%`, background: fills[tone] }} />
          )}
        </Fills>
        {warnAt && (
          <Tick style={{ left: `${warnAt}%` }}>
            <span>{warnAt}%</span>
          </Tick>
        )}
      </Track>

      <Meta>
        {status != 'reached' && projection.projected !== null && (
          <span>
            <RiLineChartLine />
            Projected {formatUsdWhole(Math.round(projection.projected))}{' '}
            {periodNoun(budget.interval)}
          </span>
        )}
        {budget.resetsAt && (
          <span>
            <RiTimeLine />
            Resets {formatRelativeTime(budget.resetsAt)}
          </span>
        )}
        <span>
          {budget.mode == 'enforce' ? <RiForbidLine /> : <RiNotification3Line />}
          {budget.mode == 'enforce'
            ? 'Blocks requests when reached'
            : 'Only notifies when reached'}
        </span>
        <span>
          <RiMailLine />
          {describeAlerts(warnAt, !!alert, recipients)}
        </span>
      </Meta>

      <BudgetNotice
        instanceId={instanceId}
        budget={budget}
        status={status}
        reachedAt={projection.reachedAt}
        canWrite={canWrite}
        onEdit={edit}
      />
    </Card>
  );
};

export let showBudgetDialog = (opts: {
  instanceId: string;
  budget: GatewayLimit;
  alert: GatewayLimitAlert | null;
  planLimits: GatewayPlanLimit[];
}) =>
  showModal(({ dialogProps, close }) => {
    let { instanceId, budget, alert } = opts;
    let update = useUpdateAiGatewayLimit();
    let remove = useDeleteAiGatewayLimit();
    let createAlert = useCreateAiGatewayLimitAlert();
    let updateAlert = useUpdateAiGatewayLimitAlert();

    let form = useForm({
      initialValues: {
        amount: budget.amount as number | null,
        interval: (budget.interval == '1d' ? '1d' : '1mo') as BudgetInterval,
        mode: budget.mode,
        warnAt: (alert ? getWarnAt(alert) : defaultWarnAt) as number | null
      },
      onSubmit: async values => {
        if (!values.amount || values.amount <= 0) return;

        let [saved] = await update.mutate({
          instanceId,
          limitId: budget.id,
          amount: values.amount,
          interval: values.interval,
          mode: values.mode
        });
        if (!saved) return;

        let thresholds = toBudgetThresholds(values.warnAt ?? 100);
        let unchanged = alert?.enabled && alert.thresholds.join(',') == thresholds.join(',');

        if (alert && !unchanged) {
          let [res] = await updateAlert.mutate({
            instanceId,
            limitAlertId: alert.id,
            thresholds,
            enabled: true
          });
          if (!res) return;
        }

        if (!alert) {
          let [res] = await createAlert.mutate({ instanceId, limitId: budget.id, thresholds });
          if (!res) return;
        }

        close();
      }
    });

    let isSaving = update.isLoading || createAlert.isLoading || updateAlert.isLoading;
    let validWarnAt =
      form.values.warnAt === null ||
      (Number.isInteger(form.values.warnAt) &&
        form.values.warnAt >= 1 &&
        form.values.warnAt <= 100);

    return (
      <Dialog.Wrapper {...dialogProps} width={520}>
        <Dialog.Title>Edit Budget</Dialog.Title>
        <Dialog.Description>
          Counts all gateway spend in this instance, on Metorial’s keys and your own.
        </Dialog.Description>

        <form onSubmit={form.handleSubmit}>
          <Fields>
            <AmountField
              instanceId={instanceId}
              label="Budget"
              value={form.values.amount}
              onChange={value => form.setFieldValue('amount', value)}
            />

            <OptionToggle
              label="Per"
              items={intervalItems}
              value={form.values.interval}
              size="2"
              onChange={value => form.setFieldValue('interval', value as BudgetInterval)}
            />

            <PlanCapCallout
              amount={form.values.amount}
              interval={form.values.interval}
              planLimits={opts.planLimits}
            />

            <ModeField
              value={form.values.mode}
              onChange={value => form.setFieldValue('mode', value)}
            />

            <NumberInput
              label="Warn At"
              description="Recipients get an email at this share of the budget and again when it’s reached."
              value={form.values.warnAt}
              min={1}
              max={100}
              step={1}
              unit="%"
              placeholder="Only when reached"
              error={validWarnAt ? undefined : 'Use a whole number from 1 to 100.'}
              onChange={value => form.setFieldValue('warnAt', value)}
            />
          </Fields>

          <Spacer size={16} />

          <update.RenderError />
          <createAlert.RenderError />
          <updateAlert.RenderError />
          <remove.RenderError />

          <Dialog.Actions>
            <Button
              type="button"
              size="2"
              variant="ghost"
              color="red"
              disabled={isSaving}
              loading={remove.isLoading}
              onClick={() =>
                confirm({
                  title: 'Remove Budget',
                  description:
                    'Spend is no longer capped by this budget, and its email alerts are deleted.',
                  confirmText: 'Remove Budget',
                  onConfirm: async () => {
                    let [res] = await remove.mutate({ instanceId, limitId: budget.id });
                    if (res) close();
                  }
                })
              }
            >
              Remove Budget
            </Button>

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
              disabled={!form.values.amount || form.values.amount <= 0 || !validWarnAt}
              loading={isSaving}
              success={update.isSuccess}
            >
              Save
            </Button>
          </Dialog.Actions>
        </form>
      </Dialog.Wrapper>
    );
  });
