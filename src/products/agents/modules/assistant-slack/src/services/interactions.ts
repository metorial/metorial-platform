import { Service } from '@lowerdeck/service';
import { db, type ProductAssistantMessageFeedbackReason } from '@metorial/db';
import {
  productAssistantApprovalService,
  productAssistantConversationService,
  productAssistantFeedbackService,
  productAssistantMessageService,
  productAssistantRequestService,
  type ProductAssistantConversationItemWithMessage,
  type QuestionAnswer,
  type State
} from '@metorial/module-product-assistant';
import {
  decodeActionValue,
  getActionKey,
  getLocalLink,
  getServiceErrorMessage,
  getTeamClient,
  ignoreSlackErrors,
  resolvedBlocks,
  respondToSlack,
  slackHomeService,
  slackLinkInclude,
  slackRedis,
  type SlackActionValue,
  type SlackInteractionAction,
  type SlackInteractionPayload
} from '@metorial/module-slack';
import { getSlackThreadKey, slackGlobalRepository } from '@metorial/multi-region';
import { resolveLinkAccess } from '../internal/access';
import {
  slackConversationInclude,
  startFreshDirectConversations
} from '../internal/conversations';
import { assistantSlackActionIds, assistantSlackViewIds } from '../lib/actions';
import { feedbackModal, feedbackReasons, questionOtherModal } from '../lib/blocks';
import { relaySlackRequestQueue } from '../queues/relayRequest';
import { assistantSlackLinkSettingsService } from './linkSettings';

let PARTIAL_ANSWERS_TTL_SECONDS = 24 * 60 * 60;
let QUIET_TTL_SECONDS = 7 * 24 * 60 * 60;

type ViewMetadata = SlackActionValue & { u?: string; rt?: string };

let actionValue = (action: SlackInteractionAction) => decodeActionValue(action.value);

let loadOwnedConversation = async (d: {
  payload: SlackInteractionPayload;
  slackConversationId: string | undefined;
}) => {
  if (!d.slackConversationId) return null;

  let slackConversation = await db.productAssistantSlackConversation.findUnique({
    where: { id: d.slackConversationId },
    include: { ...slackConversationInclude, link: { include: slackLinkInclude } }
  });
  if (
    !slackConversation ||
    slackConversation.slackTeamId != d.payload.team.id ||
    slackConversation.slackUserId != d.payload.user.id
  ) {
    return null;
  }

  return slackConversation;
};

type OwnedConversation = NonNullable<Awaited<ReturnType<typeof loadOwnedConversation>>>;

let notOwner = async (payload: SlackInteractionPayload) => {
  await respondToSlack(payload.response_url, {
    text: 'Only the person who started this conversation can respond to it.'
  });
};

let loadAssistantScope = async (slackConversation: OwnedConversation) => {
  let resolved = await resolveLinkAccess({ link: slackConversation.link });
  if (resolved.type != 'ok') return null;

  let access = resolved.value;
  let conversation = await productAssistantConversationService.getAssistantConversationById({
    project: access.project,
    instance: access.instance,
    actor: access.actor,
    conversationId: slackConversation.conversation.id
  });

  return { access, conversation };
};

let resumeIfReady = async (
  item: ProductAssistantConversationItemWithMessage,
  previousRunId: string | null
) => {
  if (item.message.status != 'pending' || !item.message.request) return;

  await relaySlackRequestQueue.add({
    requestId: item.message.request.id,
    previousRunId
  });
};

let findQuestionItem = (state: State, toolCallId: string) =>
  state.items.find(
    (item): item is Extract<State['items'][number], { type: 'question' }> =>
      item.type == 'question' && item.toolCallId == toolCallId
  );

let describeAnswer = (
  question: { options?: { id: string; label: string }[] },
  answer: QuestionAnswer
) => {
  if ('skipped' in answer) return 'Skipped';

  let labels = answer.optionIds.map(
    id => question.options?.find(option => option.id == id)?.label ?? id
  );
  if (answer.other) labels.push(answer.other);

  return labels.join(', ') || 'No answer';
};

