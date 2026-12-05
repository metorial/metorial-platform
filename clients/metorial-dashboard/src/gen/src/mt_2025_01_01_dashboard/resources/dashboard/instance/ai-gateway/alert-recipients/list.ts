import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayAlertRecipientsListOutput = {
  object: 'list';
  items: {
    object: 'ai_gateway.alert_recipient';
    id: string;
    limitAlertId: string | null;
    member: {
      object: 'organization.member#preview';
      id: string;
      name: string;
      email: string;
      role: 'admin' | 'member';
    } | null;
    createdAt: Date;
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapDashboardInstanceAiGatewayAlertRecipientsListOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayAlertRecipientsListOutput>(
    [7, [1, ['limit_alert_id', 'created_at']]],
    1
  );

export type DashboardInstanceAiGatewayAlertRecipientsListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {
  id?: string | string[] | undefined;
  limitAlertId?: string | string[] | undefined;
  memberId?: string | string[] | undefined;
  allAlerts?: boolean | undefined;
};

export let mapDashboardInstanceAiGatewayAlertRecipientsListQuery =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayAlertRecipientsListQuery>(
    [3, [[0, [1, ['limit_alert_id', 'member_id', 'all_alerts']]]]]
  );
