import { generatePlainId } from '@lowerdeck/id';
import type { ModelMessage } from 'ai';
import type {
  FileWriteChange,
  ItemStatus,
  Message,
  Question,
  QuestionAnswer,
  State,
  StateItem,
  Todo,
  ToolApprovalState,
  ToolCallState
} from '../../types';
import { dehydrateMessages } from '../attachments/model';
import type { ClientToolMetadata } from '../definitions';
import type {
  DeltaTransportSink,
  JsonValue,
  ServerStateHandle,
  WireMessage,
  WireSnapshot
} from '../delta';
import { createServerState } from '../delta';
import type { AgentEvent, SessionEvent, SubagentPathEntry } from '../open-harness';
import type { AgentRunExtension, AgentRunStateWriter, AgentRunToolAdapter } from './extension';
import { parsePartialJson } from './partialJson';
import { dropLastTurn, trimMessagesAtCompaction } from './repair';
import {
  assistantToolNames,
  fileExploreToolNames,
  fileWriteToolNames,
  webToolNames
} from './toolNames';

export type AgentRunWireMessage = WireMessage;

export type AgentRunStateOptions = {
  onWireMessage?: (message: AgentRunWireMessage) => void;
  emit?: DeltaTransportSink<AgentRunWireMessage>;
  deltaFormat?: 'batch' | 'message';
  extensions?: AgentRunExtension[];
};

export let REFUSAL_MESSAGE = "I can't help with that request.";

let toolSearchToolName = /tool[_-]?search/i;

export type AgentRunResult = {
  status: 'completed' | 'waiting_for_user' | 'cancelled';
  state: State;
  serialized: PrismaJson.ProductAssistantMessageSerializedContent;
  snapshotIndex: number;
  usage: AgentRunUsage;
  refused: boolean;
  costUsd?: number;
  metadata: PrismaJson.ProductAssistantRunMetadata;
};

export type AgentRunUsage = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
};

type UsageEvent = AgentRunUsage & {
  eventType: string;
};

type ToolItem = Extract<StateItem, { type: 'tool' }>;
type QuestionItem = Extract<StateItem, { type: 'question' }>;
type WebItem = Extract<StateItem, { type: 'web' }>;
type ExploreItem = Extract<StateItem, { type: 'files/explore' }>;
type AgentHandoffItem = Extract<StateItem, { type: 'agent_handoff' }>;
type SubagentItem = Extract<StateItem, { type: 'subagent' }>;
type ToolSearchItem = Extract<StateItem, { type: 'tool_search' }>;

export type ClientToolCall =
  | {
      kind: 'tool';
      toolName: string;
      toolCallId: string;
      status: ItemStatus;
      call: ToolCallState;
    }
  | {
      kind: 'question';
      toolName: string;
      toolCallId: string;
      status: ItemStatus;
      item: QuestionItem;
    };

export type QuestionResponse =
  { answers: Record<string, QuestionAnswer> } | { dismissed: true };

export type ClientToolResponse = {
  toolCallId: string;
  output: unknown;
};

let emptyUsage = (): AgentRunUsage => ({
  inputTokens: 0,
  outputTokens: 0,
  totalTokens: 0
});

let now = () => new Date().toISOString();

let isFinishedStatus = (status: ItemStatus) =>
  status == 'completed' || status == 'failed' || status == 'cancelled';

export let createItemId = () => generatePlainId(8);

let isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value == 'object' && !Array.isArray(value);

let getString = (value: unknown, key: string) => {
  if (!isRecord(value)) return undefined;
  let item = value[key];
  return typeof item == 'string' ? item : undefined;
};

let getBoolean = (value: unknown, key: string) => {
  if (!isRecord(value)) return undefined;
  let item = value[key];
  return typeof item == 'boolean' ? item : undefined;
};

let getErrorMessage = (error: unknown) => {
  if (error instanceof Error) return error.message;
  if (typeof error == 'string') return error;
  if (isRecord(error) && typeof error.message == 'string') return error.message;
  return 'Unknown error';
};

let getNestedNumber = (value: unknown, path: string[]) => {
  let current = value;

  for (let key of path) {
    if (!isRecord(current)) return undefined;
    current = current[key];
  }

  return typeof current == 'number' && Number.isFinite(current) ? current : undefined;
};

let firstNumber = (value: unknown, paths: string[][]) => {
  for (let path of paths) {
    let number = getNestedNumber(value, path);
    if (typeof number == 'number') return number;
  }
};

let extractUsage = (event: SessionEvent): AgentRunUsage | null => {
  let inputTokens = firstNumber(event, [
    ['usage', 'inputTokens'],
    ['usage', 'promptTokens'],
    ['usage', 'input_tokens'],
    ['usage', 'prompt_tokens'],
    ['usage', 'input'],
    ['inputTokens'],
    ['promptTokens']
  ]);
  let outputTokens = firstNumber(event, [
    ['usage', 'outputTokens'],
    ['usage', 'completionTokens'],
    ['usage', 'output_tokens'],
    ['usage', 'completion_tokens'],
    ['usage', 'output'],
    ['outputTokens'],
    ['completionTokens']
  ]);
  let totalTokens = firstNumber(event, [
    ['usage', 'totalTokens'],
    ['usage', 'total_tokens'],
    ['usage', 'total'],
    ['totalTokens']
  ]);

  if (
    typeof inputTokens != 'number' &&
    typeof outputTokens != 'number' &&
    typeof totalTokens != 'number'
  ) {
    return null;
  }

  inputTokens ??= 0;
  outputTokens ??= 0;
  totalTokens ??= inputTokens + outputTokens;

  return { inputTokens, outputTokens, totalTokens };
};

let serializeMessages = (
  messages: ModelMessage[]
): PrismaJson.ProductAssistantMessageSerializedContent => {
  let now = Date.now();

  return {
    b: 'ai-sdk-1',
    messages: dehydrateMessages(messages).map((msg, i) => [now + i, msg])
  };
};

