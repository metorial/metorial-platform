import type { LanguageModelV4, LanguageModelV4StreamPart } from '@ai-sdk/provider';
import { computeCost } from '@mtsrc/ai-gateway-cost';
import {
  createCollector,
  dialectAdapters,
  effectiveFinish,
  isDialectRequestError,
  type CallOptions,
  type CollectedResponse,
  type Dialect,
  type GatewayError,
  type ParsedRequest,
  type ResponseContext,
  type SseEvent
} from '@mtsrc/ai-gateway-dialects';
import { guardrailService } from '@mtsrc/ai-gateway-module-guardrails';
import type { ProviderPromptCaching } from '@mtsrc/ai-gateway-providers';
import type {
  GatewayRoute,
  GatewayRouteCandidate
} from '@mtsrc/ai-gateway-module-virtual-models';
import { summarizeRequest } from '@mtsrc/ai-gateway-request-features';
import {
  emptyUsage,
  inputOnlyUsage,
  metorialProviderSlug,
  type CacheControl,
  type GatewayPrincipal,
  type GatewayUsage,
  type GuardrailLog,
  type PromptCachingMode,
  type ProviderConnectionConfig,
  type ProviderCredentials,
  type RequestMetadata
} from '@mtsrc/ai-gateway-spec';
import type {
  ConnectionRef,
  InferenceAttempt,
  InferenceCacheLog,
  InferenceError,
  InferenceErrorStage,
  InferenceLogDocument,
  InferenceOperation,
  InferenceStatus,
  InferenceVirtualModelLog
} from '@mtsrc/ai-gateway-store';
import { promptAffinityKey } from './affinity';
import {
  cacheHitHeaders,
  cacheHitLog,
  commitCacheWrite,
  openResponseCache,
  replayCachedResponse,
  type InferenceResponseCache
} from './cache';
import {
  billingRestrictedError,
  classifyUpstreamError,
  connectionUnavailableError,
  guardrailBlockedError,
  incompleteStreamError,
  isAbortError,
  projectDisabledError,
  toGatewayError,
  type UpstreamFailure
} from './errors';
import type { InferenceLimiter, LimitDecision } from './limiter';
import { applyOverrides, applyPromptCaching, promptStats } from './options';

let defaultMaxAttempts = 4;

export type ResolvedConnection = {
  credentials: ProviderCredentials;
  config: ProviderConnectionConfig;
};

export type InferenceLogRecord = {
  log: Omit<InferenceLogDocument, 'expiresAt' | 'hasContent' | 'cost'>;
  retentionDays: number;
  content?: { request: unknown; response?: unknown; retentionDays: number };
};

export type InferenceRunnerDependencies = {
  route: (d: {
    principal: GatewayPrincipal;
    model: string;
    dialect: Dialect;
    body: unknown;
    metadata: RequestMetadata;
    affinityKey: string | null;
  }) => Promise<GatewayRoute>;
  resolveConnection: (candidate: GatewayRouteCandidate) => Promise<ResolvedConnection>;
  createModel: (d: {
    candidate: GatewayRouteCandidate;
    connection: ResolvedConnection;
  }) => LanguageModelV4;
  prepareOptions: (d: { providerSlug: string; options: CallOptions }) => CallOptions;
  promptCaching: (
    providerSlug: string,
    vendorModelId?: string
  ) => ProviderPromptCaching | null;
  countTokens: (d: {
    candidate: GatewayRouteCandidate;
    connection: ResolvedConnection;
    body: Record<string, unknown>;
    signal?: AbortSignal;
  }) => Promise<number | null>;
  reportAuthFailure: (candidate: GatewayRouteCandidate) => void;
  recordLog: (record: InferenceLogRecord) => void;
  newLogId: () => string;
  limiter: InferenceLimiter;
  chargeBilledUsage: (d: { projectId: string; costUsd: number; requests: number }) => void;
  cache?: InferenceResponseCache;
  now?: () => Date;
  maxAttempts?: number;
};

