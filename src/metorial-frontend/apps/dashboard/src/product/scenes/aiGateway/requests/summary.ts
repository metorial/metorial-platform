import type {
  DashboardInstanceAiGatewayInferenceLogsGetOutput,
  DashboardInstanceAiGatewayInferenceLogsListOutput
} from '@metorial/dashboard-sdk';

export type AiGatewayInferenceLog = DashboardInstanceAiGatewayInferenceLogsGetOutput;

export type AiGatewayInferenceLogItem =
  DashboardInstanceAiGatewayInferenceLogsListOutput['items'][number];

export type GatewayLogError = NonNullable<AiGatewayInferenceLog['error']>;

export let dialectLabels: Record<AiGatewayInferenceLog['dialect'], string> = {
  openai_chat: 'Chat Completions',
  anthropic_messages: 'Messages',
  open_responses: 'Responses'
};

export let operationLabels: Record<AiGatewayInferenceLog['operation'], string> = {
  generate: 'Generate',
  stream: 'Stream',
  embed: 'Embed',
  count_tokens: 'Count Tokens'
};

export let sourceLabels: Record<AiGatewayInferenceLog['source'], string> = {
  api: 'API',
  playground: 'Playground'
};

export let errorStageLabels: Record<NonNullable<GatewayLogError['stage']>, string> = {
  request: 'Request validation',
  limits: 'Limits',
  routing: 'Routing',
  upstream: 'Provider',
  internal: 'Gateway'
};

export let pricingSourceLabels: Record<
  NonNullable<AiGatewayInferenceLog['billedCost']>['pricingSource'],
  string
> = {
  offering: 'Catalog Offering',
  connection: 'Connection Pricing',
  routing_rule: 'Routing Rule Pricing'
};

export let routeReasonLabels: Record<
  NonNullable<AiGatewayInferenceLog['virtualModel']>['reason'],
  string
> = {
  rule: 'Rule matched',
  default: 'Default route',
  sticky: 'Sticky session'
};

export let ruleOutcomes: Record<
  string,
  { label: string; color: 'green' | 'gray' | 'red' | 'orange' }
> = {
  matched: { label: 'Matched', color: 'green' },
  not_matched: { label: 'No match', color: 'gray' },
  error: { label: 'Error', color: 'red' },
  signals_unavailable: { label: 'Signals unavailable', color: 'orange' }
};

export let skippedTargetLabels: Record<string, string> = {
  image_input: 'Can’t read images',
  audio_input: 'Can’t read audio',
  file_input: 'Can’t read files',
  context_window: 'Prompt exceeds its context window',
  tools: 'Doesn’t support tools',
  unknown_model: 'Unknown model',
  unavailable: 'No connection serves it'
};

export let guardrailCheckLabels: Record<string, string> = {
  pii: 'PII',
  secrets: 'Secrets',
  blocked_terms: 'Blocked Terms'
};

export let guardrailActionLabels: Record<string, string> = {
  block: 'Blocked',
  redact: 'Redacted',
  flag: 'Flagged'
};

export let unpricedComponentLabels: Record<string, string> = {
  input: 'input',
  cache_read: 'cache read',
  cache_write: 'cache write',
  output: 'output',
  reasoning: 'reasoning'
};

let time = (value: Date | string) => new Date(value).getTime();

export let servedModelSlug = (log: Pick<AiGatewayInferenceLog, 'model' | 'requestedModel'>) =>
  log.model?.slug ?? log.requestedModel;

type GuardrailAction = NonNullable<
  AiGatewayInferenceLog['guardrails']
>['matches'][number]['action'];

export let guardrailBadges = (
  guardrails: AiGatewayInferenceLog['guardrails']
): GuardrailAction[] => {
  if (!guardrails) return [];
  if (guardrails.blocked) return ['block'];

  let actions = new Set(guardrails.matches.map(match => match.action));
  return (['redact', 'flag'] as const).filter(action => actions.has(action));
};

export let formatCacheTtl = (ttl: string | null) => {
  if (!ttl) return 'Default lifetime';

  let match = /^(\d+)(m|h|d)$/.exec(ttl);
  if (!match) return ttl;

  let amount = Number(match[1]);
  let unit = { m: 'minute', h: 'hour', d: 'day' }[match[2] as 'm' | 'h' | 'd'];
  return `${amount} ${unit}${amount == 1 ? '' : 's'}`;
};

export type GatewayTimingSegment = {
  id: 'gateway' | 'waiting' | 'generating';
  label: string;
  ms: number;
};

export type GatewayTimingBreakdown = {
  totalMs: number;
  upstream: boolean;
  segments: GatewayTimingSegment[];
  offsets: { upstreamMs: number | null; firstTokenMs: number | null; completedMs: number };
  tokensPerSecond: number | null;
};

export let getTimingBreakdown = (
  timing: AiGatewayInferenceLog['timing'],
  outputTokens?: number | null
): GatewayTimingBreakdown => {
  let received = time(timing.receivedAt);
  let completed = time(timing.completedAt);
  let upstream = timing.upstreamStartedAt ? time(timing.upstreamStartedAt) : null;
  let firstToken = timing.firstTokenAt ? time(timing.firstTokenAt) : null;
  let completedMs = Math.max(0, completed - received);

  if (upstream === null) {
    return {
      totalMs: timing.totalMs,
      upstream: false,
      segments: [],
      offsets: { upstreamMs: null, firstTokenMs: null, completedMs },
      tokensPerSecond: null
    };
  }

  let segments: GatewayTimingSegment[] = [
    { id: 'gateway', label: 'Gateway', ms: Math.max(0, upstream - received) }
  ];

  if (firstToken !== null) {
    segments.push(
      { id: 'waiting', label: 'Waiting', ms: Math.max(0, firstToken - upstream) },
      { id: 'generating', label: 'Generating', ms: Math.max(0, completed - firstToken) }
    );
  } else {
    segments.push({ id: 'waiting', label: 'Waiting', ms: Math.max(0, completed - upstream) });
  }

  let generatingMs = firstToken !== null ? completed - firstToken : null;

  return {
    totalMs: timing.totalMs,
    upstream: true,
    segments,
    offsets: {
      upstreamMs: upstream - received,
      firstTokenMs: firstToken !== null ? firstToken - received : null,
      completedMs
    },
    tokensPerSecond:
      generatingMs && generatingMs > 0 && outputTokens
        ? outputTokens / (generatingMs / 1000)
        : null
  };
};
