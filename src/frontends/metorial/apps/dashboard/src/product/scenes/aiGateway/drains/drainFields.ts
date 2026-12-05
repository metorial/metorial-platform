import type {
  DashboardInstanceAiGatewayLogDrainsCreateBody,
  DashboardInstanceAiGatewayLogDrainsGetOutput,
  DashboardInstanceAiGatewayLogDrainsUpdateBody
} from '@metorial/dashboard-sdk';
import { fromLogDrainFilter, toLogDrainFilter } from '../common/filter/params';
import type { GatewayUsageFilter } from '../common/filter/types';

export type GatewayLogDrain = DashboardInstanceAiGatewayLogDrainsGetOutput;
export type LogDrainCreateBody = DashboardInstanceAiGatewayLogDrainsCreateBody;
export type LogDrainUpdateBody = DashboardInstanceAiGatewayLogDrainsUpdateBody;
export type DrainProvider = GatewayLogDrain['provider'];
export type OtlpProtocol = 'http/protobuf' | 'http/json';
export type S3AuthMode = 'keys' | 'role';

export let maxLogDrains = 5;
export let maxOtlpHeaders = 20;
export let maxDatadogTags = 50;

export let otlpHeaderNamePattern = /^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,100}$/;
let s3BucketPattern = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
let s3RegionPattern = /^[a-z0-9-]{1,50}$/;
let roleArnPattern = /^arn:[^:]+:iam::\d{12}:role\/.+$/;

export let drainProviders: { id: DrainProvider; label: string; description: string }[] = [
  {
    id: 'webhook',
    label: 'Webhook',
    description: 'Signed JSON batches to any HTTPS endpoint.'
  },
  {
    id: 'otlp',
    label: 'OpenTelemetry',
    description: 'GenAI spans to any OTLP endpoint, such as Honeycomb or Langfuse.'
  },
  {
    id: 'datadog',
    label: 'Datadog',
    description: 'Logs to Datadog Log Management.'
  },
  {
    id: 'splunk',
    label: 'Splunk',
    description: 'Events to a Splunk HTTP Event Collector.'
  },
  {
    id: 's3',
    label: 'Amazon S3',
    description: 'JSONL files in a bucket, including S3-compatible stores such as R2.'
  }
];

export let drainProviderLabels = Object.fromEntries(
  drainProviders.map(provider => [provider.id, provider.label])
) as Record<DrainProvider, string>;

export let datadogSites = [
  'datadoghq.com',
  'us3.datadoghq.com',
  'us5.datadoghq.com',
  'datadoghq.eu',
  'ap1.datadoghq.com',
  'ddog-gov.com'
];

export type OtlpHeaderRow = { name: string; value: string };

export type DrainFormValues = {
  name: string;
  provider: DrainProvider;
  webhookUrl: string;
  otlpEndpoint: string;
  otlpProtocol: OtlpProtocol;
  otlpHeaders: OtlpHeaderRow[];
  datadogSite: string;
  datadogService: string;
  datadogTags: string;
  datadogApiKey: string;
  splunkUrl: string;
  splunkIndex: string;
  splunkSource: string;
  splunkToken: string;
  s3Bucket: string;
  s3Region: string;
  s3Prefix: string;
  s3Endpoint: string;
  s3AuthMode: S3AuthMode;
  s3AccessKeyId: string;
  s3SecretAccessKey: string;
  s3RoleArn: string;
  s3ExternalId: string;
  filter: GatewayUsageFilter;
  connectionOwner: 'customer' | 'platform' | null;
  includeContent: boolean;
};

export type DrainFormErrors = Partial<Record<keyof DrainFormValues, string>>;

let text = (value: unknown) => (typeof value == 'string' ? value : '');

