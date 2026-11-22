import type {
  Instance,
  ProductAssistant,
  ProductAssistantConversation,
  ProductAssistantImplementation,
  ProductAssistantMessage,
  Project
} from '@metorial/db';
import type { FilePart, ModelMessage, TextPart } from 'ai';
import { summaryModel } from '../../definitions/models/_util';
import { attachmentReferencePart, hydrateAttachmentParts } from '../attachments';
import type { MessagePart, State } from '../../types';
import type { Implementation, Model } from '../definitions';
import { getConversationHistory } from '../history/getHistory';
import { Agent, DefaultCompactionStrategy, Session } from '../open-harness';
import { getAgentRunExtensions } from './extension';
import type { AgentRunResult, AgentRunStateOptions, AgentRunWireMessage } from './state';
import { AgentRunState, getApprovalToolCalls } from './state';
import type { SubagentRelay } from './subagentRelay';
import { appendToolContent, buildApprovalResponseParts, repairMessages } from './repair';

export * from './cost';
export * from './extension';
export * from './partialJson';
export * from './repair';
export * from './state';
export * from './subagentRelay';

export type AgentRunOptions = AgentRunStateOptions & {
  onSnapshot?: (snapshot: AgentRunWireMessage) => void | Promise<void>;
  snapshotIntervalMs?: number;
};

let deserializeMessages = (
  serialized: PrismaJson.ProductAssistantMessageSerializedContent
): ModelMessage[] =>
  serialized.messages
    .map(([ts, msg]) => ({ ts, msg }))
    .sort((a, b) => a.ts - b.ts)
    .map(m => m.msg as ModelMessage);

// An assistant message stores the whole conversation it was generated from (history, input and
// reply), so history restarts from the latest assistant message instead of concatenating the chain.
let historyToModelMessages = (history: ProductAssistantMessage[]) =>
  history.reduce<ModelMessage[]>(
    (messages, message) =>
      message.type == 'assistant'
        ? deserializeMessages(message.serialized)
        : [...messages, ...deserializeMessages(message.serialized)],
    []
  );

let inputMessageToModelMessages = (input: { parts: MessagePart[] }): ModelMessage[] => [
  {
    role: 'user',
    content: input.parts.map(p => {
      if (p.type === 'text') {
        return {
          type: 'text' as const,
          text: p.text
        } satisfies TextPart;
      }

      if (p.type === 'file') {
        return {
          type: 'file' as const,
          filename: p.filename,
          mediaType: p.mediaType,
          data: Buffer.from(p.data, p.encoding)
        } satisfies FilePart;
      }

      if (p.type === 'attachment') return attachmentReferencePart(p) satisfies TextPart;

      throw new Error(`Unsupported part type: ${JSON.stringify(p)}`);
    })
  }
];

let clientToolResponsesToToolParts = (
  responses: Array<{ toolCallId: string; toolName: string; output: unknown }>
) =>
  responses.map(response => ({
    type: 'tool-result',
    toolCallId: response.toolCallId,
    toolName: response.toolName,
    output: {
      type: 'json' as const,
      value: JSON.parse(JSON.stringify(response.output ?? null))
    }
  }));

export class AgentRunFailure extends Error {
  constructor(
    readonly cause: unknown,
    readonly result: AgentRunResult
  ) {
    super(cause instanceof Error ? cause.message : 'Agent run failed');
  }
}

export class AgentRun {
  private abortController = new AbortController();
  private currentState: AgentRunState | null = null;

  constructor(
    private readonly agent: Agent,
    private readonly model: Model,
    private readonly project: Project,
    private readonly instance: Instance,
    private readonly assistant: ProductAssistant,
    private readonly assistantImplementation: ProductAssistantImplementation,
    private readonly implementation: Implementation,
    private readonly subagentRelay?: SubagentRelay
  ) {}

  get aborted() {
    return this.abortController.signal.aborted;
  }

  abort() {
    this.currentState?.cancel();
    this.abortController.abort();
  }

