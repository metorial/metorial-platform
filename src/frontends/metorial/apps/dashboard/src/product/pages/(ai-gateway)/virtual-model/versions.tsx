import { renderWithLoader } from '@metorial/data-hooks';
import { useCurrentVirtualModel } from '../../../scenes/aiGateway/virtualModels/shared';
import { VirtualModelVersions } from '../../../scenes/aiGateway/virtualModels/versions';

export let AiGatewayVirtualModelVersionsPage = () => {
  let { virtualModel } = useCurrentVirtualModel();

  return renderWithLoader({ virtualModel })(({ virtualModel }) => (
    <VirtualModelVersions virtualModel={virtualModel.data} />
  ));
};