let getToolSearchResults = (output: unknown): string[] => {
  let references = Array.isArray(output)
    ? output
    : isRecord(output) && Array.isArray(output.value)
      ? output.value
      : [];

  return references
    .filter(isRecord)
    .map(reference => getString(reference, 'toolName'))
    .filter((name): name is string => !!name);
};

export let normalizeQuestions = (input: unknown): Question[] => {
  let questions = isRecord(input) && Array.isArray(input.questions) ? input.questions : [];

  return questions.filter(isRecord).map((question, i) => {
    let id = `q${i + 1}`;
    let options = Array.isArray(question.options)
      ? question.options.filter(isRecord).map((option, j) => ({
          id: `${id}_o${j + 1}`,
          label: getString(option, 'label') ?? '',
          description: getString(option, 'description')
        }))
      : undefined;

    return {
      id,
      title: getString(question, 'title') ?? getString(question, 'question') ?? '',
      description: getString(question, 'description'),
      options: options?.length ? options : undefined,
      multiSelect: getBoolean(question, 'multiSelect') ?? false,
      allowOther: getBoolean(question, 'allowOther') ?? !options?.length
    };
  });
};

export let validateQuestionAnswers = (
  questions: Question[],
  answers: Record<string, QuestionAnswer>
) => {
  let errors: string[] = [];

  for (let key of Object.keys(answers)) {
    if (!questions.some(question => question.id == key)) {
      errors.push(`Unknown question ${key}`);
    }
  }

  for (let question of questions) {
    let answer = answers[question.id];
    if (!answer) {
      errors.push(`Missing answer for question ${question.id}`);
      continue;
    }
    if ('skipped' in answer) continue;

    let optionIds = new Set((question.options ?? []).map(option => option.id));
    for (let optionId of answer.optionIds) {
      if (!optionIds.has(optionId)) {
        errors.push(`Unknown option ${optionId} for question ${question.id}`);
      }
    }

    if (!question.multiSelect && answer.optionIds.length > 1) {
      errors.push(`Question ${question.id} only accepts a single option`);
    }

    let other = answer.other?.trim();
    if (other && !question.allowOther) {
      errors.push(`Question ${question.id} does not accept a custom answer`);
    }

    if (!answer.optionIds.length && !other) {
      errors.push(`Answer for question ${question.id} is empty`);
    }
  }

  return errors;
};

export let buildQuestionToolOutput = (item: QuestionItem) => {
  if (item.dismissed) {
    return {
      dismissed: true,
      note: 'The user dismissed these questions and sent a new message instead.'
    };
  }

  return {
    answers: item.questions.map(question => {
      let answer = item.answers?.[question.id];
      if (!answer || 'skipped' in answer) {
        return { question: question.title, skipped: true };
      }

      return {
        question: question.title,
        selected: answer.optionIds.map(
          optionId =>
            question.options?.find(option => option.id == optionId)?.label ?? optionId
        ),
        other: answer.other?.trim() || undefined
      };
    })
  };
};

let extractTaskResult = (output: unknown) => {
  if (typeof output != 'string') return undefined;
  let match = output.match(/^<task_result[^>]*>\n?([\s\S]*?)\n?<\/task_result>$/);
  return (match?.[1] ?? output).trim() || undefined;
};

let extractWebResults = (output: unknown) => {
  let candidates = [
    output,
    isRecord(output) ? output.results : undefined,
    isRecord(output) && isRecord(output.data) ? output.data.results : undefined,
    isRecord(output) ? output.items : undefined
  ];
  let list = candidates.find(Array.isArray) as unknown[] | undefined;
  if (!list) return undefined;

  return list
    .filter(isRecord)
    .map(result => ({
      title: getString(result, 'title') ?? getString(result, 'url') ?? '',
      url: getString(result, 'url') ?? getString(result, 'link') ?? '',
      description:
        getString(result, 'description') ??
        getString(result, 'snippet') ??
        getString(result, 'content'),
      category: getString(result, 'category')
    }))
    .filter(result => result.url);
};

export let getClientToolCalls = (state: State) => {
  let calls: ClientToolCall[] = [];

  for (let item of state.items) {
    if (item.type == 'question') {
      calls.push({
        kind: 'question',
        toolName: item.toolName,
        toolCallId: item.toolCallId,
        status: item.status,
        item
      });
      continue;
    }

    if (item.type != 'tool') continue;

    for (let call of item.calls) {
      if (!call.handoff) continue;
      calls.push({
        kind: 'tool',
        toolName: item.tool.key,
        toolCallId: call.id,
        status: call.status,
        call
      });
    }
  }

  return calls;
};

export let getWaitingClientToolCalls = (state: State) =>
  getClientToolCalls(state).filter(call => call.status == 'waiting_for_user');

export let getWaitingQuestion = (state: State) =>
  getWaitingClientToolCalls(state).find(call => call.kind == 'question');

let resolveClientToolCall = (target: ClientToolCall, output: unknown) => {
  let completedAt = now();

  if (target.kind == 'tool') {
    target.call.output = output;
    target.call.status = 'completed';
    return output;
  }

  let response = output as QuestionResponse;
  if (isRecord(response) && 'dismissed' in response) {
    target.item.dismissed = true;
    target.item.status = 'cancelled';
  } else {
    let answers = isRecord(response) && isRecord(response.answers) ? response.answers : {};
    let errors = validateQuestionAnswers(
      target.item.questions,
      answers as Record<string, QuestionAnswer>
    );
    if (errors.length) throw new Error(errors.join('; '));

    target.item.answers = answers as Record<string, QuestionAnswer>;
    target.item.status = 'completed';
  }

  target.item.completedAt = completedAt;
  return buildQuestionToolOutput(target.item);
};

