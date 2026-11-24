import { Service } from '@lowerdeck/service';
import { getSlackConfig, isSlackConfigured } from '../lib/config';
import { slackRedis } from '../lib/redis';
import { verifySlackSignature } from '../lib/signature';
import type {
  SlackCommandPayload,
  SlackEventEnvelope,
  SlackInteractionPayload
} from '../lib/types';
import { processSlackCommandQueue } from '../queues/processCommand';
import { processSlackEventQueue } from '../queues/processEvent';
import { processSlackInteractionQueue } from '../queues/processInteraction';
import { slackInstallationService } from './installation';
import { slackInteractionService } from './interactions';
import { slackLinkService } from './link';

let EVENT_DEDUPE_SECONDS = 60 * 60;

export type SlackIngressResponse =
  | { type: 'json'; status: number; body: unknown }
  | { type: 'empty'; status: number }
  | { type: 'redirect'; location: string };

let empty = (status = 200): SlackIngressResponse => ({ type: 'empty', status });

class SlackIngressServiceImpl {
  isConfigured() {
    return isSlackConfigured();
  }

  verify(d: { body: string; timestamp: string | null; signature: string | null }) {
    if (!isSlackConfigured()) return false;

    return verifySlackSignature({
      signingSecret: getSlackConfig().signingSecret,
      timestamp: d.timestamp,
      signature: d.signature,
      body: d.body
    });
  }

  async handleEvents(d: { body: string }): Promise<SlackIngressResponse> {
    let envelope: SlackEventEnvelope;
    try {
      envelope = JSON.parse(d.body);
    } catch {
      return empty(400);
    }

    if (envelope.type == 'url_verification') {
      return { type: 'json', status: 200, body: { challenge: envelope.challenge } };
    }
    if (envelope.type != 'event_callback' || !envelope.event) return empty();

    let appId = getSlackConfig().appId;
    if (appId && envelope.api_app_id && envelope.api_app_id != appId) return empty();

    if (!(await slackRedis.claim(`event:${envelope.event_id}`, EVENT_DEDUPE_SECONDS))) {
      return empty();
    }

    await processSlackEventQueue.add({ envelope });
    return empty();
  }

  async handleInteractivity(d: { body: string }): Promise<SlackIngressResponse> {
    let raw = new URLSearchParams(d.body).get('payload');
    if (!raw) return empty(400);

    let payload: SlackInteractionPayload;
    try {
      payload = JSON.parse(raw);
    } catch {
      return empty(400);
    }

    let immediate = await slackInteractionService
      .handleImmediately({ payload })
      .catch(error => {
        console.warn('[slack] failed to handle interaction immediately', error);
        return { enqueue: true };
      });

    if (immediate.enqueue) await processSlackInteractionQueue.add({ payload });

    return empty();
  }

  async handleCommand(d: { body: string }): Promise<SlackIngressResponse> {
    let params = new URLSearchParams(d.body);
    let payload = Object.fromEntries(params.entries()) as unknown as SlackCommandPayload;
    if (!payload.team_id || !payload.user_id || !payload.response_url) return empty(400);

    await processSlackCommandQueue.add({ payload });
    return empty();
  }

  async handleInstallCallback(d: { query: URLSearchParams }): Promise<SlackIngressResponse> {
    return {
      type: 'redirect',
      location: await slackInstallationService.getCallbackRedirect({
        code: d.query.get('code') ?? undefined,
        state: d.query.get('state') ?? undefined,
        error: d.query.get('error') ?? undefined
      })
    };
  }

  async handleOidcCallback(d: { query: URLSearchParams }): Promise<SlackIngressResponse> {
    return {
      type: 'redirect',
      location: await slackLinkService.getCallbackRedirect({
        code: d.query.get('code') ?? undefined,
        state: d.query.get('state') ?? undefined,
        error: d.query.get('error') ?? undefined
      })
    };
  }
}

export let slackIngressService = Service.create(
  'slackIngressService',
  () => new SlackIngressServiceImpl()
).build();
