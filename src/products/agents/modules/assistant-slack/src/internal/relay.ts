import { db, type Prisma } from '@metorial/db';
import {
  createClientReplica,
  listenToAssistantRunDeltas,
  productAssistantRequestService,
  type DashboardSlackContext,
  type State
} from '@metorial/module-product-assistant';
import { getSlackThreadKey, slackGlobalRepository } from '@metorial/multi-region';
import {
  actingAsBlock,
  getInstallationClient,
  postToUser,
  slackLinkInclude,
  type SlackClient
} from '@metorial/module-slack';
import { implicitNoticeBlocks, replyFooterBlocks } from '../lib/blocks';
import { renderState, type RenderedState } from '../lib/render';
import { relaySlackRequestQueue } from '../queues/relayRequest';
import { assistantSlackLinkSettingsService } from '../services/linkSettings';
import { resolveLinkAccess } from './access';
import { postPendingCards, getConversationPlace } from './cards';
import { addWorkingReaction, removeWorkingReaction } from './reactions';
import { PlaceholderReply, StreamReply, type SlackReply } from './replies';
import { refreshThreadSessionStatus } from './session';

type RunStatus = 'completed' | 'waiting_for_user' | 'cancelled' | 'failed';

let RUN_WAIT_TIMEOUT_MS = 2 * 60 * 1000;
let RUN_POLL_MS = 500;
let RUN_STATUS_CHECK_MS = 30_000;
let RUN_MAX_MS = 60 * 60 * 1000;
let STREAM_FLUSH_MS = 800;
let PLACEHOLDER_FLUSH_MS = 1500;

let handoffUnavailableOutput = {
  error: 'This action needs the Metorial dashboard and is not available in Slack.'
};

let slackMessageInclude = {
  slackConversation: {
    include: {
      conversation: true,
      link: { include: slackLinkInclude }
    }
  }
} satisfies Prisma.ProductAssistantSlackMessageInclude;

type SlackMessageWithRelations = Prisma.ProductAssistantSlackMessageGetPayload<{
  include: typeof slackMessageInclude;
}>;

let terminalRunStatuses = new Set<string>([
  'completed',
  'waiting_for_user',
  'cancelled',
  'failed'
]);

let sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export let getRequestSlackContext = (input: unknown): DashboardSlackContext | null => {
  if (!input || typeof input != 'object') return null;

  let slack = (input as { slack?: DashboardSlackContext }).slack;
  return slack && typeof slack.slackMessageId == 'string' ? slack : null;
};

let waitForRun = async (d: { requestId: string; previousRunId?: string | null }) => {
  let deadline = Date.now() + RUN_WAIT_TIMEOUT_MS;

  while (Date.now() < deadline) {
    let request = await productAssistantRequestService.getAssistantRequestById({
      requestId: d.requestId
    });
    let run = request.runs[0];

    if (run && run.id != d.previousRunId) return { request, runId: run.id };
    if (request.status == 'cancelled' || request.status == 'failed') {
      return { request, runId: null };
    }

    await sleep(RUN_POLL_MS);
  }

  return {
    request: await productAssistantRequestService.getAssistantRequestById({
      requestId: d.requestId
    }),
    runId: null
  };
};

let followRun = (d: { runId: string; onState: (state: State) => void }) =>
  new Promise<RunStatus>((resolve, reject) => {
    let settled = false;
    let close: (() => Promise<void>) | null = null;
    let restarting = false;

    let settle = (status: RunStatus) => {
      if (settled) return;
      settled = true;
      clearInterval(statusCheck);
      clearTimeout(maxTimer);
      void close?.();
      resolve(status);
    };

    let fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      clearInterval(statusCheck);
      clearTimeout(maxTimer);
      void close?.();
      reject(error);
    };

    let replica = createClientReplica({
      onSnapshotRequired: () => void restart()
    });
    replica.subscribe(state => d.onState(state as unknown as State));

    let start = async () => {
      close = await listenToAssistantRunDeltas({
        runId: d.runId,
        onMessage: message => replica.receive(message),
        onError: error => fail(error),
        onDone: message => settle(message.status)
      });
    };

    let restart = async () => {
      if (restarting || settled) return;
      restarting = true;
      try {
        await close?.();
        await start();
      } catch (error) {
        fail(error);
      } finally {
        restarting = false;
      }
    };

    let statusCheck = setInterval(() => {
      void db.productAssistantModelRun
        .findUnique({ where: { id: d.runId }, select: { status: true } })
        .then(run => {
          if (run && terminalRunStatuses.has(run.status)) settle(run.status as RunStatus);
        })
        .catch(() => {});
    }, RUN_STATUS_CHECK_MS);

    let maxTimer = setTimeout(() => settle('failed'), RUN_MAX_MS);

    start().catch(fail);
  });

