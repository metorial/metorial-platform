import {
  col,
  createDataList,
  defineAction,
  deleteAction,
  type TableColumn
} from '@metorial/data-list';
import {
  useAiGatewaySpendAlerts,
  useDeleteAiGatewaySpendAlertById,
  useTestAiGatewaySpendAlertById,
  useUpdateAiGatewaySpendAlertById
} from '@metorial/state';
import { Switch, Text, toast } from '@metorial/ui';
import { RiEditLine, RiMailSendLine } from '@remixicon/react';
import React from 'react';
import { Link } from 'react-router-dom';
import { useInstanceContext } from '../../../lib/dataList';
import { tokenHref } from '../common/links';
import { LimitUsageBar } from '../common/limitUsageBar';
import { showSpendAlertDialog } from './form';
import { formatSpendAlertTarget, type GatewaySpendAlert } from './lib';
import {
  getAlertLimitUsage,
  SpendAlertLastSent,
  SpendAlertLimit,
  SpendAlertRecipients,
  ThresholdChips
} from './summary';

type SpendAlertsListProps = { canWrite: boolean };

let EnabledSwitch = ({ alert, canWrite }: { alert: GatewaySpendAlert; canWrite: boolean }) => {
  let ctx = useInstanceContext();
  let update = useUpdateAiGatewaySpendAlertById();

  return (
    <div onClick={event => event.stopPropagation()}>
      <Switch
        label="Enabled"
        hideLabel
        checked={alert.enabled}
        disabled={!canWrite || update.isLoading || !ctx.instanceId}
        onCheckedChange={enabled =>
          ctx.instanceId &&
          update.mutate({ instanceId: ctx.instanceId, spendAlertId: alert.id, enabled })
        }
      />
    </div>
  );
};

let AlertTarget = ({ alert }: { alert: GatewaySpendAlert }) => {
  let ctx = useInstanceContext();
  let label = formatSpendAlertTarget(alert);

  return (
    <div>
      {alert.scope == 'token' && alert.token ? (
        <Link to={tokenHref(ctx, alert.token.id)} onClick={event => event.stopPropagation()}>
          <Text size="2" weight="strong">
            {label}
          </Text>
        </Link>
      ) : (
        <Text size="2" weight="strong">
          {label}
        </Text>
      )}
      <SpendAlertLimit alert={alert} />
    </div>
  );
};

let columns: TableColumn<GatewaySpendAlert, SpendAlertsListProps>[] = [
  col.custom<GatewaySpendAlert>({
    id: 'limit',
    header: 'Limit',
    render: alert => <AlertTarget alert={alert} />
  }),
  col.custom<GatewaySpendAlert>({
    id: 'period',
    header: 'This Period',
    render: alert => {
      let usage = getAlertLimitUsage(alert);
      return usage ? (
        <div style={{ minWidth: 150 }}>
          <LimitUsageBar limit={usage} showPercent />
        </div>
      ) : (
        <Text size="2" color="gray600">
          —
        </Text>
      );
    }
  }),
  col.custom<GatewaySpendAlert>({
    id: 'thresholds',
    header: 'Notify At',
    render: alert => <ThresholdChips thresholds={alert.thresholds} />
  }),
  col.custom<GatewaySpendAlert>({
    id: 'recipients',
    header: 'Recipients',
    render: alert => <SpendAlertRecipients alert={alert} />
  }),
  col.custom<GatewaySpendAlert>({
    id: 'lastSent',
    header: 'Last Sent',
    render: alert => <SpendAlertLastSent alert={alert} />
  }),
  col.custom<GatewaySpendAlert, SpendAlertsListProps>({
    id: 'enabled',
    header: 'Enabled',
    render: (alert, props) => <EnabledSwitch alert={alert} canWrite={props.canWrite} />
  }),
  col.createdAt<GatewaySpendAlert>({ isDefault: false }),
  col.id<GatewaySpendAlert>({ header: 'Alert ID' })
];

let createSpendAlertsList = () =>
  createDataList<SpendAlertsListProps>('ai-gateway-spend-alerts', {
    hidePaginationWhenUnavailable: true
  })
    .context(useInstanceContext)
    .paginated<GatewaySpendAlert, SpendAlertsListProps>(({ ctx }) =>
      useAiGatewaySpendAlerts(ctx.instanceId, { order: 'desc' })
    )
    .columns(columns);

let SpendAlertsList = createSpendAlertsList()
  .itemActions([
    defineAction<GatewaySpendAlert, SpendAlertsListProps>({
      id: 'edit',
      label: 'Edit',
      icon: <RiEditLine />,
      useRun:
        ({ ctx }) =>
        alert => {
          if (ctx.instanceId) showSpendAlertDialog({ instanceId: ctx.instanceId, alert });
        }
    }),
    defineAction<GatewaySpendAlert, SpendAlertsListProps>({
      id: 'test',
      label: 'Send Test',
      icon: <RiMailSendLine />,
      useRun: ({ ctx }) => {
        let test = useTestAiGatewaySpendAlertById();

        return async alert => {
          if (!ctx.instanceId) return;
          let [res] = await test.mutate({
            instanceId: ctx.instanceId,
            spendAlertId: alert.id
          });
          if (res) toast.success('Test sent to you');
        };
      }
    }),
    deleteAction<GatewaySpendAlert, SpendAlertsListProps>({
      noun: 'Spend Alert',
      bulk: false,
      name: alert => formatSpendAlertTarget(alert),
      useMutate: () => useDeleteAiGatewaySpendAlertById(),
      input: (alert, { ctx }) => ({ instanceId: ctx.instanceId, spendAlertId: alert.id })
    })
  ])
  .build();

let ReadOnlySpendAlertsList = createSpendAlertsList().build();

export let SpendAlertsTable = ({
  canWrite,
  emptyState
}: {
  canWrite: boolean;
  emptyState: () => React.ReactNode;
}) => {
  let List = canWrite ? SpendAlertsList : ReadOnlySpendAlertsList;
  return <List canWrite={canWrite} emptyState={{ initial: emptyState }} />;
};
