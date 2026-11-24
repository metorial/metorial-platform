import { db, ID, type Prisma, type ProductAssistantSlackConversationKind } from '@metorial/db';
import { productAssistantConversationService } from '@metorial/module-product-assistant';
import type { SlackLinkAccess } from './access';

let DM_ROLLOVER_MS = 12 * 60 * 60 * 1000;

export let slackConversationInclude = {
  conversation: true
} satisfies Prisma.ProductAssistantSlackConversationInclude;

export type SlackConversationWithRelations =
  Prisma.ProductAssistantSlackConversationGetPayload<{
    include: typeof slackConversationInclude;
  }>;

export type SlackConversationTarget = {
  kind: ProductAssistantSlackConversationKind;
  slackTeamId: string;
  slackChannelId: string;
  slackThreadTs: string | null;
  slackUserId: string;
};

export let getConversationActiveKey = (target: SlackConversationTarget) =>
  target.kind == 'dm_main'
    ? `dm_main:${target.slackTeamId}:${target.slackChannelId}:${target.slackUserId}`
    : `thread:${target.slackTeamId}:${target.slackChannelId}:${target.slackThreadTs}:${target.slackUserId}`;

let isUniqueViolation = (error: unknown) =>
  !!error &&
  typeof error == 'object' &&
  'code' in error &&
  (error as { code?: string }).code == 'P2002';

export type ResolvedSlackConversation = {
  slackConversation: SlackConversationWithRelations;
  created: boolean;
  switchedFrom: { linkOid: bigint } | null;
  rolledOver: boolean;
};

export let resolveSlackConversation = async (d: {
  target: SlackConversationTarget;
  access: SlackLinkAccess;
  forceNew?: boolean;
}): Promise<ResolvedSlackConversation> => {
  let activeKey = getConversationActiveKey(d.target);

  let existing = await db.productAssistantSlackConversation.findUnique({
    where: { activeKey },
    include: slackConversationInclude
  });

  let switchedFrom: ResolvedSlackConversation['switchedFrom'] = null;
  let rolledOver = false;

  if (existing) {
    let linkChanged = existing.linkOid != d.access.link.oid;
    let expired =
      d.target.kind == 'dm_main' &&
      existing.lastActivityAt.getTime() < Date.now() - DM_ROLLOVER_MS;

    if (!linkChanged && !expired && !d.forceNew) {
      return {
        slackConversation: existing,
        created: false,
        switchedFrom: null,
        rolledOver: false
      };
    }

    if (linkChanged) switchedFrom = { linkOid: existing.linkOid };
    if (expired) rolledOver = true;

    await db.productAssistantSlackConversation.updateMany({
      where: { oid: existing.oid, activeKey },
      data: { activeKey: null }
    });
  }

  let conversation = await productAssistantConversationService.createAssistantConversation({
    project: d.access.project,
    instance: d.access.instance,
    actor: d.access.actor,
    access: d.access.access,
    auditScope: d.access.auditScope,
    input: {
      assistantId: 'dashboard',
      origin: 'slack'
    }
  });

  try {
    let slackConversation = await db.productAssistantSlackConversation.create({
      data: {
        id: await ID.generateId('productAssistantSlackConversation'),
        kind: d.target.kind,
        slackTeamId: d.target.slackTeamId,
        slackChannelId: d.target.slackChannelId,
        slackThreadTs: d.target.slackThreadTs,
        slackUserId: d.target.slackUserId,
        activeKey,
        linkOid: d.access.link.oid,
        conversationOid: conversation.oid
      },
      include: slackConversationInclude
    });

    return { slackConversation, created: true, switchedFrom, rolledOver };
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;

    let winner = await db.productAssistantSlackConversation.findUnique({
      where: { activeKey },
      include: slackConversationInclude
    });
    if (!winner) throw error;

    return { slackConversation: winner, created: false, switchedFrom, rolledOver };
  }
};

export let startFreshDirectConversations = async (d: {
  slackTeamId: string;
  slackUserId: string;
}) => {
  let result = await db.productAssistantSlackConversation.updateMany({
    where: {
      kind: 'dm_main',
      slackTeamId: d.slackTeamId,
      slackUserId: d.slackUserId,
      activeKey: { not: null }
    },
    data: { activeKey: null }
  });

  return result.count;
};

export let getSlackConversationById = async (id: string) =>
  await db.productAssistantSlackConversation.findUnique({
    where: { id },
    include: slackConversationInclude
  });

export let markConversationActivity = async (d: {
  slackConversation: { oid: bigint };
  lastContextTs?: string;
}) => {
  await db.productAssistantSlackConversation.update({
    where: { oid: d.slackConversation.oid },
    data: {
      lastActivityAt: new Date(),
      ...(d.lastContextTs ? { lastContextTs: d.lastContextTs } : {})
    }
  });
};
