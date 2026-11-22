import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import type {
  Instance,
  ProductAssistantConversation,
  ProductAssistantMessageFeedback,
  Project,
  ResourceActor
} from '@metorial/db';
import { db, Prisma } from '@metorial/db';
import { resourceActorPresentationInclude } from '@metorial/module-resource-actor';
import { productAssistantConversationParticipantService } from './participant';

export let productAssistantMessageInclude = {
  assistant: {
    include: {
      implementation: true
    }
  },
  assistantInstance: true,
  model: {
    include: {
      provider: true
    }
  },
  parentMessage: true,
  childRequests: {
    orderBy: {
      oid: 'desc'
    },
    take: 1
  },
  request: {
    include: {
      resourceActor: {
        include: resourceActorPresentationInclude
      }
    }
  },
  run: true
} satisfies Prisma.ProductAssistantMessageInclude;

export type ProductAssistantMessageWithRelations = Prisma.ProductAssistantMessageGetPayload<{
  include: typeof productAssistantMessageInclude;
}>;

export let productAssistantConversationItemInclude = {
  message: {
    include: productAssistantMessageInclude
  },
  conversation: true
} satisfies Prisma.ProductAssistantConversationItemInclude;

export type ProductAssistantConversationItemWithMessage =
  Prisma.ProductAssistantConversationItemGetPayload<{
    include: typeof productAssistantConversationItemInclude;
  }> & {
    myFeedback?: ProductAssistantMessageFeedback | null;
  };

export let attachMyFeedback = async <T extends ProductAssistantConversationItemWithMessage>(
  items: T[],
  actor?: ResourceActor | null
): Promise<T[]> => {
  if (!actor) return items;

  let assistantMessageOids = items
    .filter(item => item.message.type == 'assistant')
    .map(item => item.message.oid);
  if (!assistantMessageOids.length) return items;

  let feedback = await db.productAssistantMessageFeedback.findMany({
    where: {
      messageOid: { in: assistantMessageOids },
      resourceActorOid: actor.oid
    }
  });
  let feedbackByMessage = new Map(feedback.map(entry => [entry.messageOid, entry]));

  return items.map(item => ({
    ...item,
    myFeedback: feedbackByMessage.get(item.message.oid) ?? null
  }));
};

class ProductAssistantMessageServiceImpl {
  private async ensureScope(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversation: ProductAssistantConversation;
  }) {
    productAssistantConversationParticipantService.assertConversationAccess({
      project: d.project,
      instance: d.instance,
      conversation: d.conversation,
      actor: d.actor
    });
  }

  private conversationItemWhere(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversation: ProductAssistantConversation;
    messageId?: string;
  }) {
    return {
      conversation: {
        oid: d.conversation.oid,
        projectOid: d.project.oid,
        instanceOid: d.instance.oid,
        ...productAssistantConversationParticipantService.ownerAccessWhere({
          actor: d.actor
        })
      },
      message: {
        id: d.messageId
      }
    } satisfies Prisma.ProductAssistantConversationItemWhereInput;
  }

  async getAssistantMessageById(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversation: ProductAssistantConversation;
    messageId: string;
  }) {
    await this.ensureScope(d);

    let item = await db.productAssistantConversationItem.findFirst({
      where: this.conversationItemWhere(d),
      include: productAssistantConversationItemInclude
    });
    if (!item) throw new ServiceError(notFoundError('assistant_message', d.messageId));

    let [withFeedback] = await attachMyFeedback([item], d.actor);
    return withFeedback!;
  }

  async listAssistantMessages(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversation: ProductAssistantConversation;
  }) {
    await this.ensureScope(d);

    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await attachMyFeedback(
            await db.productAssistantConversationItem.findMany({
              ...opts,
              where: this.conversationItemWhere(d),
              include: productAssistantConversationItemInclude,
              orderBy: {
                createdAt: 'asc'
              }
            }),
            d.actor
          )
      )
    );
  }
}

export let productAssistantMessageService = Service.create(
  'productAssistantMessageService',
  () => new ProductAssistantMessageServiceImpl()
).build();
