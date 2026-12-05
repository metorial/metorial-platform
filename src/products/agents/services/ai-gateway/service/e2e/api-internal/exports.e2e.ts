import { eventually, eventuallyWithCron, expectServiceError, uniqueId } from '@metorial/e2e';
import { db, getId } from '@mtsrc/ai-gateway-db';
import { exportExpirationCron, exportStalledCron } from '@mtsrc/ai-gateway-module-exports';
import { inferenceLogExportService } from '@mtsrc/ai-gateway-module-logs';
import { getStore, type InferenceLogDocument } from '@mtsrc/ai-gateway-store';
import { describe, expect, it } from 'vitest';
import { gateway } from '../support/client';
import { createTenant, createToken, ensureConsumer, type Tenant } from '../support/fixtures';

let hourMs = 60 * 60 * 1000;

let createdBy = { type: 'member', id: 'mem_e2e' };

let seedLogs = async (d: {
  tenant: Tenant;
  tokenId: string;
  consumerRef?: string;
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
    consumerRef: d.consumerRef,
    source: 'api',
    dialect: 'openai_chat',
    operation: 'generate',
    requestedModel: 'anthropic/claude-haiku-5',
    attempts: [],
    status: 'succeeded',
    cost: { totalUsd: 0.01, customerUsd: 0, metorialUsd: 0.01, decisionUsd: 0 },
    timing: { receivedAt, completedAt: receivedAt, totalMs: 10 },
    request: { messageCount: 1, userAgent: '=cmd()' },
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
        bytes: 64,
        createdAt: log.timing.receivedAt,
        expiresAt: log.expiresAt
      }))
    );
  }

  return logs;
};

type ExportInput = Partial<Parameters<typeof gateway.export.create>[0]>;

let createExport = (tenant: Tenant, input: ExportInput = {}) =>
  gateway.export.create({
    ...tenant.scope,
    kind: 'logs',
    format: 'csv',
    from: new Date(Date.now() - 2 * hourMs),
    fileRef: uniqueId('file'),
    createdBy,
    ...input
  });

let completed = (tenant: Tenant, exportId: string) =>
  eventually(
    async () => {
      let gatewayExport = await gateway.export.get({ ...tenant.scope, exportId });
      expect(gatewayExport.status).toBe('completed');
      return gatewayExport;
    },
    { timeoutMs: 60_000, intervalMs: 500 }
  );

let download = async (tenant: Tenant, exportId: string) => {
  let { url } = await gateway.export.getDownloadUrl({ ...tenant.scope, exportId });
  let response = await fetch(url);
  expect(response.status).toBe(200);
  return await response.text();
};

