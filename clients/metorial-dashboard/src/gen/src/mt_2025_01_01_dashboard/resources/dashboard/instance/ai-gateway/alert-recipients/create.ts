import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayAlertRecipientsCreateOutput = {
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
};

export let mapDashboardInstanceAiGatewayAlertRecipientsCreateOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayAlertRecipientsCreateOutput>(
    ['limit_alert_id', 'created_at'],
    1
  );

export type DashboardInstanceAiGatewayAlertRecipientsCreateBody = {
  memberId: string;
  limitAlertId?: string | undefined;
};

export let mapDashboardInstanceAiGatewayAlertRecipientsCreateBody =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayAlertRecipientsCreateBody>(
    ['member_id', 'limit_alert_id']
  );
