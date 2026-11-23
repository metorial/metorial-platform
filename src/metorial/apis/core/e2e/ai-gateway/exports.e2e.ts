import {
  expectAuthMatrix,
  expectError,
  expectOk,
  listAll,
  metorialEndpoints,
  useOrganization
} from '@metorial/e2e';
import { describe, expect, it } from 'vitest';
import { crossTenantClients, gatewayPath } from './_shared';

let dayMs = 24 * 60 * 60 * 1000;

let download = async (downloadUrl: string) => {
  let response = await fetch(
    new URL(new URL(downloadUrl).pathname, metorialEndpoints().files)
  );
  return { status: response.status, text: await response.text() };
};

describe('api-core ai-gateway: exports', () => {
  let org = useOrganization();
  let otherOrg = useOrganization();
  let api = () => org.clients.instance;
  let admin = () => org.clients.management;
  let at = (path: string) => gatewayPath(org, 'management', path);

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

  it('creates a log export with a frozen range and streams it on download', async () => {
    let before = Date.now();
    let created = expectOk(
      await admin().post(at('/exports'), { kind: 'logs', format: 'csv' })
    );
    let after = Date.now();

    expect(created).toMatchObject({
      object: 'ai_gateway.export',
      kind: 'logs',
      format: 'csv',
      group_by: null,
      interval: null,
      include_content: false,
      download_url: expect.stringMatching(new RegExp(`/files/${created.id}/[^/]+$`))
    });

    let to = new Date(created.to).getTime();
    expect(to).toBeGreaterThanOrEqual(before - 1000);
    expect(to).toBeLessThanOrEqual(after + 1000);
    expect(to - new Date(created.from).getTime()).toBe(7 * dayMs);
    expect(
      new Date(created.expires_at).getTime() - new Date(created.created_at).getTime()
    ).toBeCloseTo(7 * dayMs, -4);

    let file = await download(created.download_url);
    expect(file.status).toBe(200);
    expect(file.text.split('\n')[0]).toMatch(/^id,received_at,request_id,status,error_code,/);
    expect(file.text.trimEnd().split('\n')).toHaveLength(1);
  });

  it('streams usage exports as CSV and JSONL', async () => {
    let csv = expectOk(
      await admin().post(at('/exports'), {
        kind: 'usage',
        format: 'csv',
        group_by: 'model',
        interval: '1d'
      })
    );
    expect(csv).toMatchObject({ group_by: 'model', interval: '1d' });
    expect((await download(csv.download_url)).text.split('\n')[0]).toBe(
      'start,key,label,requests,succeeded,failed,rejected,cancelled,input_tokens,output_tokens,cost_usd,metorial_cost_usd'
    );

    let jsonl = expectOk(
      await admin().post(at('/exports'), { kind: 'usage', format: 'jsonl' })
    );
    let totals = (await download(jsonl.download_url)).text.trimEnd().split('\n');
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

    let listed = await listAll(admin(), at('/exports'));
    let order = listed.map((item: { id: string }) => item.id);
    expect(order.indexOf(second.id)).toBeLessThan(order.indexOf(first.id));

    expect(expectOk(await admin().get(at(`/exports/${first.id}`)))).toEqual(first);
    expect(expectOk(await api().get(`/ai-gateway/exports/${second.id}`))).toEqual(second);
  });

  it('answers 404 for an export of another instance or a plain file id', async () => {
    let created = expectOk(
      await admin().post(at('/exports'), { kind: 'usage', format: 'csv' })
    );

    expectError(await otherOrg.clients.instance.get(`/ai-gateway/exports/${created.id}`), 404);
    expectError(await admin().get(at('/exports/fil_doesnotexist')), 404);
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
    let file = await download(created.download_url);
    expect(file.status).toBe(200);
    expect(file.text).toBe('');
  });
});
