import { DashboardInstanceAiGatewaySpendAlertsUpdateBody } from '@metorial/dashboard-sdk';
import { withAuth } from '../../user';
import { aiGatewaySpendAlertsLoader } from './operations';

type SpendAlertRef = { instanceId: string; spendAlertId: string };

export let useUpdateAiGatewaySpendAlertById = aiGatewaySpendAlertsLoader.createExternalMutator(
  (i: DashboardInstanceAiGatewaySpendAlertsUpdateBody & SpendAlertRef) => {
    let { instanceId, spendAlertId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.spendAlerts.update(instanceId, spendAlertId, body));
  }
);

export let useDeleteAiGatewaySpendAlertById = aiGatewaySpendAlertsLoader.createExternalMutator(
  (i: SpendAlertRef) =>
    withAuth(sdk => sdk.aiGateway.spendAlerts.delete(i.instanceId, i.spendAlertId))
);

export let useTestAiGatewaySpendAlertById = aiGatewaySpendAlertsLoader.createExternalMutator(
  (i: SpendAlertRef) =>
    withAuth(sdk => sdk.aiGateway.spendAlerts.test(i.instanceId, i.spendAlertId))
);
