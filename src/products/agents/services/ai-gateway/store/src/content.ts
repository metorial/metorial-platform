import { ObjectStorageClient, ObjectStorageError } from 'object-storage-client';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import { env } from './env';
import type { InferenceContent, InferenceContentDocument } from './models';

export let inlineContentMaxBytes = 500 * 1024;
let transferConcurrency = 16;

let gzipAsync = promisify(gzip);
let gunzipAsync = promisify(gunzip);

export type ContentStorage = {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  delete(keys: string[]): Promise<string[]>;
  list(prefix: string, d: { limit: number; cursor?: string }): Promise<ContentObjectPage>;
};

export type ContentObjectPage = { keys: string[]; cursor?: string };

export type PendingInferenceContent = InferenceContent & {
  _id: string;
  organizationId: string;
  instanceId: string;
  createdAt: Date;
  expiresAt: Date;
};

let isNotFound = (error: unknown) =>
  error instanceof ObjectStorageError && error.statusCode == 404;

export let objectStorageContentStorage = (
  client: ObjectStorageClient,
  bucket: string
): ContentStorage => {
  let ready: Promise<unknown> | undefined;
  let ensureBucket = async () => {
    ready ??= client.upsertBucket(bucket).catch(error => {
      ready = undefined;
      throw error;
    });
    await ready;
  };

  return {
    put: async (key, data) => {
      await ensureBucket();
      await client.putObject(bucket, key, data, 'application/gzip');
    },

    get: async key => {
      try {
        return (await client.getObject(bucket, key)).data;
      } catch (error) {
        if (isNotFound(error)) return null;
        throw error;
      }
    },

    delete: async keys => {
      if (!keys.length) return [];

      try {
        let results = await client.deleteObjects(bucket, keys);
        return results
          .filter(result => result.deleted || !result.error)
          .map(result => result.key);
      } catch (error) {
        if (isNotFound(error)) return keys;
        throw error;
      }
    },

    list: async (prefix, d) => {
      try {
        let page = await client.listObjectsPage(bucket, prefix, d.limit, d.cursor);
        return {
          keys: page.objects.map(object => object.key),
          cursor: page.nextContinuationToken
        };
      } catch (error) {
        if (isNotFound(error)) return { keys: [] };
        throw error;
      }
    }
  };
};

let override: ContentStorage | undefined;
let configured: ContentStorage | undefined;

export let setContentStorage = (storage: ContentStorage | undefined) => {
  override = storage;
};

export let getContentStorage = (): ContentStorage => {
  if (override) return override;

  configured ??= objectStorageContentStorage(
    new ObjectStorageClient(env.storage.OBJECT_STORAGE_URL),
    env.store.contentBucket
  );

  return configured;
};

let isoDay = (date: Date) => date.toISOString().slice(0, 10);

// Keys start with the UTC day the content expires on, so expired payloads can be removed a whole
// day prefix at a time without tracking individual objects. Payloads whose document was never
// written (a failed batch) are swept the same way.
export let contentDayPrefix = (day: Date) => `${isoDay(day)}/`;

export let contentObjectKey = (content: PendingInferenceContent) =>
  `${contentDayPrefix(content.expiresAt)}${content.organizationId}/${content.instanceId}/${content._id}.json.gz`;

let mapConcurrent = async <T, R>(items: T[], map: (item: T) => Promise<R>) => {
  let results: R[] = new Array(items.length);
  let next = 0;

  let worker = async () => {
    while (next < items.length) {
      let index = next++;
      results[index] = await map(items[index]!);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(transferConcurrency, items.length) }, worker)
  );

  return results;
};

// Returns the documents to insert. A payload that could not be uploaded is left out, so its log
// is written without content rather than failing the whole batch.
export let storeInferenceContents = async (contents: PendingInferenceContent[]) => {
  let storage = getContentStorage();

  let results = await mapConcurrent(
    contents,
    async (content): Promise<InferenceContentDocument | null> => {
      let base = {
        _id: content._id,
        organizationId: content.organizationId,
        instanceId: content.instanceId,
        createdAt: content.createdAt,
        expiresAt: content.expiresAt
      };

      let serialized = Buffer.from(
        JSON.stringify({ request: content.request, response: content.response })
      );

      if (serialized.length <= inlineContentMaxBytes) {
        return {
          ...base,
          request: content.request,
          response: content.response,
          bytes: serialized.length
        };
      }

      let objectKey = contentObjectKey(content);

      try {
        await storage.put(objectKey, await gzipAsync(serialized));
      } catch (error) {
        console.error(`[ai-gateway] Could not upload inference content ${content._id}`, error);
        return null;
      }

      return { ...base, objectKey, bytes: serialized.length };
    }
  );

  return results.filter(document => document !== null);
};

export let loadInferenceContents = async (documents: InferenceContentDocument[]) => {
  let storage = getContentStorage();

  let loaded = await mapConcurrent(
    documents,
    async (document): Promise<[string, InferenceContent] | null> => {
      if (!document.objectKey) {
        return [document._id, { request: document.request, response: document.response }];
      }

      let data = await storage.get(document.objectKey);
      if (!data) return null;

      let content = JSON.parse((await gunzipAsync(data)).toString()) as InferenceContent;

      return [document._id, { request: content.request, response: content.response }];
    }
  );

  return new Map(loaded.filter(entry => entry !== null));
};

export let deleteInferenceContentObjects = async (documents: { objectKey?: string }[]) => {
  let keys = documents.flatMap(document => (document.objectKey ? [document.objectKey] : []));
  if (!keys.length) return;

  let deleted = new Set(await getContentStorage().delete(keys));
  let remaining = keys.filter(key => !deleted.has(key));

  if (remaining.length) {
    throw new Error(`Could not delete ${remaining.length} inference content object(s)`);
  }
};
