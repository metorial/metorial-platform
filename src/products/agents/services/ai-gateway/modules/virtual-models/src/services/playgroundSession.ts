import { Service } from '@lowerdeck/service';
import { gatewayTokenService } from '@mtsrc/ai-gateway-module-access';
import type {
  ForcedSignals,
  PlaygroundSession,
  RequestMetadata,
  VirtualModelDefinition
} from '@mtsrc/ai-gateway-spec';
import { resolveForcedSignals } from '../lib/forcedSignals';
import { virtualModelService, type VirtualModelScope } from './virtualModel';

class PlaygroundSessionServiceImpl {
  // Short-lived tokens the dashboard sends inference requests with. They are scoped to the instance
  // like any token, but never listed, and their requests are logged with the `playground` source.
  async createSession(d: {
    scope: VirtualModelScope;
    actorRef?: string;
    input: {
      virtualModel?: {
        id: string;
        versionId?: string;
        draftDefinition?: unknown;
        forcedSignals?: ForcedSignals;
      };
      metadata?: RequestMetadata;
    };
  }) {
    let session: PlaygroundSession = {
      ...(d.input.virtualModel
        ? { virtualModel: await this.resolveVirtualModel({ ...d, ...d.input.virtualModel }) }
        : {}),
      ...(d.input.metadata ? { metadata: d.input.metadata } : {})
    };

    let { gatewayToken, secret } = await gatewayTokenService.createPlaygroundToken({
      organization: d.scope.organization,
      instance: d.scope.instance,
      actorRef: d.actorRef,
      session
    });

    return { gatewayToken, secret, session };
  }

  private async resolveVirtualModel(d: {
    scope: VirtualModelScope;
    id: string;
    versionId?: string;
    draftDefinition?: unknown;
    forcedSignals?: ForcedSignals;
  }): Promise<NonNullable<PlaygroundSession['virtualModel']>> {
    let virtualModel = await virtualModelService.getVirtualModelById({
      scope: d.scope,
      virtualModelId: d.id
    });

    let definition: VirtualModelDefinition | undefined;
    let draftDefinition: VirtualModelDefinition | undefined;

    if (d.draftDefinition !== undefined) {
      draftDefinition = (
        await virtualModelService.validateDefinition({
          scope: d.scope,
          definition: d.draftDefinition,
          slug: virtualModel.slug
        })
      ).definition;
      definition = draftDefinition;
    } else if (d.versionId) {
      definition = (
        await virtualModelService.getVersion({ virtualModel, versionId: d.versionId })
      ).definition;
    } else {
      definition = virtualModel.currentVersion?.definition;
    }

    if (definition) resolveForcedSignals({ definition, forced: d.forcedSignals });

    return {
      id: virtualModel.id,
      ...(d.versionId && !draftDefinition ? { versionId: d.versionId } : {}),
      ...(draftDefinition ? { draftDefinition } : {}),
      ...(d.forcedSignals && Object.keys(d.forcedSignals).length
        ? { forcedSignals: d.forcedSignals }
        : {})
    };
  }
}

export let playgroundSessionService = Service.create(
  'playgroundSessionService',
  () => new PlaygroundSessionServiceImpl()
).build();
