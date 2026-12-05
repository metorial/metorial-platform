import type { GatewayLimitMetric } from '@mtsrc/ai-gateway-spec';

export type LimitAlertNotificationInput = {
  triggerId: string | null;
  limitAlertId: string;
  limitId: string;
  limitName: string | null;
  scope: 'instance' | 'token' | 'consumer' | 'ruleset';
  rulesetName?: string | null;
  instance: { id: string; slug: string; name: string };
  token: { id: string; name: string } | null;
  consumer: { id: string; name: string } | null;
  metric: GatewayLimitMetric;
  threshold: number;
  used: number;
  amount: number;
  windowEnd: Date;
  enforced: boolean;
  test: boolean;
};

let metricLabels: Record<GatewayLimitMetric, string> = {
  spend_usd: 'spend',
  requests: 'requests',
  tokens: 'tokens'
};

let formatAmount = (metric: GatewayLimitMetric, amount: number) =>
  metric == 'spend_usd'
    ? new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: amount < 1 ? 4 : 2
      }).format(amount)
    : new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(amount);

let utcDate = (date: Date) =>
  `${new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC'
  }).format(date)} UTC`;

let subject = (d: LimitAlertNotificationInput) => {
  if (d.scope == 'token')
    return `The token ${d.token?.name ?? d.token?.id ?? 'that was deleted'}`;
  if (d.scope == 'consumer') return `The consumer ${d.consumer?.name ?? 'that was deleted'}`;
  if (d.scope == 'ruleset') return `The ruleset ${d.rulesetName ?? 'that was deleted'}`;
  return `The AI gateway of ${d.instance.name}`;
};

export let usagePath = (
  d: Pick<LimitAlertNotificationInput, 'instance' | 'token' | 'consumer'>
) => {
  let query = d.token
    ? `?token_id=${encodeURIComponent(d.token.id)}`
    : d.consumer
      ? `?consumer_id=${encodeURIComponent(d.consumer.id)}`
      : '';

  return `/${d.instance.slug}/ai-gateway/usage${query}`;
};

export let buildLimitAlertNotification = (d: LimitAlertNotificationInput) => {
  let label = metricLabels[d.metric];
  let share = d.amount > 0 ? Math.round((d.used / d.amount) * 100) : 100;
  let consequence = d.enforced
    ? 'Requests are rejected once the limit is reached.'
    : `This limit only monitors ${label} and never blocks requests.`;

  return {
    kind: d.test ? 'ai_gateway.limit_alert.test' : 'ai_gateway.limit_alert.triggered',
    title: `${d.test ? '[Test] ' : ''}AI gateway ${label} reached ${d.threshold}% of its limit`,
    message: [
      `${subject(d)} has used ${formatAmount(d.metric, d.used)} of its ${formatAmount(d.metric, d.amount)} ${label} limit (${share}%) in ${d.instance.name}.`,
      `The limit resets on ${utcDate(d.windowEnd)}.`,
      consequence,
      ...(d.test ? ['This is a test notification sent from the limit alert settings.'] : [])
    ].join(' '),
    payload: {
      limitAlertId: d.limitAlertId,
      limitId: d.limitId,
      triggerId: d.triggerId,
      instanceId: d.instance.id,
      scope: d.scope,
      tokenId: d.token?.id ?? null,
      consumerId: d.consumer?.id ?? null,
      metric: d.metric,
      threshold: d.threshold,
      used: d.used,
      amount: d.amount,
      windowEnd: d.windowEnd.toISOString(),
      enforced: d.enforced,
      test: d.test
    },
    actions: [
      {
        variant: 'primary' as const,
        text: 'View usage',
        action: { type: 'navigate' as const, path: usagePath(d) }
      }
    ]
  };
};
