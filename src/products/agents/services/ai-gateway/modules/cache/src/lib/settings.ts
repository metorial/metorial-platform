import { badRequestError, ServiceError } from '@lowerdeck/error';
import { env } from '../env';

export let assertResponseCacheAvailable = () => {
  if (!env.service.OBJECT_STORAGE_URL) {
    throw new ServiceError(
      badRequestError({ message: 'Response caching requires object storage.' })
    );
  }
};
