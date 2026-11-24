import { combineQueueProcessors } from '@metorial/queue';
import './listeners';
import { processSlackCommandQueueProcessor } from './queues/processCommand';
import { processSlackEventQueueProcessor } from './queues/processEvent';
import { processSlackInteractionQueueProcessor } from './queues/processInteraction';
import { reconcileSlackGlobalCron } from './queues/reconcile';

export { slackSettings } from './env';
export {
  createCellScopedState,
  decodeActionValue,
  encodeActionValue,
  getActionKey,
  getStateCell,
  isLocalActionValue,
  slackActionIds,
  type SlackActionValue
} from './lib/actions';
export { slackBotScopes, isSlackConfigured, slackRoutePrefix } from './lib/config';
export { decryptBotToken } from './lib/crypto';
export { getServiceErrorCode, getServiceErrorMessage } from './lib/errors';
export { respondToSlack } from './lib/respond';
export {
  containsMention,
  createSlackClient,
  getSlackErrorCode,
  ignoreSlackErrors,
  tsToDate,
  type SlackClient
} from './lib/slack';
export { slackRedis } from './lib/redis';
export * from './lib/blocks';
export * from './lib/features';
export { getSlackHost, registerSlackHost, type SlackHost } from './lib/host';
export { createSlackApi, slackApi } from './api';
export * from './lib/types';
export {
  getInstallationClient,
  getSlackOrganizationConfig,
  getTeamClient,
  type SlackOrganizationConfig
} from './internal/installations';
export {
  getLinkAuditScope,
  getLinkLabel,
  getLinkRevocationReason,
  getLocalLink,
  revokeLink,
  slackLinkInclude,
  slackSystemContext,
  type ConsumerProfileFull,
  syncLinkToGlobal,
  touchLink,
  type SlackLinkWithRelations
} from './internal/links';
export {
  getConnectUrl,
  getOpenDirectMessageUrl,
  postConnectPrompt,
  postNotice,
  postToUser,
  throttleNotice,
  type SlackReplyPlace
} from './internal/notices';
export * from './services/commands';
export * from './services/events';
export * from './services/home';
export * from './services/ingress';
export * from './services/installation';
export * from './services/interactions';
export * from './services/link';
export * from './services/message';

export let slackQueueProcessor = combineQueueProcessors([
  processSlackEventQueueProcessor,
  processSlackInteractionQueueProcessor,
  processSlackCommandQueueProcessor,
  reconcileSlackGlobalCron
]);
