import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogle } from '@ai-sdk/google';
import { createGroq } from '@ai-sdk/groq';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LanguageModelV4 } from '@ai-sdk/provider';
import { v } from '@lowerdeck/validation';
import type { ConnectionCheckResult } from '@mtsrc/ai-gateway-spec';
import { defineProvider, lastFourHint, type ProviderUpstream } from '../lib/definition';
import { checkModelList } from '../lib/modelList';

let gatewayBaseUrl = 'https://gateway.ai.cloudflare.com/v1';

let cloudflareApiUrl = 'https://api.cloudflare.com/client/v4';

// The AI SDK providers refuse to build without a key. It never reaches Cloudflare: the gateway
// fetch strips every provider auth header so the gateway bills the request itself.
let placeholderKey = 'cloudflare-ai-gateway';

let providerAuthHeaders = ['authorization', 'x-api-key', 'x-goog-api-key'];

// Both ids become part of the gateway URL path, so they are restricted to what Cloudflare issues.
let accountIdPattern = /^[a-f0-9]{32}$/;

let gatewayIdPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

type GatewayModelFactory = (d: {
  baseUrl: string;
  fetch: typeof fetch;
}) => (modelId: string) => LanguageModelV4;

type GatewayUpstream = ProviderUpstream & { model: GatewayModelFactory };

let gatewayUpstreams: GatewayUpstream[] = [
  {
    vendorSlug: 'openai',
    path: 'openai',
    model: d => modelId =>
      createOpenAI({ apiKey: placeholderKey, baseURL: d.baseUrl, fetch: d.fetch }).responses(
        modelId
      )
  },
  {
    vendorSlug: 'anthropic',
    path: 'anthropic',
    model: d =>
      createAnthropic({ apiKey: placeholderKey, baseURL: `${d.baseUrl}/v1`, fetch: d.fetch })
  },
  {
    vendorSlug: 'google-ai-studio',
    path: 'google-ai-studio',
    model: d =>
      createGoogle({ apiKey: placeholderKey, baseURL: `${d.baseUrl}/v1beta`, fetch: d.fetch })
  },
  {
    vendorSlug: 'xai',
    path: 'grok',
    // Unified Billing only covers xAI's Chat Completions endpoint, not its Responses API.
    model: d => modelId =>
      createOpenAICompatible({
        name: 'xai',
        apiKey: placeholderKey,
        baseURL: `${d.baseUrl}/v1`,
        fetch: d.fetch,
        includeUsage: true
      }).chatModel(modelId)
  },
  {
    vendorSlug: 'groq',
    path: 'groq',
    model: d => createGroq({ apiKey: placeholderKey, baseURL: d.baseUrl, fetch: d.fetch })
  }
];

let upstreamByPath = new Map(gatewayUpstreams.map(upstream => [upstream.path, upstream]));

type GatewayConfig = { accountId: string; gatewayId: string };

let gatewayUrl = (config: GatewayConfig, path: string) =>
  [
    gatewayBaseUrl,
    encodeURIComponent(config.accountId),
    encodeURIComponent(config.gatewayId),
    path
  ].join('/');

let gatewayFetch = (d: { apiKey: string; fetch: typeof fetch }) =>
  (async (input: RequestInfo | URL, init?: RequestInit) => {
    let headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init?.headers).forEach((value, key) => headers.set(key, value));

    for (let name of providerAuthHeaders) headers.delete(name);
    headers.set('cf-aig-authorization', `Bearer ${d.apiKey}`);

    return await d.fetch(input, { ...init, headers });
  }) as typeof fetch;

let splitModelId = (modelId: string) => {
  let separator = modelId.indexOf('/');
  let upstream = separator > 0 ? upstreamByPath.get(modelId.slice(0, separator)) : undefined;
  let upstreamModelId = modelId.slice(separator + 1);

  if (!upstream || !upstreamModelId) {
    throw new Error(
      `Cloudflare AI Gateway model "${modelId}" must start with one of ${gatewayUpstreams
        .map(entry => `${entry.path}/`)
        .join(', ')}.`
    );
  }

  return { upstream, upstreamModelId };
};

