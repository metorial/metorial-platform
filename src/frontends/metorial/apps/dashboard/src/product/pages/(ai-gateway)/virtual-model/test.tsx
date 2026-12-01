import { renderWithLoader } from '@metorial/data-hooks';
import { useAiGatewayVirtualModel, useCurrentInstance } from '@metorial/state';
import React from 'react';
import { useParams } from 'react-router-dom';
import { VirtualModelTestScene } from '../../../scenes/aiGateway/playground/vmTest';

export let AiGatewayVirtualModelTestPage = () => {
  let instance = useCurrentInstance();
  let { virtualModelId } = useParams();
  let virtualModel = useAiGatewayVirtualModel(instance.data?.id, virtualModelId);

  return renderWithLoader({ instance, virtualModel })(({ instance, virtualModel }) => (
    <VirtualModelTestScene
      key={virtualModel.data.id}
      instanceId={instance.data.id}
      virtualModel={virtualModel.data}
    />
  ));
};
