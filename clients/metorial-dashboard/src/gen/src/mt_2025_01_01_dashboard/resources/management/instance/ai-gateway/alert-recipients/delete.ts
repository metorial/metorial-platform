import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayAlertRecipientsDeleteOutput = {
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

export let mapManagementInstanceAiGatewayAlertRecipientsDeleteOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayAlertRecipientsDeleteOutput>(
    ['limit_alert_id', 'created_at'],
    1
  );
