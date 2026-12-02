import {
  col,
  createDataList,
  defineAction,
  deleteAction,
  type TableColumn
} from '@metorial/data-list';
import {
  useAiGatewayLimitAlerts,
  useDeleteAiGatewayLimitAlert,
  useTestAiGatewayLimitAlert,
  useUpdateAiGatewayLimitAlert
} from '@metorial/state';
import { Switch, Text, toast } from '@metorial/ui';
import { RiEditLine, RiMailSendLine } from '@remixicon/react';
import React from 'react';
import { Link } from 'react-router-dom';
import { useInstanceContext } from '../../../lib/dataList';
import { tokenHref } from '../common/links';
import { LimitUsageBar } from '../common/limitUsageBar';
import { showLimitAlertDialog } from './form';
import { formatAlertTarget, type GatewayLimitAlert } from './lib';
import {
  AlertLastSent,
  AlertLimit,
  AlertRecipients,
  AlertStatusBadge,
  ThresholdChips
} from './summary';

type LimitAlertsListProps = { canWrite: boolean };

let allScopes = ['instance', 'token', 'consumer'] as const;

let EnabledSwitch = ({ alert, canWrite }: { alert: GatewayLimitAlert; canWrite: boolean }) => {
  let ctx = useInstanceContext();
  let update = useUpdateAiGatewayLimitAlert();

  return (
    <div onClick={event => event.stopPropagation()}>
      <Switch
        label="Enabled"
        hideLabel
        checked={alert.enabled}
        disabled={!canWrite || update.isLoading || !ctx.instanceId}
        onCheckedChange={enabled =>
          ctx.instanceId &&
          update.mutate({ instanceId: ctx.instanceId, limitAlertId: alert.id, enabled })
        }
      />
    </div>
  );
};

let AlertTarget = ({ alert }: { alert: GatewayLimitAlert }) => {
  let ctx = useInstanceContext();
  let label = formatAlertTarget(alert);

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
      <AlertLimit alert={alert} />
    </div>
  );
};

let columns: TableColumn<GatewayLimitAlert, LimitAlertsListProps>[] = [
  col.custom<GatewayLimitAlert>({
    id: 'limit',
    header: 'Limit',
    render: alert => <AlertTarget alert={alert} />
  }),
  col.custom<GatewayLimitAlert>({
    id: 'period',
    header: 'This Period',
    render: alert => (
      <div style={{ minWidth: 150 }}>
        <LimitUsageBar limit={alert.limit} showPercent />
      </div>
    )
  }),
  col.custom<GatewayLimitAlert>({
    id: 'thresholds',
    header: 'Notify At',
    render: alert => <ThresholdChips thresholds={alert.thresholds} />
  }),
  col.custom<GatewayLimitAlert>({
    id: 'recipients',
    header: 'Recipients',
    render: alert => <AlertRecipients alert={alert} />
  }),
  col.custom<GatewayLimitAlert>({
    id: 'lastSent',
    header: 'Last Sent',
    render: alert => <AlertLastSent alert={alert} />
  }),
  col.custom<GatewayLimitAlert>({
    id: 'status',
    header: 'Status',
    render: alert => <AlertStatusBadge status={alert.status} />
  }),
  col.custom<GatewayLimitAlert, LimitAlertsListProps>({
    id: 'enabled',
    header: 'Enabled',
    render: (alert, props) => <EnabledSwitch alert={alert} canWrite={props.canWrite} />
  }),
  col.createdAt<GatewayLimitAlert>({ isDefault: false }),
  col.id<GatewayLimitAlert>({ header: 'Alert ID' })
];

let createLimitAlertsList = () =>
  createDataList<LimitAlertsListProps>('ai-gateway-limit-alerts', {
    hidePaginationWhenUnavailable: true
  })
    .context(useInstanceContext)
    .paginated<GatewayLimitAlert, LimitAlertsListProps>(({ ctx }) =>
      useAiGatewayLimitAlerts(ctx.instanceId, { scope: [...allScopes], order: 'desc' })
    )
    .columns(columns);

let LimitAlertsList = createLimitAlertsList()
  .itemActions([
    defineAction<GatewayLimitAlert, LimitAlertsListProps>({
      id: 'edit',
      label: 'Edit',
      icon: <RiEditLine />,
      useRun:
        ({ ctx }) =>
        alert => {
          if (ctx.instanceId) showLimitAlertDialog({ instanceId: ctx.instanceId, alert });
        }
    }),
    defineAction<GatewayLimitAlert, LimitAlertsListProps>({
      id: 'test',
      label: 'Send Test',
      icon: <RiMailSendLine />,
      useRun: ({ ctx }) => {
        let test = useTestAiGatewayLimitAlert();

        return async alert => {
          if (!ctx.instanceId) return;
          let [res] = await test.mutate({
            instanceId: ctx.instanceId,
            limitAlertId: alert.id
          });
          if (res) toast.success('Test sent to you');
        };
      }
    }),
    deleteAction<GatewayLimitAlert, LimitAlertsListProps>({
      noun: 'Alert',
      bulk: false,
      name: alert => formatAlertTarget(alert),
      useMutate: () => useDeleteAiGatewayLimitAlert(),
      input: (alert, { ctx }) => ({ instanceId: ctx.instanceId, limitAlertId: alert.id })
    })
  ])
  .build();

let ReadOnlyLimitAlertsList = createLimitAlertsList().build();

export let LimitAlertsTable = ({
  canWrite,
  emptyState
}: {
  canWrite: boolean;
  emptyState: () => React.ReactNode;
}) => {
  let List = canWrite ? LimitAlertsList : ReadOnlyLimitAlertsList;
  return <List canWrite={canWrite} emptyState={{ initial: emptyState }} />;
};