export let applyClientToolResponses = (state: State, responses: ClientToolResponse[]) => {
  let nextState = structuredClone(state);
  let callById = new Map(getClientToolCalls(nextState).map(call => [call.toolCallId, call]));
  let seen = new Set<string>();
  let completed: Array<{ toolCallId: string; toolName: string; output: unknown }> = [];

  for (let response of responses) {
    if (seen.has(response.toolCallId)) {
      throw new Error(`Duplicate response for tool call ${response.toolCallId}`);
    }
    seen.add(response.toolCallId);

    let target = callById.get(response.toolCallId);
    if (!target) {
      throw new Error(`No waiting client tool call found for ${response.toolCallId}`);
    }
    if (target.status != 'waiting_for_user') {
      throw new Error(`Tool call ${response.toolCallId} is not waiting for a response`);
    }

    completed.push({
      toolCallId: response.toolCallId,
      toolName: target.toolName,
      output: resolveClientToolCall(target, response.output)
    });
  }

  return {
    state: nextState,
    remaining: getWaitingClientToolCalls(nextState),
    completed
  };
};

let serializedToolResultIds = (
  serialized: PrismaJson.ProductAssistantMessageSerializedContent
) => {
  let ids = new Set<string>();

  for (let [, message] of serialized.messages) {
    if (!isRecord(message) || message.role != 'tool' || !Array.isArray(message.content)) {
      continue;
    }

    for (let part of message.content) {
      if (isRecord(part) && typeof part.toolCallId == 'string') ids.add(part.toolCallId);
    }
  }

  return ids;
};

export let collectClientToolResults = (
  state: State,
  serialized: PrismaJson.ProductAssistantMessageSerializedContent
) => {
  let recorded = serializedToolResultIds(serialized);

  return getClientToolCalls(state)
    .filter(call => call.status != 'waiting_for_user' && !recorded.has(call.toolCallId))
    .map(call => ({
      toolCallId: call.toolCallId,
      toolName: call.toolName,
      output: call.kind == 'question' ? buildQuestionToolOutput(call.item) : call.call.output
    }));
};

export let dismissWaitingClientToolCalls = (state: State) =>
  applyClientToolResponses(
    state,
    getWaitingClientToolCalls(state).map(call => ({
      toolCallId: call.toolCallId,
      output: { dismissed: true }
    }))
  );

export type ApprovalToolCall = {
  toolName: string;
  call: ToolCallState & { approval: ToolApprovalState };
};

export type ApprovalToolResponse = {
  toolCallId: string;
  decision: 'approve' | 'deny';
  reason?: string;
};

export let getApprovalToolCalls = (state: State) => {
  let calls: ApprovalToolCall[] = [];

  for (let item of state.items) {
    if (item.type != 'tool') continue;

    for (let call of item.calls) {
      if (!call.approval) continue;
      calls.push({ toolName: item.tool.key, call: call as ApprovalToolCall['call'] });
    }
  }

  return calls;
};

export let getOpenApprovalToolCalls = (state: State) =>
  getApprovalToolCalls(state).filter(
    ({ call }) => call.status == 'waiting_for_user' && !call.approval.decision
  );

let decideApproval = (call: ApprovalToolCall['call'], response: ApprovalToolResponse) => {
  call.approval.decision = response.decision;
  if (response.reason) call.approval.reason = response.reason;

  if (response.decision == 'approve') {
    call.status = 'running';
  } else {
    call.status = 'failed';
    call.error = { message: response.reason || 'Denied by the user' };
  }
};

export let applyApprovalToolResponses = (state: State, responses: ApprovalToolResponse[]) => {
  let nextState = structuredClone(state);
  let openById = new Map(
    getOpenApprovalToolCalls(nextState).map(({ toolName, call }) => [
      call.id,
      { toolName, call }
    ])
  );
  let seen = new Set<string>();

  for (let response of responses) {
    if (seen.has(response.toolCallId)) {
      throw new Error(`Duplicate approval response for tool call ${response.toolCallId}`);
    }
    seen.add(response.toolCallId);

    let open = openById.get(response.toolCallId);
    if (!open) {
      throw new Error(`No open approval found for tool call ${response.toolCallId}`);
    }

    decideApproval(open.call, response);
  }

  return {
    state: nextState,
    remaining: getOpenApprovalToolCalls(nextState),
    decided: responses.map(response => ({
      toolCallId: response.toolCallId,
      toolName: openById.get(response.toolCallId)!.toolName,
      approvalId: openById.get(response.toolCallId)!.call.approval.approvalId,
      decision: response.decision,
      reason: response.reason
    }))
  };
};

export let denyOpenApprovals = (state: State, reason: string) => {
  let nextState = structuredClone(state);
  let open = getOpenApprovalToolCalls(nextState);

  for (let { call } of open) {
    decideApproval(call, { toolCallId: call.id, decision: 'deny', reason });
  }

  return { state: nextState, denied: open.length };
};

export let cancelUnfinishedItems = (state: { items: StateItem[] }) => {
  let cancelledAt = now();

  let cancel = <T extends { status: ItemStatus }>(target: T) => {
    if (isFinishedStatus(target.status)) return false;
    target.status = 'cancelled';
    return true;
  };

  for (let item of state.items) {
    if (item.type == 'subagent') cancelUnfinishedItems(item);

    if (item.type == 'files/explore' || item.type == 'web') {
      let changed = false;
      for (let operation of item.operations) changed = cancel(operation) || changed;
      if (changed) item.completedAt ??= cancelledAt;
      continue;
    }

    if (item.type == 'tool') {
      let changed = false;
      for (let call of item.calls) changed = cancel(call) || changed;
      if (changed) item.completedAt ??= cancelledAt;
      continue;
    }

    if ('status' in item && cancel(item)) {
      item.completedAt ??= cancelledAt;
    }
  }

  return state;
};

let appendTextPart = (message: Message, text: string) => {
  let lastPart = message.parts[message.parts.length - 1];

  if (lastPart?.type == 'text') {
    lastPart.text += text;
  } else {
    message.parts.push({ type: 'text', text });
  }
};

