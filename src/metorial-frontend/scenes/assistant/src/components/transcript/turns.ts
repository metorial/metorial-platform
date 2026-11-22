import type { AssistantConversationMessage, AssistantLiveStateItem } from '@metorial/state';
import { pendingApprovals, pendingQuestion, type TurnStatus } from './grouping';

export type Turn = {
  id: string;
  userMessage: AssistantConversationMessage | null;
  userText?: string;
  assistantMessage: AssistantConversationMessage | null;
  items: AssistantLiveStateItem[];
  status: TurnStatus;
  durationSeconds: number;
  startedAt: Date | null;
  isLive: boolean;
};

export let getMessageItems = (message: AssistantConversationMessage | null) =>
  message && Array.isArray(message.items)
    ? (message.items as unknown as AssistantLiveStateItem[])
    : [];

let getUserParts = (message: AssistantConversationMessage | null) => {
  let item = getMessageItems(message).find(item => item.type == 'message');
  return item?.type == 'message' ? item.message.parts : [];
};

export type UserAttachment = Extract<
  ReturnType<typeof getUserParts>[number],
  { type: 'attachment' }
>;

export let getUserText = (message: AssistantConversationMessage | null) =>
  getUserParts(message)
    .flatMap(part => {
      if (part.type == 'text') return [part.text];
      if (part.type == 'file') return [part.filename ?? `${part.mediaType} attachment`];
      return [];
    })
    .join('\n\n')
    .trim();

export let getUserAttachments = (message: AssistantConversationMessage | null) =>
  getUserParts(message).filter((part): part is UserAttachment => part.type == 'attachment');

export let getMessageAttachments = (message: AssistantConversationMessage) =>
  getUserAttachments(message).map(part => ({
    id: part.attachmentId,
    name: part.name,
    mediaType: part.mediaType,
    kind: part.kind,
    size: part.size
  }));

let messageRequestIds = (message: AssistantConversationMessage | null) =>
  message ? [message.request?.id, message.latestRequest?.id].filter(Boolean) : [];

let statusFromRequest = (status: string | undefined): TurnStatus => {
  if (status == 'pending') return 'running';
  if (status == 'waiting_for_user') return 'waiting';
  if (status == 'failed') return 'failed';
  if (status == 'cancelled') return 'cancelled';
  return 'completed';
};

let timingFromItems = (items: AssistantLiveStateItem[]) => {
  let start = Infinity;
  let end = -Infinity;

  for (let item of items) {
    if (item.startedAt) start = Math.min(start, new Date(item.startedAt).getTime());
    if (item.completedAt) end = Math.max(end, new Date(item.completedAt).getTime());
  }

  return Number.isFinite(start) && Number.isFinite(end) && end >= start ? end - start : 0;
};

let getDurationSeconds = (
  message: AssistantConversationMessage | null,
  items: AssistantLiveStateItem[]
) => {
  let run = message?.run;
  let ms = run?.activeDurationMs ?? run?.durationMs ?? null;
  if (ms == null && run?.startedAt) {
    let end = run.completedAt ?? run.failedAt ?? run.cancelledAt;
    if (end) ms = end.getTime() - run.startedAt.getTime();
  }

  return Math.max(1, Math.round((ms ?? timingFromItems(items)) / 1000));
};

let isUnsettled = (message: AssistantConversationMessage | null) =>
  !message || message.status == 'pending';

let findPairIndex = (
  pairs: {
    user: AssistantConversationMessage | null;
    assistant: AssistantConversationMessage | null;
  }[],
  requestId: string | null
) => {
  if (!requestId) return -1;
  return pairs.findIndex(
    pair =>
      messageRequestIds(pair.assistant).includes(requestId) ||
      pair.user?.latestRequest?.id == requestId
  );
};

export let buildTurns = (d: {
  messages: AssistantConversationMessage[];
  liveItems: AssistantLiveStateItem[];
  activeRequestId: string | null;
  liveRequestId?: string | null;
}): Turn[] => {
  let pairs: {
    user: AssistantConversationMessage | null;
    assistant: AssistantConversationMessage | null;
  }[] = [];

  for (let message of d.messages) {
    if (message.type == 'root') continue;

    if (message.type == 'user') {
      pairs.push({ user: message, assistant: null });
      continue;
    }

    let last = pairs[pairs.length - 1];
    if (last && !last.assistant) last.assistant = message;
    else pairs.push({ user: null, assistant: message });
  }

  let liveIndex = -1;
  if (d.activeRequestId) {
    liveIndex = findPairIndex(pairs, d.activeRequestId);
    if (liveIndex < 0) liveIndex = pairs.length - 1;
  }

  let settlingIndex = liveIndex < 0 ? findPairIndex(pairs, d.liveRequestId ?? null) : -1;

  return pairs.map((pair, index) => {
    let isLive = index == liveIndex;
    let assistant = pair.assistant;

    if (isLive && assistant && assistant.request?.id != d.activeRequestId) {
      assistant = null;
    }

    let persistedItems = getMessageItems(assistant);
    let useLiveItems =
      d.liveItems.length > 0 && (isLive || (index == settlingIndex && isUnsettled(assistant)));
    let items = useLiveItems ? d.liveItems : persistedItems;

    let status: TurnStatus;
    if (isLive) {
      status =
        pendingQuestion(items) || pendingApprovals(items).length ? 'waiting' : 'running';
    } else if (assistant) status = statusFromRequest(assistant.status);
    else status = statusFromRequest(pair.user?.latestRequest?.status);

    return {
      id: pair.user?.id ?? assistant?.id ?? `turn_${index}`,
      userMessage: pair.user,
      assistantMessage: assistant,
      items,
      status,
      durationSeconds: getDurationSeconds(assistant, items),
      startedAt: assistant?.run?.startedAt ?? null,
      isLive
    };
  });
};
