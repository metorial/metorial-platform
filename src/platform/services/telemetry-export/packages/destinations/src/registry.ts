import { ServiceError, validationError } from '@lowerdeck/error';
import type { DestinationProvider } from '@mtsrc/telemetry-export-spec';
import type { DestinationDefinition } from './destination';
import { datadogDestination } from './providers/datadog';
import { splunkDestination } from './providers/splunk';

export let destinations: Record<DestinationProvider, DestinationDefinition<any>> = {
  datadog: datadogDestination,
  splunk: splunkDestination
};

export let getDestination = (provider: DestinationProvider) => destinations[provider];

export let validateDestinationConfig = (
  provider: DestinationProvider,
  config: Record<string, unknown>
): Record<string, unknown> => {
  let validation = getDestination(provider).config.validate(config);
  if (!validation.success) {
    throw new ServiceError(validationError({ entity: 'config', errors: validation.errors }));
  }

  return validation.value;
};

export let sanitizeDestinationConfig = (provider: DestinationProvider, config: unknown) =>
  getDestination(provider).sanitize(config);

export let destinationSecretValues = (provider: DestinationProvider, config: unknown) =>
  getDestination(provider).secretValues(config);