export class AgentRunState {
  private delta: ServerStateHandle<JsonValue>;
  private state: State;
  private serialized: PrismaJson.ProductAssistantMessageSerializedContent;
  private usage = emptyUsage();
  private usageEvents: UsageEvent[] = [];
  private startedAt = new Date();
  private cancelled = false;
  private root: ItemsBuilder;
  private extensions: AgentRunExtension[];
  private toolInputText = new Map<string, string>();
  private costUsd = 0;
  private hasCost = false;
  private refused = false;

  constructor(
    initialMessages: ModelMessage[] = [],
    options: AgentRunStateOptions = {},
    initialState?: State
  ) {
    this.delta = createServerState({
      initial: structuredClone(initialState ?? { items: [] }) as unknown as JsonValue,
      emit: options.emit,
      deltaFormat: options.deltaFormat
    });
    this.state = this.delta.state as unknown as State;
    this.root = new ItemsBuilder(this.state);
    this.serialized = serializeMessages(initialMessages);
    this.extensions = options.extensions ?? [];

    if (options.onWireMessage) this.onWireMessage(options.onWireMessage);
  }

  pipe(event: SessionEvent) {
    this.delta.transact(() => {
      this.applyEvent(event);

      for (let extension of this.extensions) {
        extension.onEvent?.({ event, writer: this.writer() });
      }
    });
  }

  private writer(): AgentRunStateWriter {
    return {
      items: this.state.items,
      createItemId
    };
  }

  private toolAdapter(toolName: string): AgentRunToolAdapter | undefined {
    for (let extension of this.extensions) {
      let adapter = extension.tools?.[toolName];
      if (adapter) return adapter;
    }
  }

  private applyToolAdapterEvent(event: SessionEvent) {
    if (
      event.type != 'tool.input.start' &&
      event.type != 'tool.input.delta' &&
      event.type != 'tool.start' &&
      event.type != 'tool.done' &&
      event.type != 'tool.error'
    ) {
      return false;
    }

    let adapter = this.toolAdapter(event.toolName);
    if (!adapter) return false;

    let writer = this.writer();

    switch (event.type) {
      case 'tool.input.start':
        this.toolInputText.set(event.toolCallId, '');
        adapter.onInputStart?.({ toolCallId: event.toolCallId, writer });
        break;

      case 'tool.input.delta': {
        let text = (this.toolInputText.get(event.toolCallId) ?? '') + event.delta;
        this.toolInputText.set(event.toolCallId, text);

        let partialInput = parsePartialJson(text);
        if (partialInput !== undefined) {
          adapter.onInputDelta?.({ toolCallId: event.toolCallId, partialInput, writer });
        }
        break;
      }

      case 'tool.start':
        this.toolInputText.delete(event.toolCallId);
        adapter.onStart?.({ toolCallId: event.toolCallId, input: event.input, writer });
        break;

      case 'tool.done':
        adapter.onDone?.({ toolCallId: event.toolCallId, output: event.output, writer });
        break;

      case 'tool.error':
        adapter.onError?.({ toolCallId: event.toolCallId, error: event.error, writer });
        break;
    }

    return true;
  }

  pipeSubagent(path: SubagentPathEntry[], event: AgentEvent) {
    this.delta.transact(() => {
      this.applySubagentEvent(path, event);
    });
  }

  cancel() {
    this.cancelled = true;
    this.delta.transact(() => {
      cancelUnfinishedItems(this.state);
    });
  }

  addError(error: unknown) {
    this.delta.transact(() => {
      this.root.addErrorItem(error);
    });
  }

  get version() {
    return this.delta.version;
  }

  getSnapshot(): WireSnapshot {
    return this.delta.getSnapshot();
  }

  onWireMessage(listener: (message: AgentRunWireMessage) => void) {
    return this.delta.onWireMessage(listener);
  }

  private applyEvent(event: SessionEvent) {
    if (this.applyToolAdapterEvent(event)) return;

    switch (event.type) {
      case 'step.done':
        this.addUsage(event);
        this.addCost(event);
        break;

      case 'error':
        if (!this.cancelled) this.root.addErrorItem(event.error);
        break;

      case 'done': {
        let messages = event.messages;

        if (event.result == 'refused') {
          this.refused = true;
          this.root.addRefusalItem();
          messages = dropLastTurn(messages);
        }

        this.serialized = serializeMessages(trimMessagesAtCompaction(messages));
        if (event.result == 'stopped') {
          this.cancelled = true;
          cancelUnfinishedItems(this.state);
        }
        if (event.result == 'error' && !this.cancelled) {
          this.root.addErrorItem('Agent run failed');
        }
        break;
      }

      default:
        this.root.apply(event);
    }
  }

  private applySubagentEvent(path: SubagentPathEntry[], event: AgentEvent) {
    if (this.cancelled || !path.length) return;

    let builder = this.root;
    for (let entry of path) builder = builder.subagent(entry);

    switch (event.type) {
      case 'step.done':
        this.addUsage(event, 'subagent:step.done');
        this.addCost(event);
        break;

      case 'error':
      case 'done':
        break;

      default:
        builder.apply(event);
    }
  }

  result(): AgentRunResult {
    let state = this.getSnapshot()[2] as unknown as State;

    let waiting =
      getWaitingClientToolCalls(state).length > 0 ||
      getOpenApprovalToolCalls(state).length > 0;
    let costUsd = this.hasCost ? this.costUsd : undefined;

    return {
      status: this.cancelled ? 'cancelled' : waiting ? 'waiting_for_user' : 'completed',
      state,
      serialized: this.serialized,
      snapshotIndex: this.version,
      usage: this.usage,
      refused: this.refused,
      costUsd,
      metadata: {
        startedAt: this.startedAt.toISOString(),
        completedAt: new Date().toISOString(),
        usage: this.usage,
        usageEvents: this.usageEvents,
        compactions: this.state.items.filter(item => item.type == 'compaction'),
        ...(this.refused ? { refused: true } : {}),
        ...(costUsd !== undefined ? { costUsd } : {})
      }
    };
  }

