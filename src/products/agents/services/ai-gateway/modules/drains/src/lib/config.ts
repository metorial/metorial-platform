import { base62 } from '@lowerdeck/base62';
import { badRequestError, ServiceError } from '@lowerdeck/error';
import type { ValidationError } from '@lowerdeck/validation';
import {
  logDrainConfigSchemas,
  logDrainFilterSchema,
  logDrainSecretSchemas,
  maxOtlpHeaders,
  otlpHeaderNamePattern,
  type LogDrainConfig,
  type LogDrainFilter,
  type LogDrainProvider,
  type LogDrainSecret,
  type OtlpDrainConfig
} from '@mtsrc/ai-gateway-spec';

let signingSecretPrefix = 'metorial_aigw_whsec';
let signingSecretBytes = 32;

let providerNames: Record<LogDrainProvider, string> = {
  webhook: 'Webhook',
  otlp: 'OpenTelemetry',
  datadog: 'Datadog',
  splunk: 'Splunk',
  s3: 'S3'
};

let validationMessage = (errors: ValidationError[]) =>
  errors
    .map(error => (error.path?.length ? `${error.path.join('.')}: ` : '') + error.message)
    .join(', ');

let invalid = (message: string) => new ServiceError(badRequestError({ message }));

export let generateSigningSecret = () =>
  `${signingSecretPrefix}_${base62.encode(crypto.getRandomValues(new Uint8Array(signingSecretBytes)))}`;

export let parseDrainConfig = (provider: LogDrainProvider, config: unknown) => {
  let parsed = logDrainConfigSchemas[provider].validate(config ?? {});
  if (!parsed.success) {
    throw invalid(
      `Invalid ${providerNames[provider]} drain config: ${validationMessage(parsed.errors)}`
    );
  }

  return parsed.value as Record<string, unknown>;
};

export let parseDrainSecret = (provider: LogDrainProvider, secret: unknown) => {
  if (provider == 'webhook') {
    throw invalid('Webhook drains generate their own signing secret, so none can be set.');
  }

  let parsed = logDrainSecretSchemas[provider].validate(secret);
  if (!parsed.success) {
    throw invalid(
      `Invalid ${providerNames[provider]} drain secret: ${validationMessage(parsed.errors)}`
    );
  }

  if ('headers' in parsed.value) {
    let names = Object.keys(parsed.value.headers);
    if (names.length > maxOtlpHeaders) {
      throw invalid(`OpenTelemetry drains support at most ${maxOtlpHeaders} headers.`);
    }

    let invalidName = names.find(name => !otlpHeaderNamePattern.test(name));
    if (invalidName !== undefined) {
      throw invalid(
        `Invalid OpenTelemetry drain secret: invalid header name "${invalidName}".`
      );
    }
  }

  return parsed.value as LogDrainSecret;
};

export let parseDrainFilter = (filter: unknown): LogDrainFilter => {
  let parsed = logDrainFilterSchema.validate(filter ?? {});
  if (!parsed.success) {
    throw invalid(`Invalid drain filter: ${validationMessage(parsed.errors)}`);
  }

  return parsed.value;
};

export let storedDrainConfig = (d: {
  provider: LogDrainProvider;
  config: Record<string, unknown>;
  secret: LogDrainSecret | null;
  previous?: LogDrainConfig;
}): LogDrainConfig => {
  if (d.provider != 'otlp') return d.config as LogDrainConfig;

  let headerNames =
    d.secret && 'headers' in d.secret
      ? Object.keys(d.secret.headers)
      : ((d.previous as OtlpDrainConfig | undefined)?.headerNames ?? []);

  return { ...d.config, headerNames } as OtlpDrainConfig;
};

let lastFour = (value: string) => (value.length > 8 ? `…${value.slice(-4)}` : '…');

export let drainSecretHint = (secret: LogDrainSecret): string | null => {
  if ('signingSecret' in secret) return lastFour(secret.signingSecret);
  if ('apiKey' in secret) return lastFour(secret.apiKey);
  if ('token' in secret) return lastFour(secret.token);
  if ('roleArn' in secret) return secret.roleArn;
  if ('accessKeyId' in secret) return lastFour(secret.accessKeyId);

  let [firstValue] = Object.values(secret.headers);
  return firstValue ? lastFour(firstValue) : null;
};
