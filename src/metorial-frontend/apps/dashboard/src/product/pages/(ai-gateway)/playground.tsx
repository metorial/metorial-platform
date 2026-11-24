import { renderWithLoader } from '@metorial/data-hooks';
import { PageHeader } from '@metorial/layout';
import { useCurrentInstance } from '@metorial/state';
import React from 'react';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';
import { PlaygroundScene } from '../../scenes/aiGateway/playground/playground';

export let AiGatewayPlaygroundPage = () => {
  let instance = useCurrentInstance();

  return (
    <GatewayContentLayout>
      <PageHeader
        title="Playground"
        description="Try models and virtual models against your real routing, connections and limits. Requests are billed like any other."
      />

      {renderWithLoader({ instance })(({ instance }) => (
        <PlaygroundScene key={instance.data.id} instanceId={instance.data.id} />
      ))}
    </GatewayContentLayout>
  );
};