  private async createSession() {
    let compaction = this.agent.compaction;

    return new Session({
      agent: this.agent,
      autoCompact: this.agent.compactionDisabled ? false : (compaction?.autoCompact ?? true),
      contextWindow: compaction?.contextWindow ?? Math.ceil(this.model.contextWindow * 0.9),
      reservedTokens: compaction?.reservedTokens ?? 20_000,
      shouldCompact: compaction?.shouldCompact,
      compactionStrategy:
        compaction?.strategy ??
        new DefaultCompactionStrategy({
          protectedTokens: compaction?.protectedTokens ?? 20_000,
          minPruneSavings: compaction?.minPruneSavings ?? 10_000,
          summaryModel: (await summaryModel).model
        }),
      retry: { maxRetries: 5 }
    });
  }

  private async runSession(d: {
    session: Session;
    input: ModelMessage[];
    initialState?: State;
    delta?: AgentRunOptions;
  }) {
    let iterator = d.session.send(d.input, { signal: this.abortController.signal });

    let runState = new AgentRunState(
      d.session.messages,
      { ...d.delta, extensions: getAgentRunExtensions(this.agent) },
      d.initialState
    );
    this.currentState = runState;
    this.subagentRelay?.attach(runState);
    if (this.aborted) runState.cancel();
    let snapshotInterval: ReturnType<typeof setInterval> | undefined;
    let snapshotInFlight = false;
    let writeSnapshot = async () => {
      if (!d.delta?.onSnapshot || snapshotInFlight) return;

      snapshotInFlight = true;
      try {
        await d.delta.onSnapshot(runState.getSnapshot());
      } finally {
        snapshotInFlight = false;
      }
    };

    if (d.delta?.onSnapshot) {
      snapshotInterval = setInterval(
        () => void writeSnapshot(),
        d.delta.snapshotIntervalMs ?? 500
      );
    }

    let streamError: unknown;

    try {
      for await (let event of iterator) {
        if (event.type == 'error') streamError ??= event.error;
        runState.pipe(event);
      }

      if (this.aborted) {
        runState.cancel();
        return runState.result();
      }
    } catch (error) {
      if (this.aborted) {
        runState.cancel();
        return runState.result();
      }

      runState.addError(error);
      throw new AgentRunFailure(error, runState.result());
    } finally {
      if (snapshotInterval) clearInterval(snapshotInterval);
      await writeSnapshot();
    }

    if (streamError) throw streamError;

    return runState.result();
  }

  async run(d: {
    input: { parts: MessagePart[] };
    conversation: ProductAssistantConversation;
    lastMessageId: string;
    historySize: number;
    delta?: AgentRunOptions;
  }): Promise<AgentRunResult> {
    let session = await this.createSession();
    let history = await getConversationHistory({
      conversation: d.conversation,
      lastMessageId: d.lastMessageId,
      size: d.historySize
    });

    let messages = await hydrateAttachmentParts({
      messages: [...repairMessages(historyToModelMessages(history))],
      conversation: d.conversation
    });
    session.messages.push(...messages);

    return await this.runSession({
      session,
      input: await hydrateAttachmentParts({
        messages: inputMessageToModelMessages(d.input),
        conversation: d.conversation
      }),
      delta: d.delta
    });
  }

  async resume(d: {
    conversation: ProductAssistantConversation;
    serialized: PrismaJson.ProductAssistantMessageSerializedContent;
    state: State;
    responses?: Array<{ toolCallId: string; toolName: string; output: unknown }>;
    delta?: AgentRunOptions;
  }): Promise<AgentRunResult> {
    let session = await this.createSession();
    let messages = deserializeMessages(d.serialized);

    let approvalParts = buildApprovalResponseParts(
      messages,
      getApprovalToolCalls(d.state).flatMap(({ call }) =>
        call.approval.decision
          ? [
              {
                approvalId: call.approval.approvalId,
                toolCallId: call.id,
                approved: call.approval.decision == 'approve',
                reason: call.approval.reason
              }
            ]
          : []
      )
    );

    session.messages.push(
      ...(await hydrateAttachmentParts({
        messages: repairMessages(
          appendToolContent(messages, [
            ...clientToolResponsesToToolParts(d.responses ?? []),
            ...approvalParts
          ])
        ),
        conversation: d.conversation
      }))
    );

    return await this.runSession({
      session,
      input: [],
      initialState: d.state,
      delta: d.delta
    });
  }
}
