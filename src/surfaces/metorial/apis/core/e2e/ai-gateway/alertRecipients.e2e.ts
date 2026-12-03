import {
  bootstrapMember,
  bootstrapOrganization,
  expectError,
  expectOk,
  expectPresented,
  listAll,
  useMember,
  useOrganization
} from '@metorial/e2e';
import { beforeEach, describe, expect, it } from 'vitest';

describe('api-core ai-gateway: alert recipients', () => {
  let org: Awaited<ReturnType<typeof bootstrapOrganization>>;
  let member: Awaited<ReturnType<typeof bootstrapMember>>;
  let otherOrg = useOrganization();
  let otherMember = useMember(otherOrg);

  beforeEach(async () => {
    org = await bootstrapOrganization();
    member = await bootstrapMember(org);
  });

  let api = () => org.clients.instance;

  let createAlert = async () => {
    let limit = expectOk(
      await api().post('/ai-gateway/limits', {
        scope: 'instance',
        metric: 'requests',
        amount: 10,
        interval: '1h',
        pool: 'shared'
      })
    );

    return expectOk(
      await api().post('/ai-gateway/limit-alerts', { limit_id: limit.id, thresholds: [80] })
    );
  };

  it('subscribes a member to one alert and lists them', async () => {
    let alert = await createAlert();

    let created = expectOk(
      await api().post('/ai-gateway/alert-recipients', {
        member_id: member.member.id,
        limit_alert_id: alert.id
      })
    );
    expectPresented(created, 'ai_gateway.alert_recipient');
    expect(created).toMatchObject({
      limit_alert_id: alert.id,
      member: { id: member.member.id }
    });

    let listed = await listAll(api(), '/ai-gateway/alert-recipients', {
      query: { limit_alert_id: alert.id }
    });
    expect(listed.map(item => item.id)).toContain(created.id);

    let byMember = await listAll(api(), '/ai-gateway/alert-recipients', {
      query: { limit_alert_id: alert.id, member_id: member.member.id }
    });
    expect(byMember).toHaveLength(1);
  });

  it('subscribes a member to every alert of the instance', async () => {
    let created = expectOk(
      await api().post('/ai-gateway/alert-recipients', { member_id: member.member.id })
    );
    expect(created.limit_alert_id).toBeNull();

    let instanceWide = await listAll(api(), '/ai-gateway/alert-recipients', {
      query: { all_alerts: true }
    });
    expect(instanceWide.map(item => item.id)).toContain(created.id);

    let alert = await createAlert();
    let forAlert = await listAll(api(), '/ai-gateway/alert-recipients', {
      query: { limit_alert_id: alert.id }
    });
    expect(forAlert.map(item => item.id)).not.toContain(created.id);
  });

  it('rejects duplicates, foreign members and unknown alerts', async () => {
    let alert = await createAlert();
    let body = { member_id: member.member.id, limit_alert_id: alert.id };

    expectOk(await api().post('/ai-gateway/alert-recipients', body));
    expectError(await api().post('/ai-gateway/alert-recipients', body), 409);

    expectError(
      await api().post('/ai-gateway/alert-recipients', {
        member_id: otherMember.member.id,
        limit_alert_id: alert.id
      }),
      400
    );
    expectError(
      await api().post('/ai-gateway/alert-recipients', {
        member_id: member.member.id,
        limit_alert_id: 'alert_missing'
      }),
      404
    );
    expectError(await api().post('/ai-gateway/alert-recipients', {}), 400, 'invalid_data');
  });

  it('removes a subscription', async () => {
    let other = await bootstrapMember(org);
    let alert = await createAlert();

    let theirs = expectOk(
      await api().post('/ai-gateway/alert-recipients', {
        member_id: other.member.id,
        limit_alert_id: alert.id
      })
    );
    expectOk(await api().delete(`/ai-gateway/alert-recipients/${theirs.id}`));

    let remaining = await listAll(api(), '/ai-gateway/alert-recipients', {
      query: { limit_alert_id: alert.id }
    });
    expect(remaining.map(item => item.id)).not.toContain(theirs.id);
    expectError(await api().delete(`/ai-gateway/alert-recipients/${theirs.id}`), 404);
  });

  it('keeps recipients separate per organization', async () => {
    let created = expectOk(
      await api().post('/ai-gateway/alert-recipients', { member_id: member.member.id })
    );

    expectError(
      await otherOrg.clients.instance.delete(`/ai-gateway/alert-recipients/${created.id}`),
      404
    );
  });
});