  private addCost(event: Extract<SessionEvent, { type: 'step.done' }>) {
    if (typeof event.costUsd != 'number') return;

    this.costUsd += event.costUsd;
    this.hasCost = true;
  }

  private addUsage(event: SessionEvent, eventType: string = event.type) {
    let usage = extractUsage(event);
    if (!usage) return;

    this.usage.inputTokens += usage.inputTokens;
    this.usage.outputTokens += usage.outputTokens;
    this.usage.totalTokens += usage.totalTokens;
    this.usageEvents.push({
      eventType,
      ...usage
    });
  }
}

class ItemsBuilder {
  constructor(private readonly target: { items: StateItem[] }) {}

  private get items() {
    return this.target.items;
  }

  apply(event: SessionEvent) {
    switch (event.type) {
      case 'text.delta':
        this.appendAssistantText(event.text, 'running');
        break;

      case 'text.done':
        this.setAssistantText(event.text);
        break;

      case 'reasoning.delta':
        this.appendReasoning(event.text, 'running');
        break;

      case 'reasoning.done':
        this.setReasoning(event.text);
        break;

      case 'tool.start':
        this.startTool(event);
        break;

      case 'tool.done':
        if (this.finishToolSearch(event.toolCallId, event.output)) break;

        this.updateToolDone({
          toolCallId: event.toolCallId,
          toolName: event.toolName,
          output: event.output
        });
        break;

      case 'tool.error':
        if (this.failToolSearch(event.toolCallId)) break;

        this.updateToolError({
          toolCallId: event.toolCallId,
          toolName: event.toolName,
          error: event.error
        });
        break;

      case 'tool.approval_request': {
        let call = this.upsertGenericToolCall({
          toolCallId: event.toolCallId,
          toolName: event.toolName,
          input: event.input
        });

        call.status = 'waiting_for_user';
        call.approval = {
          approvalId: event.approvalId,
          operationKey: event.operation?.key ?? event.toolName,
          group: event.operation?.group ?? '',
          title: event.operation?.title ?? event.toolName,
          method: event.operation?.method ?? '',
          path: event.operation?.path ?? '',
          effect: event.operation?.effect ?? 'write',
          input: event.input
        };
        break;
      }

      case 'tool.denied': {
        let found = this.findGenericToolCall(event.toolCallId);
        if (!found) break;

        found.call.status = 'failed';
        found.call.error ??= { message: found.call.approval?.reason || 'Denied by the user' };
        if (found.call.approval) found.call.approval.decision = 'deny';
        this.refreshCallsTiming(found.item);
        break;
      }

      case 'compaction.start':
        this.items.push({
          id: createItemId(),
          type: 'compaction',
          status: 'running',
          reason: event.reason,
          tokensBefore: event.tokensBefore,
          startedAt: now()
        });
        break;

      case 'compaction.pruned': {
        let item = this.latestCompactionItem();
        if (item) {
          item.tokensRemoved = event.tokensRemoved;
          item.messagesRemoved = event.messagesRemoved;
        }
        break;
      }

      case 'compaction.summary': {
        let item = this.latestCompactionItem();
        if (item) item.summary = event.summary;
        break;
      }

      case 'compaction.done': {
        let item = this.latestCompactionItem();
        if (item) {
          item.status = 'completed';
          item.tokensBefore = event.tokensBefore;
          item.tokensAfter = event.tokensAfter;
          item.completedAt = now();
        }
        break;
      }
    }
  }

  subagent(entry: SubagentPathEntry) {
    let item = this.findSubagentItem(entry.toolCallId);

    if (!item) {
      this.items.push({
        id: createItemId(),
        type: 'subagent',
        status: 'running',
        toolCallId: entry.toolCallId,
        agent: { name: entry.agent },
        task: '',
        items: [],
        startedAt: now()
      });
      item = this.trailingItem() as SubagentItem;
    }

    return new ItemsBuilder(item);
  }

  private startSubagent(d: { toolCallId: string; input: unknown }) {
    let existing = this.findSubagentItem(d.toolCallId);
    let agent = getString(d.input, 'agent');
    let task = getString(d.input, 'prompt') ?? '';

    if (existing) {
      if (agent) existing.agent = { name: agent };
      existing.task = task;
      return existing;
    }

    this.items.push({
      id: createItemId(),
      type: 'subagent',
      status: 'running',
      toolCallId: d.toolCallId,
      agent: { name: agent ?? 'subagent' },
      task,
      items: [],
      startedAt: now()
    });
    return this.trailingItem() as SubagentItem;
  }

  private findSubagentItem(toolCallId: string) {
    return this.items.find(
      (item): item is SubagentItem => item.type == 'subagent' && item.toolCallId == toolCallId
    );
  }

  private startTool(event: Extract<SessionEvent, { type: 'tool.start' }>) {
    let d = {
      toolCallId: event.toolCallId,
      toolName: event.toolName,
      input: event.input
    };

    if (event.providerExecuted && toolSearchToolName.test(d.toolName)) {
      this.upsertToolSearchItem(d.toolCallId, d.input);
      return;
    }

    if (fileExploreToolNames.includes(d.toolName)) {
      this.upsertFileExploreOperation(d);
      return;
    }

    if (fileWriteToolNames.includes(d.toolName)) {
      this.createFileWriteItem(d);
      return;
    }

    if (d.toolName == 'bash') {
      this.createShellItem(d);
      return;
    }

    if (webToolNames.includes(d.toolName)) {
      this.upsertWebOperation(d);
      return;
    }

    if (d.toolName == assistantToolNames.updateTodos) return;

    if (d.toolName == assistantToolNames.askUser && event.handoff) {
      this.createQuestionItem(d);
      return;
    }

    if (d.toolName == assistantToolNames.handoffToAssistant) {
      this.createAgentHandoffItem(d);
      return;
    }

    if (d.toolName == assistantToolNames.task) {
      this.startSubagent(d);
      return;
    }

    this.upsertGenericToolCall({ ...d, title: event.title, handoff: event.handoff });
  }

