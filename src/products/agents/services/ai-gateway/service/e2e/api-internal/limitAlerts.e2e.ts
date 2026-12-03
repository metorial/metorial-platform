import { eventually, expectServiceError, uniqueId } from '@metorial/e2e';
import { db } from '@mtsrc/ai-gateway-db';
import { evaluateLimitAlerts } from '@mtsrc/ai-gateway-module-alerts';
import { catalogModels } from '@mtsrc/ai-gateway-testing';
import { describe, expect, it } from 'vitest';
import { gateway } from '../support/client';
import {
  chat,
  createLimit,
  createLimitAlert,
  createTenant,
  createToken,
  ensureConsumer,
  useCatalog,
  useUpstream,
  type Tenant
} from '../support/fixtures';

let tinySpendLimit = {
  metric: 'spend_usd' as const,
  amount: 0.0000001,
  mode: 'monitor' as const
};

let triggersOf = (limitAlertId: string) =>
  db.limitAlertTrigger.findMany({
    where: { alert: { id: limitAlertId } },
    orderBy: { threshold: 'asc' }
  });

let evaluate = async (limitAlertId: string) => {
  let alert = await db.limitAlert.findFirstOrThrow({ where: { id: limitAlertId } });

  return await evaluateLimitAlerts({ alertOids: [alert.oid] });
};

let spendSettled = (tenant: Tenant, limitId: string) =>
  eventually(async () => {
    let usage = await gateway.limits.usage({ ...tenant.scope, limitIds: [limitId] });
    expect(usage.limits[limitId]!.used).toBeGreaterThan(0);
  });

let pendingFor = async (tenant: Tenant) =>
  (await gateway.limitAlertTrigger.pending({ limit: 500 })).filter(
    trigger => trigger.instance.id == tenant.instance.id
  );