// Account-owned and user-owned tokens verify at different endpoints. Verifying proves the token
// is active, but not that it carries the AI Gateway Run permission.
let checkToken = async (d: {
  apiKey: string;
  accountId: string;
  signal: AbortSignal;
  fetch: typeof fetch;
}): Promise<ConnectionCheckResult> => {
  let check = (url: string) =>
    checkModelList({
      url,
      headers: { authorization: `Bearer ${d.apiKey}` },
      signal: d.signal,
      fetch: d.fetch
    });

  let account = await check(
    `${cloudflareApiUrl}/accounts/${encodeURIComponent(d.accountId)}/tokens/verify`
  );
  if (account.outcome != 'invalid') return account;

  let user = await check(`${cloudflareApiUrl}/user/tokens/verify`);

  return user.outcome == 'valid' ? user : account;
};

// The gateway authenticates before it reads the body, so an empty request is rejected with a
// 401 when the token cannot run this gateway and with a 400 otherwise, without billing anything.
let checkGateway = async (d: {
  apiKey: string;
  config: GatewayConfig;
  signal: AbortSignal;
  fetch: typeof fetch;
}): Promise<ConnectionCheckResult> => {
  let response: Response;

  try {
    response = await d.fetch(gatewayUrl(d.config, 'compat/chat/completions'), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'cf-aig-authorization': `Bearer ${d.apiKey}`
      },
      body: '{}',
      signal: d.signal
    });
  } catch (error) {
    return {
      outcome: 'unreachable',
      message:
        error instanceof Error ? error.message : 'Cloudflare AI Gateway could not be reached.'
    };
  }

  await response.body?.cancel();

  if (response.status == 401 || response.status == 403) {
    return {
      outcome: 'invalid',
      httpStatus: response.status,
      message: `Cloudflare AI Gateway rejected the token for gateway "${d.config.gatewayId}". The token needs the AI Gateway Run permission on this account.`
    };
  }

  if (response.status == 429 || response.status >= 500) {
    return {
      outcome: 'unreachable',
      httpStatus: response.status,
      message: response.statusText
    };
  }

  return { outcome: 'valid', httpStatus: response.status };
};

export let cloudflareGatewayProvider = defineProvider({
  slug: 'cloudflare-ai-gateway',
  name: 'Cloudflare AI Gateway',
  website: 'https://developers.cloudflare.com/ai-gateway',
  docs: 'https://developers.cloudflare.com/ai-gateway/features/unified-billing',
  credentials: v.object({ apiKey: v.string({ modifiers: [v.minLength(1)] }) }),
  config: v.object({
    accountId: v.string({
      modifiers: [
        v.regex(accountIdPattern, {
          message: 'The account id is the 32-character hex id from the Cloudflare dashboard.'
        })
      ]
    }),
    gatewayId: v.string({
      modifiers: [
        v.regex(gatewayIdPattern, {
          message:
            'The gateway id may only contain letters, digits, hyphens and underscores (at most 64).'
        })
      ]
    })
  }),
  features: [],
  credentialHint: credentials => lastFourHint(credentials.apiKey),
  check: async ctx => {
    let token = await checkToken({
      apiKey: ctx.credentials.apiKey,
      accountId: ctx.config.accountId,
      signal: ctx.signal,
      fetch: ctx.fetch
    });
    if (token.outcome != 'valid') return token;

    return await checkGateway({
      apiKey: ctx.credentials.apiKey,
      config: ctx.config,
      signal: ctx.signal,
      fetch: ctx.fetch
    });
  },
  languageModel: ctx => {
    let { upstream, upstreamModelId } = splitModelId(ctx.modelId);

    return upstream.model({
      baseUrl: gatewayUrl(ctx.config, upstream.path),
      fetch: gatewayFetch({ apiKey: ctx.credentials.apiKey, fetch: ctx.fetch })
    })(upstreamModelId);
  },
  providerOptionsKey: 'cloudflare-ai-gateway',
  enforcedProviderOptions: { openai: { store: false } },
  upstreams: gatewayUpstreams.map(({ vendorSlug, path }) => ({ vendorSlug, path }))
});
