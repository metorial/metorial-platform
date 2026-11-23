import { eventually, expectServiceError } from '@metorial/e2e';
import { db } from '@mtsrc/ai-gateway-db';
import { evaluateInstanceAlerts } from '@mtsrc/ai-gateway-module-alerts';
import { catalogModels } from '@mtsrc/ai-gateway-testing';
import { describe, expect, it } from 'vitest';
import { gateway } from '../support/client';
import {
  chat,
  createTenant,
  createToken,
  ensureConsumer,
  useCatalog,
  useUpstream,
  type Tenant
} from '../support/fixtures';

let spendLimit = (amount: number, mode: 'enforce' | 'monitor' = 'monitor') => ({
  id: 'budget',
  metric: 'spend_usd' as const,
  amount,
  interval: '1d' as const,
  mode
});

let triggersOf = (spendAlertId: string) =>
  db.spendAlertTrigger.findMany({
    where: { alert: { id: spendAlertId } },
    orderBy: { threshold: 'asc' }
  });

let spendSettled = (tenant: Tenant, tokenId: string) =>
  eventually(async () => {
    let usage = await gateway.limits.usage({ ...tenant.scope, tokenIds: [tokenId] });
    expect(usage.tokens[tokenId]![0]!.used).toBeGreaterThan(0);
  });

let pendingFor = async (tenant: Tenant) =>
  (await gateway.spendAlert.pendingTriggers({ limit: 500 })).filter(
    trigger => trigger.instance.id == tenant.instance.id
  );

