import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayAlertRecipientsCreateOutput = {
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

export let mapManagementInstanceAiGatewayAlertRecipientsCreateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayAlertRecipientsCreateOutput>(
    ['limit_alert_id', 'created_at'],
    1
  );

export type ManagementInstanceAiGatewayAlertRecipientsCreateBody = {
  memberId: string;
  limitAlertId?: string | undefined;
};

export let mapManagementInstanceAiGatewayAlertRecipientsCreateBody =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayAlertRecipientsCreateBody>(
    ['member_id', 'limit_alert_id']
  );
