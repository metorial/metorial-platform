import {
  metorialProviderSlug,
  type GatewayCostComponent,
  type GatewayUsage
} from '@mtsrc/ai-gateway-spec';
import type {
  ConnectionRef,
  InferenceAttempt,
  InferenceContent,
  InferenceError,
  InferenceLogDocument,
  InferenceVirtualModelLog
} from '@mtsrc/ai-gateway-store';

let isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value == 'object' && value !== null && !Array.isArray(value);

// Which provider and key serve the metorial provider is never shown to tenants.
let presentConnection = (
  route: ConnectionRef & { providerSlug: string; vendorModelId: string }
) =>
  route.connectionOwner == 'platform'
    ? {
        provider: metorialProviderSlug,
        connection_owner: 'platform' as const,
        connection_id: null,
        vendor_model_id: null
      }
    : {
        provider: route.providerSlug,
        connection_owner: 'customer' as const,
        connection_id: route.connectionId,
        vendor_model_id: route.vendorModelId
      };

let presentError = (error: InferenceError) => ({
  code: error.code,
  message: error.message,
  stage: error.stage ?? null,
  param: error.param ?? null,
  http_status: error.httpStatus ?? null,
  provider_code: error.providerCode ?? null
});

let presentAttempt = (attempt: InferenceAttempt) => ({
  ...presentConnection(attempt),
  started_at: attempt.startedAt,
  duration_ms: attempt.durationMs,
  outcome: attempt.outcome,
  error: attempt.error ? presentError(attempt.error) : null
});

let presentVirtualModel = (virtualModel: InferenceVirtualModelLog) => ({
  id: virtualModel.id,
  slug: virtualModel.slug,
  version_id: virtualModel.versionId,
  version_number: virtualModel.versionNumber,
  rule_id: virtualModel.ruleId,
  reason: virtualModel.reason,
  trace: virtualModel.trace.map(step => ({
    rule_id: step.ruleId,
    outcome: step.outcome,
    error: step.error ?? null
  })),
  targets: virtualModel.targets,
  skipped_targets: virtualModel.skippedTargets.map(target => ({
    model: target.model,
    reason: target.reason
  })),
  decision: virtualModel.decision
    ? {
        model: virtualModel.decision.model,
        source: virtualModel.decision.source,
        cached: virtualModel.decision.cached,
        forced: virtualModel.decision.forced ?? [],
        latency_ms: virtualModel.decision.latencyMs,
        input_tokens: virtualModel.decision.inputTokens,
        cost_usd: virtualModel.decision.costUsd,
        signals: virtualModel.decision.signals,
        error: virtualModel.decision.error
      }
    : null
});

let publicCostComponents = {
  input: 'input',
  cacheRead: 'cache_read',
  cacheWrite: 'cache_write',
  output: 'output',
  reasoning: 'reasoning'
} as const satisfies Record<GatewayCostComponent, string>;

let presentUsage = (usage: GatewayUsage) => ({
  input: {
    total: usage.input.total,
    no_cache: usage.input.noCache,
    cache_read: usage.input.cacheRead,
    cache_write: {
      total: usage.input.cacheWrite.total,
      by_ttl: usage.input.cacheWrite.byTtl.map(write => ({
        ttl: write.ttl,
        tokens: write.tokens
      }))
    }
  },
  output: {
    total: usage.output.total,
    text: usage.output.text,
    reasoning: usage.output.reasoning
  }
});

let presentBilledCost = (cost: NonNullable<InferenceLogDocument['billedCost']>) => ({
  currency: cost.currency,
  priced: cost.priced,
  unpriced_components: (cost.unpricedComponents ?? []).map(
    component => publicCostComponents[component]
  ),
  total_usd: cost.totalUsd,
  components: {
    input: cost.components.input,
    cache_read: cost.components.cacheRead,
    cache_write: cost.components.cacheWrite,
    output: cost.components.output,
    reasoning: cost.components.reasoning
  },
  pricing_source: cost.pricingSource
});

// The logged request in its own dialect, aimed at the model the client asked for, so it can be sent
// again as it is (the playground's "Open in playground").
let replayBodyOf = (
  log: InferenceLogDocument,
  content: InferenceContent
): Record<string, unknown> | null =>
  log.operation != 'count_tokens' && isObject(content.request)
    ? { ...content.request, model: log.requestedModel }
    : null;

export let toPublicInferenceLog = (
  log: InferenceLogDocument,
  d: { content?: InferenceContent | null } = {}
) => ({
  object: 'ai_gateway.inference_log' as const,

  id: log._id,
  token_id: log.tokenId,
  consumer_id: log.consumerRef ?? null,
  source: log.source ?? 'api',
  actor_id: log.actorRef ?? null,

  dialect: log.dialect,
  operation: log.operation,
  request_id: log.requestId ?? null,

  requested_model: log.requestedModel,
  model: log.model
    ? { id: log.model.id ?? null, slug: log.model.slug, lab_slug: log.model.labSlug }
    : null,
  virtual_model: log.virtualModel ? presentVirtualModel(log.virtualModel) : null,
  metadata: log.metadata ?? {},
  route: log.route ? presentConnection(log.route) : null,
  attempts: log.attempts.map(presentAttempt),

  status: log.status,
  finish_reason: log.finishReason ?? null,
  error: log.error ? presentError(log.error) : null,

  usage: log.usage ? presentUsage(log.usage) : null,
  cost: {
    total_usd: log.cost?.totalUsd ?? 0,
    customer_usd: log.cost?.customerUsd ?? 0,
    metorial_usd: log.cost?.metorialUsd ?? 0,
    decision_usd: log.cost?.decisionUsd ?? 0
  },
  billed_cost: log.billedCost ? presentBilledCost(log.billedCost) : null,
  cache: log.cache
    ? {
        hit: log.cache.hit,
        source_log_id: log.cache.sourceLogId,
        age_ms: log.cache.ageMs,
        saved_usd: log.cache.savedUsd,
        served_usage: presentUsage(log.cache.servedUsage)
      }
    : null,
  guardrails: log.guardrails
    ? {
        blocked: log.guardrails.blocked,
        matches: log.guardrails.matches,
        truncated: log.guardrails.truncated
      }
    : null,
  rulesets: (log.rulesets ?? []).map(ruleset => ({
    id: ruleset.id,
    kind: ruleset.kind,
    name: ruleset.name,
    tier: ruleset.tier
  })),

  timing: {
    received_at: log.timing.receivedAt,
    upstream_started_at: log.timing.upstreamStartedAt ?? null,
    first_token_at: log.timing.firstTokenAt ?? null,
    completed_at: log.timing.completedAt,
    total_ms: log.timing.totalMs,
    upstream_ms: log.timing.upstreamMs ?? null,
    time_to_first_token_ms: log.timing.timeToFirstTokenMs ?? null
  },
  request: {
    message_count: log.request?.messageCount ?? null,
    tool_count: log.request?.toolCount ?? null,
    max_output_tokens: log.request?.maxOutputTokens ?? null,
    user_agent: log.request?.userAgent ?? null
  },

  has_content: log.hasContent,
  content: d.content
    ? {
        request: d.content.request as Record<string, unknown>,
        response: (d.content.response ?? null) as Record<string, unknown> | null
      }
    : null,
  replay_body: d.content ? replayBodyOf(log, d.content) : null,

  expires_at: log.expiresAt,
  created_at: log.timing.receivedAt
});

export type PublicInferenceLog = ReturnType<typeof toPublicInferenceLog>;
