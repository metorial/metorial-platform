import { beforeEach, describe, expect, it, vi } from 'vitest';

let { recordEvent, addAfterTransactionHook } = vi.hoisted(() => ({
  recordEvent: vi.fn(),
  addAfterTransactionHook: vi.fn(async (hook: () => Promise<void>) => await hook())
}));

vi.mock('@metorial/module-audit-tracker', () => ({
  auditTrackerService: { recordEvent }
}));

vi.mock('@metorial/db', () => ({ addAfterTransactionHook }));

vi.mock('@metorial/fabric', () => ({
  Fabric: { listen: vi.fn() }
}));

import {
  recordAiGatewayConfigUpdated,
  recordAiGatewayAlertRecipientCreated,
  recordAiGatewayAlertRecipientDeleted,
  recordAiGatewayExportCreated,
  recordAiGatewayLogDrainCreated,
  recordAiGatewayLogDrainDeleted,
  recordAiGatewayLogDrainSecretRotated,
  recordAiGatewayLogDrainUpdated,
  recordAiGatewayProviderConnectionArchived,
  recordAiGatewayLimitAlertCreated,
  recordAiGatewayLimitAlertDeleted,
  recordAiGatewayLimitAlertUpdated,
  recordAiGatewayLimitCreated,
  recordAiGatewayLimitDeleted,
  recordAiGatewayLimitUpdated,
  recordAiGatewayTokenCreated,
  recordAiGatewayTokenRevoked,
  recordAiGatewayVirtualModelUpdated
} from './aiGateway';

let auditScope = {
  organizationOid: 1n,
  instanceOid: 3n,
  organizationActorOid: 4n,
  actor: { type: 'org_actor' as const, id: 'oac_1' },
  context: { ip: '127.0.0.1' }
};

let token = {
  id: 'agtk_1',
  name: 'Production',
  consumerRef: 'user_7',
  allowedModels: ['anthropic/claude-sonnet-4'],
  expiresAt: null,
  revokedAt: null
};

let virtualModel = {
  id: 'agvm_1',
  slug: 'support',
  name: 'Support',
  versionId: 'agvv_2',
  versionNumber: 2
};

