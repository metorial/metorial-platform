import { combineEventSets } from '../_lib/event';
import { aiGatewayEvents } from './aiGateway';
import { coreEvents } from './core';

export { type ChatEventName, chatEventNames, chatEvents } from './chat';

export let webhookEvents = combineEventSets(coreEvents, aiGatewayEvents);
export type WebhookEvents = typeof webhookEvents;
export type WebhookEventName = keyof WebhookEvents;
