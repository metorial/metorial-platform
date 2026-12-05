import type { DashboardInstanceAiGatewayConfigGetOutput } from '@metorial/dashboard-sdk';
import { Callout, Spacer } from '@metorial/ui';

export let GatewayStatusBanner = ({
  config
}: {
  config: DashboardInstanceAiGatewayConfigGetOutput | null | undefined;
}) => {
  if (config?.disabled) {
    return (
      <>
        <Callout color="red">
          The AI gateway is disabled for this instance, so every request is rejected.
          {config.disabled.reason ? ` ${config.disabled.reason}` : ''}
        </Callout>
        <Spacer height={16} />
      </>
    );
  }

  if (config?.billingRestriction) {
    return (
      <>
        <Callout color="orange">
          Requests billed through Metorial are paused for this instance. Requests through your
          own provider connections keep working.
          {config.billingRestriction.reason ? ` ${config.billingRestriction.reason}` : ''}
        </Callout>
        <Spacer height={16} />
      </>
    );
  }

  return null;
};
