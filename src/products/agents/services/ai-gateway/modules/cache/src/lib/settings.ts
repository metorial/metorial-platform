import { badRequestError, ServiceError } from '@lowerdeck/error';
import type { InstanceSettings } from '@mtsrc/ai-gateway-spec';
import { env } from '../env';

export let reconcileCacheSettings = (d: {
  settings: InstanceSettings;
  changes?: InstanceSettings;
}): InstanceSettings => {
  if (d.changes?.caching?.enabled) {
    if (d.settings.zeroDataRetention?.required) {
      throw new ServiceError(
        badRequestError({
          message: 'Response caching is incompatible with zero data retention.'
        })
      );
    }

    if (!env.service.OBJECT_STORAGE_URL) {
      throw new ServiceError(
        badRequestError({ message: 'Response caching requires object storage.' })
      );
    }
  }

  if (d.settings.zeroDataRetention?.required && d.settings.caching?.enabled) {
    return { ...d.settings, caching: { ...d.settings.caching, enabled: false } };
  }

  return d.settings;
};
