import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type {
  Instance,
  ProductAssistantConversation,
  Project,
  ResourceActor
} from '@metorial/db';
import { db, ID, Prisma } from '@metorial/db';
import { drainConversationQueue } from '../internal/drainQueue';
import type { AssistantAccess } from '../lib/definitions';
import { serializeAssistantAccess } from '../lib/definitions/access';
import { getAssistantDefinition } from '../lib/definitions/assistantDefinition';
import { assertAiChatAllowed } from '../lib/reducedSubprocessors';
import { publishConversationQueueChanged } from '../lib/run/queueEvents';
import type { InputMessage } from '../types';
import { productAssistantConversationParticipantService } from './participant';
import { productAssistantRequestService } from './request';

let maxQueuedMessagesPerActor = 20;

export let productAssistantQueuedMessageInclude = {
  conversation: true,
  model: {
    include: {
      provider: true
    }
  }
} satisfies Prisma.ProductAssistantQueuedMessageInclude;

export type ProductAssistantQueuedMessageWithRelations =
  Prisma.ProductAssistantQueuedMessageGetPayload<{
    include: typeof productAssistantQueuedMessageInclude;
  }>;

type QueueScope = {
  project: Project;
  instance: Instance;
  actor: ResourceActor;
  conversation: ProductAssistantConversation;
};

class ProductAssistantQueueServiceImpl {
  private async ensureScope(d: QueueScope) {
    await productAssistantConversationParticipantService.assertConversationAccess({
      project: d.project,
      instance: d.instance,
      conversation: d.conversation,
      actor: d.actor
    });
  }

  private async resolveModelOid(d: {
    conversation: ProductAssistantConversation;
    modelId?: string;
  }) {
    if (!d.modelId) return null;

    let assistant = await db.productAssistant.findUniqueOrThrow({
      where: { oid: d.conversation.assistantOid },
      include: { implementation: true }
    });
    let definition = await getAssistantDefinition(assistant.implementation.slug);
    let model = definition.implementation.availableModels.find(
      model =>
        model.slug == d.modelId ||
        model._persisted.id == d.modelId ||
        model._persisted.slug == d.modelId
    );
    if (!model) throw new ServiceError(notFoundError('model', d.modelId));

    return model._persisted.oid;
  }

  private async getOwnQueuedMessage(d: QueueScope & { queuedMessageId: string }) {
    let queuedMessage = await db.productAssistantQueuedMessage.findFirst({
      where: {
        id: d.queuedMessageId,
        conversationOid: d.conversation.oid,
        resourceActorOid: d.actor.oid
      },
      include: productAssistantQueuedMessageInclude
    });
    if (!queuedMessage) {
      throw new ServiceError(notFoundError('assistant_queued_message', d.queuedMessageId));
    }

    return queuedMessage;
  }

  private async drainIfIdle(conversation: ProductAssistantConversation) {
    let active = await productAssistantRequestService.getActiveAssistantRequest({
      conversation
    });
    if (active) return;

    await drainConversationQueue({ conversationOid: conversation.oid });
  }

  async listQueuedMessages(d: QueueScope) {
    await this.ensureScope(d);

    return await db.productAssistantQueuedMessage.findMany({
      where: {
        conversationOid: d.conversation.oid,
        resourceActorOid: d.actor.oid
      },
      include: productAssistantQueuedMessageInclude,
      orderBy: [{ position: 'asc' }, { oid: 'asc' }]
    });
  }

  async createQueuedMessage(
    d: QueueScope & {
      access?: AssistantAccess;
      input: {
        message: InputMessage;
        modelId?: string;
        context?: unknown;
      };
    }
  ) {
    assertAiChatAllowed(d.project);
    await this.ensureScope(d);

    let count = await db.productAssistantQueuedMessage.count({
      where: {
        conversationOid: d.conversation.oid,
        resourceActorOid: d.actor.oid
      }
    });
    if (count >= maxQueuedMessagesPerActor) {
      throw new ServiceError(
        badRequestError({
          message: `You can queue at most ${maxQueuedMessagesPerActor} messages.`
        })
      );
    }

    let last = await db.productAssistantQueuedMessage.findFirst({
      where: { conversationOid: d.conversation.oid },
      orderBy: { position: 'desc' },
      select: { position: true }
    });

    let queuedMessage = await db.productAssistantQueuedMessage.create({
      data: {
        id: await ID.generateId('productAssistantQueuedMessage'),
        parts: d.input.message.parts,
        context:
          d.input.context === undefined
            ? undefined
            : (d.input.context as Prisma.InputJsonValue),
        access: d.access
          ? (serializeAssistantAccess({
              actor: d.actor,
              access: d.access
            }) as unknown as Prisma.InputJsonValue)
          : undefined,
        position: (last?.position ?? 0) + 1,
        conversationOid: d.conversation.oid,
        resourceActorOid: d.actor.oid,
        modelOid: await this.resolveModelOid({
          conversation: d.conversation,
          modelId: d.input.modelId
        })
      },
      include: productAssistantQueuedMessageInclude
    });

    await publishConversationQueueChanged(d.conversation.id);
    await this.drainIfIdle(d.conversation);

    return queuedMessage;
  }

  async updateQueuedMessage(
    d: QueueScope & {
      queuedMessageId: string;
      input: {
        message?: InputMessage;
        modelId?: string;
      };
    }
  ) {
    await this.ensureScope(d);
    let queuedMessage = await this.getOwnQueuedMessage(d);

    let updated = await db.productAssistantQueuedMessage.update({
      where: { oid: queuedMessage.oid },
      data: {
        parts: d.input.message?.parts,
        modelOid: d.input.modelId
          ? await this.resolveModelOid({
              conversation: d.conversation,
              modelId: d.input.modelId
            })
          : undefined
      },
      include: productAssistantQueuedMessageInclude
    });

    await publishConversationQueueChanged(d.conversation.id);

    return updated;
  }

  async deleteQueuedMessage(d: QueueScope & { queuedMessageId: string }) {
    await this.ensureScope(d);
    let queuedMessage = await this.getOwnQueuedMessage(d);

    await db.productAssistantQueuedMessage.delete({
      where: { oid: queuedMessage.oid }
    });

    await publishConversationQueueChanged(d.conversation.id);

    return queuedMessage;
  }

  async sendQueuedMessageNow(d: QueueScope & { queuedMessageId: string }) {
    assertAiChatAllowed(d.project);
    await this.ensureScope(d);
    let queuedMessage = await this.getOwnQueuedMessage(d);

    let first = await db.productAssistantQueuedMessage.findFirst({
      where: { conversationOid: d.conversation.oid },
      orderBy: { position: 'asc' },
      select: { position: true }
    });

    let updated = await db.productAssistantQueuedMessage.update({
      where: { oid: queuedMessage.oid },
      data: { position: Math.min(first?.position ?? 0, queuedMessage.position) - 1 },
      include: productAssistantQueuedMessageInclude
    });

    await publishConversationQueueChanged(d.conversation.id);

    let cancelled = await productAssistantRequestService.cancelActiveAssistantRequest({
      conversation: d.conversation
    });
    if (cancelled?.status != 'cancelling') {
      await drainConversationQueue({ conversationOid: d.conversation.oid });
    }

    return updated;
  }
}

export let productAssistantQueueService = Service.create(
  'productAssistantQueueService',
  () => new ProductAssistantQueueServiceImpl()
).build();