describe('ai-gateway export api', () => {
  it('writes a log export to object storage with consumer names and safe cells', async () => {
    let tenant = await createTenant();
    await ensureConsumer(tenant, 'csm_alice');
    let token = await createToken(tenant, { consumerRef: 'csm_alice' });
    let from = new Date(Date.now() - hourMs);

    let seeded = await seedLogs({
      tenant,
      tokenId: token.id,
      consumerRef: 'csm_alice',
      receivedAts: [
        new Date(from.getTime() + 2000),
        new Date(from.getTime() + 1000),
        new Date(from.getTime() - 1000)
      ]
    });

    let created = await createExport(tenant, { from });
    expect(created).toMatchObject({ object: 'ai_gateway#export', status: 'queued', rows: 0 });

    let done = await completed(tenant, created.id);
    expect(done).toMatchObject({ rows: 2, parts: 1, truncated: false });
    expect(done.bytes).toBeGreaterThan(0);

    let lines = (await download(tenant, created.id)).trim().split('\n');
    expect(lines[0]).toMatch(/^id,received_at,/);
    expect(lines.slice(1).map(line => line.split(',')[0])).toEqual([
      seeded[1]!._id,
      seeded[0]!._id
    ]);
    expect(lines[1]).toContain('Consumer csm_alice,csm_alice@example.com');
    expect(lines[1]).toContain("'=cmd()");
  });

  it('includes stored content in JSONL log exports', async () => {
    let tenant = await createTenant();
    let token = await createToken(tenant);
    let from = new Date(Date.now() - hourMs);

    await seedLogs({
      tenant,
      tokenId: token.id,
      receivedAts: [new Date(from.getTime() + 1000)],
      hasContent: true
    });

    let created = await createExport(tenant, { from, format: 'jsonl', includeContent: true });
    await completed(tenant, created.id);

    let [line] = (await download(tenant, created.id)).trim().split('\n');
    expect(JSON.parse(line!)).toMatchObject({
      token_id: token.id,
      token_name: token.name,
      content: { response: { text: 'hello' } }
    });
  });

  it('labels usage rows grouped by consumer with the synced name', async () => {
    let tenant = await createTenant();
    await ensureConsumer(tenant, 'csm_bob');
    let token = await createToken(tenant, { consumerRef: 'csm_bob' });
    let from = new Date(Date.now() - hourMs);

    await seedLogs({
      tenant,
      tokenId: token.id,
      consumerRef: 'csm_bob',
      receivedAts: [new Date(from.getTime() + 1000), new Date(from.getTime() + 2000)]
    });

    let created = await createExport(tenant, {
      from,
      kind: 'usage',
      format: 'jsonl',
      groupBy: 'consumer'
    });
    await completed(tenant, created.id);

    let rows = (await download(tenant, created.id))
      .trim()
      .split('\n')
      .map(line => JSON.parse(line));
    expect(rows).toEqual([
      expect.objectContaining({ key: 'csm_bob', label: 'Consumer csm_bob', requests: 2 })
    ]);
  });

  it('completes an export without rows as an empty file', async () => {
    let tenant = await createTenant();

    let created = await createExport(tenant, { format: 'jsonl' });
    let done = await completed(tenant, created.id);

    expect(done).toMatchObject({ rows: 0, parts: 0 });
    expect(await download(tenant, created.id)).toBe('');
  });

  it('rejects invalid combinations and download links before completion', async () => {
    let tenant = await createTenant();

    await expectServiceError(createExport(tenant, { groupBy: 'model' }), 'bad_request');
    await expectServiceError(createExport(tenant, { includeContent: true }), 'bad_request');

    let created = await createExport(tenant);
    let cancelled = await gateway.export.cancel({ ...tenant.scope, exportId: created.id });
    expect(cancelled.status).toBe('cancelled');

    await expectServiceError(
      gateway.export.getDownloadUrl({ ...tenant.scope, exportId: created.id }),
      'precondition_failed'
    );
  });

  it('never exports logs of another instance', async () => {
    let tenant = await createTenant();
    let other = await createTenant();
    let token = await createToken(other);
    let from = new Date(Date.now() - hourMs);

    await seedLogs({
      tenant: other,
      tokenId: token.id,
      receivedAts: [new Date(from.getTime() + 1000)]
    });

    let created = await createExport(tenant, { from, format: 'jsonl' });
    expect((await completed(tenant, created.id)).rows).toBe(0);

    await expectServiceError(
      gateway.export.get({ ...other.scope, exportId: created.id }),
      'not_found'
    );
  });

  it('resumes an export whose part job was lost', async () => {
    let tenant = await createTenant();
    let instance = await db.instance.findUniqueOrThrow({ where: { id: tenant.instance.id } });
    let ids = getId('gatewayExport');
    let idle = new Date(Date.now() - 5 * 60_000);

    await db.gatewayExport.create({
      data: {
        ...ids,
        kind: 'logs',
        format: 'jsonl',
        rangeFrom: new Date(Date.now() - hourMs),
        rangeTo: new Date(),
        objectKey: `exports/${instance.id}/${ids.id}.jsonl`,
        fileRef: uniqueId('file'),
        createdBy,
        expiresAt: new Date(Date.now() + 24 * hourMs),
        createdAt: idle,
        updatedAt: idle,
        instanceOid: instance.oid
      }
    });

    await eventuallyWithCron(
      exportStalledCron,
      async () => {
        let gatewayExport = await gateway.export.get({ ...tenant.scope, exportId: ids.id });
        expect(gatewayExport.status).toBe('completed');
      },
      { timeoutMs: 120_000 }
    );
  });

  it('deletes expired exports and their files', async () => {
    let tenant = await createTenant();

    let created = await createExport(tenant, { format: 'jsonl' });
    await completed(tenant, created.id);
    let { url } = await gateway.export.getDownloadUrl({
      ...tenant.scope,
      exportId: created.id
    });

    await db.gatewayExport.update({
      where: { id: created.id },
      data: { expiresAt: new Date(Date.now() - 1000) }
    });
    await expectServiceError(
      gateway.export.get({ ...tenant.scope, exportId: created.id }),
      'not_found'
    );

    await eventuallyWithCron(
      exportExpirationCron,
      async () => {
        expect(await db.gatewayExport.findUnique({ where: { id: created.id } })).toBeNull();
      },
      { timeoutMs: 120_000 }
    );
    expect((await fetch(url)).status).not.toBe(200);
  });

  it('stops a log page at its byte budget without skipping rows', async () => {
    let tenant = await createTenant();
    let token = await createToken(tenant);
    let from = new Date(Date.now() - hourMs);
    let instance = await db.instance.findUniqueOrThrow({ where: { id: tenant.instance.id } });

    let seeded = await seedLogs({
      tenant,
      tokenId: token.id,
      receivedAts: [1, 2, 3, 4].map(second => new Date(from.getTime() + second * 1000)),
      hasContent: true
    });

    let page = (cursor?: string, maxBytes?: number) =>
      inferenceLogExportService.exportPage({
        organizationId: tenant.organization.id,
        instanceId: tenant.instance.id,
        instanceOid: instance.oid,
        filter: { from, to: new Date() },
        includeContent: true,
        cursor,
        maxBytes
      });

    let whole = await page();
    expect(whole.items).toHaveLength(4);
    expect(whole.nextCursor).toBeNull();

    let budget = JSON.stringify(whole.items[0]).length + 1;
    let ids: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      let next = await page(cursor, budget);
      expect(next.items.length).toBeLessThanOrEqual(2);
      expect(next.items.every(item => item.content)).toBe(true);
      ids.push(...next.items.map(item => item.id));
      cursor = next.nextCursor ?? undefined;
      pages++;
    } while (cursor);

    expect(ids).toEqual(seeded.map(log => log._id));
    expect(pages).toBe(2);
    expect((await page(undefined, 1)).items).toHaveLength(1);
  });
});
