export type SpendAlertNotificationInput = {
  triggerId: string | null;
  spendAlertId: string;
  scope: 'instance' | 'token' | 'consumer';
  instance: { id: string; slug: string; name: string };
  token: { id: string; name: string } | null;
  consumer: { id: string; name: string } | null;
  threshold: number;
  usedUsd: number;
  limitUsd: number;
  windowEnd: Date;
  enforced: boolean;
  test: boolean;
};

let usd = (amount: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: amount < 1 ? 4 : 2
  }).format(amount);

let utcDate = (date: Date) =>
  `${new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC'
  }).format(date)} UTC`;

let subject = (d: SpendAlertNotificationInput) => {
  if (d.scope == 'token')
    return `The token ${d.token?.name ?? d.token?.id ?? 'that was deleted'}`;
  if (d.scope == 'consumer') return `The consumer ${d.consumer?.name ?? 'that was deleted'}`;
  return `The AI gateway of ${d.instance.name}`;
};

export let usagePath = (
  d: Pick<SpendAlertNotificationInput, 'instance' | 'token' | 'consumer'>
) => {
  let query = d.token
    ? `?token_id=${encodeURIComponent(d.token.id)}`
    : d.consumer
      ? `?consumer_id=${encodeURIComponent(d.consumer.id)}`
      : '';

  return `/${d.instance.slug}/ai-gateway/usage${query}`;
};

export let buildSpendAlertNotification = (d: SpendAlertNotificationInput) => {
  let share = d.limitUsd > 0 ? Math.round((d.usedUsd / d.limitUsd) * 100) : 100;
  let consequence = d.enforced
    ? 'Requests are rejected once the limit is reached.'
    : 'This limit only monitors spend and never blocks requests.';

  return {
    kind: d.test ? 'ai_gateway.spend_alert.test' : 'ai_gateway.spend_alert.triggered',
    title: `${d.test ? '[Test] ' : ''}AI gateway spend reached ${d.threshold}% of its limit`,
    message: [
      `${subject(d)} has spent ${usd(d.usedUsd)} of its ${usd(d.limitUsd)} limit (${share}%) in ${d.instance.name}.`,
      `The limit resets on ${utcDate(d.windowEnd)}.`,
      consequence,
      ...(d.test ? ['This is a test notification sent from the spend alert settings.'] : [])
    ].join(' '),
    payload: {
      spendAlertId: d.spendAlertId,
      triggerId: d.triggerId,
      instanceId: d.instance.id,
      scope: d.scope,
      tokenId: d.token?.id ?? null,
      consumerId: d.consumer?.id ?? null,
      threshold: d.threshold,
      usedUsd: d.usedUsd,
      limitUsd: d.limitUsd,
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
