import { notFoundError, ServiceError } from '@lowerdeck/error';
import { db, ID, withTransaction } from '@metorial/db';
import { createQueue, QueueRetryError, type IQueue } from '@metorial/queue';
import { drainConversationQueue } from '../internal/drainQueue';
import { persistRunResult, type RunOutcome, zeroCost } from '../internal/runPersistence';
import type { Model } from '../lib/definitions';
import { getAssistantDefinition } from '../lib/definitions/assistantDefinition';
import { getConversationHistory } from '../lib/history/getHistory';
import type { Agent } from '../lib/open-harness';
import {
  AgentRun,
  AgentRunFailure,
  calculateCost,
  createItemId,
  createSubagentRelay,
  getAgentRunExtensions
} from '../lib/run';
import { assertAiChatAllowed } from '../lib/reducedSubprocessors';
import { watchAssistantRunCancel } from '../lib/run/cancel';
import { createAssistantRunDeltaPublisher } from '../lib/run/redisDeltas';
import type { MessagePart, State } from '../types';

type ProcessAssistantRequestJob = {
  assistantRequestId: string;
  handoffResponses?: Array<{
    toolCallId: string;
    toolName: string;
    output: unknown;
  }>;
  approvalResponses?: Array<{
    toolCallId: string;
    decision: 'approve' | 'deny';
    reason?: string;
  }>;
};

export let processAssistantRequestQueue: IQueue<ProcessAssistantRequestJob, any> =
  createQueue<ProcessAssistantRequestJob>({
    name: 'pa/request/process',
    workerOpts: { concurrency: 50 }
  });

let isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value == 'object' && !Array.isArray(value);

let errorMessage = (error: unknown) => {
  if (error instanceof ServiceError) return error.data.message;
  if (error instanceof Error) return error.message;
  if (typeof error == 'string') return error;
  if (isRecord(error) && typeof error.message == 'string') return error.message;
  return 'Unknown error';
};

let getInputMessage = (state: unknown): { parts: MessagePart[] } => {
  let parsed = state as unknown as State;
  let item = parsed.items?.find(item => item.type == 'message' && item.message.role == 'user');

  if (!item || item.type != 'message') {
    throw new ServiceError(notFoundError('assistant_message', 'user'));
  }

  return {
    parts: item.message.parts
  };
};

let failedOutcome = (d: {
  error: unknown;
  previousState?: State;
  previousSerialized?: PrismaJson.ProductAssistantMessageSerializedContent;
}): RunOutcome => {
  if (d.error instanceof AgentRunFailure) {
    return {
      ...d.error.result,
      status: 'failed',
      error: { message: errorMessage(d.error.cause) }
    };
  }

  let message = errorMessage(d.error);
  let timestamp = new Date().toISOString();

  return {
    status: 'failed',
    state: {
      items: [
        ...(d.previousState?.items ?? []),
        {
          id: createItemId(),
          type: 'error',
          error: { message },
          startedAt: timestamp,
          completedAt: timestamp
        }
      ]
    },
    serialized: d.previousSerialized ?? { b: 'ai-sdk-1', messages: [] },
    error: { message }
  };
};

