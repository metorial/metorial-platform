import { mapObject } from '@metorial/util-resource-mapper/compact';

export type AiGatewayAlertRecipientsCreateOutput = {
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

export let mapAiGatewayAlertRecipientsCreateOutput =
  /* @__PURE__ */ mapObject<AiGatewayAlertRecipientsCreateOutput>(
    ['limit_alert_id', 'created_at'],
    1
  );

export type AiGatewayAlertRecipientsCreateBody = {
  memberId: string;
  limitAlertId?: string | undefined;
};

export let mapAiGatewayAlertRecipientsCreateBody =
  /* @__PURE__ */ mapObject<AiGatewayAlertRecipientsCreateBody>([
    'member_id',
    'limit_alert_id'
  ]);
