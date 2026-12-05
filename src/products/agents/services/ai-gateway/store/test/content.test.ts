import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  contentObjectKey,
  deleteInferenceContentObjects,
  inlineContentMaxBytes,
  loadInferenceContents,
  setContentStorage,
  storeInferenceContents,
  type ContentStorage,
  type PendingInferenceContent
} from '../src/content';

let objects: Map<string, Buffer>;
let failingKeys: Set<string>;

let memoryStorage: ContentStorage = {
  put: async (key, data) => {
    if (failingKeys.has(key)) throw new Error('upload failed');
    objects.set(key, data);
  },
  get: async key => objects.get(key) ?? null,
  delete: async keys => {
    let deleted = keys.filter(key => !failingKeys.has(key));
    for (let key of deleted) objects.delete(key);
    return deleted;
  },
  list: async prefix => ({ keys: [...objects.keys()].filter(key => key.startsWith(prefix)) })
};

let pending = (id: string, prompt: string): PendingInferenceContent => ({
  _id: id,
  organizationId: 'agor_1',
  instanceId: 'agin_1',
  request: { messages: [{ role: 'user', content: prompt }] },
  response: { text: 'ok' },
  createdAt: new Date('2026-12-01T10:00:00Z'),
  expiresAt: new Date('2026-12-08T10:00:00Z')
});

let large = 'x'.repeat(inlineContentMaxBytes);

beforeEach(() => {
  objects = new Map();
  failingKeys = new Set();
  setContentStorage(memoryStorage);
});

afterEach(() => {
  setContentStorage(undefined);
});

describe('inference content storage', () => {
  it('keys objects by expiry day, organization and instance', () => {
    expect(contentObjectKey(pending('aglg_1', 'hi'))).toBe(
      '2026-12-08/agor_1/agin_1/aglg_1.json.gz'
    );
  });

  it('stores small payloads inline and offloads large ones', async () => {
    let [small, offloaded] = await storeInferenceContents([
      pending('aglg_1', 'hi'),
      pending('aglg_2', large)
    ]);

    expect(small).toMatchObject({ _id: 'aglg_1', request: pending('aglg_1', 'hi').request });
    expect(small!.objectKey).toBeUndefined();

    expect(offloaded).toMatchObject({
      _id: 'aglg_2',
      objectKey: '2026-12-08/agor_1/agin_1/aglg_2.json.gz'
    });
    expect(offloaded!.request).toBeUndefined();
    expect(offloaded!.bytes).toBeGreaterThan(inlineContentMaxBytes);
    expect(objects.get(offloaded!.objectKey!)!.length).toBeLessThan(inlineContentMaxBytes);
  });

  it('leaves out payloads that could not be uploaded', async () => {
    failingKeys.add('2026-12-08/agor_1/agin_1/aglg_2.json.gz');

    let documents = await storeInferenceContents([
      pending('aglg_1', large),
      pending('aglg_2', large)
    ]);

    expect(documents.map(document => document._id)).toEqual(['aglg_1']);
  });

  it('loads inline and offloaded payloads alike', async () => {
    let documents = await storeInferenceContents([
      pending('aglg_1', 'hi'),
      pending('aglg_2', large)
    ]);

    let contents = await loadInferenceContents(documents);

    expect(contents.get('aglg_1')).toEqual({
      request: pending('aglg_1', 'hi').request,
      response: { text: 'ok' }
    });
    expect(contents.get('aglg_2')).toEqual({
      request: pending('aglg_2', large).request,
      response: { text: 'ok' }
    });
  });

  it('skips offloaded payloads whose object is gone', async () => {
    let documents = await storeInferenceContents([pending('aglg_1', large)]);
    objects.clear();

    expect((await loadInferenceContents(documents)).size).toBe(0);
  });

  it('throws when an object could not be deleted, so the caller retries', async () => {
    let documents = await storeInferenceContents([
      pending('aglg_1', large),
      pending('aglg_2', large)
    ]);
    failingKeys.add(documents[1]!.objectKey!);

    await expect(deleteInferenceContentObjects(documents)).rejects.toThrow();
    expect(objects.has(documents[0]!.objectKey!)).toBe(false);
  });

  it('ignores inline documents when deleting objects', async () => {
    await expect(deleteInferenceContentObjects([{}])).resolves.toBeUndefined();
  });
});
