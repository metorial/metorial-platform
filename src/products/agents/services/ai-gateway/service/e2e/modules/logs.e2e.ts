import { eventually, eventuallyWithCron, uniqueId } from '@metorial/e2e';
import { contentExpiryCron } from '@mtsrc/ai-gateway-module-logs';
import {
  contentDayPrefix,
  getContentStorage,
  getStore,
  inlineContentMaxBytes
} from '@mtsrc/ai-gateway-store';
import { catalogModels } from '@mtsrc/ai-gateway-testing';
import { describe, expect, it } from 'vitest';
import {
  chat,
  createConnection,
  createTenant,
  createToken,
  useCatalog,
  useUpstream
} from '../support/fixtures';
import { gateway } from '../support/client';

let dayMs = 24 * 60 * 60 * 1000;

describe('ai-gateway logs module', () => {
  useCatalog();
  useUpstream();

  let documentOf = async (instanceId: string) => {
    let store = getStore();
    await store.ready();

    let document: Awaited<ReturnType<typeof find>> = null;
    let find = () => store.inferenceLogs.findOne({ instanceId }).lean();

    await eventually(async () => {
      document = await find();
      expect(document).toBeTruthy();
    });

    return document!;
  };

  it('indexes logs so they expire on their own', async () => {
    let store = getStore();
    await store.ready();

    let indexes = await store.inferenceLogs.collection.indexes();
    let contentIndexes = await store.inferenceContents.collection.indexes();

    for (let list of [indexes, contentIndexes]) {
      expect(
        list.some(index => index.key.expiresAt == 1 && index.expireAfterSeconds === 0)
      ).toBe(true);
    }
  });

  it('stores one document per request with the scope that made it', async () => {
    let tenant = await createTenant();
    let token = await createToken(tenant);

    await chat(token.secret, catalogModels.haiku);
    let document = await documentOf(tenant.instance.id);

    expect(document).toMatchObject({
      organizationId: tenant.organization.id,
      projectId: tenant.project.id,
      instanceId: tenant.instance.id,
      tokenId: token.id,
      status: 'succeeded',
      hasContent: false
    });
    expect(document.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('never persists secrets', async () => {
    let tenant = await createTenant({
      rules: { data: { contentLogging: { enabled: true } } }
    });
    await createConnection(tenant, { credentials: { apiKey: 'customer-secret-key' } });
    let token = await createToken(tenant);

    await chat(token.secret, catalogModels.haiku);
    let document = await documentOf(tenant.instance.id);
    let content = await getStore().inferenceContents.findOne({ _id: document._id }).lean();

    for (let stored of [document, content]) {
      let json = JSON.stringify(stored);
      expect(json).not.toContain('customer-secret-key');
      expect(json).not.toContain(token.secret);
    }
  });

  it('keeps content in its own collection with its own retention', async () => {
    let tenant = await createTenant({
      logRetentionDays: 10,
      settings: { contentLogging: { retentionDays: 2 } },
      rules: { data: { contentLogging: { enabled: true } } }
    });
    let token = await createToken(tenant);

    await chat(token.secret, catalogModels.haiku, {
      messages: [{ role: 'user', content: 'Remember this prompt' }]
    });
    let document = await documentOf(tenant.instance.id);
    let content = await getStore().inferenceContents.findOne({ _id: document._id }).lean();

    expect(document.hasContent).toBe(true);
    expect(JSON.stringify(document)).not.toContain('Remember this prompt');
    expect(JSON.stringify(content!.request)).toContain('Remember this prompt');
    expect(content).toMatchObject({
      organizationId: tenant.organization.id,
      instanceId: tenant.instance.id
    });

    let days = (date: Date) => (date.getTime() - Date.now()) / 86_400_000;
    expect(days(document.expiresAt)).toBeGreaterThan(9.9);
    expect(days(content!.expiresAt)).toBeGreaterThan(1.9);
    expect(days(content!.expiresAt)).toBeLessThan(2.1);
  });

  it('offloads content larger than the inline limit to object storage', async () => {
    let tenant = await createTenant({
      rules: { data: { contentLogging: { enabled: true } } }
    });
    let token = await createToken(tenant);
    let prompt = `Large prompt ${'x'.repeat(inlineContentMaxBytes)}`;

    await chat(token.secret, catalogModels.haiku, {
      messages: [{ role: 'user', content: prompt }]
    });
    let document = await documentOf(tenant.instance.id);
    let content = await getStore().inferenceContents.findOne({ _id: document._id }).lean();

    expect(document.hasContent).toBe(true);
    expect(content!.request).toBeUndefined();
    expect(content!.bytes).toBeGreaterThan(inlineContentMaxBytes);
    expect(content!.objectKey).toBe(
      `${contentDayPrefix(content!.expiresAt)}${tenant.organization.id}/${tenant.instance.id}/${document._id}.json.gz`
    );
    expect(await getContentStorage().get(content!.objectKey!)).not.toBeNull();

    let log = await gateway.inferenceLog.get({
      organizationId: tenant.organization.id,
      inferenceLogId: document._id,
      includeContent: true
    });
    expect(JSON.stringify(log.content!.request)).toContain(prompt);

    await gateway.inferenceLog.delete({ ...tenant.scope, inferenceLogId: document._id });

    expect(await getContentStorage().get(content!.objectKey!)).toBeNull();
    expect(
      await getStore().inferenceContents.findOne({ _id: document._id }).lean()
    ).toBeNull();
  });

  it('keeps small content inline', async () => {
    let tenant = await createTenant({
      rules: { data: { contentLogging: { enabled: true } } }
    });
    let token = await createToken(tenant);

    await chat(token.secret, catalogModels.haiku);
    let document = await documentOf(tenant.instance.id);
    let content = await getStore().inferenceContents.findOne({ _id: document._id }).lean();

    expect(content!.objectKey).toBeUndefined();
    expect(content!.bytes).toBeGreaterThan(0);
    expect(content!.request).toBeTruthy();
  });

  it('sweeps content objects once their expiry day has passed', async () => {
    let storage = getContentStorage();
    let expired = `${contentDayPrefix(new Date(Date.now() - 2 * dayMs))}${uniqueId('org')}/x.json.gz`;
    let current = `${contentDayPrefix(new Date(Date.now() + dayMs))}${uniqueId('org')}/x.json.gz`;

    await storage.put(expired, Buffer.from('expired'));
    await storage.put(current, Buffer.from('current'));

    await eventuallyWithCron(
      contentExpiryCron,
      async () => {
        expect(await storage.get(expired)).toBeNull();
      },
      { timeoutMs: 60_000 }
    );
    expect(await storage.get(current)).not.toBeNull();

    await storage.delete([current]);
  });

  it('writes no content when content logging is off', async () => {
    let tenant = await createTenant();
    let token = await createToken(tenant);

    await chat(token.secret, catalogModels.haiku);
    let document = await documentOf(tenant.instance.id);

    expect(
      await getStore().inferenceContents.findOne({ _id: document._id }).lean()
    ).toBeNull();
  });

  it('does not log requests that fail authentication', async () => {
    let tenant = await createTenant();

    await chat('mt_gw_unknown_secret', catalogModels.haiku);
    await new Promise(resolve => setTimeout(resolve, 2500));

    let store = getStore();
    expect(await store.inferenceLogs.countDocuments({ instanceId: tenant.instance.id })).toBe(
      0
    );
  });
});
