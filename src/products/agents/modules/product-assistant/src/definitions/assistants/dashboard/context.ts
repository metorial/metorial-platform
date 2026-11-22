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
  )
});

export type DashboardPageContext = {
  path: string;
  title?: string;
  resource?: { type: string; id: string };
};

export type DashboardConversationInput = {
  surface: DashboardSurface;
};

export type DashboardRequest = {
  surface: DashboardSurface;
  page?: DashboardPageContext;
  access: AssistantAccessClaims;
};