  private trailingItem() {
    return this.items[this.items.length - 1];
  }

  private appendAssistantText(text: string, status: ItemStatus) {
    let item = this.trailingItem();

    if (
      item?.type != 'message' ||
      item.message.role != 'assistant' ||
      item.status == 'completed'
    ) {
      this.items.push({
        id: createItemId(),
        type: 'message',
        status,
        message: {
          role: 'assistant',
          parts: [{ type: 'text', text }]
        },
        startedAt: now(),
        completedAt: isFinishedStatus(status) ? now() : undefined
      });
      return;
    }

    appendTextPart(item.message, text);
    item.status = status;
    if (isFinishedStatus(status)) item.completedAt = now();
  }

  private setAssistantText(text: string) {
    let item = this.trailingItem();

    if (
      item?.type != 'message' ||
      item.message.role != 'assistant' ||
      item.status == 'completed'
    ) {
      this.appendAssistantText(text, 'completed');
      return;
    }

    item.message.parts = [{ type: 'text', text }];
    item.status = 'completed';
    item.completedAt = now();
  }

  private appendReasoning(text: string, status: ItemStatus) {
    let item = this.trailingItem();

    if (item?.type != 'reasoning' || item.status == 'completed') {
      this.items.push({
        id: createItemId(),
        type: 'reasoning',
        status,
        text,
        startedAt: now(),
        completedAt: isFinishedStatus(status) ? now() : undefined
      });
      return;
    }

    item.text += text;
    item.status = status;
    if (isFinishedStatus(status)) item.completedAt = now();
  }

  private setReasoning(text: string) {
    let item = this.trailingItem();

    if (item?.type != 'reasoning' || item.status == 'completed') {
      this.appendReasoning(text, 'completed');
      return;
    }

    item.text = text;
    item.status = 'completed';
    item.completedAt = now();
  }

  private refreshOperationsTiming(item: ExploreItem | WebItem) {
    let done = item.operations.every(operation => isFinishedStatus(operation.status));
    item.completedAt = done ? now() : undefined;
  }

  private refreshCallsTiming(item: ToolItem) {
    let done = item.calls.every(call => isFinishedStatus(call.status));
    item.completedAt = done ? now() : undefined;
  }

  private filesExploreItem() {
    let item = this.trailingItem();
    if (item?.type == 'files/explore') return item;

    let created: ExploreItem = {
      id: createItemId(),
      type: 'files/explore',
      operations: [],
      startedAt: now()
    };
    this.items.push(created);
    return this.trailingItem() as typeof created;
  }

  private upsertFileExploreOperation(d: {
    toolCallId: string;
    toolName: string;
    input: unknown;
  }) {
    let existing = this.findFileExploreOperation(d.toolCallId);
    let item = existing?.item ?? this.filesExploreItem();
    let operation = existing?.operation;

    if (!operation) {
      operation =
        d.toolName == 'readFile'
          ? {
              id: d.toolCallId,
              type: 'read',
              path: getString(d.input, 'filePath') ?? '',
              input: d.input,
              status: 'running'
            }
          : {
              id: d.toolCallId,
              type: 'explore',
              path: getString(d.input, 'dirPath') ?? null,
              pattern: getString(d.input, 'pattern'),
              input: d.input,
              status: 'running'
            };

      item.operations.push(operation);
    }

    operation.input = d.input;
    operation.status = 'running';
    item.completedAt = undefined;

    return operation;
  }

  private findFileExploreOperation(toolCallId: string) {
    for (let item of this.items) {
      if (item.type != 'files/explore') continue;

      let operation = item.operations.find(operation => operation.id == toolCallId);
      if (operation) return { item, operation };
    }
  }

  private webItem() {
    let item = this.trailingItem();
    if (item?.type == 'web') return item;

    let created: WebItem = {
      id: createItemId(),
      type: 'web',
      operations: [],
      startedAt: now()
    };
    this.items.push(created);
    return this.trailingItem() as typeof created;
  }

  private upsertWebOperation(d: { toolCallId: string; toolName: string; input: unknown }) {
    let existing = this.findWebOperation(d.toolCallId);
    if (existing) return existing.operation;

    let item = this.webItem();
    let operation: WebItem['operations'][number] =
      d.toolName == assistantToolNames.webSearch
        ? {
            id: d.toolCallId,
            type: 'search',
            query: getString(d.input, 'query') ?? '',
            country: getString(d.input, 'country'),
            searchType: getString(d.input, 'type'),
            input: d.input,
            status: 'running'
          }
        : {
            id: d.toolCallId,
            type: 'fetch',
            url: getString(d.input, 'url') ?? '',
            input: d.input,
            status: 'running'
          };

    item.operations.push(operation);
    item.completedAt = undefined;
    return operation;
  }

  private findWebOperation(toolCallId: string) {
    for (let item of this.items) {
      if (item.type != 'web') continue;

      let operation = item.operations.find(operation => operation.id == toolCallId);
      if (operation) return { item, operation };
    }
  }

