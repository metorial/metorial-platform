import { badRequestError, conflictError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type {
  Instance,
  ProductAssistantConversation,
  ProductAssistantMessage,
  ProductAssistantModel as PersistedModel,
  Project,
  ResourceActor
} from '@metorial/db';
import { db, ID, Prisma, withTransaction } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { drainConversationQueue } from '../internal/drainQueue';
import { attachmentReferencePart } from '../lib/attachments/model';
import type { AssistantAccess, Implementation } from '../lib/definitions';
import { getAssistantDefinition } from '../lib/definitions/assistantDefinition';
import { resolveAssistantRequestInput } from '../lib/definitions/conversationInput';
import { requestAssistantRunCancel } from '../lib/run/cancel';
import { assertAiChatAllowed } from '../lib/reducedSubprocessors';
import {
  applyApprovalToolResponses,
  applyClientToolResponses,
  collectClientToolResults,
  denyOpenApprovals,
  dismissWaitingClientToolCalls,
  getApprovalToolCalls,
  getOpenApprovalToolCalls,
  getWaitingClientToolCalls,
  NEW_MESSAGE_DENIAL_REASON,
  type ApprovalToolResponse,
  type ClientToolResponse
} from '../lib/run';
import { listenToAssistantRunDeltas } from '../lib/run/redisDeltas';
import { createItemId, type AgentRunWireMessage } from '../lib/run/state';
import { generateAssistantConversationTitleQueue } from '../queues/generateConversationTitle';
import { processAssistantRequestQueue } from '../queues/processRequest';
import {
  type InputMessage,
  type MessagePart,
  type QuestionAnswer,
  type State
} from '../types';
import { productAssistantConversationAttachmentService } from './attachment';
import {
  productAssistantConversationItemInclude,
  type ProductAssistantConversationItemWithMessage
} from './message';
import { productAssistantConversationParticipantService } from './participant';

let dashboardAssistantSlug = 'dashboard';

let activeRequestStatuses = ['pending', 'waiting_for_user'] as const;

let serializeInputMessage = (input: {
  parts: MessagePart[];
}): PrismaJson.ProductAssistantMessageSerializedContent => ({
  b: 'ai-sdk-1',
  messages: [
    [
      Date.now(),
      {
        role: 'user',
        content: input.parts.map(part => {
          if (part.type == 'text') {
            return {
              type: 'text',
              text: part.text
            };
          }

          if (part.type == 'attachment') return attachmentReferencePart(part);

          return {
            type: 'file',
            filename: part.filename,
            mediaType: part.mediaType,
            data: part.data
          };
        })
      }
    ]
  ]
});

let inputMessageState = (input: { parts: MessagePart[] }) => {
  let timestamp = new Date().toISOString();

  return {
    items: [
      {
        id: createItemId(),
        type: 'message',
        status: 'completed',
        message: {
          role: 'user',
          parts: input.parts
        },
        startedAt: timestamp,
        completedAt: timestamp
      }
    ]
  } satisfies State;
};

let appendToolResults = (
  serialized: PrismaJson.ProductAssistantMessageSerializedContent,
  results: Array<{ toolCallId: string; toolName: string; output: unknown }>
): PrismaJson.ProductAssistantMessageSerializedContent => {
  if (!results.length) return serialized;

  let lastTimestamp = serialized.messages.reduce((max, [ts]) => Math.max(max, ts), 0);

  return {
    ...serialized,
    messages: [
      ...serialized.messages,
      [
        Math.max(Date.now(), lastTimestamp + 1),
        {
          role: 'tool',
          content: results.map(result => ({
            type: 'tool-result',
            toolCallId: result.toolCallId,
            toolName: result.toolName,
            output: {
              type: 'json',
              value: JSON.parse(JSON.stringify(result.output ?? null))
            }
          }))
        }
      ]
    ]
  };
};

export let productAssistantRequestInclude = {
  resourceActor: true,
  conversation: true,
  assistant: true,
  assistantInstance: true,
  model: {
    include: {
      provider: true
    }
  },
  message: true,
  runs: {
    orderBy: {
      oid: 'desc'
    }
  }
} satisfies Prisma.ProductAssistantRequestInclude;

export type ProductAssistantRequestWithRelations = Prisma.ProductAssistantRequestGetPayload<{
  include: typeof productAssistantRequestInclude;
}>;

let chooseModel = (d: {
  implementation: Implementation;
  modelId?: string;
}): PersistedModel => {
  if (!d.modelId) return d.implementation.defaultModel._persisted;

  let model = d.implementation.availableModels.find(
    model =>
      model.slug == d.modelId ||
      model.name == d.modelId ||
      model._persisted.id == d.modelId ||
      model._persisted.slug == d.modelId
  );

  if (!model) throw new ServiceError(notFoundError('model', d.modelId));

  return model._persisted;
};

let getApprovalDecisionResponses = (state: State) =>
  getApprovalToolCalls(state).flatMap(({ call }) =>
    call.approval.decision
      ? [
          {
            toolCallId: call.id,
            decision: call.approval.decision,
            reason: call.approval.reason
          }
        ]
      : []
  );

let getRequestDefaultModelId = (requestInput: unknown) => {
  if (!requestInput || typeof requestInput != 'object') return undefined;

  let modelId = (requestInput as { defaultModelId?: unknown }).defaultModelId;
  return typeof modelId == 'string' ? modelId : undefined;
};

class ProductAssistantRequestServiceImpl {
  private ensureScope(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversation: ProductAssistantConversation;
  }) {
    productAssistantConversationParticipantService.assertConversationAccess(d);
  }

  private async assertProjectNotDeleting(d: {
    conversation: Pick<ProductAssistantConversation, 'id' | 'assistantProjectOid'>;
  }) {
    if (d.conversation.assistantProjectOid === null) return;

    let assistantProject = await db.productAssistantProject.findUnique({
      where: { oid: d.conversation.assistantProjectOid },
      select: { status: true }
    });

    if (assistantProject?.status == 'deleting') {
      throw new ServiceError(notFoundError('assistant_conversation', d.conversation.id));
    }
  }

  private async resolveParentMessage(d: {
    conversation: ProductAssistantConversation;
    parentMessageId?: string;
  }) {
    let item = await db.productAssistantConversationItem.findFirst({
      where: {
        conversationOid: d.conversation.oid,
        message: d.parentMessageId
          ? {
              id: d.parentMessageId
            }
          : undefined
      },
      include: {
        message: true
      },
      orderBy: {
        oid: 'desc'
      }
    });

    if (!item) {
      throw new ServiceError(
        notFoundError(
          'assistant_message',
          d.parentMessageId ?? d.conversation.rootMessageOid.toString()
        )
      );
    }

    return item.message;
  }

  private async resolveInputMessage(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversation: ProductAssistantConversation;
    assistantSlug: string;
    input: InputMessage;
  }): Promise<{ parts: MessagePart[] }> {
    if (
      d.assistantSlug == dashboardAssistantSlug &&
      d.input.parts.some(part => part.type == 'file')
    ) {
      throw new ServiceError(
        badRequestError({
          message:
            'This assistant does not accept inline files. Upload the file and add it with an attachment part.'
        })
      );
    }

    let attachmentIds = d.input.parts.flatMap(part =>
      part.type == 'attachment' ? [part.attachmentId] : []
    );
    if (!attachmentIds.length) return { parts: d.input.parts as MessagePart[] };

    let attachments = new Map(
      (
        await productAssistantConversationAttachmentService.resolveForMessage({
          project: d.project,
          instance: d.instance,
          actor: d.actor,
          conversation: d.conversation,
          attachmentIds
        })
      ).map(attachment => [attachment.id, attachment])
    );

    return {
      parts: d.input.parts.map((part): MessagePart => {
        if (part.type != 'attachment') return part;

        let attachment = attachments.get(part.attachmentId)!;

        return {
          type: 'attachment',
          attachmentId: attachment.id,
          name: attachment.name,
          mediaType: attachment.mediaType,
          kind: attachment.kind,
          size: attachment.byteSize
        };
      })
    };
  }

  private async getImplementation(conversation: ProductAssistantConversation) {
    let assistant = await db.productAssistant.findUnique({
      where: {
        oid: conversation.assistantOid
      },
      include: {
        implementation: true
      }
    });
    if (!assistant) {
      throw new ServiceError(notFoundError('assistant', conversation.assistantOid.toString()));
    }

    let definition = await getAssistantDefinition(assistant.implementation.slug);
    return definition.implementation;
  }

  async getActiveAssistantRequest(d: {
    conversation: ProductAssistantConversation;
    client?: typeof db | Prisma.TransactionClient;
  }) {
    let client = d.client ?? db;

    return await client.productAssistantRequest.findFirst({
      where: {
        conversationOid: d.conversation.oid,
        status: { in: [...activeRequestStatuses] }
      },
      include: productAssistantRequestInclude,
      orderBy: {
        oid: 'desc'
      }
    });
  }

  private async assertNoRunningRequest(d: {
    conversation: ProductAssistantConversation;
    client?: typeof db | Prisma.TransactionClient;
  }) {
    let active = await this.getActiveAssistantRequest(d);
    if (active?.status != 'pending') return;

    throw new ServiceError(
      conflictError({
        message: 'The assistant is still working on a response. Queue your message instead.'
      })
    );
  }

  private async createRequestForMessage(d: {
    tx: Prisma.TransactionClient;
    conversation: ProductAssistantConversation;
    actor: ResourceActor;
    userMessage: ProductAssistantMessage;
    model: PersistedModel;
    requestInput?: unknown;
  }) {
    return await d.tx.productAssistantRequest.create({
      data: {
        id: await ID.generateId('productAssistantRequest'),
        status: 'pending',
        conversationOid: d.conversation.oid,
        assistantOid: d.conversation.assistantOid,
        assistantInstanceOid: d.conversation.assistantInstanceOid,
        modelOid: d.model.oid,
        messageOid: d.userMessage.oid,
        historySize: 100,
        input:
          d.requestInput === undefined || d.requestInput === null
            ? undefined
            : (d.requestInput as Prisma.InputJsonValue),
        resourceActorOid: d.actor.oid
      }
    });
  }

  async getAssistantRequestById(d: { requestId: string }) {
    let request = await db.productAssistantRequest.findFirst({
      where: {
        id: d.requestId
      },
      include: productAssistantRequestInclude
    });
    if (!request) {
      throw new ServiceError(notFoundError('assistant_request', d.requestId));
    }

    return request;
  }

  async lookupAssistantRequest(d: { requestId: string }) {
    let request = await db.productAssistantRequest.findFirst({
      where: {
        id: d.requestId
      },
      include: productAssistantRequestInclude
    });
    if (!request) {
      throw new ServiceError(notFoundError('assistant_request', d.requestId));
    }

    let instance = await db.instance.findUniqueOrThrow({
      where: {
        oid: request.conversation.instanceOid
      },
      include: {
        organization: true,
        project: true
      }
    });

    return {
      request,
      instance,
      organization: instance.organization
    };
  }

  private async waitForAssistantRequestRunId(d: {
    request: ProductAssistantRequestWithRelations;
    signal?: AbortSignal;
    pollIntervalMs?: number;
    timeoutMs?: number;
  }) {
    let pollIntervalMs = d.pollIntervalMs ?? 100;
    let timeoutMs = d.timeoutMs ?? 15_000;
    let startedAt = Date.now();

    while (true) {
      if (d.signal?.aborted) {
        throw new Error('Assistant request delta listener aborted');
      }

      let latest = await db.productAssistantRequest.findUnique({
        where: {
          oid: d.request.oid
        },
        include: productAssistantRequestInclude
      });
      if (!latest) {
        throw new ServiceError(notFoundError('assistant_request', d.request.id));
      }

      let runId = latest.runs[0]?.id;
      if (runId) return runId;

      if (Date.now() - startedAt >= timeoutMs) {
        throw new Error(`Timed out waiting for assistant run for request ${d.request.id}`);
      }

      await new Promise<void>((resolve, reject) => {
        let timeout = setTimeout(() => {
          cleanup();
          resolve();
        }, pollIntervalMs);

        let onAbort = () => {
          cleanup();
          reject(new Error('Assistant request delta listener aborted'));
        };

        let cleanup = () => {
          clearTimeout(timeout);
          d.signal?.removeEventListener('abort', onAbort);
        };

        d.signal?.addEventListener('abort', onAbort, { once: true });
      });
    }
  }

  async createAssistantRequest(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    access?: AssistantAccess;
    conversation: ProductAssistantConversation;
    input: {
      message: InputMessage;
      parentMessageId?: string;
      modelId?: string;
      context?: unknown;
    };
  }) {
    assertAiChatAllowed(d.project);
    await this.assertProjectNotDeleting({ conversation: d.conversation });

    let parentMessage = await this.resolveParentMessage({
      conversation: d.conversation,
      parentMessageId: d.input.parentMessageId
    });

    let assistant = await db.productAssistant.findUnique({
      where: {
        oid: d.conversation.assistantOid
      },
      include: {
        implementation: true
      }
    });
    if (!assistant) {
      throw new ServiceError(
        notFoundError('assistant', d.conversation.assistantOid.toString())
      );
    }

    let assistantInstance = await db.productAssistantInstance.findUniqueOrThrow({
      where: {
        oid: d.conversation.assistantInstanceOid
      }
    });

    let message = await this.resolveInputMessage({
      project: d.project,
      instance: d.instance,
      actor: d.actor,
      conversation: d.conversation,
      assistantSlug: assistant.implementation.slug,
      input: d.input.message
    });

    let definition = await getAssistantDefinition(assistant.implementation.slug);
    let requestInput = await resolveAssistantRequestInput({
      project: d.project,
      instance: d.instance,
      actor: d.actor,
      access: d.access,
      assistant,
      assistantInstance,
      assistantImplementation: definition.implementation,
      conversationInput: d.conversation.input,
      rawInput: d.input.context
    });

    let model = chooseModel({
      implementation: definition.implementation,
      modelId: d.input.modelId ?? getRequestDefaultModelId(requestInput)
    });

    let shouldGenerateTitle = !d.conversation.title?.trim();
    let result = await withTransaction(async tx => {
      this.ensureScope({
        project: d.project,
        instance: d.instance,
        actor: d.actor,
        conversation: d.conversation
      });

      await this.assertProjectNotDeleting({ conversation: d.conversation });
      await this.assertNoRunningRequest({ conversation: d.conversation, client: tx });
      await this.dismissWaitingRequestsOfConversation(tx, d.conversation);

      let userMessage = await tx.productAssistantMessage.create({
        data: {
          id: await ID.generateId('productAssistantMessage'),
          type: 'user',
          assistantOid: d.conversation.assistantOid,
          assistantInstanceOid: d.conversation.assistantInstanceOid,
          parentMessageOid: parentMessage.oid,
          modelOid: model.oid,
          state: inputMessageState(message),
          serialized: serializeInputMessage(message)
        }
      });

      let request = await this.createRequestForMessage({
        tx,
        conversation: d.conversation,
        actor: d.actor,
        userMessage,
        model,
        requestInput
      });

      userMessage = await tx.productAssistantMessage.update({
        where: {
          oid: userMessage.oid
        },
        data: {
          requestOid: request.oid
        }
      });

      let item = await tx.productAssistantConversationItem.create({
        data: {
          id: await ID.generateId('productAssistantConversationItem'),
          conversationOid: d.conversation.oid,
          messageOid: userMessage.oid
        },
        include: productAssistantConversationItemInclude
      });

      if (shouldGenerateTitle) {
        let userMessageCount = await tx.productAssistantConversationItem.count({
          where: {
            conversationOid: d.conversation.oid,
            message: {
              type: 'user'
            }
          }
        });

        shouldGenerateTitle = userMessageCount == 1;
      }

      return {
        request,
        userMessage,
        item,
        shouldGenerateTitle
      };
    });

    await processAssistantRequestQueue.add({
      assistantRequestId: result.request.id
    });
    if (result.shouldGenerateTitle) {
      await generateAssistantConversationTitleQueue.add({
        conversationId: d.conversation.id,
        messageId: result.userMessage.id
      });
    }

    await Fabric.fire('assistant.request.created:after', {
      request: { id: result.request.id, input: result.request.input },
      conversation: { id: d.conversation.id, origin: d.conversation.origin }
    });

    return result;
  }

  private async dismissWaitingRequestsOfConversation(
    tx: Prisma.TransactionClient,
    conversation: ProductAssistantConversation
  ) {
    let waiting = await tx.productAssistantRequest.findMany({
      where: {
        conversationOid: conversation.oid,
        status: 'waiting_for_user'
      },
      select: { oid: true }
    });

    for (let request of waiting) {
      await this.dismissWaitingRequest({ requestOid: request.oid, client: tx });
    }
  }

  async regenerateAssistantMessage(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversation: ProductAssistantConversation;
    input: {
      messageId: string;
      modelId?: string;
    };
  }) {
    assertAiChatAllowed(d.project);
    await this.assertProjectNotDeleting({ conversation: d.conversation });

    let item = await db.productAssistantConversationItem.findFirst({
      where: {
        conversationOid: d.conversation.oid,
        message: { id: d.input.messageId }
      },
      include: {
        message: {
          include: {
            parentMessage: {
              include: { request: true }
            }
          }
        }
      }
    });
    if (!item) throw new ServiceError(notFoundError('assistant_message', d.input.messageId));

    let userMessage = item.message.parentMessage;
    if (item.message.type != 'assistant' || userMessage?.type != 'user') {
      throw new ServiceError(
        badRequestError({ message: 'Only assistant replies can be regenerated.' })
      );
    }

    let model = chooseModel({
      implementation: await this.getImplementation(d.conversation),
      modelId: d.input.modelId
    });

    let request = await withTransaction(async tx => {
      this.ensureScope({
        project: d.project,
        instance: d.instance,
        actor: d.actor,
        conversation: d.conversation
      });
      await this.assertNoRunningRequest({ conversation: d.conversation, client: tx });
      await this.dismissWaitingRequestsOfConversation(tx, d.conversation);

      return await this.createRequestForMessage({
        tx,
        conversation: d.conversation,
        actor: d.actor,
        userMessage,
        model,
        requestInput: userMessage.request?.input
      });
    });

    await processAssistantRequestQueue.add({
      assistantRequestId: request.id
    });

    let userItem = await db.productAssistantConversationItem.findFirstOrThrow({
      where: {
        conversationOid: d.conversation.oid,
        messageOid: userMessage.oid
      },
      include: productAssistantConversationItemInclude
    });

    return { request, item: userItem };
  }

  async respondToApprovals(d: {
    conversation: ProductAssistantConversation;
    message: { id: string };
    actor: ResourceActor;
    responses: ApprovalToolResponse[];
    project?: Project;
    instance?: Instance;
  }) {
    if (!d.responses.length) {
      throw new ServiceError(
        badRequestError({
          message: 'At least one approval response is required.'
        })
      );
    }

    let project =
      d.project ??
      (await db.project.findUniqueOrThrow({ where: { oid: d.conversation.projectOid } }));
    let instance =
      d.instance ??
      (await db.instance.findUniqueOrThrow({ where: { oid: d.conversation.instanceOid } }));

    assertAiChatAllowed(project);
    this.ensureScope({ project, instance, actor: d.actor, conversation: d.conversation });

    let item = await db.productAssistantConversationItem.findFirst({
      where: {
        conversationOid: d.conversation.oid,
        message: {
          id: d.message.id
        }
      },
      include: productAssistantConversationItemInclude
    });
    if (!item) throw new ServiceError(notFoundError('assistant_message', d.message.id));

    let message = item.message;
    if (!message.request || message.status != 'waiting_for_user') {
      throw new ServiceError(
        badRequestError({
          message: 'Assistant message is not waiting for approval responses.'
        })
      );
    }
    if (message.request.status != 'waiting_for_user') {
      throw new ServiceError(
        badRequestError({
          message: 'Assistant request is not waiting for approval responses.'
        })
      );
    }

    let applied: ReturnType<typeof applyApprovalToolResponses>;
    try {
      applied = applyApprovalToolResponses(message.state as State, d.responses);
    } catch (error) {
      throw new ServiceError(
        badRequestError({
          message: error instanceof Error ? error.message : 'Invalid approval response.'
        })
      );
    }

    let shouldResume =
      applied.remaining.length == 0 && getWaitingClientToolCalls(applied.state).length == 0;

    let updatedItem = await this.persistWaitingState({
      item,
      state: applied.state,
      shouldResume
    });

    if (shouldResume) {
      await processAssistantRequestQueue.add({
        assistantRequestId: message.request.id,
        handoffResponses: collectClientToolResults(applied.state, message.serialized),
        approvalResponses: getApprovalDecisionResponses(applied.state)
      });
    }

    return updatedItem;
  }

  private async persistWaitingState(d: {
    item: ProductAssistantConversationItemWithMessage;
    state: State;
    shouldResume: boolean;
  }) {
    let message = d.item.message;
    let status = d.shouldResume ? ('pending' as const) : ('waiting_for_user' as const);

    return await withTransaction(async tx => {
      await tx.productAssistantMessage.update({
        where: { oid: message.oid },
        data: { status, state: d.state }
      });

      await tx.productAssistantRequest.update({
        where: { oid: message.request!.oid },
        data: { status }
      });

      if (message.run) {
        await tx.productAssistantModelRun.update({
          where: { oid: message.run.oid },
          data: { status }
        });
      }

      return await tx.productAssistantConversationItem.findUniqueOrThrow({
        where: { oid: d.item.oid },
        include: productAssistantConversationItemInclude
      });
    });
  }

  private async findWaitingMessage(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversation: ProductAssistantConversation;
    messageId: string;
  }) {
    let item = await db.productAssistantConversationItem.findFirst({
      where: {
        conversationOid: d.conversation.oid,
        message: {
          id: d.messageId
        }
      },
      include: productAssistantConversationItemInclude
    });
    if (!item) throw new ServiceError(notFoundError('assistant_message', d.messageId));

    this.ensureScope(d);

    let message = item.message;
    if (
      !message.request ||
      message.status != 'waiting_for_user' ||
      message.request.status != 'waiting_for_user'
    ) {
      throw new ServiceError(
        badRequestError({
          message: 'Assistant message is not waiting for a response.'
        })
      );
    }

    return { item, message, request: message.request };
  }

  private async resolveClientTools(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversation: ProductAssistantConversation;
    messageId: string;
    responses: ClientToolResponse[];
  }) {
    assertAiChatAllowed(d.project);

    let { item, message, request } = await this.findWaitingMessage(d);

    let currentState = message.state as State;
    if (!getWaitingClientToolCalls(currentState).length) {
      throw new ServiceError(
        badRequestError({
          message: 'Assistant message has no tool calls waiting for a response.'
        })
      );
    }

    let applied: ReturnType<typeof applyClientToolResponses>;
    try {
      applied = applyClientToolResponses(currentState, d.responses);
    } catch (error) {
      throw new ServiceError(
        badRequestError({
          message: error instanceof Error ? error.message : 'Invalid tool response.'
        })
      );
    }

    let shouldResume =
      applied.remaining.length == 0 && getOpenApprovalToolCalls(applied.state).length == 0;

    let updatedItem = await this.persistWaitingState({
      item,
      state: applied.state,
      shouldResume
    });

    if (shouldResume) {
      await processAssistantRequestQueue.add({
        assistantRequestId: request.id,
        handoffResponses: collectClientToolResults(applied.state, message.serialized),
        approvalResponses: getApprovalDecisionResponses(applied.state)
      });
    }

    return updatedItem;
  }

  async respondToAssistantHandoffs(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversation: ProductAssistantConversation;
    input: {
      messageId: string;
      responses: ClientToolResponse[];
    };
  }) {
    if (!d.input.responses.length) {
      throw new ServiceError(
        badRequestError({
          message: 'At least one handoff response is required.'
        })
      );
    }

    return await this.resolveClientTools({
      ...d,
      messageId: d.input.messageId,
      responses: d.input.responses
    });
  }

  async answerAssistantQuestions(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversation: ProductAssistantConversation;
    input: {
      messageId: string;
      toolCallId?: string;
      answers: Record<string, QuestionAnswer>;
    };
  }) {
    let { message } = await this.findWaitingMessage({
      ...d,
      messageId: d.input.messageId
    });

    let question = getWaitingClientToolCalls(message.state as State).find(
      call =>
        call.kind == 'question' &&
        (!d.input.toolCallId || call.toolCallId == d.input.toolCallId)
    );
    if (!question) {
      throw new ServiceError(
        badRequestError({ message: 'Assistant message has no question waiting for answers.' })
      );
    }

    return await this.resolveClientTools({
      ...d,
      messageId: d.input.messageId,
      responses: [{ toolCallId: question.toolCallId, output: { answers: d.input.answers } }]
    });
  }

  async cancelAssistantRequest(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversation: ProductAssistantConversation;
    input: {
      messageId: string;
    };
  }) {
    this.ensureScope(d);

    let item = await db.productAssistantConversationItem.findFirst({
      where: {
        conversationOid: d.conversation.oid,
        message: { id: d.input.messageId }
      },
      include: {
        message: {
          include: {
            request: true,
            childRequests: { orderBy: { oid: 'desc' }, take: 1 }
          }
        }
      }
    });
    if (!item) throw new ServiceError(notFoundError('assistant_message', d.input.messageId));

    let request =
      item.message.type == 'user'
        ? (item.message.childRequests[0] ?? item.message.request)
        : item.message.request;
    if (!request) {
      throw new ServiceError(notFoundError('assistant_request', d.input.messageId));
    }

    if (request.status == 'waiting_for_user') {
      await withTransaction(
        async tx => await this.dismissWaitingRequest({ requestOid: request.oid, client: tx })
      );
      await drainConversationQueue({ conversationOid: d.conversation.oid });
    } else if (request.status == 'pending') {
      await this.cancelPendingRequest({ requestOid: request.oid });
    }

    return await db.productAssistantConversationItem.findUniqueOrThrow({
      where: { oid: item.oid },
      include: productAssistantConversationItemInclude
    });
  }

  async cancelActiveAssistantRequest(d: { conversation: ProductAssistantConversation }) {
    let active = await this.getActiveAssistantRequest({ conversation: d.conversation });
    if (!active) return null;

    if (active.status == 'waiting_for_user') {
      await withTransaction(
        async tx => await this.dismissWaitingRequest({ requestOid: active.oid, client: tx })
      );
      return { status: 'dismissed' as const };
    }

    await this.cancelPendingRequest({ requestOid: active.oid });
    return { status: 'cancelling' as const };
  }

  private async cancelPendingRequest(d: { requestOid: bigint }) {
    let cancelled = await db.productAssistantRequest.updateMany({
      where: { oid: d.requestOid, status: 'pending' },
      data: { status: 'cancelled' }
    });

    let request = await db.productAssistantRequest.findUniqueOrThrow({
      where: { oid: d.requestOid },
      include: { runs: { orderBy: { oid: 'desc' }, take: 1 } }
    });

    if (!cancelled.count) {
      await drainConversationQueue({ conversationOid: request.conversationOid });
      return;
    }

    await requestAssistantRunCancel({ requestId: request.id });
    if (request.runs.length) return;

    let conversation = await db.productAssistantConversation.findUniqueOrThrow({
      where: { oid: request.conversationOid }
    });

    await withTransaction(async tx => {
      let message = await tx.productAssistantMessage.create({
        data: {
          id: await ID.generateId('productAssistantMessage'),
          type: 'assistant',
          status: 'cancelled',
          requestOid: request.oid,
          assistantOid: conversation.assistantOid,
          assistantInstanceOid: conversation.assistantInstanceOid,
          parentMessageOid: request.messageOid,
          modelOid: request.modelOid,
          state: { items: [] } satisfies State,
          serialized: { b: 'ai-sdk-1', messages: [] }
        }
      });

      await tx.productAssistantConversationItem.create({
        data: {
          id: await ID.generateId('productAssistantConversationItem'),
          conversationOid: conversation.oid,
          messageOid: message.oid
        }
      });
    });

    await drainConversationQueue({ conversationOid: conversation.oid });
  }

  private async dismissWaitingRequest(d: {
    requestOid: bigint;
    client: Prisma.TransactionClient;
  }) {
    let message = await d.client.productAssistantMessage.findFirst({
      where: {
        requestOid: d.requestOid,
        type: 'assistant'
      },
      include: { run: true },
      orderBy: { oid: 'desc' }
    });
    if (!message) {
      await d.client.productAssistantRequest.update({
        where: { oid: d.requestOid },
        data: { status: 'cancelled' }
      });
      return;
    }

    let denied = denyOpenApprovals(message.state as State, NEW_MESSAGE_DENIAL_REASON);
    let dismissed = dismissWaitingClientToolCalls(denied.state);
    let nextState = dismissed.state;
    let results = collectClientToolResults(nextState, message.serialized);
    let cancelledAt = new Date().toISOString();

    await d.client.productAssistantMessage.update({
      where: { oid: message.oid },
      data: {
        status: 'cancelled',
        state: nextState,
        serialized: appendToolResults(message.serialized, results)
      }
    });

    await d.client.productAssistantRequest.update({
      where: { oid: d.requestOid },
      data: { status: 'cancelled' }
    });

    if (message.run) {
      await d.client.productAssistantModelRun.update({
        where: { oid: message.run.oid },
        data: {
          status: 'cancelled',
          metadata: {
            ...message.run.metadata,
            cancelledAt
          }
        }
      });
    }
  }

  async listenToAssistantRequestDeltas(d: {
    requestId: string;
    signal?: AbortSignal;
    pollIntervalMs?: number;
    runWaitTimeoutMs?: number;
    snapshotWaitTimeoutMs?: number;
    onMessage: (message: AgentRunWireMessage) => void | Promise<void>;
    onError?: (error: Error) => void | Promise<void>;
    onDone?: (message: {
      status: 'completed' | 'waiting_for_user' | 'cancelled' | 'failed';
    }) => void | Promise<void>;
  }) {
    let request = await this.getAssistantRequestById({ requestId: d.requestId });
    let runId =
      request.runs[0]?.id ??
      (await this.waitForAssistantRequestRunId({
        request,
        signal: d.signal,
        pollIntervalMs: d.pollIntervalMs,
        timeoutMs: d.runWaitTimeoutMs
      }));

    return await listenToAssistantRunDeltas({
      runId,
      signal: d.signal,
      snapshotWaitTimeoutMs: d.snapshotWaitTimeoutMs,
      onMessage: d.onMessage,
      onError: d.onError,
      onDone: d.onDone
    });
  }
}

export let productAssistantRequestService = Service.create(
  'productAssistantRequestService',
  () => new ProductAssistantRequestServiceImpl()
).build();
