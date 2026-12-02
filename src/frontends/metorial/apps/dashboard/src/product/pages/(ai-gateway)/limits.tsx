import { renderWithLoader } from '@metorial/data-hooks';
import { PageHeader } from '@metorial/layout';
import { useAiGatewayConfig } from '@metorial/state';
import { Button, Callout, Spacer, Text, theme } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import React from 'react';
import styled from 'styled-components';
import { useGatewayAccess } from '../../scenes/aiGateway/common/access';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';
import { BudgetCard, BudgetSetup } from '../../scenes/aiGateway/limits/budget';
import {
  useInstanceLimits,
  useInstanceRecipients,
  useKeyLimits,
  useLimitAlerts,
  useRecentTriggers
} from '../../scenes/aiGateway/limits/data';
import { KeyLimitsSection, showKeyLimitDialog } from '../../scenes/aiGateway/limits/keyLimits';
import { alertsByLimit, findBudget } from '../../scenes/aiGateway/limits/lib';
import {
  NotificationsSection,
  recipientName
} from '../../scenes/aiGateway/limits/notifications';
import {
  RateLimitsSection,
  showRateLimitDialog
} from '../../scenes/aiGateway/limits/rateLimits';

let Columns = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
  align-items: start;

  @media (max-width: 1000px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

let Strip = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px 16px;
  border: 1px dashed ${theme.colors.gray400};
  border-radius: 10px;
`;

let StripActions = styled.div`
  display: flex;
  gap: 8px;
`;

let LimitsContent = ({ instanceId, canWrite }: { instanceId: string; canWrite: boolean }) => {
  let config = useAiGatewayConfig(instanceId);
  let instanceLimits = useInstanceLimits(instanceId);
  let keyLimits = useKeyLimits(instanceId);
  let alerts = useLimitAlerts(instanceId);
  let recipients = useInstanceRecipients(instanceId);
  let triggers = useRecentTriggers(instanceId);

  return renderWithLoader({ config, instanceLimits, keyLimits, alerts, recipients, triggers })(
    ({ config, instanceLimits, keyLimits, alerts, recipients, triggers }) => {
      let planLimits = config.data.planLimits;
      let budget = findBudget(instanceLimits.data.items);
      let rateLimits = instanceLimits.data.items.filter(limit => limit.id != budget?.id);
      let alertMap = alertsByLimit(alerts.data.items);
      let budgetAlerts = budget ? (alertMap.get(budget.id) ?? []) : [];
      let budgetAlert = budgetAlerts.find(alert => alert.enabled) ?? budgetAlerts[0] ?? null;

      let instanceNames = recipients.data.items.map(recipientName);
      let budgetNames = [
        ...new Set([
          ...instanceNames,
          ...(budgetAlert?.recipients ?? []).map(member => member.name || member.email)
        ])
      ];

      let hasFinerLimits = rateLimits.length > 0 || keyLimits.data.items.length > 0;
      let showNotifications = !!budget || alerts.data.items.length > 0;

      return (
        <>
          {budget ? (
            <BudgetCard
              instanceId={instanceId}
              budget={budget}
              alert={budgetAlert}
              recipients={budgetNames}
              planLimits={planLimits}
              canWrite={canWrite}
            />
          ) : canWrite ? (
            <BudgetSetup instanceId={instanceId} recipients={instanceNames} />
          ) : (
            <Callout color="gray">
              No monthly budget is set. Ask an admin of this instance to set one.
            </Callout>
          )}

          <Spacer size={20} />

          {budget || hasFinerLimits ? (
            <Columns>
              <RateLimitsSection
                instanceId={instanceId}
                limits={rateLimits}
                planLimits={planLimits}
                canWrite={canWrite}
              />
              <KeyLimitsSection
                instanceId={instanceId}
                limits={keyLimits.data.items}
                alerts={alertMap}
                canWrite={canWrite}
              />
            </Columns>
          ) : (
            canWrite && (
              <Strip>
                <div>
                  <Text size="2" weight="medium">
                    Need finer control?
                  </Text>
                  <Text size="2" color="gray600">
                    Cap requests per minute, or give a single token or consumer its own limit.
                  </Text>
                </div>
                <StripActions>
                  <Button
                    size="2"
                    variant="outline"
                    onClick={() => showRateLimitDialog({ instanceId, planLimits })}
                  >
                    Add Rate Limit
                  </Button>
                  <Button
                    size="2"
                    variant="outline"
                    onClick={() => showKeyLimitDialog({ instanceId })}
                  >
                    Limit a Token
                  </Button>
                </StripActions>
              </Strip>
            )
          )}

          {showNotifications && (
            <>
              <Spacer size={20} />

              <Box title="Notifications" noPadding>
                <NotificationsSection
                  instanceId={instanceId}
                  recipients={recipients.data.items}
                  alerts={alerts.data.items}
                  triggers={triggers.data.items}
                  budgetId={budget?.id ?? null}
                  testAlert={budgetAlert ?? alerts.data.items[0] ?? null}
                  canWrite={canWrite}
                />
              </Box>
            </>
          )}
        </>
      );
    }
  );
};

export let AiGatewayLimitsPage = () => {
  let access = useGatewayAccess();

  return (
    <GatewayContentLayout>
      <PageHeader
        title="Limits"
        description="Keep AI spend and traffic in check. You get an email before anything is blocked."
      />

      {access.instanceId && (
        <LimitsContent instanceId={access.instanceId} canWrite={access.canWrite} />
      )}
    </GatewayContentLayout>
  );
};