  private createFileWriteItem(d: { toolCallId: string; toolName: string; input: unknown }) {
    let existing = this.items.find(
      (item): item is Extract<StateItem, { type: 'files/write' }> =>
        item.type == 'files/write' && item.toolCallId == d.toolCallId
    );
    if (existing) return existing;

    let operation: Extract<StateItem, { type: 'files/write' }>['operation'] =
      d.toolName == 'editFile' ? 'edit' : d.toolName == 'deleteFile' ? 'delete' : 'write';
    let path = getString(d.input, 'filePath') ?? '';
    let content = getString(d.input, 'content') ?? '';
    let changes: FileWriteChange =
      operation == 'edit'
        ? {
            type: 'replace',
            oldString: getString(d.input, 'oldString') ?? '',
            newString: getString(d.input, 'newString') ?? '',
            replaceAll: getBoolean(d.input, 'replaceAll') ?? false
          }
        : operation == 'delete'
          ? { type: 'delete' }
          : {
              type: 'insert',
              line: 1,
              content: content.split('\n')
            };

    let item: StateItem = {
      id: createItemId(),
      type: 'files/write',
      status: 'running',
      toolCallId: d.toolCallId,
      operation,
      path,
      input: d.input,
      changes,
      startedAt: now()
    };

    this.items.push(item);
    return item;
  }

  private createShellItem(d: { toolCallId: string; input: unknown }) {
    let existing = this.items.find(
      (item): item is Extract<StateItem, { type: 'shell' }> =>
        item.type == 'shell' && item.toolCallId == d.toolCallId
    );
    if (existing) return existing;

    let item: StateItem = {
      id: createItemId(),
      type: 'shell',
      status: 'running',
      toolCallId: d.toolCallId,
      command: getString(d.input, 'command') ?? '',
      stdout: '',
      stderr: '',
      exitCode: null,
      input: d.input,
      startedAt: now()
    };

    this.items.push(item);
    return item;
  }

  private createQuestionItem(d: { toolCallId: string; toolName: string; input: unknown }) {
    let existing = this.findQuestionItem(d.toolCallId);
    if (existing) return existing;

    let item: QuestionItem = {
      id: createItemId(),
      type: 'question',
      status: 'waiting_for_user',
      toolCallId: d.toolCallId,
      toolName: d.toolName,
      questions: normalizeQuestions(d.input),
      startedAt: now()
    };

    this.items.push(item);
    return item;
  }

  private findQuestionItem(toolCallId: string) {
    return this.items.find(
      (item): item is QuestionItem => item.type == 'question' && item.toolCallId == toolCallId
    );
  }

  private createAgentHandoffItem(d: { toolCallId: string; input: unknown }) {
    let existing = this.findAgentHandoffItem(d.toolCallId);
    if (existing) return existing;

    let slug = getString(d.input, 'assistant') ?? '';
    let item: AgentHandoffItem = {
      id: createItemId(),
      type: 'agent_handoff',
      status: 'running',
      toolCallId: d.toolCallId,
      assistant: { slug, name: slug },
      title: getString(d.input, 'title') ?? '',
      description: getString(d.input, 'task'),
      startedAt: now()
    };

    this.items.push(item);
    return item;
  }

  private findAgentHandoffItem(toolCallId: string) {
    return this.items.find(
      (item): item is AgentHandoffItem =>
        item.type == 'agent_handoff' && item.toolCallId == toolCallId
    );
  }

  private upsertGenericToolCall(d: {
    toolCallId: string;
    toolName: string;
    input: unknown;
    title?: string;
    handoff?: ClientToolMetadata;
  }) {
    let status: ItemStatus = d.handoff ? 'waiting_for_user' : 'running';
    let existing = this.findGenericToolCall(d.toolCallId);

    if (existing) {
      existing.call.input = d.input;
      existing.call.status = status;
      existing.call.handoff = d.handoff;
      this.refreshCallsTiming(existing.item);
      return existing.call;
    }

    let call: ToolCallState = {
      id: d.toolCallId,
      input: d.input,
      status,
      handoff: d.handoff
    };

    let trailing = this.trailingItem();
    if (trailing?.type == 'tool' && trailing.tool.key == d.toolName) {
      trailing.calls.push(call);
      trailing.completedAt = undefined;
      return call;
    }

    this.items.push({
      id: createItemId(),
      type: 'tool',
      tool: {
        key: d.toolName,
        name: d.title ?? d.handoff?.title ?? d.toolName
      },
      calls: [call],
      startedAt: now()
    });
    return call;
  }

  private findGenericToolCall(toolCallId: string) {
    for (let item of this.items) {
      if (item.type != 'tool') continue;

      let call = item.calls.find(call => call.id == toolCallId);
      if (call) return { item, call };
    }
  }

