import { organizationConfigService, slackConfig } from '@metorial/module-organization';
import { registerSlackHost } from '@metorial/module-slack';
import { buildPortalPageUrl, getPrimaryPortalUrl } from '@metorial/portal-url';
import { combineQueueProcessors } from '@metorial/queue';
import { registerAssistantSlackFeature } from './feature';
import './listeners';
import { sweepSlackReactionsCron } from './queues/maintenance';
import { relaySlackRequestQueueProcessor } from './queues/relayRequest';
import { renameSlackSessionQueueProcessor } from './queues/sessionTitle';

registerSlackHost({
  getOrganizationConfig: async organization =>
    await organizationConfigService.getOrganizationOwnedConfigValue({
      declaration: slackConfig,
      organization
    }),
  getPortalPageUrl: async ({ portal, path }) =>
    buildPortalPageUrl({ portalUrl: await getPrimaryPortalUrl({ portal }), path })
});

registerAssistantSlackFeature();

export * from './services/linkSettings';

export let assistantSlackQueueProcessor = combineQueueProcessors([
  relaySlackRequestQueueProcessor,
  renameSlackSessionQueueProcessor,
  sweepSlackReactionsCron
]);
