import type { ModelMessage } from 'ai';

export let NEW_MESSAGE_DENIAL_REASON = 'User sent a new message instead';

export let ORPHANED_TOOL_CALL_RESULT =
  'Result unknown — the previous run stopped before this call finished. Check the current state before retrying.';

type Part = Record<string, any>;

let getParts = (message: ModelMessage): Part[] =>
  Array.isArray(message.content) ? (message.content as Part[]) : [];

export let appendToolContent = (messages: ModelMessage[], parts: Part[]): ModelMessage[] => {
  if (parts.length == 0) return messages;

  let last = messages[messages.length - 1];

  if (last?.role == 'tool') {
    return [
      ...messages.slice(0, -1),
      { ...last, content: [...getParts(last), ...parts] } as ModelMessage
    ];
  }

  return [...messages, { role: 'tool', content: parts } as ModelMessage];
};

export let completeOpenToolCalls = (
  messages: ModelMessage[],
  d: { approvalReason: string; orphanOutput: string }
): ModelMessage[] => {
  let approvalRequests = new Map<string, string>();
  let resolvedToolCalls = new Set<string>();
  let respondedApprovals = new Set<string>();

  let lastIndex = messages.length - 1;

  for (let [index, message] of messages.entries()) {
    for (let part of getParts(message)) {
      if (part.type == 'tool-approval-request') {
        approvalRequests.set(part.toolCallId, part.approvalId);
      } else if (part.type == 'tool-approval-response') {
        if (index == lastIndex) respondedApprovals.add(part.approvalId);
      } else if (part.type == 'tool-result') {
        resolvedToolCalls.add(part.toolCallId);
      }
    }
  }

  let isOpen = (part: Part) => {
    if (part.type != 'tool-call') return false;
    if (resolvedToolCalls.has(part.toolCallId)) return false;

    let approvalId = approvalRequests.get(part.toolCallId);
    if (approvalId && respondedApprovals.has(approvalId)) return false;

    return true;
  };

  let result: ModelMessage[] = [];

  for (let message of messages) {
    if (message.role != 'assistant') {
      result.push(message);
      continue;
    }

    let parts = getParts(message);
    let dropped = new Set<string>();
    let completions: Part[] = [];

    for (let part of parts) {
      if (!isOpen(part)) continue;

      if (part.providerExecuted) {
        dropped.add(part.toolCallId);
        continue;
      }

      completions.push({
        type: 'tool-result',
        toolCallId: part.toolCallId,
        toolName: part.toolName,
        output: approvalRequests.has(part.toolCallId)
          ? { type: 'execution-denied', reason: d.approvalReason }
          : { type: 'text', value: d.orphanOutput }
      });
    }

    let kept =
      dropped.size > 0
        ? parts.filter(part => !(part.type == 'tool-call' && dropped.has(part.toolCallId)))
        : parts;

    if (kept.length > 0) {
      result.push(kept === parts ? message : ({ ...message, content: kept } as ModelMessage));
    }

    if (completions.length > 0) {
      result.push({ role: 'tool', content: completions } as ModelMessage);
    }
  }

  return result;
};

export let mergeAdjacentToolMessages = (messages: ModelMessage[]): ModelMessage[] => {
  let result: ModelMessage[] = [];

  for (let message of messages) {
    let last = result[result.length - 1];

    if (message.role == 'tool' && last?.role == 'tool') {
      result[result.length - 1] = {
        ...last,
        content: [...getParts(last), ...getParts(message)]
      } as ModelMessage;
      continue;
    }

    result.push(message);
  }

  return result;
};

export let buildApprovalResponseParts = (
  messages: ModelMessage[],
  decisions: Array<{
    approvalId: string;
    toolCallId: string;
    approved: boolean;
    reason?: string;
  }>
): Part[] => {
  let requested = new Set<string>();
  let resolvedToolCalls = new Set<string>();
  let responded = new Set<string>();

  for (let message of messages) {
    for (let part of getParts(message)) {
      if (part.type == 'tool-approval-request') requested.add(part.approvalId);
      else if (part.type == 'tool-approval-response') responded.add(part.approvalId);
      else if (part.type == 'tool-result') resolvedToolCalls.add(part.toolCallId);
    }
  }

  return decisions
    .filter(
      decision =>
        requested.has(decision.approvalId) &&
        !responded.has(decision.approvalId) &&
        !resolvedToolCalls.has(decision.toolCallId)
    )
    .map(decision => ({
      type: 'tool-approval-response',
      approvalId: decision.approvalId,
      approved: decision.approved,
      ...(decision.reason ? { reason: decision.reason } : {})
    }));
};

export let repairMessages = (
  messages: ModelMessage[],
  d: { approvalReason?: string; orphanOutput?: string } = {}
) =>
  mergeAdjacentToolMessages(
    completeOpenToolCalls(messages, {
      approvalReason: d.approvalReason ?? NEW_MESSAGE_DENIAL_REASON,
      orphanOutput: d.orphanOutput ?? ORPHANED_TOOL_CALL_RESULT
    })
  );

let isCompactionPart = (part: Part) =>
  part.type == 'text' && part.providerOptions?.anthropic?.type == 'compaction';

export let trimMessagesAtCompaction = (messages: ModelMessage[]): ModelMessage[] => {
  let latest = -1;

  for (let i = messages.length - 1; i >= 0; i--) {
    let message = messages[i]!;
    if (message.role == 'assistant' && getParts(message).some(isCompactionPart)) {
      latest = i;
      break;
    }
  }

  if (latest <= 0) return messages;

  let start = latest;
  for (let i = latest - 1; i >= 0; i--) {
    if (messages[i]!.role == 'user') {
      start = i;
      break;
    }
  }

  return messages.slice(start);
};

export let dropLastTurn = (messages: ModelMessage[]): ModelMessage[] => {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]!.role == 'user') return messages.slice(0, i);
  }

  return [];
};
