import { cors, createHono } from '@lowerdeck/hono';
import type { InferenceRequest, InferenceResult } from '@mtsrc/ai-gateway-module-inference';
import {
  cacheAgeHeader,
  cacheHeader,
  cacheTtlHeader,
  parseCacheControl,
  parsePromptCacheMode,
  parseRequestMetadata,
  promptCacheHeader,
  requestMetadataHeader,
  type CacheControl,
  type GatewayPrincipal,
  type PromptCachingMode,
  type RequestMetadata
} from '@mtsrc/ai-gateway-spec';
import type { Context } from 'hono';
import { errorResponse, toGatewayError, type Dialect, type GatewayError } from './lib/errors';
import {
  anthropicModel,
  anthropicModelList,
  openaiModel,
  openaiModelList,
  type ListedModel
} from './lib/models';
import { sseResponse } from './lib/sse';

export type InferenceDependencies = {
  authenticate: (d: {
    token: string | undefined;
    userAgent: string | undefined;
  }) => Promise<GatewayPrincipal>;
  extractToken: (headers: { authorization?: string; apiKey?: string }) => string | undefined;
  run: (request: InferenceRequest) => Promise<InferenceResult>;
  listModels: (d: { principal: GatewayPrincipal }) => Promise<ListedModel[]>;
  keepAliveMs?: number;
};

type Variables = { principal: GatewayPrincipal; dialect: Dialect };

let maxBodyBytes = 32 * 1024 * 1024;
let defaultKeepAliveMs = 15_000;

// Anthropic SDKs always send `anthropic-version`; OpenAI-style clients never do. Shared
// endpoints like /v1/models use it to answer in the shape the caller's SDK expects.
let dialectOfRequest = (c: Context): Dialect =>
  c.req.header('anthropic-version') ? 'anthropic_messages' : 'openai_chat';

export let createInferenceApp = (deps: InferenceDependencies) => {
  let app = createHono<{ Variables: Variables }>();
  let keepAliveMs = deps.keepAliveMs ?? defaultKeepAliveMs;

  app.use(
    '/v1/*',
    cors({
      origin: '*',
      allowMethods: ['GET', 'POST', 'OPTIONS'],
      allowHeaders: [
        'Authorization',
        'Content-Type',
        'x-api-key',
        'anthropic-version',
        'anthropic-beta',
        'OpenAI-Organization',
        'OpenAI-Project',
        requestMetadataHeader,
        cacheHeader,
        cacheTtlHeader,
        promptCacheHeader
      ],
      exposeHeaders: [
        cacheHeader,
        cacheAgeHeader,
        'x-metorial-request-id',
        'x-metorial-model',
        'x-metorial-provider'
      ],
      maxAge: 86400
    })
  );

  app.onError((error, c) =>
    errorResponse(c.get('dialect') ?? dialectOfRequest(c), toGatewayError(error))
  );

  app.get('/ping', c => c.text('OK'));

  let authenticated =
    (dialect: Dialect | 'detect') =>
    async (c: Context<{ Variables: Variables }>, next: () => Promise<void>) => {
      let resolved = dialect == 'detect' ? dialectOfRequest(c) : dialect;
      c.set('dialect', resolved);

      try {
        let principal = await deps.authenticate({
          token: deps.extractToken({
            authorization: c.req.header('authorization'),
            apiKey: c.req.header('x-api-key')
          }),
          userAgent: c.req.header('user-agent')
        });
        c.set('principal', principal);
      } catch (error) {
        return errorResponse(resolved, toGatewayError(error));
      }

      await next();
    };

  let readRequest = async (
    c: Context<{ Variables: Variables }>
  ): Promise<
    | {
        body: unknown;
        metadata: RequestMetadata;
        cache: CacheControl;
        promptCache: PromptCachingMode | undefined;
      }
    | { error: GatewayError }
  > => {
    let metadata = parseRequestMetadata(c.req.header(requestMetadataHeader));
    if ('error' in metadata) {
      return { error: { status: 400, code: 'invalid_metadata', message: metadata.error } };
    }

    let cache = parseCacheControl({
      mode: c.req.header(cacheHeader),
      ttl: c.req.header(cacheTtlHeader)
    });
    if ('error' in cache) {
      return { error: { status: 400, code: 'invalid_cache_header', message: cache.error } };
    }

    let promptCache = parsePromptCacheMode(c.req.header(promptCacheHeader));
    if ('error' in promptCache) {
      return {
        error: { status: 400, code: 'invalid_cache_header', message: promptCache.error }
      };
    }

    let declared = Number(c.req.header('content-length') ?? 0);
    if (declared > maxBodyBytes) {
      return {
        error: {
          status: 413,
          code: 'request_too_large',
          message: 'The request body is too large.'
        }
      };
    }

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return {
        error: {
          status: 400,
          code: 'invalid_json',
          message: 'The request body must be valid JSON.'
        }
      };
    }

    return {
      body,
      metadata: metadata.metadata,
      cache: cache.control,
      promptCache: promptCache.mode
    };
  };

  let inference =
    (dialect: Dialect, d: { countTokens?: boolean } = {}) =>
    async (c: Context<{ Variables: Variables }>) => {
      let receivedAt = new Date();

      let request = await readRequest(c);
      if ('error' in request) return errorResponse(dialect, request.error);

      let result = await deps.run({
        principal: c.get('principal'),
        dialect,
        body: request.body,
        metadata: request.metadata,
        cache: request.cache,
        promptCache: request.promptCache,
        countTokens: d.countTokens,
        requestId: c.req.header('x-request-id'),
        userAgent: c.req.header('user-agent'),
        signal: c.req.raw.signal,
        receivedAt
      });

      if (result.type == 'error') return errorResponse(dialect, result.error, result.headers);
      if (result.type == 'json')
        return Response.json(result.body, { headers: result.headers });

      return sseResponse({ events: result.events, headers: result.headers, keepAliveMs });
    };

  app.get('/v1/models', authenticated('detect'), async c => {
    let models = await deps.listModels({ principal: c.get('principal') });

    return c.json(
      c.get('dialect') == 'anthropic_messages'
        ? anthropicModelList(models)
        : openaiModelList(models)
    );
  });

  app.get('/v1/models/:model{.+}', authenticated('detect'), async c => {
    let slug = c.req.param('model');
    let models = await deps.listModels({ principal: c.get('principal') });

    let model = models.find(model => model.slug == slug);
    if (!model) {
      return errorResponse(c.get('dialect'), {
        status: 404,
        code: 'model_not_found',
        message: `The model "${slug}" does not exist or is not available to this token.`
      });
    }

    return c.json(
      c.get('dialect') == 'anthropic_messages' ? anthropicModel(model) : openaiModel(model)
    );
  });

  app.post('/v1/chat/completions', authenticated('openai_chat'), inference('openai_chat'));
  app.post('/v1/responses', authenticated('open_responses'), inference('open_responses'));
  app.post(
    '/v1/messages',
    authenticated('anthropic_messages'),
    inference('anthropic_messages')
  );
  app.post(
    '/v1/messages/count_tokens',
    authenticated('anthropic_messages'),
    inference('anthropic_messages', { countTokens: true })
  );

  app.notFound(c =>
    errorResponse(dialectOfRequest(c), {
      status: 404,
      code: 'route_not_found',
      message: `${c.req.method} ${new URL(c.req.url).pathname} is not an endpoint of the AI gateway.`
    })
  );

  return app;
};
