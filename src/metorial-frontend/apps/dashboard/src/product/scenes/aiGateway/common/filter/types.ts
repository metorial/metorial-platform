import type { DashboardInstanceAiGatewayUsageBreakdownQuery } from '@metorial/dashboard-sdk';

type Query = DashboardInstanceAiGatewayUsageBreakdownQuery;

type ElementOf<T> = T extends readonly (infer E)[] ? E : T;

export type GatewayLogStatus = ElementOf<NonNullable<Query['status']>>;

export type GatewaySource = ElementOf<NonNullable<Query['source']>>;

export type GatewayGuardrailAction = NonNullable<Query['guardrailAction']>;

export type GatewayGuardrailCheck = 'pii' | 'secrets' | 'blocked_terms';

export type GatewayUsageFilter = {
  tokenId?: string[];
  consumerId?: string[];
  model?: string[];
  virtualModelId?: string[];
  ruleId?: string[];
  provider?: string[];
  providerConnectionId?: string[];
  status?: GatewayLogStatus[];
  source?: GatewaySource[];
  cacheHit?: boolean;
  guardrailCheck?: string;
  guardrailAction?: GatewayGuardrailAction;
};

export type GatewayUsageFilterField = keyof GatewayUsageFilter;

export type GatewayUsageFilterQuery = Pick<
  Query,
  | 'tokenId'
  | 'consumerId'
  | 'model'
  | 'virtualModelId'
  | 'ruleId'
  | 'provider'
  | 'providerConnectionId'
  | 'status'
  | 'source'
  | 'cacheHit'
  | 'guardrailCheck'
  | 'guardrailAction'
>;

export type GatewayUsageQuery = GatewayUsageFilterQuery & { from: Date; to: Date };

export let gatewayLogStatuses: GatewayLogStatus[] = [
  'succeeded',
  'failed',
  'rejected',
  'cancelled'
];

export let gatewaySources: GatewaySource[] = ['api', 'playground'];

export let gatewayGuardrailActions: GatewayGuardrailAction[] = ['block', 'redact', 'flag'];

export let gatewayGuardrailChecks: GatewayGuardrailCheck[] = [
  'pii',
  'secrets',
  'blocked_terms'
];

export let metorialProviderValue = 'metorial';
