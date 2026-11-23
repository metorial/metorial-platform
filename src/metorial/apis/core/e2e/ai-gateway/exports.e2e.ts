import {
  eventually,
  expectAuthMatrix,
  expectError,
  expectOk,
  listAll,
  metorialEndpoints,
  useOrganization
} from '@metorial/e2e';
import { afterEach, describe, expect, it } from 'vitest';
import { crossTenantClients, gatewayPath } from './_shared';

let dayMs = 24 * 60 * 60 * 1000;

describe('api-core ai-gateway: exports', () => {
  let org = useOrganization();
  let otherOrg = useOrganization();
  let api = () => org.clients.instance;
  let admin = () => org.clients.management;
  let at = (path: string) => gatewayPath(org, 'management', path);

  let finished = async (exportId: string) =>
    await eventually(
      async () => {
        let current = expectOk(await admin().get(at(`/exports/${exportId}`)));
        expect(current.status).toBe('completed');
        return current;
      },
      { timeoutMs: 60_000, intervalMs: 500 }
    );

  let download = async (fileId: string) => {
    let link = expectOk(await api().post('/file-links', { file_id: fileId }));
    let response = await fetch(new URL(new URL(link.url).pathname, metorialEndpoints().files));
    return { status: response.status, text: await response.text() };
  };

  // An instance runs at most three exports at a time, so every test waits for its own.
  afterEach(async () => {
    for (let tenant of [org, otherOrg]) {
      await eventually(
        async () => {
          let exports = await listAll(
            tenant.clients.management,
            gatewayPath(tenant, 'management', '/exports')
          );
          expect(
            exports.filter((item: { status: string }) =>
              ['queued', 'running'].includes(item.status)
            )
          ).toEqual([]);
        },
        { timeoutMs: 60_000, intervalMs: 500 }
      );
    }
  });

  it('authenticates usage export creation for every credential', async () => {
    await expectAuthMatrix(
      crossTenantClients(org, otherOrg),
      (client, name) =>
        client.post(gatewayPath(org, name, '/exports'), { kind: 'usage', format: 'csv' }),
      {
        none: 401,
        session: 200,
        management: 200,
        instance: 200,
        otherSession: 404,
        otherManagement: 404,
        otherInstance: 200
      }
    );
  });

  it('only lets credentials with inference log access export logs', async () => {
    await expectAuthMatrix(
      crossTenantClients(org, otherOrg),
      (client, name) =>
        client.post(gatewayPath(org, name, '/exports'), { kind: 'logs', format: 'csv' }),
      {
        none: 401,
        session: 200,
        management: 200,
        instance: 403,
        otherSession: 404,
        otherManagement: 404,
        otherInstance: 403
      }
    );
  });

  it('writes a log export to its file, which downloads through a file link', async () => {
    let before = Date.now();
    let created = expectOk(
      await admin().post(at('/exports'), { kind: 'logs', format: 'csv' })
    );
    let after = Date.now();

    expect(created).toMatchObject({
      object: 'ai_gateway.export',
      status: 'queued',
      kind: 'logs',
      format: 'csv',
      group_by: null,
      interval: null,
      include_content: false,
      rows: 0,
      truncated: false,
      error: null,
      completed_at: null,
      file: {
        object: 'file',
        purpose: 'ai_gateway_export',
        file_type: 'text/csv; charset=utf-8',
        file_name: expect.stringMatching(/^ai-gateway-logs-\d{8}T\d{4}Z-\d{8}T\d{4}Z\.csv$/)
      }
    });
    expect(created).not.toHaveProperty('download_url');

    let to = new Date(created.to).getTime();
    expect(to).toBeGreaterThanOrEqual(before - 1000);
    expect(to).toBeLessThanOrEqual(after + 1000);
    expect(to - new Date(created.from).getTime()).toBe(7 * dayMs);
    expect(
      new Date(created.expires_at).getTime() - new Date(created.created_at).getTime()
    ).toBeCloseTo(7 * dayMs, -4);

    let done = await finished(created.id);
    expect(done.completed_at).toBeTruthy();
    expect(done.file.file_size).toBe(done.bytes);

    let file = await download(done.file.id);
    expect(file.status).toBe(200);
    expect(file.text.split('\n')[0]).toMatch(/^id,received_at,request_id,status,error_code,/);
    expect(file.text.trimEnd().split('\n')).toHaveLength(1);
    expect(Buffer.byteLength(file.text)).toBe(done.bytes);
  });

  it('writes usage exports as CSV and JSONL', async () => {
    let csv = expectOk(
      await admin().post(at('/exports'), {
        kind: 'usage',
        format: 'csv',
        group_by: 'model',
        interval: '1d'
      })
    );
    expect(csv).toMatchObject({ group_by: 'model', interval: '1d' });
    await finished(csv.id);
    expect((await download(csv.file.id)).text.split('\n')[0]).toBe(
      'start,key,label,requests,succeeded,failed,rejected,cancelled,input_tokens,output_tokens,cost_usd,metorial_cost_usd'
    );

    let jsonl = expectOk(
      await admin().post(at('/exports'), { kind: 'usage', format: 'jsonl' })
    );
    expect((await finished(jsonl.id)).rows).toBe(1);
    let totals = (await download(jsonl.file.id)).text.trimEnd().split('\n');
    expect(totals).toHaveLength(1);
    expect(JSON.parse(totals[0]!)).toMatchObject({ key: null, requests: 0, cost_usd: 0 });
  });

  it('keeps the requested range and filters on the export', async () => {
    let to = new Date(Date.now() - dayMs);
    let from = new Date(to.getTime() - dayMs);

    let created = expectOk(
      await admin().post(at('/exports'), {
        kind: 'usage',
        format: 'csv',
        from: from.toISOString(),
        to: to.toISOString(),
        model: ['anthropic/claude-sonnet-5'],
        status: ['failed', 'rejected'],
        provider_connection_id: ['metorial']
      })
    );

    expect(created).toMatchObject({
      from: from.toISOString(),
      to: to.toISOString(),
      filter: {
        model: ['anthropic/claude-sonnet-5'],
        status: ['failed', 'rejected'],
        provider_connection_id: ['metorial'],
        token_id: []
      }
    });
  });

  it('lists exports newest first and gets one', async () => {
    let first = expectOk(await admin().post(at('/exports'), { kind: 'usage', format: 'csv' }));
    let second = expectOk(
      await admin().post(at('/exports'), { kind: 'usage', format: 'jsonl' })
    );
    await Promise.all([finished(first.id), finished(second.id)]);

    let listed = await listAll(admin(), at('/exports'));
    let order = listed.map((item: { id: string }) => item.id);
    expect(order.indexOf(second.id)).toBeLessThan(order.indexOf(first.id));

    let fetched = expectOk(await admin().get(at(`/exports/${first.id}`)));
    expect(fetched).toMatchObject({ id: first.id, status: 'completed' });
    expect(listed.find((item: { id: string }) => item.id == first.id)).toEqual(fetched);
    expect(expectOk(await api().get(`/ai-gateway/exports/${second.id}`))).toMatchObject({
      id: second.id,
      file: { id: second.file.id }
    });
  });

  it('answers 404 for an export of another instance or an unknown id', async () => {
    let created = expectOk(
      await admin().post(at('/exports'), { kind: 'usage', format: 'csv' })
    );

    expectError(await otherOrg.clients.instance.get(`/ai-gateway/exports/${created.id}`), 404);
    expectError(await admin().get(at('/exports/agex_doesnotexist')), 404);
  });

  it.each([
    [{ kind: 'everything', format: 'csv' }, 400],
    [{ kind: 'usage', format: 'xlsx' }, 400],
    [{ kind: 'logs', format: 'csv', include_content: true }, 400],
    [{ kind: 'usage', format: 'jsonl', include_content: true }, 400],
    [{ kind: 'logs', format: 'csv', group_by: 'model' }, 400],
    [{ kind: 'usage', format: 'csv', group_by: 'status', interval: '1h' }, 400],
    [{ kind: 'usage', format: 'csv', from: new Date(Date.now() + dayMs).toISOString() }, 400],
    [{ kind: 'usage', format: 'csv', consumer_id: ['consumer_doesnotexist'] }, 404]
  ])('rejects %o', async (body, status) => {
    expectError(await admin().post(at('/exports'), body), status);
  });

  it('allows content only in JSONL log exports', async () => {
    let created = expectOk(
      await admin().post(at('/exports'), {
        kind: 'logs',
        format: 'jsonl',
        include_content: true
      })
    );

    expect(created.include_content).toBe(true);
    await finished(created.id);

    let file = await download(created.file.id);
    expect(file.status).toBe(200);
    expect(file.text).toBe('');
  });
});