class AssistantSlackInteractionServiceImpl {
  async handleImmediately(d: { payload: SlackInteractionPayload }) {
    let { payload } = d;
    if (payload.type != 'block_actions') return { enqueue: true };

    let action = payload.actions?.[0];
    if (!action || !payload.trigger_id) return { enqueue: true };

    let key = getActionKey(action.action_id);
    let value = actionValue(action);

    if (key == assistantSlackActionIds.questionOther && value) {
      let team = await getTeamClient({ slackTeamId: payload.team.id });
      if (!team) return { enqueue: false };

      let metadata: ViewMetadata = { ...value, rt: payload.response_url };
      await team.client.views.open({
        trigger_id: payload.trigger_id,
        view: questionOtherModal({
          title: 'Your answer',
          metadata: JSON.stringify(metadata)
        }) as any
      });

      return { enqueue: false };
    }

    if (key == assistantSlackActionIds.feedback && value?.r == 'negative') {
      let team = await getTeamClient({ slackTeamId: payload.team.id });
      if (team) {
        await team.client.views.open({
          trigger_id: payload.trigger_id,
          view: feedbackModal({ metadata: JSON.stringify(value) }) as any
        });
      }
    }

    return { enqueue: true };
  }

  async handle(d: { payload: SlackInteractionPayload }) {
    let { payload } = d;

    if (payload.type == 'view_submission') return await this.handleViewSubmission(payload);
    if (payload.type != 'block_actions') return;

    for (let action of payload.actions ?? []) {
      try {
        await this.handleAction(payload, action);
      } catch (error) {
        let message = getServiceErrorMessage(error);
        if (!message) throw error;
        await respondToSlack(payload.response_url, { text: message });
      }
    }
  }

  private async handleAction(
    payload: SlackInteractionPayload,
    action: SlackInteractionAction
  ) {
    let key = getActionKey(action.action_id);
    let value = actionValue(action);

    switch (key) {
      case assistantSlackActionIds.approve:
      case assistantSlackActionIds.approveConversation:
      case assistantSlackActionIds.approveAlways:
      case assistantSlackActionIds.deny:
        return await this.handleApproval(payload, key, value);

      case assistantSlackActionIds.questionOption:
        if (!value?.q || !value.o) return;
        return await this.answerQuestion(payload, value, { optionIds: [value.o] });

      case assistantSlackActionIds.questionSubmit: {
        if (!value?.q) return;
        let selected = Object.values(
          payload.state?.values?.[`pas_q_${value.q}`.slice(0, 255)] ?? {}
        )
          .flatMap(input => input.selected_options ?? [])
          .map(option => option.value);
        return await this.answerQuestion(payload, value, { optionIds: selected });
      }

      case assistantSlackActionIds.questionSkip:
        if (!value?.q) return;
        return await this.answerQuestion(payload, value, { skipped: true });

      case assistantSlackActionIds.feedback:
        return await this.handleFeedback(payload, value);

      case assistantSlackActionIds.stop:
        return await this.handleStop(payload, value);

      case assistantSlackActionIds.notForMe:
        return await this.handleNotForMe(payload, value);

      case assistantSlackActionIds.stopFollowing:
        return await this.handleStopFollowing(payload, value);

      case assistantSlackActionIds.implicitFollowUps:
        return await this.handleImplicitFollowUps(payload, value);

      case assistantSlackActionIds.startFresh:
        await startFreshDirectConversations({
          slackTeamId: payload.team.id,
          slackUserId: payload.user.id
        });
        await this.tell(payload, 'Okay. Your next direct message starts a new conversation.');
        return;
    }
  }

  private async tell(payload: SlackInteractionPayload, text: string) {
    if (await respondToSlack(payload.response_url, { text })) return;

    let team = await getTeamClient({ slackTeamId: payload.team.id });
    await team?.client.chat.postMessage({ channel: payload.user.id, text });
  }

