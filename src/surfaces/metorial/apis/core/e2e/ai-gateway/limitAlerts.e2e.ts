import { db } from '@metorial/db';
import {
  bootstrapMember,
  bootstrapOrganization,
  eventually,
  eventuallyAudited,
  expectAuthMatrix,
  expectError,
  expectOk,
  expectPresented,
  listAll,
  uniqueId,
  useMember,
  useOrganization
} from '@metorial/e2e';
import { beforeEach, describe, expect, it } from 'vitest';
import { crossTenantClients, gatewayPath } from './_shared';

describe('api-core ai-gateway: limit alerts', () => {
  let org: Awaited<ReturnType<typeof bootstrapOrganization>>;
  let member: Awaited<ReturnType<typeof bootstrapMember>>;
  let otherOrg = useOrganization();
  let otherMember = useMember(otherOrg);

  beforeEach(async () => {
    org = await bootstrapOrganization();
    member = await bootstrapMember(org);
  });

  let api = () => org.clients.instance;
  let dashboard = (path: string) => gatewayPath(org, 'session', path);

  let createLimit = async (body: Record<string, unknown> = {}) =>
    expectOk(
      await api().post('/ai-gateway/limits', {
        scope: 'instance',
        metric: 'spend_usd',
        amount: 100,
        interval: '1mo',
        mode: 'monitor',
        pool: 'shared',
        ...body
      })
    );

  let createAlert = async (body: Record<string, unknown>) =>
    expectOk(await api().post('/ai-gateway/limit-alerts', body));

  let createToken = async () =>
    expectOk(await api().post('/ai-gateway/tokens', { name: uniqueId('token') }));

  let alertIds = async (
    query: Record<string, string | number | boolean | string[] | undefined>
  ) => (await listAll(api(), '/ai-gateway/limit-alerts', { query })).map(item => item.id);

  it('authenticates the limit alert routes for every credential', async () => {
    let limit = await createLimit();
    let alert = await createAlert({ limit_id: limit.id, thresholds: [80] });

    await expectAuthMatrix(
      crossTenantClients(org, otherOrg),
      (client, name) => client.get(gatewayPath(org, name, `/limit-alerts/${alert.id}`)),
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

  it('creates, reads, updates and deletes an alert', async () => {
    let limit = await createLimit({ name: 'Budget' });

    let created = await createAlert({
      limit_id: limit.id,
      name: 'Budget watch',
      thresholds: [100, 50],
      member_ids: [member.member.id]
    });
    expectPresented(created, 'ai_gateway.limit_alert');
    expect(created).toMatchObject({
      name: 'Budget watch',
      scope: 'instance',
      token: null,
      consumer: null,
      limit: { id: limit.id, metric: 'spend_usd', amount: 100, interval: '1mo' },
      thresholds: [50, 100],
      enabled: true,
      status: 'active',
      recipient_count: 1,
      recipients: [{ id: member.member.id }],
      last_trigger: null
    });

    let listed = await alertIds({ limit_id: limit.id });
    expect(listed).toEqual([created.id]);

    let updated = expectOk(
      await api().patch(`/ai-gateway/limit-alerts/${created.id}`, {
        name: null,
        thresholds: [90],
        enabled: false
      })
    );
    expect(updated).toMatchObject({
      name: null,
      thresholds: [90],
      enabled: false,
      status: 'disabled',
      recipient_count: 1
    });

    expectOk(await api().delete(`/ai-gateway/limit-alerts/${created.id}`));
    expectError(await api().get(`/ai-gateway/limit-alerts/${created.id}`), 404);

    let limitAfter = expectOk(await api().get(`/ai-gateway/limits/${limit.id}`));
    expect(limitAfter.alert_count).toBe(0);
  });

  it('inherits the scope of the limit and filters by owner', async () => {
    let token = await createToken();
    let instanceLimit = await createLimit();
    let tokenLimit = await createLimit({
      scope: 'token',
      token_id: token.id,
      pool: 'member',
      metric: 'requests',
      amount: 10,
      interval: '1d'
    });

    let onInstance = await createAlert({ limit_id: instanceLimit.id, thresholds: [80] });
    let onToken = await createAlert({ limit_id: tokenLimit.id, thresholds: [80] });
    expect(onToken).toMatchObject({ scope: 'token', token: { id: token.id } });

    let byDefault = await alertIds({});
    expect(byDefault).toContain(onInstance.id);
    expect(byDefault).toContain(onToken.id);

    expect(await alertIds({ token_id: token.id })).toEqual([onToken.id]);
    expect(await alertIds({ limit_id: [instanceLimit.id, tokenLimit.id] })).toEqual(
      expect.arrayContaining([onInstance.id, onToken.id])
    );
    expect(await alertIds({ enabled: false })).toEqual([]);
  });

  it('reports no recipients until someone is subscribed', async () => {
    let limit = await createLimit();
    let alert = await createAlert({ limit_id: limit.id, thresholds: [80] });
    expect(alert).toMatchObject({ status: 'no_recipients', recipient_count: 0 });

    let subscription = expectOk(
      await api().post('/ai-gateway/alert-recipients', { member_id: member.member.id })
    );
    expect(subscription.limit_alert_id).toBeNull();

    let fetched = expectOk(await api().get(`/ai-gateway/limit-alerts/${alert.id}`));
    expect(fetched.status).toBe('active');

    expectOk(await api().delete(`/ai-gateway/alert-recipients/${subscription.id}`));

    let after = expectOk(await api().get(`/ai-gateway/limit-alerts/${alert.id}`));
    expect(after.status).toBe('no_recipients');
  });

  it('lets any member, whatever the role, receive alerts', async () => {
    let plain = await bootstrapMember(org);
    let limit = await createLimit();
    let alert = await createAlert({
      limit_id: limit.id,
      thresholds: [80],
      member_ids: [plain.member.id]
    });

    expect(alert.recipients).toMatchObject([{ id: plain.member.id }]);
    expect(await alertIds({ member_id: plain.member.id })).toContain(alert.id);
  });

  it('rejects members of another organization and invalid alerts', async () => {
    let limit = await createLimit();
    let base = { limit_id: limit.id, thresholds: [80] };

    let foreign = expectError(
      await api().post('/ai-gateway/limit-alerts', {
        ...base,
        member_ids: [otherMember.member.id]
      }),
      400
    );
    expect(foreign.message).toContain(otherMember.member.id);

    expectError(
      await api().post('/ai-gateway/limit-alerts', { ...base, limit_id: 'limit_missing' }),
      404
    );
    for (let thresholds of [[], [0], [101], [10, 20, 30, 40, 50, 60], [1.5]]) {
      expectError(
        await api().post('/ai-gateway/limit-alerts', { ...base, thresholds }),
        400,
        'invalid_data'
      );
    }
    expectError(
      await api().post('/ai-gateway/limit-alerts', {
        ...base,
        member_ids: Array.from({ length: 51 }, (_, index) => `mem_${index}`)
      }),
      400,
      'invalid_data'
    );
  });

  let createDashboardSpendLimit = async (options: {
    amount: number;
    pool?: 'shared' | 'member';
    interval?: '1d' | '1mo';
  }) =>
    expectOk(
      await org.clients.rest.post(dashboard('/limits'), {
        scope: 'instance',
        metric: 'spend_usd',
        interval: '1mo',
        mode: 'monitor',
        ...options
      })
    );

  it('sets up an alert for the first shared spend limit created in the dashboard', async () => {
    let alertsFor = (limitId: string) =>
      listAll(api(), '/ai-gateway/limit-alerts', { query: { limit_id: limitId } });

    let memberLimit = await createDashboardSpendLimit({ amount: 50 });
    expect(memberLimit.pool).toBe('member');
    expect(await alertsFor(memberLimit.id)).toEqual([]);

    let first = await createDashboardSpendLimit({ amount: 100, pool: 'shared' });
    expect(await alertsFor(first.id)).toMatchObject([{ thresholds: [80, 100] }]);

    let instanceWide = await listAll(api(), '/ai-gateway/alert-recipients', {
      query: { all_alerts: true }
    });
    expect(instanceWide).toHaveLength(1);

    let second = await createDashboardSpendLimit({
      amount: 200,
      pool: 'shared',
      interval: '1d'
    });
    expect(await alertsFor(second.id)).toEqual([]);
  });

  it('keeps existing instance-wide recipients when creating the default alert', async () => {
    let existing = expectOk(
      await api().post('/ai-gateway/alert-recipients', { member_id: member.member.id })
    );

    await createDashboardSpendLimit({ amount: 100, pool: 'shared' });

    let instanceWide = await listAll(api(), '/ai-gateway/alert-recipients', {
      query: { all_alerts: true }
    });
    expect(instanceWide.map(item => item.id)).toEqual([existing.id]);
  });

  it('sends a test notification to the caller only, once a minute', async () => {
    let limit = await createLimit();
    let alert = await createAlert({ limit_id: limit.id, thresholds: [80, 100] });

    expectError(await api().post(`/ai-gateway/limit-alerts/${alert.id}/test`), 400);

    expectOk(await org.clients.rest.post(dashboard(`/limit-alerts/${alert.id}/test`)));
    expectError(await org.clients.rest.post(dashboard(`/limit-alerts/${alert.id}/test`)), 429);

    let notification = await db.organizationNotification.findFirstOrThrow({
      where: {
        organization: { id: org.ids.organizationId },
        kind: 'ai_gateway.limit_alert.test',
        payload: { path: ['limitAlertId'], equals: alert.id }
      }
    });
    expect(notification.title).toMatch(/^\[Test\] /);
    expect(notification.onlyForMemberIds).toHaveLength(1);
  });

  it('lists the triggers of an alert', async () => {
    let limit = await createLimit();
    let alert = await createAlert({ limit_id: limit.id, thresholds: [80] });

    let triggers = await listAll(api(), '/ai-gateway/limit-alert-triggers', {
      query: { limit_alert_id: alert.id }
    });
    expect(triggers).toEqual([]);

    expectError(
      await api().get('/ai-gateway/limit-alert-triggers', {
        query: { delivered: 'maybe' }
      }),
      400,
      'invalid_data'
    );
  });

  it('cascades alerts when the limit is deleted', async () => {
    let limit = await createLimit();
    let alert = await createAlert({ limit_id: limit.id, thresholds: [80] });

    expect(expectOk(await api().get(`/ai-gateway/limits/${limit.id}`)).alert_count).toBe(1);

    expectOk(await api().delete(`/ai-gateway/limits/${limit.id}`));
    expectError(await api().get(`/ai-gateway/limit-alerts/${alert.id}`), 404);
  });

  it('records limit alert changes in the audit log', async () => {
    let limit = await createLimit();
    await createAlert({ limit_id: limit.id, thresholds: [80] });

    await eventuallyAudited(async () => {
      let auditLogs = await listAll(org.clients.management, '/organization/audit-logs');
      expect(
        auditLogs.find(
          item => item.resource == 'ai_gateway_limit_alert' && item.action == 'create'
        )
      ).toBeDefined();
    });
  }, 180_000);

  it('drops a member from alerts when they leave the organization', async () => {
    let leaving = await bootstrapMember(org);
    let limit = await createLimit();
    let alert = await createAlert({
      limit_id: limit.id,
      thresholds: [80],
      member_ids: [leaving.member.id]
    });
    let subscription = expectOk(
      await api().post('/ai-gateway/alert-recipients', { member_id: leaving.member.id })
    );

    expectOk(
      await org.clients.management.delete(`/organization/members/${leaving.member.id}`)
    );

    await eventually(
      async () => {
        let fetched = expectOk(await api().get(`/ai-gateway/limit-alerts/${alert.id}`));
        expect(fetched).toMatchObject({ recipient_count: 0, recipients: [] });

        let subscriptions = await listAll(api(), '/ai-gateway/alert-recipients', {
          query: { all_alerts: true }
        });
        expect(subscriptions.map(item => item.id)).not.toContain(subscription.id);
      },
      { timeoutMs: 60_000, intervalMs: 1_000 }
    );
  }, 90_000);
});
