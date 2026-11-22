import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type {
  Instance,
  ProductAssistantConversation,
  ProductAssistantMessageFeedback,
  ProductAssistantMessageFeedbackRating,
  ProductAssistantMessageFeedbackReason,
  Project,
  ResourceActor
} from '@metorial/db';
import { db, ID, Prisma } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { productAssistantConversationParticipantService } from './participant';

let maxCommentLength = 2000;
let defaultListLimit = 50;
let maxListLimit = 100;

export let productAssistantFeedbackListInclude = {
  resourceActor: true,
  message: {
    include: {
      model: { include: { provider: true } },
      run: true,
      parentMessage: true
    }
  },
  conversation: {
    include: {
      assistant: true,
      instance: true,
      project: {
        include: { organization: true }
      }
    }
  }
} satisfies Prisma.ProductAssistantMessageFeedbackInclude;

export type ProductAssistantFeedbackWithRelations =
  Prisma.ProductAssistantMessageFeedbackGetPayload<{
    include: typeof productAssistantFeedbackListInclude;
  }>;

export type ProductAssistantFeedbackFilters = {
  rating?: ProductAssistantMessageFeedbackRating;
  reason?: ProductAssistantMessageFeedbackReason;
  assistantId?: string;
  organizationId?: string;
  from?: Date;
  to?: Date;
};

type FeedbackScope = {
  project: Project;
  instance: Instance;
  actor: ResourceActor;
  conversation: ProductAssistantConversation;
  auditScope: AuditScope;
};

let auditFeedback = (d: {
  feedback: ProductAssistantMessageFeedback;
  messageId: string;
  conversation: ProductAssistantConversation & { assistant: { id: string } };
}) => ({
  id: d.feedback.id,
  messageId: d.messageId,
  conversationId: d.conversation.id,
  assistantId: d.conversation.assistant.id,
  rating: d.feedback.rating,
  reasons: d.feedback.reasons,
  commentByteSize: new TextEncoder().encode(d.feedback.comment ?? '').length
});

let feedbackWhere = (filters: ProductAssistantFeedbackFilters) =>
  ({
    rating: filters.rating,
    reasons: filters.reason ? { has: filters.reason } : undefined,
    createdAt:
      filters.from || filters.to
        ? {
            gte: filters.from,
            lte: filters.to
          }
        : undefined,
    conversation: {
      assistant: filters.assistantId
        ? {
            OR: [
              { id: filters.assistantId },
              { slug: filters.assistantId },
              { systemIdentifier: filters.assistantId }
            ]
          }
        : undefined,
      project: filters.organizationId
        ? { organization: { id: filters.organizationId } }
        : undefined
    }
  }) satisfies Prisma.ProductAssistantMessageFeedbackWhereInput;

class ProductAssistantFeedbackServiceImpl {
  private async getAssistantMessage(
    d: Omit<FeedbackScope, 'auditScope'> & { messageId: string }
  ) {
    await productAssistantConversationParticipantService.assertConversationAccess({
      project: d.project,
      instance: d.instance,
      conversation: d.conversation,
      actor: d.actor
    });

    let item = await db.productAssistantConversationItem.findFirst({
      where: {
        conversationOid: d.conversation.oid,
        message: { id: d.messageId }
      },
      include: {
        message: true,
        conversation: { include: { assistant: true } }
      }
    });
    if (!item) throw new ServiceError(notFoundError('assistant_message', d.messageId));

    if (item.message.type != 'assistant') {
      throw new ServiceError(
        badRequestError({ message: 'Feedback can only be left on assistant replies.' })
      );
    }

    return item;
  }

  async setFeedback(
    d: FeedbackScope & {
      input: {
        messageId: string;
        rating: ProductAssistantMessageFeedbackRating;
        reasons?: ProductAssistantMessageFeedbackReason[];
        comment?: string | null;
      };
    }
  ) {
    let item = await this.getAssistantMessage({ ...d, messageId: d.input.messageId });

    let comment = d.input.comment?.trim() || null;
    if (comment && comment.length > maxCommentLength) {
      throw new ServiceError(
        badRequestError({
          message: `Feedback comments can be at most ${maxCommentLength} characters.`
        })
      );
    }

    let reasons =
      d.input.rating == 'negative' ? Array.from(new Set(d.input.reasons ?? [])) : [];

    let feedback = await db.productAssistantMessageFeedback.upsert({
      where: {
        messageOid_resourceActorOid: {
          messageOid: item.message.oid,
          resourceActorOid: d.actor.oid
        }
      },
      create: {
        id: await ID.generateId('productAssistantMessageFeedback'),
        rating: d.input.rating,
        reasons,
        comment,
        messageOid: item.message.oid,
        conversationOid: d.conversation.oid,
        resourceActorOid: d.actor.oid
      },
      update: {
        rating: d.input.rating,
        reasons,
        comment
      }
    });

    await Fabric.fire('assistant_message.feedback:after', {
      auditScope: d.auditScope,
      action: 'set',
      feedback: auditFeedback({
        feedback,
        messageId: item.message.id,
        conversation: item.conversation
      })
    });

    return feedback;
  }

