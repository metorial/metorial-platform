import { PageHeader } from '@metorial/layout';
import React from 'react';
import { useGatewayAccess } from '../../scenes/aiGateway/common/access';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';
import { InstanceModelAccess } from '../../scenes/aiGateway/modelAccess/instance';

export let AiGatewayModelAccessPage = () => {
  let access = useGatewayAccess();

  return (
    <GatewayContentLayout>
      <PageHeader
        title="Model Access"
        description="Choose which models, families, labs and providers requests can use."
      />

      {access.instanceId && (
        <InstanceModelAccess instanceId={access.instanceId} canWrite={access.canWrite} />
      )}
    </GatewayContentLayout>
  );
};