export type InferenceRequest = {
  principal: GatewayPrincipal;
  dialect: Dialect;
  body: unknown;
  metadata: RequestMetadata;
  countTokens?: boolean;
  cache?: CacheControl;
  promptCache?: PromptCachingMode;
  requestId?: string;
  userAgent?: string;
  signal?: AbortSignal;
  receivedAt?: Date;
};

export type InferenceResult =
  | { type: 'json'; body: unknown; headers: Record<string, string> }
  | { type: 'stream'; events: ReadableStream<SseEvent>; headers: Record<string, string> }
  | { type: 'error'; error: GatewayError; headers: Record<string, string> };

export let clientClosedError: GatewayError = {
  status: 499,
  code: 'client_closed_request',
  message: 'The client closed the request.'
};

type AttemptSuccess = {
  ok: true;
  reader: ReadableStreamDefaultReader<LanguageModelV4StreamPart>;
  buffered: LanguageModelV4StreamPart[];
  abort: AbortController;
  startedAt: Date;
  firstTokenAt?: Date;
};

type AttemptFailure = {
  ok: false;
  failure: UpstreamFailure;
  startedAt: Date;
  cancelled: boolean;
};

let contentParts = new Set<LanguageModelV4StreamPart['type']>([
  'text-start',
  'text-delta',
  'reasoning-start',
  'reasoning-delta',
  'tool-input-start',
  'tool-input-delta',
  'tool-call',
  'tool-result',
  'source',
  'file',
  'finish'
]);

let isContent = (part: LanguageModelV4StreamPart) => contentParts.has(part.type);

let isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value == 'object' && value !== null && !Array.isArray(value);

let connectionRefOf = (candidate: GatewayRouteCandidate): ConnectionRef =>
  candidate.connectionOwner == 'customer'
    ? { connectionOwner: 'customer', connectionId: candidate.connectionId }
    : {
        connectionOwner: 'platform',
        platformConnectionSlug: candidate.platformConnectionSlug
      };

let routeOf = (
  candidate: GatewayRouteCandidate
): NonNullable<InferenceLogDocument['route']> => ({
  ...connectionRefOf(candidate),
  providerSlug: candidate.providerSlug,
  offeringId: candidate.offeringId,
  vendorModelId: candidate.vendorModelId,
  ...(candidate.connectionOwner == 'platform'
    ? { routingRuleSlug: candidate.routingRuleSlug }
    : {})
});

let logError = (
  error: GatewayError,
  stage: InferenceErrorStage,
  failure?: UpstreamFailure
): InferenceError => ({
  code: error.code,
  message: error.message,
  stage,
  ...(error.param ? { param: error.param } : {}),
  httpStatus: failure?.httpStatus ?? error.status,
  ...(failure?.providerCode ? { providerCode: failure.providerCode } : {})
});

let linkAbort = (signal: AbortSignal | undefined, controller: AbortController) => {
  if (!signal) return;
  if (signal.aborted) controller.abort(signal.reason);
  else signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true });
};

