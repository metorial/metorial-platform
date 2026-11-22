import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type {
  Instance,
  ProductAssistantConversation,
  ProductAssistantModel as PersistedModel,
  Project,
  ResourceActor
} from '@metorial/db';
import { db, ID, Prisma, withTransaction } from '@metorial/db';
import { attachmentReferencePart } from '../lib/attachments/model';
import type { AssistantAccess, Implementation } from '../lib/definitions';
import { getAssistantDefinition } from '../lib/definitions/assistantDefinition';
import { resolveAssistantRequestInput } from '../lib/definitions/conversationInput';
import { requestAssistantRunCancel } from '../lib/run/cancel';
import { assertAiChatAllowed } from '../lib/reducedSubprocessors';
import {
  applyApprovalToolResponses,
  applyHandoffToolResponses,
  denyOpenApprovals,
  getApprovalToolCalls,
  getHandoffToolCalls,
  getOpenApprovalToolCalls,
  getWaitingHandoffToolCalls,
  NEW_MESSAGE_DENIAL_REASON,
  type ApprovalToolResponse
} from '../lib/run';
import { listenToAssistantRunDeltas } from '../lib/run/redisDeltas';
import { createItemId, type AgentRunWireMessage } from '../lib/run/state';
import { generateAssistantConversationTitleQueue } from '../queues/generateConversationTitle';
import { processAssistantRequestQueue } from '../queues/processRequest';
import { type InputMessage, type MessagePart, type State } from '../types';
import { productAssistantConversationAttachmentService } from './attachment';
import {
  productAssistantConversationItemInclude,
  type ProductAssistantConversationItemWithMessage
} from './message';
import { productAssistantConversationParticipantService } from './participant';

let dashboardAssistantSlug = 'dashboard';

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

