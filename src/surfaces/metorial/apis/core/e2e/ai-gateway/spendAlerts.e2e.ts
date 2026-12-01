import {
  bootstrapMember,
  eventually,
  eventuallyAudited,
  expectAuthMatrix,
  expectError,
  expectOk,
  expectPresented,
  listAll,
  uniqueEmail,
  uniqueId,
  useMember,
  useOrganization
} from '@metorial/e2e';
import { db } from '@metorial/db';
import { describe, expect, it } from 'vitest';
import { crossTenantClients, gatewayPath } from './_shared';

let spendLimit = (amount: number) => ({
  id: 'budget',
  metric: 'spend_usd',
  amount,
  interval: '1mo',
  mode: 'monitor'
});

describe('api-core ai-gateway: spend alerts', () => {
  let org = useOrganization();
  let member = useMember(org);
  let otherOrg = useOrganization();
  let otherMember = useMember(otherOrg);

  let api = () => org.clients.instance;
  let dashboard = (path: string) => gatewayPath(org, 'session', path);

  let createToken = async (limits: unknown[]) =>
    expectOk(await api().post('/ai-gateway/tokens', { name: uniqueId('token'), limits }));

  let createAlert = async (body: Record<string, unknown>) =>
    expectOk(await api().post('/ai-gateway/spend-alerts', body));

  it('authenticates the spend alert routes for every credential', async () => {
    let token = await createToken([spendLimit(10)]);
    let alert = await createAlert({
      scope: 'token',
      token_id: token.id,
      limit_id: 'budget',
      thresholds: [80]
    });

    await expectAuthMatrix(
      crossTenantClients(org, otherOrg),
      (client, name) => client.get(gatewayPath(org, name, `/spend-alerts/${alert.id}`)),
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

  it('creates, reads, updates and deletes a token alert', async () => {
    let token = await createToken([spendLimit(10)]);

    let created = await createAlert({
      scope: 'token',
      token_id: token.id,
      limit_id: 'budget',
      thresholds: [100, 50],
      notify_admins: false,
      member_ids: [member.member.id]
    });
    expectPresented(created, 'ai_gateway.spend_alert');
    expect(created).toMatchObject({
      scope: 'token',
      token: { id: token.id, name: token.name },
      consumer: null,
      limit: {
        id: 'budget',
        amount: 10,
        interval: '1mo',
        mode: 'monitor',
        used: 0,
        resets_at: expect.any(String)
      },
      thresholds: [50, 100],
      notify_admins: false,
      members: [{ object: 'organization.member#preview', id: member.member.id }],
      enabled: true,
      last_trigger: null
    });

    let listed = await listAll(api(), '/ai-gateway/spend-alerts', {
      query: { token_id: token.id }
    });
    expect(listed.map(item => item.id)).toEqual([created.id]);

    let updated = expectOk(
      await api().patch(`/ai-gateway/spend-alerts/${created.id}`, {
        thresholds: [90],
        notify_admins: true,
        member_ids: [],
        enabled: false
      })
    );
    expect(updated).toMatchObject({
      thresholds: [90],
      notify_admins: true,
      members: [],
      enabled: false
    });

    expectOk(await api().delete(`/ai-gateway/spend-alerts/${created.id}`));
    expectError(await api().get(`/ai-gateway/spend-alerts/${created.id}`), 404);
  });

  it('creates the default alert with the first instance spend limit', async () => {
    expectOk(await api().patch('/ai-gateway/config', { limits: [spendLimit(100)] }));

    let alerts = await listAll(api(), '/ai-gateway/spend-alerts');
    expect(alerts.find(alert => alert.scope == 'instance')).toMatchObject({
      limit: { id: 'budget' },
      thresholds: [80, 100],
      notify_admins: true
    });
  });

  it('rejects members of another organization and invalid alerts', async () => {
    let token = await createToken([
      spendLimit(10),
      { id: 'req', metric: 'requests', amount: 10, interval: '1d', mode: 'enforce' }
    ]);
    let base = { scope: 'token', token_id: token.id, limit_id: 'budget', thresholds: [80] };

    let foreign = expectError(
      await api().post('/ai-gateway/spend-alerts', {
        ...base,
        member_ids: [otherMember.member.id]
      }),
      400
    );
    expect(foreign.message).toContain(otherMember.member.id);

    expectError(
      await api().post('/ai-gateway/spend-alerts', { ...base, limit_id: 'req' }),
      400
    );
    expectError(
      await api().post('/ai-gateway/spend-alerts', { ...base, limit_id: 'missing' }),
      400
    );
    expectError(
      await api().post('/ai-gateway/spend-alerts', {
        ...base,
        notify_admins: false,
        member_ids: []
      }),
      400
    );
    for (let thresholds of [[], [0], [101], [10, 20, 30, 40, 50, 60]]) {
      expectError(
        await api().post('/ai-gateway/spend-alerts', { ...base, thresholds }),
        400,
        'invalid_data'
      );
    }
  });

  it('sends a test notification to the caller only', async () => {
    let token = await createToken([spendLimit(10)]);
    let alert = await createAlert({
      scope: 'token',
      token_id: token.id,
      limit_id: 'budget',
      thresholds: [80, 100]
    });

    expectError(await api().post(`/ai-gateway/spend-alerts/${alert.id}/test`), 400);

    expectOk(await org.clients.rest.post(dashboard(`/spend-alerts/${alert.id}/test`)));

    let notification = await db.organizationNotification.findFirstOrThrow({
      where: {
        organization: { id: org.ids.organizationId },
        kind: 'ai_gateway.spend_alert.test',
        payload: { path: ['spendAlertId'], equals: alert.id }
      }
    });
    expect(notification.title).toMatch(/^\[Test\] /);
    expect(notification.onlyForMemberIds).toHaveLength(1);
    expect(notification.onlyForMemberIds).not.toContain(member.member.id);
  });

  it('stores consumer limits that alerts can watch', async () => {
    let consumer = expectOk(
      await api().post('/consumers', {
        name: uniqueId('Consumer'),
        email: uniqueEmail('consumer')
      })
    );

    let empty = expectOk(await api().get(`/ai-gateway/consumers/${consumer.id}/limits`));
    expectPresented(empty, 'ai_gateway.consumer_limits');
    expect(empty).toMatchObject({
      consumer: { id: consumer.id },
      limits: [],
      updated_at: null
    });

    let set = expectOk(
      await api().put(`/ai-gateway/consumers/${consumer.id}/limits`, {
        limits: [spendLimit(25)]
      })
    );
    expect(set.limits).toMatchObject([{ id: 'budget', amount: 25, mode: 'monitor', used: 0 }]);

    let alert = await createAlert({
      scope: 'consumer',
      consumer_id: consumer.id,
      limit_id: 'budget',
      thresholds: [50]
    });
    expect(alert).toMatchObject({ consumer: { id: consumer.id }, limit: { amount: 25 } });

    expectOk(await api().put(`/ai-gateway/consumers/${consumer.id}/limits`, { limits: [] }));
    expectError(await api().get(`/ai-gateway/spend-alerts/${alert.id}`), 404);

    expectError(await api().get('/ai-gateway/consumers/con_missing/limits'), 404);
  });

  it('records spend alert changes in the audit log', async () => {
    let token = await createToken([spendLimit(10)]);
    await createAlert({
      scope: 'token',
      token_id: token.id,
      limit_id: 'budget',
      thresholds: [80]
    });

    await eventuallyAudited(async () => {
      let auditLogs = await listAll(org.clients.management, '/organization/audit-logs');
      expect(
        auditLogs.find(
          item => item.resource == 'ai_gateway_spend_alert' && item.action == 'create'
        )
      ).toBeDefined();
    });
  }, 180_000);

  it('drops a member from alerts when they leave the organization', async () => {
    let leaving = await bootstrapMember(org);
    let token = await createToken([spendLimit(10)]);
    let alert = await createAlert({
      scope: 'token',
      token_id: token.id,
      limit_id: 'budget',
      thresholds: [80],
      notify_admins: false,
      member_ids: [leaving.member.id]
    });

    expectOk(
      await org.clients.management.delete(`/organization/members/${leaving.member.id}`)
    );

    await eventually(
      async () => {
        let fetched = expectOk(await api().get(`/ai-gateway/spend-alerts/${alert.id}`));
        expect(fetched).toMatchObject({ notify_admins: true, members: [] });
      },
      { timeoutMs: 60_000, intervalMs: 1_000 }
    );
  }, 90_000);
});