  private async handleApproval(
    payload: SlackInteractionPayload,
    key: string,
    value: SlackActionValue | null
  ) {
    if (!value?.m || !value.t) return;

    let slackConversation = await loadOwnedConversation({
      payload,
      slackConversationId: value.s
    });
    if (!slackConversation) return await notOwner(payload);

    let scope = await loadAssistantScope(slackConversation);
    if (!scope) {
      await respondToSlack(payload.response_url, {
        text: 'Your Metorial account is no longer connected, so this request can no longer be answered.'
      });
      return;
    }

    let { access, conversation } = scope;
    let item = await productAssistantMessageService.getAssistantMessageById({
      project: access.project,
      instance: access.instance,
      actor: access.actor,
      conversation,
      messageId: value.m
    });

    let decision =
      key == assistantSlackActionIds.deny ? ('deny' as const) : ('approve' as const);
    let remember =
      key == assistantSlackActionIds.approveConversation
        ? ('conversation' as const)
        : key == assistantSlackActionIds.approveAlways
          ? ('always' as const)
          : undefined;

    let previousRunId = item.message.run?.id ?? null;
    let approval = (item.message.state as unknown as State).items
      .flatMap(entry => (entry.type == 'tool' ? entry.calls : []))
      .find(call => call.id == value.t)?.approval;

    let updated = await productAssistantApprovalService.respond({
      project: access.project,
      instance: access.instance,
      actor: access.actor,
      conversation,
      item,
      input: { responses: [{ toolCallId: value.t, decision }], remember },
      auditScope: access.auditScope
    });

    let title = approval?.title ?? 'Action';
    let summary =
      decision == 'deny'
        ? `:no_entry_sign: Denied *${title}*`
        : remember == 'conversation'
          ? `:white_check_mark: Approved *${title}* and similar changes for this conversation`
          : remember == 'always'
            ? `:white_check_mark: Approved *${title}*. Changes no longer need approval.`
            : `:white_check_mark: Approved *${title}*`;

    await respondToSlack(payload.response_url, {
      text: summary,
      blocks: resolvedBlocks(summary),
      replaceOriginal: true
    });

    await resumeIfReady(updated, previousRunId);
  }

  private async answerQuestion(
    payload: SlackInteractionPayload,
    value: SlackActionValue,
    answer: QuestionAnswer,
    responseUrl = payload.response_url
  ) {
    if (!value.m || !value.t || !value.q) return;

    let slackConversation = await loadOwnedConversation({
      payload,
      slackConversationId: value.s
    });
    if (!slackConversation) return await notOwner(payload);

    let scope = await loadAssistantScope(slackConversation);
    if (!scope) return;

    let { access, conversation } = scope;
    let item = await productAssistantMessageService.getAssistantMessageById({
      project: access.project,
      instance: access.instance,
      actor: access.actor,
      conversation,
      messageId: value.m
    });

    let questionItem = findQuestionItem(item.message.state as unknown as State, value.t);
    let question = questionItem?.questions.find(question => question.id == value.q);
    if (!questionItem || !question) {
      await respondToSlack(responseUrl, { text: 'This question is no longer open.' });
      return;
    }

    let partialKey = `answers:${value.m}:${value.t}`;
    let answers = {
      ...((await slackRedis.getJson<Record<string, QuestionAnswer>>(partialKey)) ?? {}),
      [question.id]: answer
    };

    let summary = `*${question.title}*: ${describeAnswer(question, answer)}`;
    await respondToSlack(responseUrl, {
      text: summary,
      blocks: resolvedBlocks(summary),
      replaceOriginal: true
    });

    let remaining = questionItem.questions.filter(entry => !answers[entry.id]);
    if (remaining.length) {
      await slackRedis.setJson(partialKey, answers, PARTIAL_ANSWERS_TTL_SECONDS);
      return;
    }

    await slackRedis.delete(partialKey);

    let previousRunId = item.message.run?.id ?? null;
    let updated = await productAssistantRequestService.answerAssistantQuestions({
      project: access.project,
      instance: access.instance,
      actor: access.actor,
      conversation,
      input: { messageId: value.m, toolCallId: value.t, answers }
    });

    await resumeIfReady(updated, previousRunId);
  }

  private async handleFeedback(
    payload: SlackInteractionPayload,
    value: SlackActionValue | null
  ) {
    if (!value?.m || (value.r != 'positive' && value.r != 'negative')) return;

    await this.setFeedback(payload, value, { rating: value.r });
  }

  private async setFeedback(
    payload: SlackInteractionPayload,
    value: SlackActionValue,
    input: {
      rating: 'positive' | 'negative';
      reasons?: ProductAssistantMessageFeedbackReason[];
      comment?: string;
    }
  ) {
    let slackConversation = await loadOwnedConversation({
      payload,
      slackConversationId: value.s
    });
    if (!slackConversation) return await notOwner(payload);

    let scope = await loadAssistantScope(slackConversation);
    if (!scope) return;

    await productAssistantFeedbackService.setFeedback({
      project: scope.access.project,
      instance: scope.access.instance,
      actor: scope.access.actor,
      conversation: scope.conversation,
      auditScope: scope.access.auditScope,
      input: {
        messageId: value.m!,
        rating: input.rating,
        reasons: input.reasons,
        comment: input.comment
      }
    });
  }

