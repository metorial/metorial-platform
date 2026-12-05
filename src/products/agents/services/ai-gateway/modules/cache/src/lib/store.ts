import { ObjectStorageClient, ObjectStorageError } from 'object-storage-client';
import { env } from '../env';

let storage: { client: ObjectStorageClient; bucket: string } | undefined;

let bucketReady: Promise<unknown> | undefined;

export let getCacheStorage = () => {
  let url = env.service.OBJECT_STORAGE_URL;
  if (!url) return null;

  storage ??= {
    client: new ObjectStorageClient(url),
    bucket: env.service.AI_GATEWAY_RESPONSE_CACHE_BUCKET
  };

  return storage;
};

export let ensureCacheBucket = async (
  storage: NonNullable<ReturnType<typeof getCacheStorage>>
) => {
  bucketReady ??= storage.client.upsertBucket(storage.bucket).catch(error => {
    bucketReady = undefined;
    throw error;
  });
  await bucketReady;
};

export let isMissingObject = (error: unknown) =>
  error instanceof ObjectStorageError && error.statusCode == 404;
