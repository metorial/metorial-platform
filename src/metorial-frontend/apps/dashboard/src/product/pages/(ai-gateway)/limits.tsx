import { renderWithLoader } from '@metorial/data-hooks';
import { PageHeader } from '@metorial/layout';
import { useAiGatewayConfig } from '@metorial/state';
import { Spacer } from '@metorial/ui';
import React from 'react';
import styled from 'styled-components';
import { useGatewayAccess } from '../../scenes/aiGateway/common/access';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';
import { ConsumerLimitsBox } from '../../scenes/aiGateway/limits/consumerLimits';
import {
  InstanceLimitsBox,
  SpendForecastCallouts
} from '../../scenes/aiGateway/limits/instanceLimits';
import { PlanLimitsBox, TokenLimitsBox } from '../../scenes/aiGateway/limits/summaries';

let Columns = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
  align-items: start;

  @media (max-width: 1000px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export let AiGatewayLimitsPage = () => {
  let access = useGatewayAccess();
  let instanceId = access.instanceId;
  let config = useAiGatewayConfig(instanceId);

  return (
    <GatewayContentLayout>
      <PageHeader
        title="Limits"
        description="Caps for the whole instance. Requests over a limit are rejected with 429 before reaching a provider. Tokens can have their own, stricter limits."
      />

      {renderWithLoader({ config })(
        ({ config }) =>
          instanceId && (
            <>
              <SpendForecastCallouts config={config.data} />

              <InstanceLimitsBox
                instanceId={instanceId}
                config={config.data}
                canWrite={access.canWrite}
              />

              <Spacer size={20} />

              <Columns>
                <PlanLimitsBox config={config.data} />
                <TokenLimitsBox instanceId={instanceId} />
              </Columns>

              <Spacer size={20} />

              <ConsumerLimitsBox instanceId={instanceId} canWrite={access.canWrite} />
            </>
          )
      )}
    </GatewayContentLayout>
  );
};