describe('ai-gateway spend alert api', () => {
  useCatalog();
  useUpstream();

  it('creates a default alert for the first instance spend limit', async () => {
    let tenant = await createTenant({ limits: [spendLimit(50)] });

    let alerts = await gateway.spendAlert.list({ ...tenant.scope });
    expect(alerts.items).toMatchObject([
      {
        object: 'ai_gateway#spend_alert',
        scope: 'instance',
        limitId: 'budget',
        thresholds: [80, 100],
        notifyAdmins: true,
        memberRefs: [],
        enabled: true,
        limit: { limitId: 'budget', amount: 50, mode: 'monitor', used: 0 }
      }
    ]);

    await gateway.instance.upsert({
      organizationId: tenant.organization.id,
      projectId: tenant.project.id,
      ref: tenant.instance.ref,
      limits: [spendLimit(60), { ...spendLimit(10), id: 'second' }]
    });
    expect((await gateway.spendAlert.list({ ...tenant.scope })).items).toHaveLength(1);
  });

  it('validates the scope, limit and recipients', async () => {
    let tenant = await createTenant({
      limits: [{ id: 'req', metric: 'requests', amount: 10, interval: '1d', mode: 'enforce' }]
    });
    let token = await createToken(tenant, { limits: [spendLimit(1)] });

    await expectServiceError(
      gateway.spendAlert.create({
        ...tenant.scope,
        scope: 'instance',
        limitId: 'req',
        thresholds: [80]
      }),
      'bad_request'
    );
    await expectServiceError(
      gateway.spendAlert.create({
        ...tenant.scope,
        scope: 'token',
        tokenId: token.id,
        limitId: 'missing',
        thresholds: [80]
      }),
      'bad_request'
    );
    await expectServiceError(
      gateway.spendAlert.create({
        ...tenant.scope,
        scope: 'token',
        tokenId: token.id,
        limitId: 'budget',
        thresholds: [80],
        notifyAdmins: false,
        memberRefs: []
      }),
      'bad_request'
    );
    await expectServiceError(
      gateway.spendAlert.create({
        ...tenant.scope,
        scope: 'consumer',
        consumerRef: 'csm_unknown',
        limitId: 'budget',
        thresholds: [80]
      }),
      'not_found'
    );
    await ensureConsumer(tenant, 'csm_without_limits');
    await expectServiceError(
      gateway.spendAlert.create({
        ...tenant.scope,
        scope: 'consumer',
        consumerRef: 'csm_without_limits',
        limitId: 'budget',
        thresholds: [80]
      }),
      'bad_request'
    );

    let created = await gateway.spendAlert.create({
      ...tenant.scope,
      scope: 'token',
      tokenId: token.id,
      limitId: 'budget',
      thresholds: [100, 50, 50],
      notifyAdmins: false,
      memberRefs: ['om_1', ' om_1 ']
    });
    expect(created).toMatchObject({
      scope: 'token',
      token: { id: token.id },
      thresholds: [50, 100],
      memberRefs: ['om_1']
    });
  });

  it('fires the highest crossed threshold once per window and queues it for delivery', async () => {
    let tenant = await createTenant();
    let token = await createToken(tenant, { limits: [spendLimit(0.0000001)] });
    let alert = await gateway.spendAlert.create({
      ...tenant.scope,
      scope: 'token',
      tokenId: token.id,
      limitId: 'budget',
      thresholds: [50, 80, 100],
      memberRefs: ['om_1']
    });

    expect((await chat(token.secret, catalogModels.haiku)).status).toBe(200);
    await spendSettled(tenant, token.id);

    expect(await evaluateInstanceAlerts({ instanceId: tenant.instance.id })).toEqual({
      created: 3
    });
    expect(
      (await triggersOf(alert.id)).map(trigger => [trigger.threshold, trigger.notified])
    ).toEqual([
      [50, false],
      [80, false],
      [100, true]
    ]);

    expect(await evaluateInstanceAlerts({ instanceId: tenant.instance.id })).toEqual({
      created: 0
    });

    let pending = await pendingFor(tenant);
    expect(pending).toMatchObject([
      {
        threshold: 100,
        enforced: false,
        alert: { id: alert.id, scope: 'token', token: { id: token.id }, memberRefs: ['om_1'] },
        organization: { ref: tenant.organization.ref },
        instance: { ref: tenant.instance.ref }
      }
    ]);

    await gateway.spendAlert.markDelivered({ triggerIds: [pending[0]!.id] });
    expect(await pendingFor(tenant)).toEqual([]);

    let fetched = await gateway.spendAlert.get({ ...tenant.scope, spendAlertId: alert.id });
    expect(fetched.lastTrigger).toMatchObject({ threshold: 100 });
    expect(fetched.lastTrigger!.deliveredAt).toBeTruthy();
  });

  it('fires again in a new window', async () => {
    let tenant = await createTenant();
    let token = await createToken(tenant, { limits: [spendLimit(0.0000001)] });
    let alert = await gateway.spendAlert.create({
      ...tenant.scope,
      scope: 'token',
      tokenId: token.id,
      limitId: 'budget',
      thresholds: [100]
    });
    await chat(token.secret, catalogModels.haiku);
    await spendSettled(tenant, token.id);

    await evaluateInstanceAlerts({ instanceId: tenant.instance.id });
    await db.spendAlertTrigger.updateMany({
      where: { alert: { id: alert.id } },
      data: { windowStart: new Date(Date.UTC(2020, 0, 1)) }
    });

    expect(await evaluateInstanceAlerts({ instanceId: tenant.instance.id })).toEqual({
      created: 1
    });
  });

  it('deletes alerts with their limit and refuses to retype an alerted limit', async () => {
    let tenant = await createTenant();
    let token = await createToken(tenant, { limits: [spendLimit(5)] });
    await gateway.spendAlert.create({
      ...tenant.scope,
      scope: 'token',
      tokenId: token.id,
      limitId: 'budget',
      thresholds: [80]
    });

    await expectServiceError(
      gateway.gatewayToken.update({
        organizationId: tenant.organization.id,
        gatewayTokenId: token.id,
        limits: [
          { id: 'budget', metric: 'requests', amount: 5, interval: '1d', mode: 'enforce' }
        ]
      }),
      'bad_request'
    );
    expect(
      (
        await gateway.gatewayToken.get({
          organizationId: tenant.organization.id,
          gatewayTokenId: token.id
        })
      ).limits
    ).toEqual([spendLimit(5)]);

    await gateway.gatewayToken.update({
      organizationId: tenant.organization.id,
      gatewayTokenId: token.id,
      limits: []
    });
    expect(
      (await gateway.spendAlert.list({ ...tenant.scope, tokenId: token.id })).items
    ).toEqual([]);
  });

  it('removes a departed member and falls back to admins', async () => {
    let tenant = await createTenant({ limits: [spendLimit(5)] });
    let [defaultAlert] = (await gateway.spendAlert.list({ ...tenant.scope })).items;
    let alert = await gateway.spendAlert.update({
      ...tenant.scope,
      spendAlertId: defaultAlert!.id,
      notifyAdmins: false,
      memberRefs: ['om_leaving']
    });
    expect(alert).toMatchObject({ notifyAdmins: false, memberRefs: ['om_leaving'] });

    let result = await gateway.spendAlert.removeMember({
      organizationId: tenant.organization.id,
      memberRef: 'om_leaving'
    });
    expect(result.updated).toBe(1);

    expect(
      await gateway.spendAlert.get({ ...tenant.scope, spendAlertId: alert.id })
    ).toMatchObject({ notifyAdmins: true, memberRefs: [] });
  });
});
