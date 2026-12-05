import { useAiGatewayVirtualModel } from '@metorial/state';
import { Alert, Button, showModal } from '@metorial/ui';
import { useEffect } from 'react';
import { useBlocker, useParams } from 'react-router-dom';
import { useGatewayAccess } from '../common/access';
import { useGatewayLinks } from '../common/links';

export type VirtualModelSetupState = {
  virtualModelSetup: { modelId: string; versionId: string };
};

export let useCurrentVirtualModel = () => {
  let access = useGatewayAccess();
  let { virtualModelId } = useParams();
  let virtualModel = useAiGatewayVirtualModel(access.instanceId, virtualModelId);

  return {
    access,
    instanceId: access.instanceId,
    virtualModelId: virtualModel.data?.id ?? virtualModelId ?? null,
    virtualModel,
    canWrite: access.canWrite === true
  };
};

let pathOf = (href: string) =>
  new URL(href, window.location.origin).pathname.replace(/\/+$/, '');

export let skipDraftGuardState = { skipDraftGuard: true };

export let useLeaveDraftGuard = (virtualModelId: string | null, dirty: boolean) => {
  let links = useGatewayLinks();
  let basePath = virtualModelId ? pathOf(links.virtualModelHref(virtualModelId)) : null;

  let blocker = useBlocker(
    tx =>
      dirty &&
      !!basePath &&
      !(tx.nextLocation.state as typeof skipDraftGuardState | null)?.skipDraftGuard &&
      tx.currentLocation.pathname.startsWith(basePath) &&
      !tx.nextLocation.pathname.startsWith(basePath)
  );

  useEffect(() => {
    if (blocker.state != 'blocked') return;

    let proceeded = false;

    showModal(
      ({ dialogProps }) => (
        <Alert.Wrapper {...dialogProps}>
          <Alert.Title>Leave With an Unsaved Draft?</Alert.Title>
          <Alert.Description>
            Your draft stays in this browser, but it is not live. Requests keep using the saved
            version until you save it.
          </Alert.Description>

          <Alert.Actions>
            <Alert.Action type="cancel">
              <Button type="button" variant="soft">
                Stay
              </Button>
            </Alert.Action>
            <Alert.Action type="action">
              <Button
                type="button"
                variant="solid"
                onClick={() => {
                  proceeded = true;
                  blocker.proceed();
                }}
              >
                Leave
              </Button>
            </Alert.Action>
          </Alert.Actions>
        </Alert.Wrapper>
      ),
      {
        onClose: () => {
          if (!proceeded) blocker.reset();
        }
      }
    );
  }, [blocker.state]);
};
