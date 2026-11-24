import type { DashboardInstanceAiGatewayConfigGetOutput } from '@metorial/dashboard-sdk';
import { Paths } from '@metorial/frontend-config';
import { aiGatewaySpendAlertsLoader, useAiGatewayConfig } from '@metorial/state';
import { Button, Callout, confirm, Flex, Spacer, Text, theme } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { formatLimit, formatPercent } from '../common/format';
import {
  isLimitDraftsValid,
  type LimitDraft,
  LimitsEditor,
  limitsToDrafts,
  toLimitsBody
} from '../common/limitsEditor';
import { showSpendAlertDialog } from '../alerts/form';
import { countAlertsByLimit, getSpendLimits } from '../alerts/lib';
import { getSpendForecast } from './lib';

type GatewayConfig = DashboardInstanceAiGatewayConfigGetOutput;

let AlertRows = styled.div`
  display: flex;
  flex-direction: column;
  margin-top: 16px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;

  & > * + * {
    border-top: 1px solid ${theme.colors.gray300};
  }
`;

let AlertRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
`;

let Footer = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 16px;
`;

let isDirty = (drafts: LimitDraft[], saved: LimitDraft[]) =>
  JSON.stringify(drafts) != JSON.stringify(saved);

export let SpendForecastCallouts = ({ config }: { config: GatewayConfig }) => {
  let forecasts = config.limits
    .map(limit => ({ limit, forecast: getSpendForecast(limit) }))
    .filter(entry => entry.forecast);

  if (!forecasts.length) return null;

  return (
    <>
      {forecasts.map(({ limit, forecast }) => (
        <React.Fragment key={limit.id}>
          <Callout color={forecast!.reached ? 'red' : 'orange'}>
            {forecast!.reached
              ? `The ${formatLimit(limit)} spend limit is reached. Requests are rejected with 429 until it resets.`
              : `Spend is at ${formatPercent(forecast!.ratio, { precision: 0 })} of the ${formatLimit(limit)} limit.`}
            {forecast!.reachedAt &&
              ` At the current rate it is reached around ${forecast!.reachedAt.toLocaleDateString(
                undefined,
                { month: 'short', day: 'numeric' }
              )}.`}
          </Callout>
          <Spacer size={12} />
        </React.Fragment>
      ))}
      <Spacer size={8} />
    </>
  );
};

let InstanceSpendAlerts = ({
  instanceId,
  config,
  canWrite
}: {
  instanceId: string;
  config: GatewayConfig;
  canWrite: boolean;
}) => {
  let ctx = useInstanceContext();
  let alerts = aiGatewaySpendAlertsLoader.use({ instanceId, limit: 100 });
  let counts = countAlertsByLimit(alerts.data?.items ?? []);
  let spendLimits = getSpendLimits(config.limits);
  let alertsHref = Paths.instance.aiGateway.alerts(
    ctx.organization,
    ctx.project,
    ctx.instance
  );

  if (!spendLimits.length) return null;

  return (
    <AlertRows>
      {spendLimits.map(limit => {
        let count = counts.get(limit.id) ?? 0;

        return (
          <AlertRow key={limit.id}>
            <Text size="2">
              {formatLimit(limit)}
              <Text as="span" size="2" color="gray600">
                {' · '}
                {alerts.isLoading ? '…' : count == 1 ? '1 alert' : `${count} alerts`}
              </Text>
            </Text>

            <Flex gap={8}>
              {count > 0 && (
                <Link to={alertsHref}>
                  <Button as="span" size="1" variant="outline">
                    View Alerts
                  </Button>
                </Link>
              )}
              {canWrite && (
                <Button
                  size="1"
                  variant="outline"
                  onClick={() =>
                    showSpendAlertDialog({
                      instanceId,
                      prefill: { scope: 'instance', limitId: limit.id }
                    })
                  }
                >
                  Add Alert
                </Button>
              )}
            </Flex>
          </AlertRow>
        );
      })}
    </AlertRows>
  );
};

let InstanceLimitsEditor = ({
  instanceId,
  config,
  canWrite
}: {
  instanceId: string;
  config: GatewayConfig;
  canWrite: boolean;
}) => {
  let update = useAiGatewayConfig(instanceId).useUpdateMutator();
  let alerts = aiGatewaySpendAlertsLoader.use({ instanceId, limit: 100 });
  let saved = limitsToDrafts(config.limits);
  let [drafts, setDrafts] = useState<LimitDraft[]>(saved);

  let dirty = isDirty(drafts, saved);
  let valid = isLimitDraftsValid(drafts);

  let save = async () => {
    let [res] = await update.mutate({ limits: toLimitsBody(drafts) });
    if (res) aiGatewaySpendAlertsLoader.refetchAll();
  };

  let onSave = () => {
    let counts = countAlertsByLimit(alerts.data?.items ?? []);
    let affected = getSpendLimits(config.limits).filter(limit => {
      let draft = drafts.find(draft => draft.id == limit.id);
      return (counts.get(limit.id) ?? 0) > 0 && (!draft || draft.metric != 'spend_usd');
    });

    if (!affected.length) return save();

    confirm({
      title: 'Delete Spend Alerts',
      description: `Removing ${affected.map(limit => formatLimit(limit)).join(', ')} also deletes the spend alerts set on it.`,
      confirmText: 'Save Limits',
      onConfirm: save
    });
  };

  return (
    <>
      <LimitsEditor
        value={drafts}
        onChange={setDrafts}
        usage={config.limits}
        disabled={!canWrite}
        emptyMessage="No instance limits. Requests are only capped by your plan."
      />

      <Footer>
        <Text size="1" color="gray600">
          Enforced limits reject requests with 429 before they reach a provider. Monitor limits
          only count usage and trigger alerts.
        </Text>

        {canWrite && (
          <Flex gap={8}>
            {dirty && (
              <Button
                size="2"
                variant="outline"
                disabled={update.isLoading}
                onClick={() => setDrafts(saved)}
              >
                Discard
              </Button>
            )}
            <Button
              size="2"
              disabled={!dirty || !valid}
              loading={update.isLoading}
              success={update.isSuccess}
              onClick={onSave}
            >
              Save Limits
            </Button>
          </Flex>
        )}
      </Footer>
      <update.RenderError />
    </>
  );
};

export let InstanceLimitsBox = ({
  instanceId,
  config,
  canWrite
}: {
  instanceId: string;
  config: GatewayConfig;
  canWrite: boolean;
}) => (
  <Box
    title="Instance Limits"
    description="Up to 12 limits. Spend counts every request, whoever bills it."
  >
    <InstanceLimitsEditor
      key={String(config.updatedAt)}
      instanceId={instanceId}
      config={config}
      canWrite={canWrite}
    />
    <InstanceSpendAlerts instanceId={instanceId} config={config} canWrite={canWrite} />
  </Box>
);
