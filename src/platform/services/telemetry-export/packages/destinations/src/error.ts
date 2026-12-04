export type DestinationErrorKind = 'auth' | 'invalid' | 'rate_limited' | 'transient';

export type DestinationErrorDetails = {
  code: 'http_error' | 'provider_error' | 'network_error';
  httpStatusCode: number | null;
  httpStatusText: string | null;
  providerErrorCode: string | null;
  responseBody: string | null;
};

export class DestinationError extends Error {
  constructor(
    message: string,
    readonly kind: DestinationErrorKind,
    readonly details: DestinationErrorDetails,
    readonly retryAfterMs: number | null = null
  ) {
    super(message);
    this.name = 'DestinationError';
  }
}

let maxResponseBodyLength = 4000;

export let readResponseBody = async (response: Response, sensitiveValues: string[]) => {
  let body: string;
  try {
    body = await response.text();
  } catch {
    return null;
  }

  let sanitized = sensitiveValues
    .filter(value => value.length > 0)
    .reduce((value, sensitive) => value.replaceAll(sensitive, '[REDACTED]'), body)
    .trim();

  return sanitized ? sanitized.slice(0, maxResponseBodyLength) : null;
};

export let classifyHttpStatus = (status: number): DestinationErrorKind => {
  if (status == 401 || status == 403) return 'auth';
  if (status == 429) return 'rate_limited';
  if (status == 408 || status >= 500) return 'transient';

  return 'invalid';
};

export let parseRetryAfter = (value: string | null, now = Date.now()) => {
  if (!value) return null;

  let seconds = Number(value.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000);

  let date = Date.parse(value);
  if (Number.isNaN(date)) return null;

  return Math.max(0, date - now);
};

export let httpError = async (d: {
  label: string;
  response: Response;
  sensitiveValues: string[];
}) => {
  let { response } = d;

  return new DestinationError(
    `${d.label} delivery failed with HTTP ${response.status}${
      response.statusText ? ` ${response.statusText}` : ''
    }`,
    classifyHttpStatus(response.status),
    {
      code: 'http_error',
      httpStatusCode: response.status,
      httpStatusText: response.statusText || null,
      providerErrorCode: null,
      responseBody: await readResponseBody(response, d.sensitiveValues)
    },
    parseRetryAfter(response.headers.get('retry-after'))
  );
};

export let toDestinationError = (error: unknown): DestinationError => {
  if (error instanceof DestinationError) return error;

  let message = error instanceof Error ? error.message : String(error);

  return new DestinationError(`Delivery failed: ${message}`, 'transient', {
    code: 'network_error',
    httpStatusCode: null,
    httpStatusText: null,
    providerErrorCode: null,
    responseBody: null
  });
};
