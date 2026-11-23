import { uniqueId } from '@metorial/e2e';
import { getStore, type InferenceLogDocument } from '@mtsrc/ai-gateway-store';
import { describe, expect, it } from 'vitest';
import { gateway } from '../support/client';
import { createTenant, createToken, type Tenant } from '../support/fixtures';

let hourMs = 60 * 60 * 1000;

let seedLogs = async (d: {
  tenant: Tenant;
  tokenId: string;
  receivedAts: Date[];
  hasContent?: boolean;
}) => {
  let store = getStore();
  await store.ready();

  let logs: InferenceLogDocument[] = d.receivedAts.map(receivedAt => ({
    _id: uniqueId('agil'),
    organizationId: d.tenant.organization.id,
    projectId: d.tenant.project.id,
    instanceId: d.tenant.instance.id,
    tokenId: d.tokenId,
    source: 'api',
    dialect: 'openai_chat',
    operation: 'generate',
    requestedModel: 'anthropic/claude-haiku-5',
    attempts: [],
    status: 'succeeded',
    cost: { totalUsd: 0.01, customerUsd: 0, metorialUsd: 0.01, decisionUsd: 0 },
    timing: { receivedAt, completedAt: receivedAt, totalMs: 10 },
    request: { messageCount: 1, userAgent: 'e2e' },
    hasContent: !!d.hasContent,
    expiresAt: new Date(Date.now() + 24 * hourMs)
  }));

  await store.inferenceLogs.insertMany(logs);

  if (d.hasContent) {
    await store.inferenceContents.insertMany(
      logs.map(log => ({
        _id: log._id,
        organizationId: log.organizationId,
        instanceId: log.instanceId,
        request: { messages: [{ role: 'user', content: `hi ${log._id}` }] },
        response: { text: 'hello' },
        createdAt: log.timing.receivedAt,
        expiresAt: log.expiresAt
      }))
    );
  }

  return logs;
};

let exportAll = async (d: {
  tenant: Tenant;
  from: Date;
  to: Date;
  limit: number;
  includeContent?: boolean;
}) => {
  let pages: Awaited<ReturnType<typeof gateway.inferenceLog.exportPage>>[] = [];
  let cursor: string | undefined;

  do {
    let page = await gateway.inferenceLog.exportPage({
      ...d.tenant.scope,
      filter: { from: d.from, to: d.to },
      includeContent: d.includeContent,
      cursor,
      limit: d.limit
    });
    pages.push(page);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);

  return pages;
};

describe('ai-gateway inference log export api', () => {
  it('walks the frozen range without gaps or duplicates when logs share a receivedAt', async () => {
    let tenant = await createTenant();
    let token = await createToken(tenant);
    let from = new Date(Date.now() - 2 * hourMs);
    let shared = new Date(from.getTime() + 30 * 60 * 1000);

    let seeded = await seedLogs({
      tenant,
      tokenId: token.id,
      receivedAts: [
        new Date(from.getTime() + 1000),
        ...Array.from({ length: 7 }, () => shared),
        new Date(shared.getTime() + 1000),
        new Date(from.getTime() - 1000)
      ]
    });
    let inRange = seeded.filter(log => log.timing.receivedAt >= from);

    let pages = await exportAll({ tenant, from, to: new Date(), limit: 3 });
    let ids = pages.flatMap(page => page.items.map(item => item.id));

    expect(pages.length).toBe(3);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(inRange.map(log => log._id).sort());

    let receivedAts = pages.flatMap(page =>
      page.items.map(item => new Date(item.timing.received_at).getTime())
    );
    expect(receivedAts).toEqual([...receivedAts].sort((a, b) => a - b));

    expect(pages[0]!.items[0]).toMatchObject({
      object: 'ai_gateway.inference_log',
      token_id: token.id,
      content: null
    });
    expect(pages[0]!.tokenNames).toEqual({ [token.id]: token.name });
  });

  it('includes stored content only when asked', async () => {
    let tenant = await createTenant();
    let token = await createToken(tenant);
    let from = new Date(Date.now() - hourMs);

    await seedLogs({
      tenant,
      tokenId: token.id,
      receivedAts: [new Date(from.getTime() + 1000)],
      hasContent: true
    });

    let [withContent] = await exportAll({
      tenant,
      from,
      to: new Date(),
      limit: 10,
      includeContent: true
    });
    let [withoutContent] = await exportAll({ tenant, from, to: new Date(), limit: 10 });

    expect(withContent!.items[0]!.content).toMatchObject({ response: { text: 'hello' } });
    expect(withoutContent!.items[0]!.content).toBeNull();
    expect(withoutContent!.items[0]!.has_content).toBe(true);
  });

  it('never returns logs of another instance', async () => {
    let tenant = await createTenant();
    let other = await createTenant();
    let token = await createToken(other);
    let from = new Date(Date.now() - hourMs);

    await seedLogs({
      tenant: other,
      tokenId: token.id,
      receivedAts: [new Date(from.getTime() + 1000)]
    });

    let [page] = await exportAll({ tenant, from, to: new Date(), limit: 10 });
    expect(page!.items).toEqual([]);
    expect(page!.nextCursor).toBeNull();
  });
});
