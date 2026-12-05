import { renderWithLoader } from '@metorial/data-hooks';
import { VirtualModelReplay } from '../../../scenes/aiGateway/virtualModels/replay';
import { useCurrentVirtualModel } from '../../../scenes/aiGateway/virtualModels/shared';

export let AiGatewayVirtualModelReplayPage = () => {
  let { virtualModel } = useCurrentVirtualModel();

  return renderWithLoader({ virtualModel })(({ virtualModel }) => (
    <VirtualModelReplay virtualModel={virtualModel.data} />
  ));
};