let inputMessageState = (input: { parts: MessagePart[] }) =>
  ({
    items: [
      {
        id: createItemId(),
        type: 'message',
        status: 'completed',
        message: {
          role: 'user',
          parts: input.parts
        }
      }
    ]
  }) satisfies State;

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
      await this.denyOpenApprovalsOfParent(tx, parentMessage);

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

      let request = await tx.productAssistantRequest.create({
        data: {
          id: await ID.generateId('productAssistantRequest'),
          status: 'pending',
          conversationOid: d.conversation.oid,
          assistantOid: d.conversation.assistantOid,
          assistantInstanceOid: d.conversation.assistantInstanceOid,
          modelOid: model.oid,
          messageOid: userMessage.oid,
          historySize: 100,
          input:
            requestInput === undefined ? undefined : (requestInput as Prisma.InputJsonValue),
          resourceActorOid: d.actor.oid
        }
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

    return result;
  }

  private async denyOpenApprovalsOfParent(
    tx: Pick<
      typeof db,
      'productAssistantMessage' | 'productAssistantRequest' | 'productAssistantModelRun'
    >,
    parentMessage: Awaited<
      ReturnType<ProductAssistantRequestServiceImpl['resolveParentMessage']>
    >
  ) {
    if (parentMessage.type != 'assistant' || parentMessage.status != 'waiting_for_user')
      return;

    let denied = denyOpenApprovals(parentMessage.state as State, NEW_MESSAGE_DENIAL_REASON);
    if (!denied.denied) return;

    let stillWaiting = getWaitingHandoffToolCalls(denied.state).length > 0;

    await tx.productAssistantMessage.update({
      where: { oid: parentMessage.oid },
      data: {
        state: denied.state,
        ...(stillWaiting ? {} : { status: 'completed' as const })
      }
    });

    if (stillWaiting) return;

    if (parentMessage.requestOid) {
      await tx.productAssistantRequest.update({
        where: { oid: parentMessage.requestOid },
        data: { status: 'completed' }
      });
    }

    if (parentMessage.runOid) {
      await tx.productAssistantModelRun.update({
        where: { oid: parentMessage.runOid },
        data: { status: 'completed' }
      });
    }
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
      applied.remaining.length == 0 && getWaitingHandoffToolCalls(applied.state).length == 0;

    let updatedItem = await this.persistWaitingState({
      item,
      state: applied.state,
      shouldResume
    });

    if (shouldResume) {
      await processAssistantRequestQueue.add({
        assistantRequestId: message.request.id,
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

  async respondToAssistantHandoffs(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversation: ProductAssistantConversation;
    input: {
      messageId: string;
      responses: Array<{
        toolCallId: string;
        output: unknown;
      }>;
    };
  }) {
    assertAiChatAllowed(d.project);

    if (!d.input.responses.length) {
      throw new ServiceError(
        badRequestError({
          message: 'At least one handoff response is required.'
        })
      );
    }

    let item = await db.productAssistantConversationItem.findFirst({
      where: {
        conversationOid: d.conversation.oid,
        message: {
          id: d.input.messageId
        }
      },
      include: productAssistantConversationItemInclude
    });
    if (!item) throw new ServiceError(notFoundError('assistant_message', d.input.messageId));

    this.ensureScope({
      project: d.project,
      instance: d.instance,
      actor: d.actor,
      conversation: d.conversation
    });

    let message = item.message;
    if (!message.request || message.status != 'waiting_for_user') {
      throw new ServiceError(
        badRequestError({
          message: 'Assistant message is not waiting for handoff responses.'
        })
      );
    }
    if (message.request.status != 'waiting_for_user') {
      throw new ServiceError(
        badRequestError({
          message: 'Assistant request is not waiting for handoff responses.'
        })
      );
    }

    let currentState = message.state as State;
    let waitingBefore = getWaitingHandoffToolCalls(currentState);
    if (!waitingBefore.length) {
      throw new ServiceError(
        badRequestError({
          message: 'Assistant message has no waiting handoff tool calls.'
        })
      );
    }

    let applied: ReturnType<typeof applyHandoffToolResponses>;
    try {
      applied = applyHandoffToolResponses(currentState, d.input.responses);
    } catch (error) {
      throw new ServiceError(
        badRequestError({
          message: error instanceof Error ? error.message : 'Invalid handoff response.'
        })
      );
    }

    let shouldResume =
      applied.remaining.length == 0 && getOpenApprovalToolCalls(applied.state).length == 0;
    let waitingBeforeIds = new Set(waitingBefore.map(({ call }) => call.id));
    let handoffById = new Map(
      getHandoffToolCalls(applied.state).map(({ toolName, call }) => [
        call.id,
        { toolName, call }
      ])
    );
    let resumeResponses = [...waitingBeforeIds].map(toolCallId => {
      let handoff = handoffById.get(toolCallId)!;
      return {
        toolCallId,
        toolName: handoff.toolName,
        output: handoff.call.output
      };
    });

    let updatedItem = await this.persistWaitingState({
      item,
      state: applied.state,
      shouldResume
    });

    if (shouldResume) {
      await processAssistantRequestQueue.add({
        assistantRequestId: message.request.id,
        handoffResponses: resumeResponses,
        approvalResponses: getApprovalDecisionResponses(applied.state)
      });
    }

    return updatedItem;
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
    this.ensureScope({
      project: d.project,
      instance: d.instance,
      actor: d.actor,
      conversation: d.conversation
    });

    let item = await db.productAssistantConversationItem.findFirst({
      where: {
        conversationOid: d.conversation.oid,
        message: {
          id: d.input.messageId
        }
      },
      include: productAssistantConversationItemInclude
    });
    if (!item) throw new ServiceError(notFoundError('assistant_message', d.input.messageId));

    let request =
      item.message.request ??
      (await db.productAssistantRequest.findFirst({
        where: {
          messageOid: item.message.oid
        }
      }));
    if (!request)
      throw new ServiceError(notFoundError('assistant_request', d.input.messageId));

    if (request.status == 'pending') {
      await requestAssistantRunCancel({ requestId: request.id });
    }

    return item;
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
