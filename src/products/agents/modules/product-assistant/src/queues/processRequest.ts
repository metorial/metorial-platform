import { notFoundError, ServiceError } from '@lowerdeck/error';
import { db, ID, withTransaction, type ProductAssistantMessageStatus } from '@metorial/db';
import { createQueue, QueueRetryError, type IQueue } from '@metorial/queue';
import { getAssistantDefinition } from '../lib/definitions/assistantDefinition';
import { getConversationHistory } from '../lib/history/getHistory';
import type { Agent } from '../lib/open-harness';
import { AgentRun, addCosts, calculateCost, getAgentRunExtensions } from '../lib/run';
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

let zeroCost = {
  inputTokens: 0,
  outputTokens: 0,
  totalTokens: 0,
  inputCost: 0,
  outputCost: 0,
  totalCost: 0
} satisfies PrismaJson.ProductAssistantRunCost;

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

let addMetadata = (
  previous: PrismaJson.ProductAssistantRunMetadata,
  next: PrismaJson.ProductAssistantRunMetadata
): PrismaJson.ProductAssistantRunMetadata => {
  let usage = previous.usage
    ? {
        inputTokens: previous.usage.inputTokens + (next.usage?.inputTokens ?? 0),
        outputTokens: previous.usage.outputTokens + (next.usage?.outputTokens ?? 0),
        totalTokens: previous.usage.totalTokens + (next.usage?.totalTokens ?? 0)
      }
    : next.usage;
  let costUsd =
    previous.costUsd !== undefined || next.costUsd !== undefined
      ? (previous.costUsd ?? 0) + (next.costUsd ?? 0)
      : undefined;

  return {
    ...next,
    startedAt: previous.startedAt ?? next.startedAt,
    usage,
    usageEvents: [...(previous.usageEvents ?? []), ...(next.usageEvents ?? [])],
    compactions: [...(previous.compactions ?? []), ...(next.compactions ?? [])],
    ...(costUsd !== undefined ? { costUsd } : {}),
    ...(previous.refused || next.refused ? { refused: true } : {})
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
    let startedAt = new Date();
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
      if (existingRun) return existingRun;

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
            startedAt: startedAt.toISOString()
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
    let previousCost = run.cost as PrismaJson.ProductAssistantRunCost;
    let previousMetadata = run.metadata as PrismaJson.ProductAssistantRunMetadata;
    let runStartedAt = previousMetadata.startedAt ?? startedAt.toISOString();
    let publisher = await createAssistantRunDeltaPublisher({ runId: run.id });

    await db.productAssistantModelRun.update({
      where: {
        oid: run.oid
      },
      data: {
        status: 'running',
        metadata: {
          ...previousMetadata,
          startedAt: runStartedAt
        } satisfies PrismaJson.ProductAssistantRunMetadata
      }
    });

    let agent: Agent | null = null;
    let cancelWatcher: Awaited<ReturnType<typeof watchAssistantRunCancel>> | null = null;

    try {
      assertAiChatAllowed(conversation.project);

      let definition = await getAssistantDefinition(
        conversation.assistant.implementation.slug
      );
      let assistantImplementation = definition.implementation;
      let model = assistantImplementation.availableModels.find(
        model => model._persisted.oid == request.modelOid
      );
      if (!model) throw new ServiceError(notFoundError('model', requestModel.id));

      let getAgent = assistantImplementation.getAgent as (
        d: Parameters<typeof assistantImplementation.getAgent>[0] & { input: unknown }
      ) => ReturnType<typeof assistantImplementation.getAgent>;

      let messageChain = await getConversationHistory({
        conversation,
        lastMessageId: parentMessage.id,
        size: historySize
      });

      agent = await getAgent({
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
      });

      let runner = new AgentRun(
        agent,
        model,
        conversation.project,
        conversation.instance,
        conversation.assistant,
        assistantImplementation._persisted,
        assistantImplementation
      );
      cancelWatcher = await watchAssistantRunCancel({
        requestId: request.id,
        onCancel: () => runner.abortController.abort()
      });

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
      let completedAt = new Date();
      let cost = addCosts(previousCost, calculateCost(result.usage, model, result.costUsd));
      let requestStatus: 'completed' | 'waiting_for_user' | 'cancelled' =
        cancelWatcher.cancelled ? 'cancelled' : result.status;

      await withTransaction(async tx => {
        let messageStatus: ProductAssistantMessageStatus =
          requestStatus == 'waiting_for_user' ? 'waiting_for_user' : 'completed';
        let assistantMessage = existingAssistantMessage
          ? await tx.productAssistantMessage.update({
              where: {
                oid: existingAssistantMessage.oid
              },
              data: {
                status: messageStatus,
                state: result.state,
                serialized: result.serialized
              }
            })
          : await tx.productAssistantMessage.create({
              data: {
                id: await ID.generateId('productAssistantMessage'),
                type: 'assistant',
                status: messageStatus,
                runOid: run.oid,
                requestOid: request.oid,
                assistantOid: conversation.assistantOid,
                assistantInstanceOid: conversation.assistantInstanceOid,
                parentMessageOid: inputMessage.oid,
                modelOid: model._persisted.oid,
                state: result.state,
                serialized: result.serialized
              }
            });

        if (!existingAssistantMessage) {
          await tx.productAssistantConversationItem.create({
            data: {
              id: await ID.generateId('productAssistantConversationItem'),
              conversationOid: conversation.oid,
              messageOid: assistantMessage.oid
            }
          });
        }

        await tx.productAssistantRequest.update({
          where: {
            oid: request.oid
          },
          data: {
            status: requestStatus
          }
        });

        await tx.productAssistantModelRun.update({
          where: {
            oid: run.oid
          },
          data: {
            status: requestStatus,
            cost,
            metadata: {
              ...addMetadata(previousMetadata, result.metadata),
              ...(requestStatus != 'waiting_for_user'
                ? { completedAt: completedAt.toISOString() }
                : {}),
              durationMs:
                (previousMetadata.durationMs ?? 0) +
                completedAt.getTime() -
                startedAt.getTime(),
              finalSnapshotIndex: result.snapshotIndex
            } satisfies PrismaJson.ProductAssistantRunMetadata
          }
        });
      });
      await publisher.markDone({
        status: requestStatus
      });
    } catch (error) {
      if (error instanceof QueueRetryError) throw error;

      let failedStatus: 'failed' | 'cancelled' = cancelWatcher?.cancelled
        ? 'cancelled'
        : 'failed';

      await withTransaction(async tx => {
        await tx.productAssistantRequest.update({
          where: {
            oid: request.oid
          },
          data: {
            status: failedStatus
          }
        });

        await tx.productAssistantModelRun.update({
          where: {
            oid: run.oid
          },
          data: {
            status: failedStatus,
            cost: previousCost,
            metadata: {
              ...previousMetadata,
              startedAt: runStartedAt,
              failedAt: new Date().toISOString(),
              error: {
                message: errorMessage(error)
              }
            }
          }
        });
      });
      await publisher.markDone({
        status: failedStatus
      });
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