export let createInferenceRunner = (deps: InferenceRunnerDependencies) => {
  let now = deps.now ?? (() => new Date());
  let maxAttempts = deps.maxAttempts ?? defaultMaxAttempts;

  let attempt = async (d: {
    candidate: GatewayRouteCandidate;
    options: CallOptions;
    stream: boolean;
    signal?: AbortSignal;
  }): Promise<AttemptSuccess | AttemptFailure> => {
    let startedAt = now();
    let fail = (failure: UpstreamFailure, cancelled = false): AttemptFailure => ({
      ok: false,
      failure,
      startedAt,
      cancelled
    });

    let model: LanguageModelV4;
    try {
      let connection = await deps.resolveConnection(d.candidate);
      model = deps.createModel({ candidate: d.candidate, connection });
    } catch (error) {
      console.error('[ai-gateway] Could not prepare a provider connection', error);
      return fail(connectionUnavailableError(d.candidate));
    }

    let abort = new AbortController();
    linkAbort(d.signal, abort);

    let options = deps.prepareOptions({
      providerSlug: d.candidate.providerSlug,
      options: d.options
    });
    let reader: ReadableStreamDefaultReader<LanguageModelV4StreamPart> | undefined;

    try {
      let { stream } = await model.doStream({ ...options, abortSignal: abort.signal });
      reader = stream.getReader();

      let buffered: LanguageModelV4StreamPart[] = [];
      let firstTokenAt: Date | undefined;

      while (true) {
        let next = await reader.read();
        if (next.done)
          return fail({ error: incompleteStreamError, retryable: true, authFailure: false });

        let part = next.value;
        if (part.type == 'error') {
          void reader.cancel().catch(() => {});
          return fail(classifyUpstreamError(part.error, d.candidate));
        }

        buffered.push(part);
        if (isContent(part)) firstTokenAt ??= now();

        // A streaming client sees output as soon as it exists, so the attempt commits on the
        // first content; a buffered response can still fall back until the stream finished.
        if (part.type == 'finish' || (d.stream && isContent(part))) {
          return { ok: true, reader, buffered, abort, startedAt, firstTokenAt };
        }
      }
    } catch (error) {
      void reader?.cancel().catch(() => {});

      if (d.signal?.aborted && (isAbortError(error) || abort.signal.aborted)) {
        return fail({ error: clientClosedError, retryable: false, authFailure: false }, true);
      }

      return fail(classifyUpstreamError(error, d.candidate));
    }
  };

  let run = async (request: InferenceRequest): Promise<InferenceResult> => {
    let receivedAt = request.receivedAt ?? now();
    let logId = deps.newLogId();
    let principal = request.principal;
    let settings = principal.instance.settings;
    let adapter = dialectAdapters[request.dialect];
    let body = isObject(request.body) ? request.body : {};
    let headers: Record<string, string> = { 'x-metorial-request-id': logId };

    let operation: InferenceOperation = request.countTokens
      ? 'count_tokens'
      : body.stream === true
        ? 'stream'
        : 'generate';

    let base = {
      _id: logId,
      organizationId: principal.organization.id,
      projectId: principal.project.id,
      instanceId: principal.instance.id,
      tokenId: principal.token.id,
      ...(principal.token.consumerRef ? { consumerRef: principal.token.consumerRef } : {}),
      source:
        principal.token.kind == 'playground' ? ('playground' as const) : ('api' as const),
      ...(principal.token.playground?.actorRef
        ? { actorRef: principal.token.playground.actorRef }
        : {}),
      ...(principal.rules.rulesets.length
        ? {
            rulesets: principal.rules.rulesets.map(ruleset => ({
              id: ruleset.id,
              kind: ruleset.kind,
              name: ruleset.name,
              tier: ruleset.tier
            }))
          }
        : {}),
      dialect: request.dialect,
      operation,
      ...(request.requestId ? { requestId: request.requestId } : {}),
      requestedModel: typeof body.model == 'string' ? body.model : '',
      ...(Object.keys(request.metadata).length ? { metadata: request.metadata } : {})
    };

    let requestStats = (parsed?: ParsedRequest) => ({
      ...(parsed ? promptStats(parsed.options) : {}),
      ...(request.userAgent ? { userAgent: request.userAgent } : {})
    });

    let guardrailLog: GuardrailLog | undefined;

    let record = (d: {
      status: InferenceStatus;
      parsed?: ParsedRequest;
      route?: GatewayRoute;
      candidate?: GatewayRouteCandidate;
      attempts?: InferenceAttempt[];
      error?: InferenceError;
      finishReason?: string;
      usage?: GatewayUsage;
      costs?: Pick<InferenceLogDocument, 'billedCost' | 'providerCost'>;
      upstreamStartedAt?: Date;
      firstTokenAt?: Date;
      response?: unknown;
      model?: InferenceLogDocument['model'];
      cache?: InferenceCacheLog;
    }) => {
      let completedAt = now();

      try {
        deps.recordLog({
          log: {
            ...base,
            ...(d.model ? { model: d.model } : {}),
            ...(d.candidate ? { model: d.candidate.model, route: routeOf(d.candidate) } : {}),
            ...(d.cache ? { cache: d.cache } : {}),
            ...(guardrailLog ? { guardrails: guardrailLog } : {}),
            ...(d.route?.virtualModel
              ? { virtualModel: d.route.virtualModel as InferenceVirtualModelLog }
              : {}),
            attempts: d.attempts ?? [],
            status: d.status,
            ...(d.finishReason ? { finishReason: d.finishReason } : {}),
            ...(d.error ? { error: d.error } : {}),
            ...(d.usage ? { usage: d.usage } : {}),
            ...d.costs,
            timing: {
              receivedAt,
              completedAt,
              totalMs: completedAt.getTime() - receivedAt.getTime(),
              ...(d.upstreamStartedAt
                ? {
                    upstreamStartedAt: d.upstreamStartedAt,
                    upstreamMs: completedAt.getTime() - d.upstreamStartedAt.getTime()
                  }
                : {}),
              ...(d.firstTokenAt && d.upstreamStartedAt
                ? {
                    firstTokenAt: d.firstTokenAt,
                    timeToFirstTokenMs:
                      d.firstTokenAt.getTime() - d.upstreamStartedAt.getTime()
                  }
                : {})
            },
            request: requestStats(d.parsed)
          },
          retentionDays: principal.instance.logRetentionDays,
          ...(principal.rules.data.contentLogging && !guardrailLog?.blocked
            ? {
                content: {
                  request: request.body,
                  response: d.response,
                  retentionDays: settings.contentLogging.retentionDays
                }
              }
            : {})
        });
      } catch (error) {
        console.error('[ai-gateway] Could not record an inference log', error);
      }
    };

    let reject = (
      error: GatewayError,
      stage: InferenceErrorStage,
      extra: { parsed?: ParsedRequest; route?: GatewayRoute } = {}
    ): InferenceResult => {
      record({ status: 'rejected', error: logError(error, stage), ...extra });
      return { type: 'error', error, headers };
    };

    let attemptLog = (
      candidate: GatewayRouteCandidate,
      startedAt: Date,
      outcome: InferenceAttempt['outcome'],
      error?: InferenceError
    ): InferenceAttempt => ({
      ...connectionRefOf(candidate),
      providerSlug: candidate.providerSlug,
      offeringId: candidate.offeringId,
      vendorModelId: candidate.vendorModelId,
      startedAt,
      durationMs: now().getTime() - startedAt.getTime(),
      outcome,
      ...(error ? { error } : {})
    });

    let costsOf = (candidate: GatewayRouteCandidate, usage: GatewayUsage) => {
      let promptCaching = deps.promptCaching(
        candidate.providerSlug,
        candidate.vendorModelId
      )?.pricing;

      return {
        billedCost: {
          ...computeCost({ pricing: candidate.billedPricing, usage, promptCaching }),
          pricingSource: candidate.billedPricingSource
        },
        providerCost: computeCost({ pricing: candidate.providerPricing, usage, promptCaching })
      };
    };

    // What the customer pays Metorial for this response, matching the log's `metorialUsd`. Upstream
    // cost never leaves the gateway, so the margin on Metorial-billed models stays private.
    let metorialPriceOf = (
      route: GatewayRoute,
      candidate: GatewayRouteCandidate,
      usage: GatewayUsage
    ) => {
      let decision = route.virtualModel?.decision;
      let decisionUsd = decision?.source == 'platform' ? decision.costUsd : 0;
      if (candidate.connectionOwner != 'platform') return decisionUsd;

      let billed = costsOf(candidate, usage).billedCost;
      return billed.priced ? billed.totalUsd + decisionUsd : null;
    };

    let settle = (
      candidate: GatewayRouteCandidate,
      usage: GatewayUsage,
      billedCostUsd: number
    ) =>
      void deps.limiter
        .settle({
          principal,
          usage,
          billedCostUsd,
          metorialBilled: candidate.connectionOwner == 'platform'
        })
        .catch(error => console.error('[ai-gateway] Could not charge inference usage', error));

    let parsed: ParsedRequest;
    try {
      parsed = adapter.parseRequest(request.body, { countTokens: request.countTokens });
    } catch (error) {
      if (isDialectRequestError(error)) return reject(error.toGatewayError(), 'request');
      throw error;
    }

    let { disabled, billingRestriction } = principal.project;
    if (disabled) return reject(projectDisabledError(disabled.reason), 'limits', { parsed });

    // Before limits, so blocked requests never count. Redaction replaces the request for every
    // later step: routing, the provider, the cache and content logging only see redacted text.
    let guardrails = guardrailService.checkInput({
      principal,
      options: parsed.options,
      body: request.body
    });
    guardrailLog = guardrails?.log;
    if (guardrails?.blocked) {
      return reject(guardrailBlockedError(guardrails.blocked), 'request', { parsed });
    }
    if (guardrails?.redacted) {
      parsed = { ...parsed, options: guardrails.redacted.options };
      request = { ...request, body: guardrails.redacted.body };
      body = isObject(request.body) ? request.body : {};
    }

    let decision: LimitDecision = { allowed: true, headers: {} };

    if (!request.countTokens) {
      // Limits protect spend but must not take inference down with them.
      try {
        decision = await deps.limiter.acquire({
          principal,
          dialect: request.dialect,
          estimateInputTokens: () =>
            summarizeRequest(request.dialect, request.body).estimatedInputTokens
        });
      } catch (error) {
        console.error('[ai-gateway] Could not check limits, allowing the request', error);
      }

      Object.assign(headers, decision.headers);
      if (!decision.allowed) return reject(decision.error, 'limits', { parsed });
    }

    let cache = await openResponseCache({
      cache: deps.cache,
      principal,
      control: request.cache,
      parsed,
      operation
    });
    if (cache.status != 'off') headers['x-metorial-cache'] = cache.status;

    if (cache.hit) {
      let hit = cache.hit;
      let served = await replayCachedResponse({
        hit,
        adapter,
        parsed,
        context: { id: logId, model: hit.model.slug, createdAt: receivedAt, costOf: () => 0 },
        clientClosedError,
        onDone: outcome => {
          if (outcome.status == 'succeeded') {
            void deps.limiter
              .settle({
                principal,
                usage: emptyUsage(),
                billedCostUsd: 0,
                metorialBilled: false
              })
              .catch(error =>
                console.error('[ai-gateway] Could not settle a cache hit', error)
              );
          }
          record({
            status: outcome.status,
            parsed,
            model: hit.model,
            usage: emptyUsage(),
            finishReason: effectiveFinish(outcome.collected),
            ...(outcome.error ? { error: logError(outcome.error, 'internal') } : {}),
            response: outcome.response,
            cache: cacheHitLog(hit, now())
          });
        }
      });

      if (served) {
        Object.assign(headers, cacheHitHeaders(hit, now()), {
          'x-metorial-model': hit.model.slug
        });
        return { ...served, headers };
      }
      headers['x-metorial-cache'] = 'miss';
    }

    let affinityKey = promptAffinityKey({
      options: parsed.options,
      principal,
      scope: principal.rules.promptCaching.affinity
    });

    let route: GatewayRoute;
    try {
      route = await deps.route({
        principal,
        model: parsed.model,
        dialect: request.dialect,
        body: request.body,
        metadata: request.metadata,
        affinityKey
      });
    } catch (error) {
      let gatewayError = toGatewayError(error);
      if (gatewayError.status < 500) return reject(gatewayError, 'routing', { parsed });

      console.error('[ai-gateway] Routing failed unexpectedly', error);
      record({ status: 'failed', parsed, error: logError(gatewayError, 'routing') });
      return { type: 'error', error: gatewayError, headers };
    }

    let routable = route.candidates;

    if (billingRestriction) {
      routable = routable.filter(candidate => candidate.connectionOwner != 'platform');
      if (!routable.length) {
        return reject(billingRestrictedError(billingRestriction.reason), 'limits', {
          parsed,
          route
        });
      }
    }

    let metorialBillingLimit = decision.allowed ? decision.metorialBillingLimit : undefined;
    if (metorialBillingLimit) {
      let customerBilled = routable.filter(
        candidate => candidate.connectionOwner != 'platform'
      );

      if (customerBilled.length < routable.length) metorialBillingLimit.onEnforced();
      if (!customerBilled.length)
        return reject(metorialBillingLimit.error, 'limits', { parsed, route });

      routable = customerBilled;
    }

    let options = applyOverrides(parsed.options, route.overrides);
    let candidates = routable.slice(0, settings.fallbacksEnabled ? maxAttempts : 1);

    if (request.countTokens) {
      let candidate = candidates[0]!;
      let tokens: number | null = null;
      let upstreamStartedAt = now();

      try {
        let connection = await deps.resolveConnection(candidate);
        tokens = await deps.countTokens({
          candidate,
          connection,
          body,
          signal: request.signal
        });
      } catch (error) {
        console.warn('[ai-gateway] Exact token counting failed, estimating instead', error);
      }

      let inputTokens =
        tokens ?? summarizeRequest(request.dialect, request.body).estimatedInputTokens;
      let response = { input_tokens: inputTokens };

      record({
        status: 'succeeded',
        parsed,
        route,
        candidate,
        usage: inputOnlyUsage(inputTokens),
        upstreamStartedAt,
        response
      });

      return { type: 'json', body: response, headers };
    }

    let attempts: InferenceAttempt[] = [];
    let lastFailure: UpstreamFailure | null = null;
    let upstreamStartedAt: Date | undefined;
    let committed: { candidate: GatewayRouteCandidate; success: AttemptSuccess } | null = null;

    let promptCacheMode = request.promptCache ?? principal.rules.promptCaching.mode;

    for (let candidate of candidates) {
      let result = await attempt({
        candidate,
        options: applyPromptCaching({
          options,
          caching: deps.promptCaching(candidate.providerSlug, candidate.vendorModelId),
          mode: promptCacheMode,
          affinityKey
        }),
        stream: parsed.stream,
        signal: request.signal
      });
      upstreamStartedAt ??= result.startedAt;

      if (result.ok) {
        committed = { candidate, success: result };
        break;
      }

      let error = logError(result.failure.error, 'upstream', result.failure);

      if (result.cancelled) {
        attempts.push(attemptLog(candidate, result.startedAt, 'cancelled', error));
        record({
          status: 'cancelled',
          parsed,
          route,
          candidate,
          attempts,
          error,
          upstreamStartedAt
        });
        return { type: 'error', error: clientClosedError, headers };
      }

      attempts.push(attemptLog(candidate, result.startedAt, 'failed', error));
      if (result.failure.authFailure) deps.reportAuthFailure(candidate);

      lastFailure = result.failure;
      if (!result.failure.retryable) break;
    }

    if (!committed) {
      let failure = lastFailure!;
      record({
        status: 'failed',
        parsed,
        route,
        candidate: candidates[attempts.length - 1],
        attempts,
        error: logError(failure.error, 'upstream', failure),
        upstreamStartedAt
      });
      if (failure.retryAfter) headers['retry-after'] = failure.retryAfter;

      return { type: 'error', error: failure.error, headers };
    }

    let { candidate, success } = committed;
    let context: ResponseContext = {
      id: logId,
      model: candidate.model.slug,
      createdAt: receivedAt,
      costOf: usage => metorialPriceOf(route, candidate, usage)
    };

    headers['x-metorial-model'] = candidate.model.slug;
    headers['x-metorial-provider'] =
      candidate.connectionOwner == 'platform' ? metorialProviderSlug : candidate.providerSlug;

    let cacheWriter = cache.startWrite?.() ?? null;

    let succeed = (collected: CollectedResponse, response: unknown) => {
      guardrailLog = guardrailService.checkOutput({
        principal,
        response: collected,
        log: guardrailLog
      });

      let costs = costsOf(candidate, collected.usage);
      settle(candidate, collected.usage, costs.billedCost.totalUsd);

      if (candidate.connectionOwner == 'platform' && !costs.billedCost.priced) {
        console.warn('[ai-gateway] Metorial-billed request has unpriced usage', {
          logId,
          offeringId: candidate.offeringId,
          routingRuleSlug: candidate.routingRuleSlug,
          unpricedComponents: costs.billedCost.unpricedComponents ?? []
        });
      }

      if (candidate.connectionOwner == 'platform') {
        try {
          deps.chargeBilledUsage({
            projectId: principal.project.id,
            costUsd: costs.billedCost.totalUsd,
            requests: 1
          });
        } catch (error) {
          console.error('[ai-gateway] Could not charge billed usage', error);
        }
      }

      record({
        status: 'succeeded',
        parsed,
        route,
        candidate,
        attempts: [...attempts, attemptLog(candidate, success.startedAt, 'succeeded')],
        finishReason: effectiveFinish(collected),
        usage: collected.usage,
        costs,
        upstreamStartedAt,
        firstTokenAt: success.firstTokenAt,
        response
      });

      commitCacheWrite(cacheWriter, {
        collected,
        sourceLogId: logId,
        billedCostUsd: costs.billedCost.totalUsd,
        model: candidate.model
      });
    };

    if (!parsed.stream) {
      let collector = createCollector();
      success.buffered.forEach(part => {
        collector.push(part);
        cacheWriter?.push(part);
      });

      let collected = collector.result();
      let response = adapter.toResponse({ collected, context, request: parsed });
      succeed(collected, response);

      return { type: 'json', body: response, headers };
    }

    let encoder = adapter.createStreamEncoder({ context, request: parsed });
    let collector = createCollector();
    let settled = false;

    let fail = (
      status: 'failed' | 'cancelled',
      error: GatewayError,
      failure?: UpstreamFailure
    ) => {
      if (settled) return;
      settled = true;
      cacheWriter?.discard();

      let logged = logError(error, 'upstream', failure);
      record({
        status,
        parsed,
        route,
        candidate,
        attempts: [...attempts, attemptLog(candidate, success.startedAt, status, logged)],
        error: logged,
        upstreamStartedAt,
        firstTokenAt: success.firstTokenAt,
        response: adapter.toResponse({
          collected: collector.result(),
          context,
          request: parsed
        })
      });
    };

    // Returns whether the response is over.
    let handle = (part: LanguageModelV4StreamPart, emit: (event: SseEvent) => void) => {
      if (part.type == 'error') {
        let failure = classifyUpstreamError(part.error, candidate);
        encoder.fail(failure.error).forEach(emit);
        fail('failed', failure.error, failure);
        return true;
      }

      collector.push(part);
      cacheWriter?.push(part);
      encoder.push(part).forEach(emit);

      if (part.type == 'finish') {
        settled = true;
        let collected = collector.result();
        succeed(collected, adapter.toResponse({ collected, context, request: parsed }));
        return true;
      }

      return false;
    };

    let events = new ReadableStream<SseEvent>({
      start: controller => {
        let emit = (event: SseEvent) => controller.enqueue(event);
        for (let part of success.buffered) {
          if (handle(part, emit)) {
            controller.close();
            return;
          }
        }
      },

      // Pull until something was emitted: a pull that enqueues nothing is not called again.
      pull: async controller => {
        let emitted = false;
        let emit = (event: SseEvent) => {
          emitted = true;
          controller.enqueue(event);
        };

        while (!emitted) {
          let next: Awaited<ReturnType<typeof success.reader.read>>;
          try {
            next = await success.reader.read();
          } catch (error) {
            if (settled) return;
            if (request.signal?.aborted) {
              fail('cancelled', clientClosedError);
              controller.close();
              return;
            }

            let failure = classifyUpstreamError(error, candidate);
            encoder.fail(failure.error).forEach(emit);
            fail('failed', failure.error, failure);
            controller.close();
            return;
          }

          // The client cancelled while the read was pending; the stream is already closed.
          if (settled) return;

          if (next.done) {
            encoder.fail(incompleteStreamError).forEach(emit);
            fail('failed', incompleteStreamError);
            controller.close();
            return;
          }

          if (handle(next.value, emit)) {
            controller.close();
            return;
          }
        }
      },

      cancel: () => {
        success.abort.abort();
        void success.reader.cancel().catch(() => {});
        fail('cancelled', clientClosedError);
      }
    });

    return { type: 'stream', events, headers };
  };

  return {
    run: async (request: InferenceRequest): Promise<InferenceResult> => {
      try {
        return await run(request);
      } catch (error) {
        console.error('[ai-gateway] Inference failed unexpectedly', error);
        return { type: 'error', error: toGatewayError(error), headers: {} };
      }
    }
  };
};

export type InferenceRunner = ReturnType<typeof createInferenceRunner>;
