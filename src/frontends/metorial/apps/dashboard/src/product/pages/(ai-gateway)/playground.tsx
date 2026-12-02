import { renderWithLoader } from '@metorial/data-hooks';
import { useCurrentInstance } from '@metorial/state';
import React from 'react';
import { PlaygroundScene } from '../../scenes/aiGateway/playground/playground';

export let AiGatewayPlaygroundPage = () => {
  let instance = useCurrentInstance();

  return renderWithLoader({ instance })(({ instance }) => (
    <PlaygroundScene key={instance.data.id} instanceId={instance.data.id} />
  ));
};
