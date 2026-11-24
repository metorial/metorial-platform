import { v } from '@lowerdeck/validation';
import type { AssistantAccessClaims } from '../../../lib/definitions';

export type DashboardSurface = 'member' | 'consumer';

export let dashboardConversationInput = v.optional(v.object({}));

export let dashboardRequestInput = v.object({
  page: v.optional(
    v.object({
      path: v.string(),
      title: v.optional(v.string()),
      resource: v.optional(
        v.object({
          type: v.string(),
          id: v.string()
        })
      )
    })
  ),
  slack: v.optional(
    v.object({
      location: v.enumOf(['direct_message', 'direct_message_thread', 'channel_thread']),
      channelName: v.optional(v.string()),
      actingAs: v.optional(v.string()),
      slackMessageId: v.string()
    })
  )
});

export type DashboardPageContext = {
  path: string;
  title?: string;
  resource?: { type: string; id: string };
};

export type DashboardSlackContext = {
  location: 'direct_message' | 'direct_message_thread' | 'channel_thread';
  channelName?: string;
  actingAs?: string;
  slackMessageId: string;
};

export type DashboardConversationInput = {
  surface: DashboardSurface;
};

export type DashboardRequest = {
  surface: DashboardSurface;
  page?: DashboardPageContext;
  slack?: DashboardSlackContext;
  access: AssistantAccessClaims;
};
