import type { AgentApiCallResult, AgentApiClient, AgentApiOperation } from './types';

let defaultTimeoutMs = 60_000;

let serializeQueryValue = (prefix: string, value: unknown, out: [string, string][]) => {
  if (value === undefined || value === null) return;

  if (value instanceof Date) {
    out.push([prefix, value.toISOString()]);
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => serializeQueryValue(`${prefix}[${index}]`, item, out));
  } else if (typeof value == 'object') {
    for (let [key, inner] of Object.entries(value as Record<string, unknown>)) {
      serializeQueryValue(`${prefix}[${key}]`, inner, out);
    }
  } else {
    out.push([prefix, String(value)]);
  }
};

export let serializeQuery = (input: Record<string, unknown>, fields: string[]) => {
  let pairs: [string, string][] = [];
  for (let field of fields) serializeQueryValue(field, input[field], pairs);
  return pairs
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
};

export let buildOperationUrl = (
  baseUrl: string,
  op: AgentApiOperation,
  input: Record<string, unknown>
): { ok: true; url: string } | { ok: false; message: string } => {
  let path = op.path;

  for (let param of op.pathParams) {
    let value = input[param];
    if ((typeof value != 'string' && typeof value != 'number') || String(value).length == 0) {
      return { ok: false, message: `Missing required path parameter "${param}"` };
    }
    path = path.replace(`:${param}`, encodeURIComponent(String(value)));
  }

  let query = serializeQuery(input, op.queryFields);
  return {
    ok: true,
    url: `${baseUrl.replace(/\/+$/, '')}${path}${query ? `?${query}` : ''}`
  };
};

let parseBody = (text: string): unknown => {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

export let createAgentApiClient = (d: {
  baseUrl: string;
  apiVersion: string;
  instanceId: string;
  getToken: () => Promise<string>;
  fetch?: typeof fetch;
  timeoutMs?: number;
}): AgentApiClient => {
  let doFetch = d.fetch ?? fetch;

  return {
    async call(op, input): Promise<AgentApiCallResult> {
      let token = await d.getToken();
      let redact = (message: string) =>
        token ? message.split(token).join('[redacted]') : message;

      let target = buildOperationUrl(d.baseUrl, op, input);
      if (!target.ok) {
        return {
          ok: false,
          status: 0,
          error: { code: 'invalid_input', message: target.message }
        };
      }

      let headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
        'Metorial-Version': d.apiVersion,
        'metorial-instance-id': d.instanceId,
        Accept: 'application/json'
      };

      let body: string | undefined;
      if (op.method != 'GET' && op.method != 'DELETE' && op.bodyFields.length) {
        let payload: Record<string, unknown> = {};
        for (let field of op.bodyFields) {
          if (input[field] !== undefined) payload[field] = input[field];
        }
        body = JSON.stringify(payload);
        headers['Content-Type'] = 'application/json';
      } else if (op.method == 'POST' || op.method == 'PUT' || op.method == 'PATCH') {
        body = '{}';
        headers['Content-Type'] = 'application/json';
      }

      let response: Response;
      try {
        response = await doFetch(target.url, {
          method: op.method,
          headers,
          body,
          redirect: 'manual',
          signal: AbortSignal.timeout(d.timeoutMs ?? defaultTimeoutMs)
        });
      } catch (err) {
        return {
          ok: false,
          status: 0,
          error: {
            code: 'network_error',
            message: redact(err instanceof Error ? err.message : String(err))
          }
        };
      }

      let text = '';
      try {
        text = await response.text();
      } catch (err) {
        return {
          ok: false,
          status: response.status,
          error: {
            code: 'network_error',
            message: redact(err instanceof Error ? err.message : String(err))
          }
        };
      }

      let parsed = parseBody(text);

      if (response.status >= 300 && response.status < 400) {
        return {
          ok: false,
          status: response.status,
          error: { code: 'unexpected_redirect', message: 'The API responded with a redirect.' }
        };
      }

      if (!response.ok) {
        if (parsed && typeof parsed == 'object' && !Array.isArray(parsed)) {
          let { object: _object, ok: _ok, ...rest } = parsed as Record<string, unknown>;
          let message =
            typeof rest.message == 'string'
              ? rest.message
              : `Request failed (${response.status})`;
          return {
            ok: false,
            status: response.status,
            error: JSON.parse(redact(JSON.stringify({ ...rest, message })))
          };
        }

        return {
          ok: false,
          status: response.status,
          error: {
            code: 'http_error',
            message: redact(
              typeof parsed == 'string' && parsed
                ? parsed.slice(0, 500)
                : `Request failed (${response.status})`
            )
          }
        };
      }

      return { ok: true, status: response.status, body: parsed };
    }
  };
};
