import { v, type ValidationType, type ValidationTypeValue } from '@lowerdeck/validation';
import { usageFilterSchema, type UsageFilter } from './usage';

export let logDrainProviders = ['webhook', 'otlp', 'datadog', 'splunk', 's3'] as const;
export let logDrainStatuses = ['active', 'paused_by_user', 'paused_by_error'] as const;
export let otlpProtocols = ['http/protobuf', 'http/json'] as const;
export let datadogSites = [
  'datadoghq.com',
  'us3.datadoghq.com',
  'us5.datadoghq.com',
  'datadoghq.eu',
  'ap1.datadoghq.com',
  'ddog-gov.com'
] as const;

export let maxLogDrainsPerInstance = 5;
export let maxOtlpHeaders = 20;

export type LogDrainProvider = (typeof logDrainProviders)[number];
export type LogDrainStatus = (typeof logDrainStatuses)[number];

let urlField = v.string({ modifiers: [v.url(), v.maxLength(2048)] });
let shortText = v.string({ modifiers: [v.minLength(1), v.maxLength(200)] });
let secretText = v.string({ modifiers: [v.minLength(1), v.maxLength(8192)] });

export let webhookDrainConfigSchema = v.object({ url: urlField });

export let otlpDrainConfigSchema = v.object({
  endpoint: urlField,
  protocol: v.enumOf(otlpProtocols)
});

export let datadogDrainConfigSchema = v.object({
  site: v.enumOf(datadogSites),
  service: v.optional(shortText),
  tags: v.optional(v.array(shortText, { modifiers: [v.maxLength(50)] }))
});

export let splunkDrainConfigSchema = v.object({
  url: urlField,
  index: v.optional(shortText),
  source: v.optional(shortText)
});

export let s3DrainConfigSchema = v.object({
  bucket: v.string({ modifiers: [v.regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/)] }),
  region: v.string({ modifiers: [v.regex(/^[a-z0-9-]{1,50}$/)] }),
  prefix: v.optional(v.string({ modifiers: [v.maxLength(500)] })),
  endpoint: v.optional(urlField)
});

export let logDrainConfigSchemas = {
  webhook: webhookDrainConfigSchema,
  otlp: otlpDrainConfigSchema,
  datadog: datadogDrainConfigSchema,
  splunk: splunkDrainConfigSchema,
  s3: s3DrainConfigSchema
} satisfies Record<LogDrainProvider, ValidationType<any>>;

export type WebhookDrainConfig = ValidationTypeValue<typeof webhookDrainConfigSchema>;
// Header names are copied from the secret so the dashboard can show them without the values.
export type OtlpDrainConfig = ValidationTypeValue<typeof otlpDrainConfigSchema> & {
  headerNames: string[];
};
export type DatadogDrainConfig = ValidationTypeValue<typeof datadogDrainConfigSchema>;
export type SplunkDrainConfig = ValidationTypeValue<typeof splunkDrainConfigSchema>;
export type S3DrainConfig = ValidationTypeValue<typeof s3DrainConfigSchema>;

export type LogDrainConfig =
  | WebhookDrainConfig
  | OtlpDrainConfig
  | DatadogDrainConfig
  | SplunkDrainConfig
  | S3DrainConfig;

export let otlpHeaderNamePattern = /^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,100}$/;

// Records ignore modifiers, so header names and count are checked where the secret is parsed.
export let otlpDrainSecretSchema = v.object({
  headers: v.record(secretText)
});

export let datadogDrainSecretSchema = v.object({ apiKey: secretText });

export let splunkDrainSecretSchema = v.object({ token: secretText });

export let s3DrainSecretSchema = v.union([
  v.object({ accessKeyId: secretText, secretAccessKey: secretText }),
  v.object({
    roleArn: v.string({ modifiers: [v.regex(/^arn:[^:]+:iam::\d{12}:role\/.+$/)] }),
    externalId: v.optional(secretText)
  })
]);

export let logDrainSecretSchemas = {
  otlp: otlpDrainSecretSchema,
  datadog: datadogDrainSecretSchema,
  splunk: splunkDrainSecretSchema,
  s3: s3DrainSecretSchema
};

export type WebhookDrainSecret = { signingSecret: string };
export type OtlpDrainSecret = ValidationTypeValue<typeof otlpDrainSecretSchema>;
export type DatadogDrainSecret = ValidationTypeValue<typeof datadogDrainSecretSchema>;
export type SplunkDrainSecret = ValidationTypeValue<typeof splunkDrainSecretSchema>;
export type S3DrainSecret = ValidationTypeValue<typeof s3DrainSecretSchema>;

export type LogDrainSecret =
  | WebhookDrainSecret
  | OtlpDrainSecret
  | DatadogDrainSecret
  | SplunkDrainSecret
  | S3DrainSecret;

export type LogDrainFilter = Omit<UsageFilter, 'from' | 'to'>;

let { from: _from, to: _to, ...logDrainFilterFields } = usageFilterSchema.properties!;

export let logDrainFilterSchema = v.object(
  logDrainFilterFields
) as unknown as ValidationType<LogDrainFilter>;
