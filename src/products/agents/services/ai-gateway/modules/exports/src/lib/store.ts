import { ObjectStorageClient, ObjectStorageError } from 'object-storage-client';
import { env } from '../env';

export type ExportUpload = { key: string; uploadId: string; initiated: Date | null };

export type ExportStore = {
  start(key: string, d: { contentType: string }): Promise<string>;
  uploadPart(
    key: string,
    uploadId: string,
    part: number,
    data: Buffer
  ): Promise<{ etag: string; size: number }>;
  complete(
    key: string,
    uploadId: string,
    parts: { part: number; etag: string }[]
  ): Promise<void>;
  abort(key: string, uploadId: string): Promise<void>;
  put(key: string, data: Buffer, d: { contentType: string }): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  head(key: string): Promise<{ size: number } | null>;
  delete(key: string): Promise<void>;
  listUploads(prefix: string): Promise<ExportUpload[]>;
  downloadUrl(key: string, expiresInSeconds: number): Promise<string>;
};

export class ExportUploadNotFoundError extends Error {}

// The carry for part n alternates between two keys, so writing the next carry never replaces the
// one the current part was built from.
export let exportCarryKey = (objectKey: string, part: number) =>
  `${objectKey}.carry-${part % 2}`;

export let exportCarryKeys = (objectKey: string) => [
  exportCarryKey(objectKey, 0),
  exportCarryKey(objectKey, 1)
];

export let deleteExportObjects = async (
  store: ExportStore,
  d: { objectKey: string; uploadId: string | null }
) => {
  if (d.uploadId) await store.abort(d.objectKey, d.uploadId);
  for (let key of [d.objectKey, ...exportCarryKeys(d.objectKey)]) await store.delete(key);
};

let isNotFound = (error: unknown) =>
  error instanceof ObjectStorageError && error.statusCode == 404;

export let objectStorageExportStore = (
  client: ObjectStorageClient,
  bucket: string
): ExportStore => {
  let ready: Promise<unknown> | undefined;
  let ensureBucket = async () => {
    ready ??= client.upsertBucket(bucket).catch(error => {
      ready = undefined;
      throw error;
    });
    await ready;
  };

  let notFoundAware = async <T>(run: () => Promise<T>) => {
    try {
      return await run();
    } catch (error) {
      if (isNotFound(error)) throw new ExportUploadNotFoundError((error as Error).message);
      throw error;
    }
  };

  return {
    start: async (key, d) => {
      await ensureBucket();
      return await client.startMultipartUpload(bucket, key, d.contentType);
    },

    uploadPart: async (key, uploadId, part, data) =>
      notFoundAware(async () => {
        let uploaded = await client.uploadPart(bucket, key, uploadId, part, data);
        return { etag: uploaded.etag, size: uploaded.size };
      }),

    complete: async (key, uploadId, parts) =>
      notFoundAware(async () => {
        await client.completeMultipartUpload(bucket, key, uploadId, parts);
      }),

    abort: async (key, uploadId) => {
      try {
        await client.abortMultipartUpload(bucket, key, uploadId);
      } catch (error) {
        if (!isNotFound(error)) throw error;
      }
    },

    put: async (key, data, d) => {
      await ensureBucket();
      await client.putObject(bucket, key, data, d.contentType);
    },

    get: async key => {
      try {
        return (await client.getObject(bucket, key)).data;
      } catch (error) {
        if (isNotFound(error)) return null;
        throw error;
      }
    },

    head: async key => {
      try {
        return { size: (await client.headObject(bucket, key)).size };
      } catch (error) {
        if (isNotFound(error)) return null;
        throw error;
      }
    },

    delete: async key => {
      try {
        await client.deleteObject(bucket, key);
      } catch (error) {
        if (!isNotFound(error)) throw error;
      }
    },

    listUploads: async prefix => {
      await ensureBucket();
      return (await client.listMultipartUploads(bucket, prefix)).map(upload => ({
        key: upload.key,
        uploadId: upload.uploadId,
        initiated: upload.initiated ? new Date(upload.initiated) : null
      }));
    },

    downloadUrl: async (key, expiresInSeconds) =>
      (await client.getPublicURL(bucket, key, expiresInSeconds)).url
  };
};

let override: ExportStore | null | undefined;
let configured: ExportStore | null | undefined;

export let setExportStore = (store: ExportStore | null | undefined) => {
  override = store;
};

export let getExportStore = (): ExportStore | null => {
  if (override !== undefined) return override;

  if (configured === undefined) {
    let url = env.storage.OBJECT_STORAGE_URL;
    configured = url
      ? objectStorageExportStore(new ObjectStorageClient(url), env.exports.bucket)
      : null;
  }

  return configured;
};