  private async handleStop(payload: SlackInteractionPayload, value: SlackActionValue | null) {
    if (!value?.s) return;

    let slackMessage = await db.productAssistantSlackMessage.findUnique({
      where: { id: value.s },
      include: { slackConversation: { include: { conversation: true } } }
    });
    if (
      !slackMessage ||
      slackMessage.slackTeamId != payload.team.id ||
      slackMessage.slackUserId != payload.user.id
    ) {
      return await notOwner(payload);
    }

    await productAssistantRequestService.cancelActiveAssistantRequest({
      conversation: slackMessage.slackConversation.conversation
    });
  }

  private async handleNotForMe(
    payload: SlackInteractionPayload,
    value: SlackActionValue | null
  ) {
    let slackConversation = await loadOwnedConversation({
      payload,
      slackConversationId: value?.s
    });
    if (!slackConversation?.slackThreadTs) return await notOwner(payload);

    let key = getSlackThreadKey({
      slackTeamId: slackConversation.slackTeamId,
      slackChannelId: slackConversation.slackChannelId,
      slackThreadTs: slackConversation.slackThreadTs
    });
    await slackRedis.setJson(`quiet:${key}:${payload.user.id}`, true, QUIET_TTL_SECONDS);

    let messageTs = payload.container?.message_ts ?? payload.message?.ts;
    let team = await getTeamClient({ slackTeamId: payload.team.id });
    if (team && messageTs) {
      await ignoreSlackErrors(
        team.client.chat.delete({ channel: slackConversation.slackChannelId, ts: messageTs }),
        ['message_not_found', 'cant_delete_message']
      );
    }

    await respondToSlack(payload.response_url, {
      text: "Got it. I'll only answer you in this thread when you mention me."
    });
  }

  private async handleStopFollowing(
    payload: SlackInteractionPayload,
    value: SlackActionValue | null
  ) {
    let slackConversation = await loadOwnedConversation({
      payload,
      slackConversationId: value?.s
    });
    if (!slackConversation?.slackThreadTs) return;

    await slackGlobalRepository.stopFollowingThread({
      key: getSlackThreadKey({
        slackTeamId: slackConversation.slackTeamId,
        slackChannelId: slackConversation.slackChannelId,
        slackThreadTs: slackConversation.slackThreadTs
      })
    });

    await respondToSlack(payload.response_url, {
      text: "I'll stop following this thread. Mention me to bring me back."
    });
  }

  private async handleImplicitFollowUps(
    payload: SlackInteractionPayload,
    value: SlackActionValue | null
  ) {
    if (!value) return;

    let link = value.l
      ? await getLocalLink({ linkId: value.l })
      : (await loadOwnedConversation({ payload, slackConversationId: value.s }))?.link;
    if (!link || link.slackTeamId != payload.team.id || link.slackUserId != payload.user.id) {
      return;
    }

    let enabled = value.o == 'on';
    await assistantSlackLinkSettingsService.setImplicitFollowUps({ link, enabled });
    await slackHomeService.publish({
      slackTeamId: payload.team.id,
      slackUserId: payload.user.id
    });

    await respondToSlack(payload.response_url, {
      text: enabled
        ? "I'll answer follow-ups in threads I'm part of, even without a mention."
        : "I'll only answer you in channels when you mention me."
    });
  }

  private async handleViewSubmission(payload: SlackInteractionPayload) {
    let view = payload.view;
    if (!view) return;

    let metadata: ViewMetadata | null = null;
    try {
      metadata = JSON.parse(view.private_metadata ?? 'null');
    } catch {}
    if (!metadata) return;

    if (view.callback_id == assistantSlackViewIds.questionOther) {
      let text = view.state?.values?.answer?.value?.value?.trim();
      if (!text) return;

      return await this.answerQuestion(
        payload,
        metadata,
        { optionIds: [], other: text },
        metadata.rt
      );
    }

    if (view.callback_id == assistantSlackViewIds.feedback) {
      let reasons = (view.state?.values?.reasons?.value?.selected_options ?? [])
        .map(option => option.value)
        .filter((reason): reason is ProductAssistantMessageFeedbackReason =>
          feedbackReasons.some(entry => entry.value == reason)
        );
      let comment = view.state?.values?.comment?.value?.value?.trim() || undefined;

      return await this.setFeedback(payload, metadata, {
        rating: 'negative',
        reasons,
        comment
      });
    }
  }
}

export let assistantSlackInteractionService = Service.create(
  'assistantSlackInteractionService',
  () => new AssistantSlackInteractionServiceImpl()
).build();