let loadRunMessage = async (runId: string) =>
  await db.productAssistantMessage.findFirst({
    where: { type: 'assistant', run: { id: runId } }
  });

let createThrottle = (d: { intervalMs: number; flush: () => Promise<void> }) => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<void> = Promise.resolve();
  let dirty = false;

  let run = () => {
    timer = null;
    if (!dirty) return;
    dirty = false;
    running = running.then(d.flush).catch(error => {
      console.warn('[assistant-slack] failed to update Slack reply', error);
    });
  };

  return {
    mark() {
      dirty = true;
      if (!timer) timer = setTimeout(run, d.intervalMs);
    },
    async drain() {
      if (timer) clearTimeout(timer);
      timer = null;
      dirty = false;
      await running;
    }
  };
};

let finishSlackMessage = async (d: {
  client: SlackClient;
  slackMessage: SlackMessageWithRelations;
  status: 'completed' | 'failed' | 'cancelled' | 'waiting';
  reply: SlackReply | null;
}) => {
  await db.productAssistantSlackMessage.update({
    where: { oid: d.slackMessage.oid },
    data: {
      status: d.status,
      ...(d.reply ? { replyCharacters: d.reply.textOffset } : {})
    }
  });

  let fresh = await db.productAssistantSlackMessage.findUniqueOrThrow({
    where: { oid: d.slackMessage.oid }
  });
  await removeWorkingReaction({ client: d.client, slackMessage: fresh });

  let conversation = d.slackMessage.slackConversation;
  await refreshThreadSessionStatus({
    client: d.client,
    slackTeamId: conversation.slackTeamId,
    slackChannelId: conversation.slackChannelId,
    slackThreadTs: conversation.slackThreadTs
  });

  if (conversation.slackThreadTs) {
    let eligible =
      conversation.kind == 'channel_thread' &&
      (await slackGlobalRepository.isThreadEligibleForFollowUps({
        key: getSlackThreadKey({
          slackTeamId: conversation.slackTeamId,
          slackChannelId: conversation.slackChannelId,
          slackThreadTs: conversation.slackThreadTs
        })
      }));

    await slackGlobalRepository.touchThread({
      slackTeamId: conversation.slackTeamId,
      slackChannelId: conversation.slackChannelId,
      slackThreadTs: conversation.slackThreadTs,
      followUps: eligible
    });
  }
};

