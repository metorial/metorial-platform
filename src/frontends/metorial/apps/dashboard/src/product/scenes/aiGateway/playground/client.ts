import {
  applyCompletionEvent,
  type CompletionState,
  createCompletionState,
  hasCompletionOutput
} from './completion';
import { describeGatewayError, networkError, PlaygroundRequestError } from './errors';
import type { PlaygroundCacheMode } from './request';
import { parseSse } from './sse';

// Same as `gatewayMetadataHeader` in `common/codeTabs`, which can't be imported here without
// pulling the UI and loaders into this network-only module.
let metadataHeader = 'x-metorial-metadata';

let cacheHeader = 'x-metorial-cache';

let cacheAgeHeader = 'x-metorial-cache-age';

export type GatewayResponseInfo = {
  requestId: string | null;
  model: string | null;
  provider: string | null;
  cache: { status: string; ageSeconds: number | null } | null;
};

export type StreamChatResult = GatewayResponseInfo & {
  completion: CompletionState;
  timeToFirstTokenMs: number | null;
  totalMs: number;
};

export let readGatewayResponseInfo = (headers: Headers): GatewayResponseInfo => {
  let cacheStatus = headers.get(cacheHeader);
  let cacheAge = headers.get(cacheAgeHeader);

  return {
    requestId: headers.get('x-metorial-request-id'),
    model: headers.get('x-metorial-model'),
    provider: headers.get('x-metorial-provider'),
    cache: cacheStatus
      ? {
          status: cacheStatus.toLowerCase(),
          ageSeconds: cacheAge && Number.isFinite(Number(cacheAge)) ? Number(cacheAge) : null
        }
      : null
  };
};

export let joinGatewayUrl = (inferenceUrl: string, path: string) =>
  `${inferenceUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;

let readJson = async (response: Response) => {
  try {
    return await response.json();
  } catch {
    return null;
  }
};

export let streamChatCompletion = async (input: {
  url: string;
  token: string;
  body: Record<string, unknown>;
  metadata?: Record<string, string> | null;
  cache?: PlaygroundCacheMode;
  signal: AbortSignal;
  onHeaders?: (info: GatewayResponseInfo) => void;
  onUpdate?: (state: CompletionState, timing: { timeToFirstTokenMs: number | null }) => void;
}): Promise<StreamChatResult> => {
  let startedAt = performance.now();
  let headers: Record<string, string> = {
    Authorization: `Bearer ${input.token}`,
    'Content-Type': 'application/json',
    Accept: 'text/event-stream'
  };

  if (input.metadata && Object.keys(input.metadata).length) {
    headers[metadataHeader] = JSON.stringify(input.metadata);
  }
  if (input.cache && input.cache != 'default') headers[cacheHeader] = input.cache;

  let response: Response;
  try {
    response = await fetch(input.url, {
      method: 'POST',
      headers,
      body: JSON.stringify(input.body),
      signal: input.signal
    });
  } catch (error) {
    if (input.signal.aborted) throw error;
    throw new PlaygroundRequestError(networkError((error as Error)?.message));
  }

  let info = readGatewayResponseInfo(response.headers);

  if (!response.ok) {
    let body = await readJson(response);
    throw new PlaygroundRequestError(
      describeGatewayError({ status: response.status, body }),
      info.requestId
    );
  }

  input.onHeaders?.(info);

  let state = createCompletionState();
  let timeToFirstTokenMs: number | null = null;

  let contentType = response.headers.get('content-type') ?? '';
  if (!response.body || !contentType.includes('text/event-stream')) {
    let body = await readJson(response);
    throw new PlaygroundRequestError(
      describeGatewayError({ status: response.status, body }),
      info.requestId
    );
  }

  await parseSse(response.body, event => {
    state = applyCompletionEvent(state, event.data);

    if (timeToFirstTokenMs === null && hasCompletionOutput(state)) {
      timeToFirstTokenMs = Math.round(performance.now() - startedAt);
    }

    input.onUpdate?.(state, { timeToFirstTokenMs });
  });

  return {
    ...info,
    model: info.model ?? state.model,
    completion: state,
    timeToFirstTokenMs,
    totalMs: Math.round(performance.now() - startedAt)
  };
};