describe('ai gateway audit listeners', () => {
  beforeEach(() => {
    recordEvent.mockClear();
  });

  it('records config updates with the previous config', async () => {
    let config = {
      logRetentionDays: 30,
      settings: { fallbacks: { enabled: true } }
    };
    let previousConfig = { ...config, logRetentionDays: 7 };

    await recordAiGatewayConfigUpdated({ auditScope, config, previousConfig } as any);

    expect(recordEvent).toHaveBeenCalledWith(auditScope, 'ai_gateway_config', 'update', {
      payload: config,
      previousPayload: previousConfig,
      recordedAt: expect.any(Date)
    });
  });

  it('records token creation and revocation without the secret', async () => {
    await recordAiGatewayTokenCreated({ auditScope, token } as any);
    await recordAiGatewayTokenRevoked({
      auditScope,
      token: { ...token, revokedAt: new Date() }
    } as any);

    expect(recordEvent.mock.calls.map(call => call[2])).toEqual(['create', 'revoke']);
    expect(recordEvent.mock.calls[0]![3].payload).toEqual(token);
  });

  it('records archived provider connections as deletions', async () => {
    let connection = {
      id: 'agpc_1',
      name: 'OpenAI',
      providerSlug: 'openai',
      status: 'valid',
      priority: 0
    };

    await recordAiGatewayProviderConnectionArchived({ auditScope, connection } as any);

    expect(recordEvent).toHaveBeenCalledWith(
      auditScope,
      'ai_gateway_provider_connection',
      'delete',
      expect.objectContaining({ payload: connection })
    );
  });

  it('records virtual model updates with the previous version', async () => {
    await recordAiGatewayVirtualModelUpdated({
      auditScope,
      virtualModel,
      previousVirtualModel: { ...virtualModel, versionId: 'agvv_1', versionNumber: 1 }
    } as any);

    expect(recordEvent).toHaveBeenCalledWith(
      auditScope,
      'ai_gateway_virtual_model',
      'update',
      expect.objectContaining({
        payload: expect.objectContaining({ versionNumber: 2 }),
        previousPayload: expect.objectContaining({ versionNumber: 1 })
      })
    );
  });

  it('records export creation with its frozen query', async () => {
    let exportPayload = {
      id: 'fil_1',
      kind: 'logs' as const,
      format: 'jsonl' as const,
      from: new Date('2026-11-01T00:00:00Z'),
      to: new Date('2026-11-08T00:00:00Z'),
      query: { filter: { tokenIds: ['agtk_1'] } },
      includeContent: true,
      expiresAt: new Date('2026-11-15T00:00:00Z')
    };

    await recordAiGatewayExportCreated({ auditScope, export: exportPayload } as any);

    expect(recordEvent).toHaveBeenCalledWith(auditScope, 'ai_gateway_export', 'create', {
      payload: exportPayload,
      recordedAt: expect.any(Date)
    });
  });

  it('records the limit lifecycle', async () => {
    let limit = {
      id: 'aglm_1',
      name: 'Monthly budget',
      scope: 'token',
      tokenId: 'agtk_1',
      consumerId: null,
      metric: 'spend_usd',
      amount: 10,
      interval: '1mo',
      mode: 'enforce'
    };

    await recordAiGatewayLimitCreated({ auditScope, limit } as any);
    await recordAiGatewayLimitUpdated({
      auditScope,
      limit: { ...limit, amount: 20 },
      previousLimit: limit
    } as any);
    await recordAiGatewayLimitDeleted({ auditScope, limit } as any);

    expect(recordEvent.mock.calls.map(call => [call[1], call[2]])).toEqual([
      ['ai_gateway_limit', 'create'],
      ['ai_gateway_limit', 'update'],
      ['ai_gateway_limit', 'delete']
    ]);
    expect(recordEvent.mock.calls[1]![3]).toMatchObject({
      payload: { amount: 20 },
      previousPayload: { amount: 10 }
    });
  });

  it('records the limit alert lifecycle', async () => {
    let limitAlert = {
      id: 'agla_1',
      name: null,
      limitId: 'aglm_1',
      scope: 'instance',
      thresholds: [80, 100],
      enabled: true
    };

    await recordAiGatewayLimitAlertCreated({ auditScope, limitAlert } as any);
    await recordAiGatewayLimitAlertUpdated({
      auditScope,
      limitAlert: { ...limitAlert, thresholds: [50] },
      previousLimitAlert: limitAlert
    } as any);
    await recordAiGatewayLimitAlertDeleted({ auditScope, limitAlert } as any);

    expect(recordEvent.mock.calls.map(call => [call[1], call[2]])).toEqual([
      ['ai_gateway_limit_alert', 'create'],
      ['ai_gateway_limit_alert', 'update'],
      ['ai_gateway_limit_alert', 'delete']
    ]);
    expect(recordEvent.mock.calls[1]![3]).toMatchObject({
      payload: { thresholds: [50] },
      previousPayload: { thresholds: [80, 100] }
    });
  });

  it('records alert recipients by member id', async () => {
    let alertRecipient = { id: 'agar_1', limitAlertId: 'agla_1', memberId: 'ome_1' };

    await recordAiGatewayAlertRecipientCreated({ auditScope, alertRecipient } as any);
    await recordAiGatewayAlertRecipientDeleted({ auditScope, alertRecipient } as any);

    expect(recordEvent.mock.calls.map(call => [call[1], call[2]])).toEqual([
      ['ai_gateway_alert_recipient', 'create'],
      ['ai_gateway_alert_recipient', 'delete']
    ]);
    expect(recordEvent.mock.calls[0]![3]).toMatchObject({ payload: alertRecipient });
  });

  it('records the log drain lifecycle with secret hints only', async () => {
    let logDrain = {
      id: 'agld_1',
      name: 'Datadog',
      provider: 'datadog',
      config: { site: 'datadoghq.com' },
      secretHint: '…1234',
      filter: {},
      includeContent: false,
      status: 'active'
    };

    await recordAiGatewayLogDrainCreated({ auditScope, logDrain } as any);
    await recordAiGatewayLogDrainUpdated({
      auditScope,
      logDrain: { ...logDrain, status: 'paused_by_user' },
      previousLogDrain: logDrain
    } as any);
    await recordAiGatewayLogDrainSecretRotated({ auditScope, logDrain } as any);
    await recordAiGatewayLogDrainDeleted({ auditScope, logDrain } as any);

    expect(recordEvent.mock.calls.map(call => [call[1], call[2]])).toEqual([
      ['ai_gateway_log_drain', 'create'],
      ['ai_gateway_log_drain', 'update'],
      ['ai_gateway_log_drain', 'rotate_secret'],
      ['ai_gateway_log_drain', 'delete']
    ]);
    expect(recordEvent.mock.calls[1]![3]).toMatchObject({
      payload: { status: 'paused_by_user' },
      previousPayload: { status: 'active' }
    });
    expect(recordEvent.mock.calls[2]![3].payload).toEqual(logDrain);
  });
});
