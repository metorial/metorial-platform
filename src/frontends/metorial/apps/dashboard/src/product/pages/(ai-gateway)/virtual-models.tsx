import { PageHeader } from '@metorial/layout';
import { Button } from '@metorial/ui';
import { RiAddLine } from '@remixicon/react';
import { useNavigate } from 'react-router-dom';
import { useGatewayAccess } from '../../scenes/aiGateway/common/access';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';
import { useGatewayLinks } from '../../scenes/aiGateway/common/links';
import { showCreateVirtualModelDialog } from '../../scenes/aiGateway/virtualModels/createDialog';
import { VirtualModelList } from '../../scenes/aiGateway/virtualModels/list';
import type { VirtualModelSetupState } from '../../scenes/aiGateway/virtualModels/shared';

export let AiGatewayVirtualModelsPage = () => {
  let access = useGatewayAccess();
  let instanceId = access.instanceId;
  let links = useGatewayLinks();
  let navigate = useNavigate();

  let openCreate =
    access.canWrite === true && instanceId
      ? () =>
          showCreateVirtualModelDialog({
            instanceId,
            onCreated: virtualModel => {
              let state: VirtualModelSetupState | undefined = virtualModel.currentVersion
                ? {
                    virtualModelSetup: {
                      modelId: virtualModel.id,
                      versionId: virtualModel.currentVersion.id
                    }
                  }
                : undefined;

              navigate(links.virtualModelHref(virtualModel.id), { state });
            }
          })
      : undefined;

  return (
    <GatewayContentLayout>
      <PageHeader
        title="Virtual Models"
        description="A virtual model is a model name your app calls, like smart-router, whose rules pick a real model for each request. Change routing without shipping code."
        actions={
          openCreate ? (
            <Button size="2" iconLeft={<RiAddLine />} onClick={() => openCreate()}>
              Create Virtual Model
            </Button>
          ) : undefined
        }
      />

      <VirtualModelList instanceId={instanceId} onCreate={openCreate} />
    </GatewayContentLayout>
  );
};
