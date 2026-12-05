import { v } from '@lowerdeck/validation';
import { event, eventSet } from '../../_lib/event';

// Collected by the AI gateway but not forwarded to event destinations yet, so they're declared
// without a presenter.
export let aiGatewayEvents = eventSet({
  'ai_gateway.limit.tripped': event({
    name: 'ai_gateway.limit.tripped',
    description:
      'An enforced AI gateway limit started rejecting requests in its current window.',
    payload: v.typedAny<Record<string, unknown>>('ai_gateway_limit_tripped')
  }),
  'ai_gateway.provider_connection.status_changed': event({
    name: 'ai_gateway.provider_connection.status_changed',
    description: 'An AI gateway provider connection became valid, invalid or disabled.',
    payload: v.typedAny<Record<string, unknown>>(
      'ai_gateway_provider_connection_status_changed'
    )
  }),
  'ai_gateway.log_drain.paused': event({
    name: 'ai_gateway.log_drain.paused',
    description: 'An AI gateway log drain was paused after repeated delivery errors.',
    payload: v.typedAny<Record<string, unknown>>('ai_gateway_log_drain_paused')
  })
});
