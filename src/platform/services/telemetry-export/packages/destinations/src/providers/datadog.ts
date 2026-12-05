import { v } from '@lowerdeck/validation';
import { destination } from '../destination';
import { httpError } from '../error';
import { destinationFetch } from '../fetch';

export let datadogSites = [
  'datadoghq.com',
  'us3.datadoghq.com',
  'us5.datadoghq.com',
  'datadoghq.eu',
  'ap1.datadoghq.com',
  'ddog-gov.com'
];

export let datadogConfigSchema = v.object({
  apiKey: v.string({ modifiers: [v.minLength(1)] }),
  site: v.string({
    modifiers: [
      v.regex(
        /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*(?:datadoghq\.(?:com|eu)|ddog-gov\.com)$/i,
        { message: 'Must be a Datadog site hostname.' }
      )
    ]
  })
});

export let datadogDestination = destination({
  provider: 'datadog',
  name: 'Datadog',
  config: datadogConfigSchema,

  limits: {
    maxBatchBytes: 5_000_000,
    maxBatchCount: 1000,
    maxEntryBytes: 1_000_000,
    batchOverheadBytes: 2,
    entrySeparatorBytes: 1
  },

  sanitize: config => ({ site: config.site }),

  secretValues: config => [config.apiKey],

  encode: ({ record, source }) => {
    if (source.datadog.format) return source.datadog.format(record);

    return {
      message: record.message,
      service: 'metorial',
      ddsource: source.datadog.ddsource,
      ddtags: `source:${record.source},type:${record.type},signal:${record.signal}`,
      status: 'info',
      timestamp: record.timestamp,
      metorial: {
        id: record.id,
        source: record.source,
        type: record.type,
        signal: record.signal,
        organization_id: record.organizationId,
        project_id: record.projectId ?? null,
        instance_id: record.instanceId ?? null
      },
      attributes: record.attributes
    };
  },

  send: async ({ config, entries }) => {
    if (entries.length == 0) return;

    let response = await destinationFetch(
      `https://http-intake.logs.${config.site}/api/v2/logs`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'DD-API-KEY': config.apiKey
        },
        body: `[${entries.join(',')}]`
      }
    );

    if (!response.ok) {
      throw await httpError({ label: 'Datadog', response, sensitiveValues: [config.apiKey] });
    }
  }
});