describe('ai-gateway limit alert api', () => {
  useCatalog();
  useUpstream();

  describe('records', () => {
    it('creates an alert for a limit and normalizes its thresholds', async () => {
      let tenant = await createTenant();
      let limit = await createLimit(tenant, { metric: 'spend_usd', amount: 50 });

      let alert = await createLimitAlert(tenant, {
        limitId: limit.id,
        name: 'Budget',
        thresholds: [100, 50, 50],
        memberRefs: ['om_1', 'om_1', 'om_2']
      });

      expect(alert).toMatchObject({
        object: 'ai_gateway#limit_alert',
        name: 'Budget',
        scope: 'instance',
        limitId: limit.id,
        thresholds: [50, 100],
        enabled: true,
        recipientCount: 2,
        lastTrigger: null,
        limit: { id: limit.id, amount: 50, usage: { used: 0 } }
      });
      expect([...alert.memberRefs].sort()).toEqual(['om_1', 'om_2']);
    });

    it('takes the scope of its limit', async () => {
      let tenant = await createTenant();
      let token = await createToken(tenant);
      await ensureConsumer(tenant, 'csm_1');

      let tokenLimit = await createLimit(tenant, {
        owner: { scope: 'token', tokenId: token.id }
      });
      let consumerLimit = await createLimit(tenant, {
        owner: { scope: 'consumer', consumerRef: 'csm_1' }
      });

      expect((await createLimitAlert(tenant, { limitId: tokenLimit.id })).scope).toBe('token');
      expect((await createLimitAlert(tenant, { limitId: consumerLimit.id })).scope).toBe(
        'consumer'
      );
    });

    it('refuses alerts for unknown limits and limits of other instances', async () => {
      let [a, b] = await Promise.all([createTenant(), createTenant()]);
      let limit = await createLimit(a);

      await expectServiceError(createLimitAlert(a, { limitId: 'aglm_unknown' }), 'not_found');
      await expectServiceError(createLimitAlert(b, { limitId: limit.id }), 'not_found');
    });

    it('validates thresholds', async () => {
      let tenant = await createTenant();
      let limit = await createLimit(tenant);

      await expect(
        createLimitAlert(tenant, { limitId: limit.id, thresholds: [] })
      ).rejects.toThrow();
      await expect(
        createLimitAlert(tenant, { limitId: limit.id, thresholds: [0] })
      ).rejects.toThrow();
      await expect(
        createLimitAlert(tenant, { limitId: limit.id, thresholds: [10, 20, 30, 40, 50, 60] })
      ).rejects.toThrow();
      await expect(
        createLimitAlert(tenant, { limitId: limit.id, thresholds: [50.5] })
      ).rejects.toThrow();
    });

    it('updates name, thresholds and enabled state', async () => {
      let tenant = await createTenant();
      let limit = await createLimit(tenant);
      let alert = await createLimitAlert(tenant, { limitId: limit.id, thresholds: [80] });

      let updated = await gateway.limitAlert.update({
        ...tenant.scope,
        limitAlertId: alert.id,
        name: 'Renamed',
        thresholds: [90, 60],
        enabled: false
      });

      expect(updated).toMatchObject({ name: 'Renamed', thresholds: [60, 90], enabled: false });
    });

    it('lists and filters alerts', async () => {
      let tenant = await createTenant();
      let token = await createToken(tenant);
      let instanceLimit = await createLimit(tenant);
      let tokenLimit = await createLimit(tenant, {
        owner: { scope: 'token', tokenId: token.id }
      });

      let instanceAlert = await createLimitAlert(tenant, {
        limitId: instanceLimit.id,
        memberRefs: ['om_1']
      });
      let tokenAlert = await createLimitAlert(tenant, { limitId: tokenLimit.id });
      let disabled = await createLimitAlert(tenant, {
        limitId: instanceLimit.id,
        enabled: false
      });

      let idsOf = async (input: Partial<Parameters<typeof gateway.limitAlert.list>[0]> = {}) =>
        (await gateway.limitAlert.list({ ...tenant.scope, ...input })).items
          .map(alert => alert.id)
          .sort();

      expect(await idsOf()).toEqual([instanceAlert.id, tokenAlert.id, disabled.id].sort());
      expect(await idsOf({ tokenIds: [token.id] })).toEqual([tokenAlert.id]);
      expect(await idsOf({ limitIds: [tokenLimit.id] })).toEqual([tokenAlert.id]);
      expect(await idsOf({ enabled: false })).toEqual([disabled.id]);
      expect(await idsOf({ memberRefs: ['om_1'] })).toEqual([instanceAlert.id]);
    });

    it('deletes alerts together with their limit', async () => {
      let tenant = await createTenant();
      let limit = await createLimit(tenant);
      let alert = await createLimitAlert(tenant, { limitId: limit.id });

      await gateway.limit.delete({ ...tenant.scope, limitId: limit.id });

      await expectServiceError(
        gateway.limitAlert.get({ ...tenant.scope, limitAlertId: alert.id }),
        'not_found'
      );
    });

    it('counts alerts on a limit', async () => {
      let tenant = await createTenant();
      let limit = await createLimit(tenant);
      await createLimitAlert(tenant, { limitId: limit.id });
      await createLimitAlert(tenant, { limitId: limit.id });

      expect(await gateway.limit.get({ ...tenant.scope, limitId: limit.id })).toMatchObject({
        alertCount: 2
      });
    });
  });

  describe('recipients', () => {
    it('adds and removes members of one alert', async () => {
      let tenant = await createTenant();
      let limit = await createLimit(tenant);
      let alert = await createLimitAlert(tenant, { limitId: limit.id });

      let recipient = await gateway.limitAlertRecipient.create({
        ...tenant.scope,
        limitAlertId: alert.id,
        memberRef: 'om_1',
        createdByRef: 'om_admin'
      });
      expect(recipient).toMatchObject({
        object: 'ai_gateway#limit_alert_recipient',
        alertId: alert.id,
        memberRef: 'om_1',
        createdByRef: 'om_admin'
      });

      await expectServiceError(
        gateway.limitAlertRecipient.create({
          ...tenant.scope,
          limitAlertId: alert.id,
          memberRef: 'om_1'
        }),
        'conflict'
      );

      expect(
        (
          await gateway.limitAlertRecipient.list({
            ...tenant.scope,
            limitAlertIds: [alert.id]
          })
        ).items
      ).toMatchObject([{ id: recipient.id }]);

      await gateway.limitAlertRecipient.delete({
        ...tenant.scope,
        recipientId: recipient.id
      });
      expect(
        (
          await gateway.limitAlertRecipient.list({
            ...tenant.scope,
            limitAlertIds: [alert.id]
          })
        ).items
      ).toEqual([]);
      expect(
        (await gateway.limitAlert.get({ ...tenant.scope, limitAlertId: alert.id }))
          .recipientCount
      ).toBe(0);
    });

    it('adds members for every alert of the instance', async () => {
      let tenant = await createTenant();

      let recipient = await gateway.instanceAlertRecipient.create({
        ...tenant.scope,
        memberRef: 'om_1'
      });
      expect(recipient).toMatchObject({
        object: 'ai_gateway#instance_alert_recipient',
        memberRef: 'om_1'
      });

      await expectServiceError(
        gateway.instanceAlertRecipient.create({ ...tenant.scope, memberRef: 'om_1' }),
        'conflict'
      );
      expect(
        (await gateway.instanceAlertRecipient.list({ ...tenant.scope })).items
      ).toMatchObject([{ id: recipient.id }]);

      await gateway.instanceAlertRecipient.delete({
        ...tenant.scope,
        recipientId: recipient.id
      });
      expect((await gateway.instanceAlertRecipient.list({ ...tenant.scope })).items).toEqual(
        []
      );
    });

    it('keeps recipients apart per instance', async () => {
      let [a, b] = await Promise.all([createTenant(), createTenant()]);
      let recipient = await gateway.instanceAlertRecipient.create({
        ...a.scope,
        memberRef: 'om_1'
      });

      expect((await gateway.instanceAlertRecipient.list({ ...b.scope })).items).toEqual([]);
      await expectServiceError(
        gateway.instanceAlertRecipient.delete({ ...b.scope, recipientId: recipient.id }),
        'not_found'
      );
    });

    it('removes a departed member everywhere in the organization', async () => {
      let tenant = await createTenant();
      let limit = await createLimit(tenant);
      let alert = await createLimitAlert(tenant, {
        limitId: limit.id,
        memberRefs: ['om_leaving', 'om_staying']
      });
      await gateway.instanceAlertRecipient.create({
        ...tenant.scope,
        memberRef: 'om_leaving'
      });

      let result = await gateway.limitAlertRecipient.removeMember({
        organizationId: tenant.organization.id,
        memberRef: 'om_leaving'
      });
      expect(result).toMatchObject({ alertRecipients: 1, instanceRecipients: 1 });

      expect(
        (await gateway.limitAlert.get({ ...tenant.scope, limitAlertId: alert.id })).memberRefs
      ).toEqual(['om_staying']);
      expect((await gateway.instanceAlertRecipient.list({ ...tenant.scope })).items).toEqual(
        []
      );
    });

    it('leaves other organizations alone when a member is removed', async () => {
      let [a, b] = await Promise.all([createTenant(), createTenant()]);
      let member = uniqueId('om');
      await gateway.instanceAlertRecipient.create({ ...a.scope, memberRef: member });
      await gateway.instanceAlertRecipient.create({ ...b.scope, memberRef: member });

      await gateway.limitAlertRecipient.removeMember({
        organizationId: a.organization.id,
        memberRef: member
      });

      expect((await gateway.instanceAlertRecipient.list({ ...a.scope })).items).toEqual([]);
      expect((await gateway.instanceAlertRecipient.list({ ...b.scope })).items).toHaveLength(
        1
      );
    });
  });

  describe('evaluation', () => {
    it('fires the highest crossed threshold once per window and queues it for delivery', async () => {
      let tenant = await createTenant();
      let token = await createToken(tenant);
      let limit = await createLimit(tenant, tinySpendLimit);
      let alert = await createLimitAlert(tenant, {
        limitId: limit.id,
        thresholds: [50, 80, 100],
        memberRefs: ['om_1']
      });

      expect((await chat(token.secret, catalogModels.haiku)).status).toBe(200);
      await spendSettled(tenant, limit.id);

      expect(await evaluate(alert.id)).toMatchObject({ created: 3 });
      expect(
        (await triggersOf(alert.id)).map(trigger => [trigger.threshold, trigger.notified])
      ).toEqual([
        [50, false],
        [80, false],
        [100, true]
      ]);

      expect(await evaluate(alert.id)).toMatchObject({ created: 0 });

      let pending = await pendingFor(tenant);
      expect(pending).toMatchObject([
        {
          threshold: 100,
          enforced: false,
          alert: { id: alert.id, scope: 'instance', memberRefs: ['om_1'] },
          limit: { id: limit.id, metric: 'spend_usd', token: null },
          organization: { ref: tenant.organization.ref },
          instance: { ref: tenant.instance.ref }
        }
      ]);

      await gateway.limitAlertTrigger.markDelivered({
        triggerIds: [pending[0]!.id],
        recipientCount: 1
      });
      expect(await pendingFor(tenant)).toEqual([]);

      let fetched = await gateway.limitAlert.get({
        ...tenant.scope,
        limitAlertId: alert.id
      });
      expect(fetched.lastTrigger).toMatchObject({ threshold: 100, recipientCount: 1 });
      expect(fetched.lastTrigger!.deliveredAt).toBeTruthy();
    });

    it('reports the token of a token limit in the pending trigger', async () => {
      let tenant = await createTenant();
      let token = await createToken(tenant);
      let limit = await createLimit(tenant, {
        ...tinySpendLimit,
        owner: { scope: 'token', tokenId: token.id }
      });
      let alert = await createLimitAlert(tenant, { limitId: limit.id, thresholds: [100] });

      await chat(token.secret, catalogModels.haiku);
      await spendSettled(tenant, limit.id);
      await evaluate(alert.id);

      expect(await pendingFor(tenant)).toMatchObject([
        {
          alert: { id: alert.id, scope: 'token' },
          limit: { id: limit.id, token: { id: token.id } }
        }
      ]);
    });

    it('does not evaluate disabled alerts', async () => {
      let tenant = await createTenant();
      let token = await createToken(tenant);
      let limit = await createLimit(tenant, tinySpendLimit);
      let alert = await createLimitAlert(tenant, {
        limitId: limit.id,
        thresholds: [100],
        enabled: false
      });

      await chat(token.secret, catalogModels.haiku);
      await spendSettled(tenant, limit.id);

      expect(await evaluate(alert.id)).toMatchObject({ created: 0 });
      expect(await triggersOf(alert.id)).toEqual([]);
    });

    it('fires again in a new window', async () => {
      let tenant = await createTenant();
      let token = await createToken(tenant);
      let limit = await createLimit(tenant, tinySpendLimit);
      let alert = await createLimitAlert(tenant, { limitId: limit.id, thresholds: [100] });
      await chat(token.secret, catalogModels.haiku);
      await spendSettled(tenant, limit.id);

      await evaluate(alert.id);
      await db.limitAlertTrigger.updateMany({
        where: { alert: { id: alert.id } },
        data: { windowStart: new Date(Date.UTC(2020, 0, 1)) }
      });

      expect(await evaluate(alert.id)).toMatchObject({ created: 1 });
    });

    it('lists the triggers of an alert', async () => {
      let tenant = await createTenant();
      let token = await createToken(tenant);
      let limit = await createLimit(tenant, tinySpendLimit);
      let alert = await createLimitAlert(tenant, {
        limitId: limit.id,
        thresholds: [50, 100]
      });
      let other = await createLimitAlert(tenant, { limitId: limit.id, thresholds: [100] });
      await chat(token.secret, catalogModels.haiku);
      await spendSettled(tenant, limit.id);
      await evaluate(alert.id);

      let triggers = await gateway.limitAlertTrigger.list({
        ...tenant.scope,
        limitAlertIds: [alert.id]
      });
      expect(triggers.items.map(trigger => [trigger.threshold, trigger.notified])).toEqual(
        expect.arrayContaining([
          [50, false],
          [100, true]
        ])
      );

      expect(
        (await gateway.limitAlertTrigger.list({ ...tenant.scope, limitAlertIds: [other.id] }))
          .items
      ).toEqual([]);
      expect(
        (
          await gateway.limitAlertTrigger.list({
            ...tenant.scope,
            limitAlertIds: [alert.id],
            delivered: false
          })
        ).items
      ).toHaveLength(1);
    });

    it('disables the alerts of a deleted consumer limit owner', async () => {
      let tenant = await createTenant();
      let ref = uniqueId('csm');
      await ensureConsumer(tenant, ref);
      let limit = await createLimit(tenant, {
        owner: { scope: 'consumer', consumerRef: ref }
      });
      let alert = await createLimitAlert(tenant, { limitId: limit.id });

      await gateway.consumer.delete({ ...tenant.scope, ref });

      expect(
        (await gateway.limitAlert.get({ ...tenant.scope, limitAlertId: alert.id })).enabled
      ).toBe(false);
    });
  });
});