  async deleteFeedback(d: FeedbackScope & { input: { messageId: string } }) {
    let item = await this.getAssistantMessage({ ...d, messageId: d.input.messageId });

    let feedback = await db.productAssistantMessageFeedback.findUnique({
      where: {
        messageOid_resourceActorOid: {
          messageOid: item.message.oid,
          resourceActorOid: d.actor.oid
        }
      }
    });
    if (!feedback) return null;

    await db.productAssistantMessageFeedback.delete({ where: { oid: feedback.oid } });

    await Fabric.fire('assistant_message.feedback:after', {
      auditScope: d.auditScope,
      action: 'delete',
      feedback: auditFeedback({
        feedback,
        messageId: item.message.id,
        conversation: item.conversation
      })
    });

    return feedback;
  }

  async listFeedback(
    d: ProductAssistantFeedbackFilters & { cursor?: string; limit?: number }
  ) {
    let limit = Math.min(Math.max(d.limit ?? defaultListLimit, 1), maxListLimit);
    let cursor = d.cursor
      ? await db.productAssistantMessageFeedback.findUnique({
          where: { id: d.cursor },
          select: { oid: true }
        })
      : null;

    let items = await db.productAssistantMessageFeedback.findMany({
      where: {
        ...feedbackWhere(d),
        oid: cursor ? { lt: cursor.oid } : undefined
      },
      include: productAssistantFeedbackListInclude,
      orderBy: { oid: 'desc' },
      take: limit + 1
    });

    let hasMore = items.length > limit;
    let page = items.slice(0, limit);

    return {
      items: page,
      nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null
    };
  }

  async getFeedback(d: { feedbackId: string }) {
    let feedback = await db.productAssistantMessageFeedback.findUnique({
      where: { id: d.feedbackId },
      include: productAssistantFeedbackListInclude
    });
    if (!feedback) {
      throw new ServiceError(notFoundError('assistant_message_feedback', d.feedbackId));
    }

    return feedback;
  }

  async getFeedbackStats(d: Omit<ProductAssistantFeedbackFilters, 'rating' | 'reason'>) {
    let entries = await db.productAssistantMessageFeedback.findMany({
      where: feedbackWhere(d),
      select: {
        rating: true,
        reasons: true,
        conversation: {
          select: {
            assistant: { select: { id: true, slug: true, name: true } }
          }
        }
      }
    });

    let byAssistant = new Map<
      string,
      {
        assistant: { id: string; slug: string; name: string };
        positive: number;
        negative: number;
      }
    >();
    let byReason = new Map<ProductAssistantMessageFeedbackReason, number>();

    for (let entry of entries) {
      let assistant = entry.conversation.assistant;
      let bucket = byAssistant.get(assistant.id) ?? { assistant, positive: 0, negative: 0 };
      bucket[entry.rating] += 1;
      byAssistant.set(assistant.id, bucket);

      for (let reason of entry.reasons) {
        byReason.set(reason, (byReason.get(reason) ?? 0) + 1);
      }
    }

    return {
      total: entries.length,
      positive: entries.filter(entry => entry.rating == 'positive').length,
      negative: entries.filter(entry => entry.rating == 'negative').length,
      byAssistant: [...byAssistant.values()].sort(
        (a, b) => b.positive + b.negative - (a.positive + a.negative)
      ),
      byReason: [...byReason.entries()]
        .map(([reason, count]) => ({ reason, count }))
        .sort((a, b) => b.count - a.count)
    };
  }
}

export let productAssistantFeedbackService = Service.create(
  'productAssistantFeedbackService',
  () => new ProductAssistantFeedbackServiceImpl()
).build();
