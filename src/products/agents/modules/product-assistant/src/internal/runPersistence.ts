import {
  ID,
  withTransaction,
  type ProductAssistantMessageStatus,
  type ProductAssistantModelRun
} from '@metorial/db';
import { addCosts, type AgentRunUsage } from '../lib/run';
import type { State } from '../types';

export type RunOutcomeStatus = 'completed' | 'waiting_for_user' | 'cancelled' | 'failed';

export type RunOutcome = {
  status: RunOutcomeStatus;
  state: State;
  serialized: PrismaJson.ProductAssistantMessageSerializedContent;
  snapshotIndex?: number;
  usage?: AgentRunUsage;
  metadata?: PrismaJson.ProductAssistantRunMetadata;
  error?: { message: string };
};

export let zeroCost = {
  inputTokens: 0,
  outputTokens: 0,
  totalTokens: 0,
  inputCost: 0,
  outputCost: 0,
  totalCost: 0
} satisfies PrismaJson.ProductAssistantRunCost;

let addUsage = (
  a: AgentRunUsage | undefined,
  b: AgentRunUsage | undefined
): AgentRunUsage | undefined => {
  if (!a && !b) return undefined;

  return {
    inputTokens: (a?.inputTokens ?? 0) + (b?.inputTokens ?? 0),
    outputTokens: (a?.outputTokens ?? 0) + (b?.outputTokens ?? 0),
    totalTokens: (a?.totalTokens ?? 0) + (b?.totalTokens ?? 0)
  };
};

let messageStatusFor: Record<RunOutcomeStatus, ProductAssistantMessageStatus> = {
  completed: 'completed',
  waiting_for_user: 'waiting_for_user',
  cancelled: 'cancelled',
  failed: 'failed'
};

export let buildRunMetadata = (d: {
  previous: PrismaJson.ProductAssistantRunMetadata | null | undefined;
  outcome: RunOutcome;
  segmentStartedAt: Date;
  finishedAt: Date;
}): PrismaJson.ProductAssistantRunMetadata => {
  let previous = d.previous ?? {};
  let startedAt = previous.startedAt ?? d.segmentStartedAt.toISOString();
  let finishedAt = d.finishedAt.toISOString();
  let isFinal = d.outcome.status != 'waiting_for_user';
  let next = d.outcome.metadata;
  let costUsd =
    previous.costUsd !== undefined || next?.costUsd !== undefined
      ? (previous.costUsd ?? 0) + (next?.costUsd ?? 0)
      : undefined;

  return {
    ...previous,
    ...d.outcome.metadata,
    startedAt,
    completedAt: d.outcome.status == 'completed' ? finishedAt : undefined,
    failedAt: d.outcome.status == 'failed' ? finishedAt : undefined,
    cancelledAt: d.outcome.status == 'cancelled' ? finishedAt : undefined,
    error: d.outcome.error,
    usage: addUsage(previous.usage, d.outcome.usage),
    usageEvents: [...(previous.usageEvents ?? []), ...(next?.usageEvents ?? [])],
    compactions: [...(previous.compactions ?? []), ...(next?.compactions ?? [])],
    costUsd,
    refused: previous.refused || next?.refused ? true : undefined,
    activeDurationMs:
      (previous.activeDurationMs ?? 0) +
      (d.finishedAt.getTime() - d.segmentStartedAt.getTime()),
    durationMs: isFinal ? d.finishedAt.getTime() - new Date(startedAt).getTime() : undefined,
    finalSnapshotIndex: d.outcome.snapshotIndex ?? previous.finalSnapshotIndex
  };
};

export let persistRunResult = async (d: {
  run: ProductAssistantModelRun;
  requestOid: bigint;
  conversation: { oid: bigint; assistantOid: bigint; assistantInstanceOid: bigint };
  inputMessageOid: bigint;
  modelOid: bigint;
  existingAssistantMessageOid?: bigint;
  outcome: RunOutcome;
  cost: PrismaJson.ProductAssistantRunCost;
  segmentStartedAt: Date;
}) => {
  let finishedAt = new Date();
  let messageStatus = messageStatusFor[d.outcome.status];

  return await withTransaction(async tx => {
    let assistantMessage = d.existingAssistantMessageOid
      ? await tx.productAssistantMessage.update({
          where: { oid: d.existingAssistantMessageOid },
          data: {
            status: messageStatus,
            state: d.outcome.state,
            serialized: d.outcome.serialized
          }
        })
      : await tx.productAssistantMessage.create({
          data: {
            id: await ID.generateId('productAssistantMessage'),
            type: 'assistant',
            status: messageStatus,
            runOid: d.run.oid,
            requestOid: d.requestOid,
            assistantOid: d.conversation.assistantOid,
            assistantInstanceOid: d.conversation.assistantInstanceOid,
            parentMessageOid: d.inputMessageOid,
            modelOid: d.modelOid,
            state: d.outcome.state,
            serialized: d.outcome.serialized
          }
        });

    if (!d.existingAssistantMessageOid) {
      await tx.productAssistantConversationItem.create({
        data: {
          id: await ID.generateId('productAssistantConversationItem'),
          conversationOid: d.conversation.oid,
          messageOid: assistantMessage.oid
        }
      });
    }

    await tx.productAssistantRequest.update({
      where: { oid: d.requestOid },
      data: { status: d.outcome.status }
    });

    await tx.productAssistantModelRun.update({
      where: { oid: d.run.oid },
      data: {
        status: d.outcome.status,
        cost: addCosts(d.run.cost ?? zeroCost, d.cost),
        metadata: buildRunMetadata({
          previous: d.run.metadata,
          outcome: d.outcome,
          segmentStartedAt: d.segmentStartedAt,
          finishedAt
        })
      }
    });

    return assistantMessage;
  });
};
