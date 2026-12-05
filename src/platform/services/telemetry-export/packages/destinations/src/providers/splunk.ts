import { type ValidationModifier, v } from '@lowerdeck/validation';
import { destination } from '../destination';
import { DestinationError, httpError, readResponseBody } from '../error';
import { destinationFetch } from '../fetch';

let splunkEndpoint: ValidationModifier<string> = value => {
  try {
    let url = new URL(value);
    let hostname = url.hostname.toLowerCase();
    let isSplunkCloud = hostname == 'splunkcloud.com' || hostname.endsWith('.splunkcloud.com');

    if (
      url.protocol != 'https:' ||
      url.username != '' ||
      url.password != '' ||
      !isSplunkCloud
    ) {
      throw new Error('Invalid Splunk endpoint');
    }

    return [];
  } catch {
    return [
      {
        code: 'invalid_splunk_endpoint',
        message: 'Must be an HTTPS Splunk Cloud URL.',
        received: value
      }
    ];
  }
};

let authProviderCodes = new Set(['1', '2', '3', '4']);

let busyProviderCodes = new Set(['9']);

export let splunkConfigSchema = v.object({
  endpoint: v.string({ modifiers: [splunkEndpoint] }),
  token: v.string({ modifiers: [v.minLength(1)] }),
  index: v.optional(v.string()),
  source: v.optional(v.string()),
  sourcetype: v.optional(v.string())
});

export let splunkDestination = destination({
  provider: 'splunk',
  name: 'Splunk',
  config: splunkConfigSchema,

  limits: {
    maxBatchBytes: 1_000_000,
    maxBatchCount: 1000,
    maxEntryBytes: 1_000_000,
    batchOverheadBytes: 0,
    entrySeparatorBytes: 1
  },

  sanitize: config => ({
    endpoint: config.endpoint,
    ...(config.index === undefined ? {} : { index: config.index }),
    ...(config.source === undefined ? {} : { source: config.source }),
    ...(config.sourcetype === undefined ? {} : { sourcetype: config.sourcetype })
  }),

  secretValues: config => [config.token],

  encode: ({ record, source, config }) => {
    let sourcetype = config.sourcetype ?? source.splunk.sourcetype;
    let event = source.splunk.event
      ? source.splunk.event(record)
      : {
          id: record.id,
          source: record.source,
          type: record.type,
          signal: record.signal,
          message: record.message,
          timestamp: record.timestamp,
          organizationId: record.organizationId,
          projectId: record.projectId ?? null,
          instanceId: record.instanceId ?? null,
          attributes: record.attributes
        };

    return {
      time: Date.parse(record.timestamp) / 1000,
      event,
      ...(config.index === undefined ? {} : { index: config.index }),
      ...(config.source === undefined ? {} : { source: config.source }),
      ...(sourcetype === undefined ? {} : { sourcetype })
    };
  },

  send: async ({ config, entries }) => {
    if (entries.length == 0) return;

    let response = await destinationFetch(config.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Splunk ${config.token}`
      },
      body: entries.join('\n')
    });

    if (!response.ok) {
      throw await httpError({ label: 'Splunk', response, sensitiveValues: [config.token] });
    }

    let responseBody = await readResponseBody(response, [config.token]);
    let responseData: unknown;
    try {
      responseData = responseBody ? JSON.parse(responseBody) : null;
    } catch {
      responseData = null;
    }

    if (
      typeof responseData == 'object' &&
      responseData !== null &&
      'code' in responseData &&
      responseData.code === 0
    ) {
      return;
    }

    let code =
      typeof responseData == 'object' && responseData !== null && 'code' in responseData
        ? String(responseData.code)
        : 'unknown';

    throw new DestinationError(
      `Splunk delivery failed with response code ${code}`,
      authProviderCodes.has(code)
        ? 'auth'
        : busyProviderCodes.has(code)
          ? 'rate_limited'
          : 'invalid',
      {
        code: 'provider_error',
        httpStatusCode: response.status,
        httpStatusText: response.statusText || null,
        providerErrorCode: code,
        responseBody
      }
    );
  }
});
