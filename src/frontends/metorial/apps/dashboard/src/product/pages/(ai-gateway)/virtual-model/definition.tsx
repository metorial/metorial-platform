import { renderWithLoader } from '@metorial/data-hooks';
import { VirtualModelDefinitionEditor } from '../../../scenes/aiGateway/virtualModels/definitionEditor';
import { useCurrentVirtualModel } from '../../../scenes/aiGateway/virtualModels/shared';

export let AiGatewayVirtualModelDefinitionPage = () => {
  let { virtualModel } = useCurrentVirtualModel();

  return renderWithLoader({ virtualModel })(({ virtualModel }) => (
    <VirtualModelDefinitionEditor virtualModel={virtualModel.data} />
  ));
};
