export type PlaygroundErrorKind =
  | 'limit'
  | 'guardrail'
  | 'auth'
  | 'unavailable'
  | 'request'
  | 'upstream'
  | 'network'
  | 'unknown';

export type PlaygroundError = {
  kind: PlaygroundErrorKind;
  status: number | null;
  code: string | null;
  title: string;
  message: string;
};

let limitTitles: Record<string, string> = {
  rate_limit_exceeded: 'Rate Limit Reached',
  spend_limit_exceeded: 'Spend Limit Reached',
  plan_limit_exceeded: 'Plan Limit Reached',
  request_too_large: 'Request Too Large'
};

let isObject = (value: unknown): value is Record<string, any> =>
  !!value && typeof value == 'object' && !Array.isArray(value);

export let readGatewayErrorBody = (body: unknown) => {
  let error = isObject(body) && isObject(body.error) ? body.error : null;

  return {
    code: typeof error?.code == 'string' ? error.code : null,
    type: typeof error?.type == 'string' ? error.type : null,
    message: typeof error?.message == 'string' ? error.message : null
  };
};

export let describeGatewayError = (input: {
  status: number | null;
  body: unknown;
}): PlaygroundError => {
  let { code, type, message } = readGatewayErrorBody(input.body);
  let status = input.status;
  let fallback = message ?? (status ? `The gateway answered with status ${status}.` : '');

  if (code && limitTitles[code]) {
    return { kind: 'limit', status, code, title: limitTitles[code], message: fallback };
  }

  if (code == 'guardrail_blocked') {
    return {
      kind: 'guardrail',
      status,
      code,
      title: 'Blocked by Guardrails',
      message: message ?? 'The request matched a guardrail that blocks it.'
    };
  }

  if (code == 'gateway_disabled' || code == 'billing_restricted') {
    return {
      kind: 'unavailable',
      status,
      code,
      title: 'Gateway Unavailable',
      message: fallback
    };
  }

  if (status == 401) {
    return {
      kind: 'auth',
      status,
      code,
      title: 'Session Expired',
      message: message ?? 'The playground session is no longer valid.'
    };
  }

  if (status == 429) {
    return { kind: 'limit', status, code, title: 'Rate Limited', message: fallback };
  }

  if (code?.startsWith('upstream_') || (status !== null && status >= 500)) {
    return { kind: 'upstream', status, code, title: 'Provider Error', message: fallback };
  }

  if (status !== null && status >= 400) {
    return {
      kind: 'request',
      status,
      code: code ?? type,
      title: 'Request Failed',
      message: fallback
    };
  }

  return {
    kind: 'unknown',
    status,
    code: code ?? type,
    title: 'Request Failed',
    message: fallback || 'Something went wrong while talking to the gateway.'
  };
};

export let networkError = (message?: string): PlaygroundError => ({
  kind: 'network',
  status: null,
  code: null,
  title: 'Gateway Unreachable',
  message: message || 'The browser could not reach the gateway.'
});

export class PlaygroundRequestError extends Error {
  constructor(
    readonly error: PlaygroundError,
    readonly requestId: string | null = null
  ) {
    super(error.message);
  }
}
