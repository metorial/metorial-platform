import {
  eventuallyAudited,
  expectAuthMatrix,
  expectError,
  expectOk,
  expectPresented,
  listAll,
  uniqueEmail,
  uniqueId,
  useOrganization
} from '@metorial/e2e';
import { describe, expect, it } from 'vitest';
import { crossTenantClients, gatewayPath } from './_shared';

describe('api-core ai-gateway: limits', () => {
  let org = useOrganization();
  let otherOrg = useOrganization();

  let api = () => org.clients.instance;

  let createLimit = async (body: Record<string, unknown> = {}) =>
    expectOk(
      await api().post('/ai-gateway/limits', {
        scope: 'instance',
        metric: 'spend_usd',
        amount: 100,
        interval: '1mo',
        ...body
      })
    );

  let createToken = async () =>
    expectOk(await api().post('/ai-gateway/tokens', { name: uniqueId('token') }));

  let createConsumer = async () =>
    expectOk(
      await api().post('/consumers', {
        name: uniqueId('Consumer'),
        email: uniqueEmail('consumer')
      })
    );

  it('authenticates the limit routes for every credential', async () => {
    let limit = await createLimit();

    await expectAuthMatrix(
      crossTenantClients(org, otherOrg),
      (client, name) => client.get(gatewayPath(org, name, `/limits/${limit.id}`)),
      {
        none: 401,
        session: 200,
        management: 200,
        instance: 200,
        otherSession: 404,
        otherManagement: 404,
        otherInstance: 404
      }
    );
  });

  it('creates, reads, updates and deletes an instance limit', async () => {
    let created = await createLimit({ name: 'Monthly budget', mode: 'monitor' });

    expectPresented(created, 'ai_gateway.limit');
    expect(created).toMatchObject({
      name: 'Monthly budget',
      scope: 'instance',
      token: null,
      consumer: null,
      metric: 'spend_usd',
      amount: 100,
      interval: '1mo',
      mode: 'monitor',
      used: 0,
      alert_count: 0
    });

    let updated = expectOk(
      await api().patch(`/ai-gateway/limits/${created.id}`, {
        name: null,
        amount: 250,
        mode: 'enforce'
      })
    );
    expect(updated).toMatchObject({
      name: null,
      amount: 250,
      mode: 'enforce',
      interval: '1mo'
    });

    let fetched = expectOk(await api().get(`/ai-gateway/limits/${created.id}`));
    expect(fetched.amount).toBe(250);

    expectOk(await api().delete(`/ai-gateway/limits/${created.id}`));
    expectError(await api().get(`/ai-gateway/limits/${created.id}`), 404);
  });

  it('keeps token and consumer limits out of the default list', async () => {
    let token = await createToken();
    let consumer = await createConsumer();
    let instanceLimit = await createLimit();
    let tokenLimit = await createLimit({
      scope: 'token',
      token_id: token.id,
      metric: 'requests',
      amount: 10,
      interval: '1d'
    });
    let consumerLimit = await createLimit({
      scope: 'consumer',
      consumer_id: consumer.id,
      metric: 'tokens',
      amount: 1000,
      interval: '1h'
    });

    expect(tokenLimit).toMatchObject({ scope: 'token', token: { id: token.id } });
    expect(consumerLimit).toMatchObject({ scope: 'consumer', consumer: { id: consumer.id } });

    let ids = async (
      query: Record<string, string | number | boolean | string[] | undefined>
    ) => (await listAll(api(), '/ai-gateway/limits', { query })).map(item => item.id);

    let byDefault = await ids({});
    expect(byDefault).toContain(instanceLimit.id);
    expect(byDefault).not.toContain(tokenLimit.id);
    expect(byDefault).not.toContain(consumerLimit.id);

    expect(await ids({ token_id: token.id })).toEqual([tokenLimit.id]);
    expect(await ids({ consumer_id: consumer.id })).toEqual([consumerLimit.id]);
    expect(await ids({ scope: 'token' })).toContain(tokenLimit.id);

    let several = await ids({ scope: ['token', 'consumer'] });
    expect(several).toContain(tokenLimit.id);
    expect(several).toContain(consumerLimit.id);
    expect(several).not.toContain(instanceLimit.id);

    expect(await ids({ metric: 'tokens', scope: 'consumer' })).toEqual([consumerLimit.id]);
    expect(await ids({ id: tokenLimit.id })).toEqual([tokenLimit.id]);
  });

  it('deletes a token limit without touching the token', async () => {
    let token = await createToken();
    let limit = await createLimit({
      scope: 'token',
      token_id: token.id,
      metric: 'requests',
      amount: 5,
      interval: '1h'
    });

    expectOk(await api().delete(`/ai-gateway/limits/${limit.id}`));

    let remaining = await listAll(api(), '/ai-gateway/limits', {
      query: { token_id: token.id }
    });
    expect(remaining).toEqual([]);
    expectOk(await api().get(`/ai-gateway/tokens/${token.id}`));
  });

  it('rejects invalid limits', async () => {
    let token = await createToken();
    let consumer = await createConsumer();
    let base = { scope: 'instance', metric: 'requests', amount: 10, interval: '1h' };

    let invalid: Record<string, unknown>[] = [
      {},
      { ...base, scope: 'planet' },
      { ...base, metric: 'bananas' },
      { ...base, amount: 0 },
      { ...base, amount: -1 },
      { ...base, interval: '1y' },
      { ...base, mode: 'block' },
      { ...base, name: '' },
      { ...base, name: 'x'.repeat(201) }
    ];
    for (let body of invalid) {
      expectError(await api().post('/ai-gateway/limits', body), 400, 'invalid_data');
    }

    let inconsistent: Record<string, unknown>[] = [
      { ...base, token_id: token.id },
      { ...base, consumer_id: consumer.id },
      { ...base, scope: 'token' },
      { ...base, scope: 'consumer' },
      { ...base, scope: 'token', token_id: token.id, consumer_id: consumer.id }
    ];
    for (let body of inconsistent) {
      expectError(await api().post('/ai-gateway/limits', body), 400);
    }

    expectError(
      await api().post('/ai-gateway/limits', {
        ...base,
        scope: 'token',
        token_id: 'tok_missing'
      }),
      404
    );

    let limit = await createLimit();
    for (let body of [{ amount: 0 }, { interval: '1y' }, { mode: 'block' }, { name: '' }]) {
      expectError(
        await api().patch(`/ai-gateway/limits/${limit.id}`, body),
        400,
        'invalid_data'
      );
    }
  });

  it('keeps limits separate per organization', async () => {
    let limit = await createLimit();

    expectError(await otherOrg.clients.instance.get(`/ai-gateway/limits/${limit.id}`), 404);
    expectError(await otherOrg.clients.instance.delete(`/ai-gateway/limits/${limit.id}`), 404);

    let theirs = await listAll(otherOrg.clients.instance, '/ai-gateway/limits');
    expect(theirs.map(item => item.id)).not.toContain(limit.id);
  });

  it('records limit changes in the audit log', async () => {
    let limit = await createLimit();
    expectOk(await api().patch(`/ai-gateway/limits/${limit.id}`, { amount: 5 }));

    await eventuallyAudited(async () => {
      let auditLogs = await listAll(org.clients.management, '/organization/audit-logs');
      let actions = auditLogs
        .filter(item => item.resource == 'ai_gateway_limit')
        .map(item => item.action);

      expect(actions).toEqual(expect.arrayContaining(['create', 'update']));
    });
  }, 180_000);
});
