import { Paths } from '@metorial/frontend-config';
import { Button, Callout, Flex, Spacer, Text } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import React from 'react';
import { Link } from 'react-router-dom';
import { useInstanceContext } from '../../../lib/dataList';
import { showLimitAlertDialog } from '../alerts/form';
import { formatLimit, formatPercent } from '../common/format';
import { getSpendForecast } from './lib';
import { LimitRecords, useOwnerLimits } from './limitRecords';

let instanceOwner = { scope: 'instance' } as const;

export let SpendForecastCallouts = ({ instanceId }: { instanceId: string }) => {
  let limits = useOwnerLimits(instanceId, instanceOwner);

  let forecasts = (limits.data?.items ?? [])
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

export let InstanceLimitsBox = ({
  instanceId,
  canWrite
}: {
  instanceId: string;
  canWrite: boolean;
}) => {
  let ctx = useInstanceContext();
  let alertsHref = Paths.instance.aiGateway.alerts(
    ctx.organization,
    ctx.project,
    ctx.instance
  );

  return (
    <Box
      title="Instance Limits"
      description="Up to 24 limits. Usage counts every request, whoever bills it."
    >
      <LimitRecords
        instanceId={instanceId}
        owner={instanceOwner}
        canWrite={canWrite}
        emptyMessage="No instance limits. Requests are only capped by your plan."
        rowActions={limit => (
          <Flex gap={8} align="center">
            <Text size="1" color="gray600">
              {limit.alertCount == 1 ? '1 alert' : `${limit.alertCount} alerts`}
            </Text>
            {limit.alertCount > 0 && (
              <Link to={alertsHref}>
                <Button as="span" size="1" variant="outline">
                  View Alerts
                </Button>
              </Link>
            )}
            <Button
              size="1"
              variant="outline"
              onClick={() =>
                showLimitAlertDialog({
                  instanceId,
                  prefill: { scope: 'instance', limitId: limit.id }
                })
              }
            >
              Add Alert
            </Button>
          </Flex>
        )}
      />

      <Spacer size={12} />

      <Text size="1" color="gray600">
        Enforced limits reject requests with 429 before they reach a provider. Monitor limits
        only count usage and trigger alerts.
      </Text>
    </Box>
  );
};
