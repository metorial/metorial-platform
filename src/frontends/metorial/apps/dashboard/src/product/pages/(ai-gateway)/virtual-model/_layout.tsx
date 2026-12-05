import { InitialLoadBoundary, renderWithLoader } from '@metorial/data-hooks';
import { useCurrentVirtualModel } from '../../../scenes/aiGateway/virtualModels/shared';
import { VirtualModelWorkspace } from '../../../scenes/aiGateway/virtualModels/workspace/workspace';

export let AiGatewayVirtualModelLayout = () => {
  let { virtualModel } = useCurrentVirtualModel();

  return (
    <InitialLoadBoundary>
      {renderWithLoader({ virtualModel })(({ virtualModel }) => (
        <VirtualModelWorkspace key={virtualModel.data.id} virtualModel={virtualModel.data} />
      ))}
    </InitialLoadBoundary>
  );
};