export let relaySlackRequest = async (d: {
  requestId: string;
  previousRunId?: string | null;
}) => {
  let request = await productAssistantRequestService.getAssistantRequestById({
    requestId: d.requestId
  });
  let slackContext = getRequestSlackContext(request.input);
  if (!slackContext) return;

  let slackMessage = await db.productAssistantSlackMessage.findUnique({
    where: { id: slackContext.slackMessageId },
    include: slackMessageInclude
  });
  if (!slackMessage) return;

  let conversation = slackMessage.slackConversation;
  let link = conversation.link;
  if (link.installation.status != 'active') return;

  let client = await getInstallationClient(link.installation);

  slackMessage = await db.productAssistantSlackMessage.update({
    where: { oid: slackMessage.oid },
    data: { requestOid: request.oid, status: 'running' },
    include: slackMessageInclude
  });
  await addWorkingReaction({ client, slackMessage });

  if (conversation.slackThreadTs) {
    await slackGlobalRepository.touchThread({
      slackTeamId: conversation.slackTeamId,
      slackChannelId: conversation.slackChannelId,
      slackThreadTs: conversation.slackThreadTs,
      followUps: false
    });
  }

  await refreshThreadSessionStatus({
    client,
    slackTeamId: conversation.slackTeamId,
    slackChannelId: conversation.slackChannelId,
    slackThreadTs: conversation.slackThreadTs,
    initiatorUserId: conversation.slackUserId
  });

  let { runId } = await waitForRun(d);
  if (!runId) {
    await postToUser({
      client,
      place: getConversationPlace(conversation),
      text: 'I could not start working on that. Please try again.'
    });
    await finishSlackMessage({ client, slackMessage, status: 'failed', reply: null });
    return;
  }

  let previousMessage = d.previousRunId ? await loadRunMessage(d.previousRunId) : null;
  let knownTasks = previousMessage
    ? renderState(previousMessage.state as unknown as State).tasks
    : [];

  let onStart = async (ts: string) => {
    await db.productAssistantSlackMessage.update({
      where: { oid: slackMessage!.oid },
      data: { replyTs: ts, replyStartedAt: new Date() }
    });
  };

  let reply: SlackReply;
  if (slackMessage.replyMode == 'stream' && conversation.slackThreadTs) {
    reply = new StreamReply({
      client,
      channel: conversation.slackChannelId,
      threadTs: conversation.slackThreadTs,
      recipientUserId: conversation.slackUserId,
      recipientTeamId: conversation.slackTeamId,
      textOffset: slackMessage.replyCharacters,
      knownTasks,
      onStart
    });
  } else {
    let placeholder = new PlaceholderReply({
      client,
      channel: conversation.slackChannelId,
      slackMessageId: slackMessage.id,
      textOffset: slackMessage.replyCharacters,
      onStart
    });
    await placeholder.start();
    reply = placeholder;
  }

  let latest: RenderedState | null = null;
  let throttle = createThrottle({
    intervalMs: slackMessage.replyMode == 'stream' ? STREAM_FLUSH_MS : PLACEHOLDER_FLUSH_MS,
    flush: async () => {
      if (latest) await reply.push(latest);
    }
  });

  let status: RunStatus;
  try {
    status = await followRun({
      runId,
      onState: state => {
        latest = renderState(state);
        throttle.mark();
      }
    });
  } catch (error) {
    console.warn('[assistant-slack] lost the run stream', error);
    let run = await db.productAssistantModelRun.findUnique({ where: { id: runId } });
    status = run && terminalRunStatuses.has(run.status) ? (run.status as RunStatus) : 'failed';
  }

  await throttle.drain();

  let runMessage = await loadRunMessage(runId);
  let rendered = runMessage
    ? renderState(runMessage.state as unknown as State)
    : (latest ?? renderState(null));
  await reply.push(rendered);

  let actingAs = !conversation.actingLabelSent ? (slackContext.actingAs ?? null) : null;
  let footer = replyFooterBlocks({
    assistantMessageId: runMessage?.id ?? null,
    slackConversationId: conversation.id,
    implicit: slackMessage.implicit,
    actingAs
  });

  if (status == 'waiting_for_user' && runMessage) {
    if (
      rendered.handoffToolCallIds.length &&
      !rendered.approvals.length &&
      !rendered.questions.length
    ) {
      let resolved = await resolveLinkAccess({ link });
      if (resolved.type == 'ok') {
        await reply.close();
        await db.productAssistantSlackMessage.update({
          where: { oid: slackMessage.oid },
          data: { replyCharacters: reply.textOffset }
        });

        let item = await productAssistantRequestService.respondToAssistantHandoffs({
          project: resolved.value.project,
          instance: resolved.value.instance,
          actor: resolved.value.actor,
          conversation: conversation.conversation,
          input: {
            messageId: runMessage.id,
            responses: rendered.handoffToolCallIds.map(toolCallId => ({
              toolCallId,
              output: handoffUnavailableOutput
            }))
          }
        });

        if (item.message.status == 'pending') {
          await relaySlackRequestQueue.add({ requestId: d.requestId, previousRunId: runId });
          return;
        }
      }
    }

    await reply.finish({ blocks: actingAs ? [actingAsBlock(actingAs)] : [] });
    await postPendingCards({
      client,
      slackConversation: conversation,
      rendered,
      assistantMessageId: runMessage.id,
      actingAs: slackContext.actingAs ?? null
    });
    await finishSlackMessage({ client, slackMessage, status: 'waiting', reply });
  } else if (status == 'completed') {
    await reply.finish({ blocks: footer, fallbackText: rendered.text ? null : 'Done.' });
    await finishSlackMessage({ client, slackMessage, status: 'completed', reply });
  } else if (status == 'cancelled') {
    await reply.finish({ blocks: [], note: 'Stopped.' });
    await finishSlackMessage({ client, slackMessage, status: 'cancelled', reply });
  } else {
    await reply.finish({
      blocks: [],
      note: 'Something went wrong while working on this. Please try again.'
    });
    await finishSlackMessage({ client, slackMessage, status: 'failed', reply });
  }

  if (actingAs) {
    await db.productAssistantSlackConversation.update({
      where: { oid: conversation.oid },
      data: { actingLabelSent: true }
    });
  }

  if (slackMessage.implicit && status == 'completed') {
    let settings = await assistantSlackLinkSettingsService.get({ link });
    if (settings.implicitNoticeShown) return;

    await assistantSlackLinkSettingsService.markImplicitNoticeShown({ link });
    await postToUser({
      client,
      place: { ...getConversationPlace(conversation), ephemeral: true },
      text: 'I answered because your message looked like it was meant for me.',
      blocks: implicitNoticeBlocks({ slackConversationId: conversation.id })
    });
  }
};