  private updateToolDone(d: { toolCallId: string; toolName: string; output: unknown }) {
    if (fileExploreToolNames.includes(d.toolName)) {
      let found = this.findFileExploreOperation(d.toolCallId);
      if (found) {
        found.operation.output = d.output;
        found.operation.status = 'completed';
        this.refreshOperationsTiming(found.item);
        return;
      }
    }

    if (webToolNames.includes(d.toolName)) {
      let found = this.findWebOperation(d.toolCallId);
      if (found) {
        found.operation.output = d.output;
        found.operation.status = 'completed';
        if (found.operation.type == 'search') {
          found.operation.results = extractWebResults(d.output);
        } else {
          found.operation.title =
            getString(d.output, 'title') ??
            (isRecord(d.output) && isRecord(d.output.metadata)
              ? getString(d.output.metadata, 'title')
              : undefined);
          found.operation.content = getString(d.output, 'markdown');
        }
        this.refreshOperationsTiming(found.item);
        return;
      }
    }

    if (fileWriteToolNames.includes(d.toolName)) {
      let item = this.items.find(
        (item): item is Extract<StateItem, { type: 'files/write' }> =>
          item.type == 'files/write' && item.toolCallId == d.toolCallId
      );
      if (item) {
        item.output = d.output;
        item.status = 'completed';
        item.completedAt = now();
        return;
      }
    }

    if (d.toolName == 'bash') {
      let item = this.items.find(
        (item): item is Extract<StateItem, { type: 'shell' }> =>
          item.type == 'shell' && item.toolCallId == d.toolCallId
      );
      if (item) {
        item.output = d.output;
        item.status = 'completed';
        item.stdout = getString(d.output, 'stdout') ?? '';
        item.stderr = getString(d.output, 'stderr') ?? '';
        item.exitCode =
          isRecord(d.output) && typeof d.output.exitCode == 'number'
            ? d.output.exitCode
            : null;
        item.completedAt = now();
        return;
      }
    }

    if (d.toolName == assistantToolNames.updateTodos) {
      let todos = isRecord(d.output) && Array.isArray(d.output.todos) ? d.output.todos : [];
      let timestamp = now();
      this.items.push({
        id: createItemId(),
        type: 'todos',
        toolCallId: d.toolCallId,
        todos: todos as Todo[],
        startedAt: timestamp,
        completedAt: timestamp
      });
      return;
    }

    if (d.toolName == assistantToolNames.task) {
      let item = this.findSubagentItem(d.toolCallId);
      if (item) {
        item.result = extractTaskResult(d.output);
        item.status = 'completed';
        item.completedAt = now();
        return;
      }
    }

    if (d.toolName == assistantToolNames.handoffToAssistant) {
      let item = this.findAgentHandoffItem(d.toolCallId);
      if (item) {
        item.status = 'completed';
        item.conversationId = getString(d.output, 'conversationId');
        let assistant = isRecord(d.output) ? d.output.assistant : undefined;
        if (isRecord(assistant)) {
          item.assistant = {
            slug: getString(assistant, 'slug') ?? item.assistant.slug,
            name: getString(assistant, 'name') ?? item.assistant.name
          };
        }
        item.completedAt = now();
        return;
      }
    }

    let found = this.findGenericToolCall(d.toolCallId);
    if (found) {
      found.call.output = d.output;
      found.call.status = 'completed';
      this.refreshCallsTiming(found.item);
    }
  }

  private updateToolError(d: { toolCallId: string; toolName: string; error: string }) {
    let error = { message: d.error };

    if (fileExploreToolNames.includes(d.toolName)) {
      let found = this.findFileExploreOperation(d.toolCallId);
      if (found) {
        found.operation.error = error;
        found.operation.status = 'failed';
        this.refreshOperationsTiming(found.item);
        return;
      }
    }

    if (webToolNames.includes(d.toolName)) {
      let found = this.findWebOperation(d.toolCallId);
      if (found) {
        found.operation.error = error;
        found.operation.status = 'failed';
        this.refreshOperationsTiming(found.item);
        return;
      }
    }

    if (fileWriteToolNames.includes(d.toolName)) {
      let item = this.items.find(
        (item): item is Extract<StateItem, { type: 'files/write' }> =>
          item.type == 'files/write' && item.toolCallId == d.toolCallId
      );
      if (item) {
        item.error = error;
        item.status = 'failed';
        item.completedAt = now();
        return;
      }
    }

    if (d.toolName == 'bash') {
      let item = this.items.find(
        (item): item is Extract<StateItem, { type: 'shell' }> =>
          item.type == 'shell' && item.toolCallId == d.toolCallId
      );
      if (item) {
        item.error = error;
        item.status = 'failed';
        item.stderr = d.error;
        item.exitCode = 1;
        item.completedAt = now();
        return;
      }
    }

    if (d.toolName == assistantToolNames.updateTodos) return;

    if (d.toolName == assistantToolNames.task) {
      let item = this.findSubagentItem(d.toolCallId);
      if (item) {
        item.status = 'failed';
        item.error = error;
        item.completedAt = now();
        return;
      }
    }

    if (d.toolName == assistantToolNames.handoffToAssistant) {
      let item = this.findAgentHandoffItem(d.toolCallId);
      if (item) {
        item.status = 'failed';
        item.error = error;
        item.completedAt = now();
        return;
      }
    }

    let found = this.findGenericToolCall(d.toolCallId);
    if (found) {
      found.call.error = error;
      found.call.status = 'failed';
      this.refreshCallsTiming(found.item);
    }
  }

  private upsertToolSearchItem(toolCallId: string, input: unknown) {
    let existing = this.findToolSearchItem(toolCallId);
    let query = getString(input, 'query') ?? getString(input, 'pattern') ?? '';

    if (existing) {
      existing.query = query;
      existing.status = 'running';
      return existing;
    }

    this.items.push({
      id: createItemId(),
      type: 'tool_search',
      toolCallId,
      status: 'running',
      query,
      results: [],
      startedAt: now()
    });
    return this.trailingItem() as ToolSearchItem;
  }

  private findToolSearchItem(toolCallId: string) {
    return this.items.find(
      (item): item is ToolSearchItem =>
        item.type == 'tool_search' && item.toolCallId == toolCallId
    );
  }

  private finishToolSearch(toolCallId: string, output: unknown) {
    let item = this.findToolSearchItem(toolCallId);
    if (!item) return false;

    item.results = getToolSearchResults(output);
    item.status = 'completed';
    item.completedAt = now();
    return true;
  }

  private failToolSearch(toolCallId: string) {
    let item = this.findToolSearchItem(toolCallId);
    if (!item) return false;

    item.status = 'failed';
    item.completedAt = now();
    return true;
  }

  addRefusalItem() {
    let timestamp = now();
    this.items.push({
      id: createItemId(),
      type: 'message',
      status: 'completed',
      message: {
        role: 'assistant',
        parts: [{ type: 'text', text: REFUSAL_MESSAGE }]
      },
      startedAt: timestamp,
      completedAt: timestamp
    });
  }

  addErrorItem(error: unknown) {
    let timestamp = now();
    this.items.push({
      id: createItemId(),
      type: 'error',
      error: {
        message: getErrorMessage(error)
      },
      startedAt: timestamp,
      completedAt: timestamp
    });
  }

  private latestCompactionItem() {
    for (let i = this.items.length - 1; i >= 0; i--) {
      let item = this.items[i];
      if (item?.type == 'compaction') return item;
    }
  }
}