let optional = (value: string) => {
  let trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

let isHttpsUrl = (value: string) => {
  try {
    let url = new URL(value.trim());
    return url.protocol == 'https:' || url.protocol == 'http:';
  } catch {
    return false;
  }
};

export let parseDatadogTags = (value: string) =>
  value
    .split(/[\n,]/)
    .map(tag => tag.trim())
    .filter(Boolean);

export let emptyDrainFormValues = (provider: DrainProvider = 'webhook'): DrainFormValues => ({
  name: '',
  provider,
  webhookUrl: '',
  otlpEndpoint: '',
  otlpProtocol: 'http/protobuf',
  otlpHeaders: [{ name: '', value: '' }],
  datadogSite: 'datadoghq.com',
  datadogService: '',
  datadogTags: '',
  datadogApiKey: '',
  splunkUrl: '',
  splunkIndex: '',
  splunkSource: '',
  splunkToken: '',
  s3Bucket: '',
  s3Region: '',
  s3Prefix: '',
  s3Endpoint: '',
  s3AuthMode: 'keys',
  s3AccessKeyId: '',
  s3SecretAccessKey: '',
  s3RoleArn: '',
  s3ExternalId: '',
  filter: {},
  connectionOwner: null,
  includeContent: false
});

export let drainToFormValues = (drain: GatewayLogDrain): DrainFormValues => {
  let config = drain.config ?? {};
  let headerNames: string[] = Array.isArray(config.headerNames) ? config.headerNames : [];

  return {
    ...emptyDrainFormValues(drain.provider),
    name: drain.name,
    webhookUrl: drain.provider == 'webhook' ? text(config.url) : '',
    otlpEndpoint: text(config.endpoint),
    otlpProtocol: config.protocol == 'http/json' ? 'http/json' : 'http/protobuf',
    otlpHeaders: headerNames.length
      ? headerNames.map(name => ({ name, value: '' }))
      : [{ name: '', value: '' }],
    datadogSite: text(config.site) || 'datadoghq.com',
    datadogService: text(config.service),
    datadogTags: Array.isArray(config.tags) ? config.tags.join(', ') : '',
    splunkUrl: drain.provider == 'splunk' ? text(config.url) : '',
    splunkIndex: text(config.index),
    splunkSource: text(config.source),
    s3Bucket: text(config.bucket),
    s3Region: text(config.region),
    s3Prefix: text(config.prefix),
    s3Endpoint: drain.provider == 's3' ? text(config.endpoint) : '',
    s3AuthMode: drain.secretHint?.startsWith('arn:') ? 'role' : 'keys',
    filter: fromLogDrainFilter(drain.filter),
    connectionOwner: drain.filter.connectionOwner,
    includeContent: drain.includeContent
  };
};

let filledHeaders = (rows: OtlpHeaderRow[]) =>
  rows.filter(row => row.name.trim() || row.value.trim());

let originalHeaderNames = (drain: GatewayLogDrain | null) =>
  drain && Array.isArray(drain.config?.headerNames)
    ? (drain.config.headerNames as string[])
    : [];

export let otlpHeadersChanged = (values: DrainFormValues, drain: GatewayLogDrain | null) => {
  if (!drain) return true;

  let rows = filledHeaders(values.otlpHeaders);
  let names = rows.map(row => row.name.trim());
  let original = originalHeaderNames(drain);

  return (
    rows.some(row => row.value.trim()) ||
    names.length != original.length ||
    names.some((name, index) => name != original[index])
  );
};

let s3SecretTouched = (values: DrainFormValues) =>
  values.s3AuthMode == 'keys'
    ? !!(values.s3AccessKeyId.trim() || values.s3SecretAccessKey.trim())
    : !!(values.s3RoleArn.trim() || values.s3ExternalId.trim());

export let getDrainFormErrors = (
  values: DrainFormValues,
  drain: GatewayLogDrain | null
): DrainFormErrors => {
  let errors: DrainFormErrors = {};
  let creating = !drain;

  let required = (field: keyof DrainFormValues, value: string, message: string) => {
    if (!value.trim()) errors[field] = message;
  };
  let url = (field: keyof DrainFormValues, value: string, label: string) => {
    if (!value.trim()) errors[field] = `${label} is required`;
    else if (!isHttpsUrl(value)) errors[field] = `Enter a full URL, like https://…`;
  };

  if (!values.name.trim()) errors.name = 'Name is required';
  else if (values.name.trim().length > 200) errors.name = 'Use at most 200 characters';

  if (values.provider == 'webhook') url('webhookUrl', values.webhookUrl, 'URL');

  if (values.provider == 'otlp') {
    url('otlpEndpoint', values.otlpEndpoint, 'Endpoint');

    let rows = filledHeaders(values.otlpHeaders);
    let changed = otlpHeadersChanged(values, drain);
    let names = rows.map(row => row.name.trim());

    if (rows.length > maxOtlpHeaders) {
      errors.otlpHeaders = `Use at most ${maxOtlpHeaders} headers`;
    } else if (names.some(name => !otlpHeaderNamePattern.test(name))) {
      errors.otlpHeaders = "Header names can only use letters, digits and !#$%&'*+.^_`|~-";
    } else if (new Set(names.map(name => name.toLowerCase())).size != names.length) {
      errors.otlpHeaders = 'Each header can only be listed once';
    } else if (changed && rows.some(row => !row.value.trim())) {
      errors.otlpHeaders = creating
        ? 'Every header needs a value'
        : 'Changing headers replaces all of them, so enter every value again';
    }
  }

  if (values.provider == 'datadog') {
    if (!datadogSites.includes(values.datadogSite)) errors.datadogSite = 'Pick a site';
    if (values.datadogService.trim().length > 200) {
      errors.datadogService = 'Use at most 200 characters';
    }

    let tags = parseDatadogTags(values.datadogTags);
    if (tags.length > maxDatadogTags) {
      errors.datadogTags = `Use at most ${maxDatadogTags} tags`;
    } else if (tags.some(tag => tag.length > 200)) {
      errors.datadogTags = 'Tags can be up to 200 characters';
    }

    if (creating) required('datadogApiKey', values.datadogApiKey, 'API key is required');
  }

  if (values.provider == 'splunk') {
    url('splunkUrl', values.splunkUrl, 'HEC URL');
    if (creating) required('splunkToken', values.splunkToken, 'HEC token is required');
  }

  if (values.provider == 's3') {
    if (!s3BucketPattern.test(values.s3Bucket.trim())) {
      errors.s3Bucket = 'Use 3–63 lowercase letters, digits, dots or hyphens';
    }
    if (!s3RegionPattern.test(values.s3Region.trim())) {
      errors.s3Region = 'Enter a region, like us-east-1';
    }
    if (values.s3Endpoint.trim() && !isHttpsUrl(values.s3Endpoint)) {
      errors.s3Endpoint = 'Enter a full URL, like https://…';
    }

    if (creating || s3SecretTouched(values)) {
      if (values.s3AuthMode == 'keys') {
        required('s3AccessKeyId', values.s3AccessKeyId, 'Access key ID is required');
        required(
          's3SecretAccessKey',
          values.s3SecretAccessKey,
          'Secret access key is required'
        );
      } else if (!roleArnPattern.test(values.s3RoleArn.trim())) {
        errors.s3RoleArn = 'Enter a role ARN, like arn:aws:iam::123456789012:role/name';
      }
    }
  }

  return errors;
};

let toConfig = (values: DrainFormValues): Record<string, unknown> => {
  if (values.provider == 'webhook') return { url: values.webhookUrl.trim() };

  if (values.provider == 'otlp') {
    return { endpoint: values.otlpEndpoint.trim(), protocol: values.otlpProtocol };
  }

  if (values.provider == 'datadog') {
    let tags = parseDatadogTags(values.datadogTags);
    return {
      site: values.datadogSite,
      ...(optional(values.datadogService) ? { service: optional(values.datadogService) } : {}),
      ...(tags.length ? { tags } : {})
    };
  }

  if (values.provider == 'splunk') {
    return {
      url: values.splunkUrl.trim(),
      ...(optional(values.splunkIndex) ? { index: optional(values.splunkIndex) } : {}),
      ...(optional(values.splunkSource) ? { source: optional(values.splunkSource) } : {})
    };
  }

  return {
    bucket: values.s3Bucket.trim(),
    region: values.s3Region.trim(),
    ...(optional(values.s3Prefix) ? { prefix: optional(values.s3Prefix) } : {}),
    ...(optional(values.s3Endpoint) ? { endpoint: optional(values.s3Endpoint) } : {})
  };
};

let toSecret = (
  values: DrainFormValues,
  drain: GatewayLogDrain | null
): Record<string, unknown> | undefined => {
  let creating = !drain;

  if (values.provider == 'webhook') return undefined;

  if (values.provider == 'otlp') {
    if (!otlpHeadersChanged(values, drain)) return undefined;
    return {
      headers: Object.fromEntries(
        filledHeaders(values.otlpHeaders).map(row => [row.name.trim(), row.value.trim()])
      )
    };
  }

  if (values.provider == 'datadog') {
    let apiKey = values.datadogApiKey.trim();
    return apiKey || creating ? { apiKey } : undefined;
  }

  if (values.provider == 'splunk') {
    let token = values.splunkToken.trim();
    return token || creating ? { token } : undefined;
  }

  if (!creating && !s3SecretTouched(values)) return undefined;

  if (values.s3AuthMode == 'keys') {
    return {
      accessKeyId: values.s3AccessKeyId.trim(),
      secretAccessKey: values.s3SecretAccessKey.trim()
    };
  }

  return {
    roleArn: values.s3RoleArn.trim(),
    ...(optional(values.s3ExternalId) ? { externalId: optional(values.s3ExternalId) } : {})
  };
};

let toFilter = (values: DrainFormValues) => ({
  ...toLogDrainFilter(values.filter),
  ...(values.connectionOwner ? { connectionOwner: values.connectionOwner } : {})
});

export let toDrainCreateBody = (
  values: DrainFormValues,
  opts: { canReadLogs: boolean }
): LogDrainCreateBody => {
  let secret = toSecret(values, null);

  return {
    name: values.name.trim(),
    provider: values.provider,
    config: toConfig(values),
    ...(secret ? { secret } : {}),
    filter: toFilter(values),
    ...(opts.canReadLogs ? { includeContent: values.includeContent } : {})
  };
};

export let toDrainUpdateBody = (
  values: DrainFormValues,
  drain: GatewayLogDrain,
  opts: { canReadLogs: boolean }
): LogDrainUpdateBody => {
  let secret = toSecret(values, drain);

  return {
    name: values.name.trim(),
    config: toConfig(values),
    ...(secret ? { secret } : {}),
    filter: toFilter(values),
    ...(opts.canReadLogs && values.includeContent != drain.includeContent
      ? { includeContent: values.includeContent }
      : {})
  };
};

let host = (value: unknown) => {
  try {
    return new URL(text(value)).host;
  } catch {
    return text(value);
  }
};

export let summarizeDrainDestination = (
  drain: Pick<GatewayLogDrain, 'provider' | 'config'>
) => {
  let config = drain.config ?? {};

  if (drain.provider == 'webhook') return host(config.url);
  if (drain.provider == 'otlp') return `${host(config.endpoint)} · ${text(config.protocol)}`;
  if (drain.provider == 'datadog') {
    return [text(config.site), text(config.service)].filter(Boolean).join(' · ');
  }
  if (drain.provider == 'splunk') {
    return [host(config.url), text(config.index)].filter(Boolean).join(' · ');
  }

  let path = [text(config.bucket), text(config.prefix).replace(/^\/+/, '')]
    .filter(Boolean)
    .join('/');
  return [`s3://${path}`, text(config.region)].filter(Boolean).join(' · ');
};

let plural = (count: number, noun: string) => `${count} ${noun}${count == 1 ? '' : 's'}`;

export let summarizeDrainFilter = (filter: GatewayLogDrain['filter']) => {
  let list = (values: string[] | null, noun: string) =>
    values?.length
      ? values.length <= 2
        ? values.join(', ')
        : plural(values.length, noun)
      : null;
  let count = (values: string[] | null, noun: string) =>
    values?.length ? plural(values.length, noun) : null;

  let parts = [
    count(filter.tokenIds, 'token'),
    count(filter.consumerIds, 'consumer'),
    list(filter.models, 'model'),
    count(filter.virtualModelIds, 'virtual model'),
    count(filter.ruleIds, 'rule'),
    list(filter.providers, 'provider'),
    count(filter.providerConnectionIds, 'connection'),
    filter.connectionOwner == 'customer'
      ? 'Your connections'
      : filter.connectionOwner == 'platform'
        ? 'Metorial connections'
        : null,
    filter.statuses?.length ? filter.statuses.join(', ') : null,
    filter.sources?.length ? filter.sources.join(', ') : null,
    filter.cacheHit === true
      ? 'Cache hits'
      : filter.cacheHit === false
        ? 'Cache misses'
        : null,
    filter.guardrail
      ? ['Guardrail', filter.guardrail.check, filter.guardrail.action]
          .filter(Boolean)
          .join(' ')
      : null
  ].filter((part): part is string => !!part);

  return parts.length ? parts.join(' · ') : 'All requests';
};

export let formatLag = (seconds: number | null) => {
  if (seconds == null) return null;
  if (seconds < 60) return `${Math.round(seconds)}s behind`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min behind`;
  return `${Math.round(seconds / 3600)} hr behind`;
};
