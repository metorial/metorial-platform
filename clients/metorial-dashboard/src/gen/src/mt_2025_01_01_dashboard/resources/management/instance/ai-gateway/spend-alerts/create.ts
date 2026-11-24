import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewaySpendAlertsCreateOutput = {
  object: 'ai_gateway.spend_alert';
  id: string;
  scope: 'instance' | 'token' | 'consumer';
  token: { id: string; name: string } | null;
  consumer: {
    object: 'consumer#preview';
    id: string;
    name: string;
    email: string;
  } | null;
  limit: {
    id: string;
    amount: number | null;
    interval: '1m' | '1h' | '1d' | '1mo' | null;
    mode: 'enforce' | 'monitor' | null;
    used: number | null;
    windowStart: Date | null;
    resetsAt: Date | null;
  };
  thresholds: number[];
  notifyAdmins: boolean;
  members: {
    object: 'organization.member#preview';
    id: string;
    name: string;
    email: string;
    role: 'admin' | 'member';
  }[];
  enabled: boolean;
  lastTrigger: {
    threshold: number;
    usedUsd: number;
    createdAt: Date;
    deliveredAt: Date | null;
  } | null;
  createdAt: Date;
  updatedAt: Date;
};

export let mapManagementInstanceAiGatewaySpendAlertsCreateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewaySpendAlertsCreateOutput>(
    [
      ['limit', 0, [1, [['window_start', 1, 4], 'resets_at']]],
      'notify_admins',
      ['last_trigger', 1, [1, ['used_usd', 'created_at', 'delivered_at']]],
      'created_at',
      'updated_at'
    ],
    1
  );

export type ManagementInstanceAiGatewaySpendAlertsCreateBody = {
  scope: 'instance' | 'token' | 'consumer';
  limitId: string;
  tokenId?: string | undefined;
  consumerId?: string | undefined;
  thresholds: number[];
  notifyAdmins?: boolean | undefined;
  memberIds?: string[] | undefined;
  enabled?: boolean | undefined;
};

export let mapManagementInstanceAiGatewaySpendAlertsCreateBody =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewaySpendAlertsCreateBody>([
    'limit_id',
    'token_id',
    'consumer_id',
    'notify_admins',
    'member_ids'
  ]);