export let processAssistantRequestQueueProcessor = processAssistantRequestQueue.process(
  async (data: ProcessAssistantRequestJob) => {
    let request = await db.productAssistantRequest.findUnique({
      where: {
        id: data.assistantRequestId
      },
      include: {
        resourceActor: true,
        message: {
          include: {
            parentMessage: true
          }
        },
        model: {
          include: {
            provider: true
          }
        },
        conversation: {
          include: {
            assistant: {
              include: {
                implementation: true
              }
            },
            assistantInstance: true,
            instance: true,
            project: true
          }
        },
        runs: true
      }
    });
    if (!request) throw new QueueRetryError();
    if (request.status != 'pending') return;
    if (!request.conversation || !request.model || !request.message.parentMessage) {
      throw new ServiceError(notFoundError('assistant_request', request.id));
    }

    let conversation = request.conversation;
    let inputMessage = request.message;
    let requestModel = request.model;
    let parentMessage = request.message.parentMessage;
    let historySize = request.historySize ?? 100;
    let segmentStartedAt = new Date();

    let existingAssistantMessage = await db.productAssistantMessage.findFirst({
      where: {
        requestOid: request.oid,
        type: 'assistant'
      },
      orderBy: {
        oid: 'desc'
      }
    });

    let run = await withTransaction(async tx => {
      let existingRun = await tx.productAssistantModelRun.findFirst({
        where: {
          requestOid: request.oid
        },
        orderBy: {
          oid: 'desc'
        }
      });
      if (existingRun) {
        return await tx.productAssistantModelRun.update({
          where: { oid: existingRun.oid },
          data: { status: 'running' }
        });
      }

      let run = await tx.productAssistantModelRun.create({
        data: {
          id: await ID.generateId('productAssistantModelRun'),
          status: 'running',
          projectOid: conversation.projectOid,
          requestOid: request.oid,
          conversationOid: conversation.oid,
          assistantOid: conversation.assistantOid,
          assistantInstanceOid: conversation.assistantInstanceOid,
          modelOid: request.modelOid,
          cost: zeroCost,
          metadata: {
            startedAt: segmentStartedAt.toISOString()
          } satisfies PrismaJson.ProductAssistantRunMetadata
        }
      });

      await tx.productAssistantMessage.update({
        where: {
          oid: inputMessage.oid
        },
        data: {
          runOid: run.oid
        }
      });

      return run;
    });

    let publisher = await createAssistantRunDeltaPublisher({ runId: run.id });
    let agent: Agent | null = null;
    let runner: AgentRun | null = null;
    let cancelRequested = false;
    let cancelWatcher: Awaited<ReturnType<typeof watchAssistantRunCancel>> | null = null;
    let model: Model | undefined;

    let persist = async (outcome: RunOutcome, cost: PrismaJson.ProductAssistantRunCost) => {
      await persistRunResult({
        run,
        requestOid: request.oid,
        conversation,
        inputMessageOid: inputMessage.oid,
        modelOid: request.modelOid,
        existingAssistantMessageOid: existingAssistantMessage?.oid,
        outcome,
        cost,
        segmentStartedAt
      });

      if (outcome.status != 'waiting_for_user') {
        await drainConversationQueue({ conversationOid: conversation.oid }).catch(error =>
          console.error('Failed to drain assistant conversation queue', error)
        );
      }

      await publisher.markDone({ status: outcome.status });
    };

    try {
      cancelWatcher = await watchAssistantRunCancel({
        requestId: request.id,
        onCancel: () => {
          cancelRequested = true;
          runner?.abort();
        }
      });

      let current = await db.productAssistantRequest.findUniqueOrThrow({
        where: { oid: request.oid },
        select: { status: true }
      });
      if (current.status == 'cancelled') cancelRequested = true;

      assertAiChatAllowed(conversation.project);

      let definition = await getAssistantDefinition(
        conversation.assistant.implementation.slug
      );
      let assistantImplementation = definition.implementation;
      let requestedModel = assistantImplementation.availableModels.find(
        model => model._persisted.oid == request.modelOid
      );
      if (!requestedModel) throw new ServiceError(notFoundError('model', requestModel.id));
      model = requestedModel;

      let getAgent = assistantImplementation.getAgent as (
        d: Parameters<typeof assistantImplementation.getAgent>[0] & { input: unknown }
      ) => ReturnType<typeof assistantImplementation.getAgent>;

      let messageChain = await getConversationHistory({
        conversation,
        lastMessageId: parentMessage.id,
        size: historySize
      });

      let agentContext = {
        messageChainIds: [...messageChain.map(message => message.id), inputMessage.id],
        input: assistantImplementation.input ? conversation.input : undefined,
        requestInput: assistantImplementation.requestInput ? request.input : undefined,
        actor: request.resourceActor,
        model,
        conversation,
        project: conversation.project,
        instance: conversation.instance,
        assistant: conversation.assistant,
        assistantInstance: conversation.assistantInstance,
        assistantImplementation: assistantImplementation._persisted
      };

      let subagentRelay = createSubagentRelay();
      let subagentTemplates = assistantImplementation.capabilities.subagents
        ? [await getAgent({ ...agentContext, role: 'subagent' })]
        : [];

      agent = await getAgent({
        ...agentContext,
        role: 'main',
        subagents: { templates: subagentTemplates, onEvent: subagentRelay.emit }
      });

      runner = new AgentRun(
        agent,
        model,
        conversation.project,
        conversation.instance,
        conversation.assistant,
        assistantImplementation._persisted,
        assistantImplementation,
        subagentRelay
      );
      if (cancelRequested) runner.abort();

      let isResume =
        !!(data.handoffResponses?.length || data.approvalResponses?.length) &&
        !!existingAssistantMessage;

      let result =
        isResume && existingAssistantMessage
          ? await runner.resume({
              conversation,
              serialized: existingAssistantMessage.serialized,
              state: existingAssistantMessage.state as State,
              responses: data.handoffResponses ?? [],
              delta: publisher.delta
            })
          : await runner.run({
              input: getInputMessage(inputMessage.state),
              conversation,
              lastMessageId: parentMessage.id,
              historySize,
              delta: publisher.delta
            });

      await persist(
        {
          status: result.status,
          state: result.state,
          serialized: result.serialized,
          snapshotIndex: result.snapshotIndex,
          usage: result.usage,
          metadata: result.metadata
        },
        calculateCost(result.usage, model, result.costUsd)
      );
    } catch (error) {
      if (error instanceof QueueRetryError) throw error;

      let outcome = failedOutcome({
        error,
        previousState: existingAssistantMessage?.state as State | undefined,
        previousSerialized: existingAssistantMessage?.serialized
      });

      await persist(
        outcome,
        error instanceof AgentRunFailure && model
          ? calculateCost(error.result.usage, model, error.result.costUsd)
          : zeroCost
      );
    } finally {
      await cancelWatcher?.close();

      if (agent) {
        for (let extension of getAgentRunExtensions(agent)) {
          await Promise.resolve(extension.close?.()).catch(() => {});
        }
      }

      await agent?.close();
    }
  }
);
