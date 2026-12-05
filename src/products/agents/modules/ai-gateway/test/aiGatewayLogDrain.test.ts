import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  gateway: {
    logDrain: {
      create: vi.fn(),
      update: vi.fn(),
      rotateSecret: vi.fn(),
      delete: vi.fn()
    }
  },
  fire: vi.fn(),
  resolveRef: vi.fn()
}));

vi.mock('@metorial/fabric', () => ({ Fabric: { fire: mocks.fire } }));

vi.mock(
  '@metorial/module-event-delivery',
  async () => await import('../../../../auditing/modules/event-delivery/src/lib/url')
);

vi.mock('../src/services/aiGatewayTenant', () => ({
  aiGatewayTenantService: {
    ensure: async () => ({
      gateway: mocks.gateway,
      scope: { organizationId: 'org_1', instanceId: 'inst_1' }
    })
  }
}));

vi.mock('../src/services/aiGatewayConsumer', () => ({
  aiGatewayConsumerService: { resolveRef: mocks.resolveRef }
}));

import { aiGatewayLogDrainService } from '../src/services/aiGatewayLogDrain';

let auditScope = { type: 'test' } as any;
let instance = { oid: 3n, id: 'inst_1' } as any;

let logDrain = (overrides: Record<string, unknown> = {}) =>
  ({
    object: 'ai_gateway#log_drain',
    id: 'agld_1',
    name: 'Datadog',
    provider: 'datadog',
    config: { site: 'datadoghq.com' },
    secretHint: '…1234',
    filter: {},
    includeContent: false,
    status: 'active',
    statusMessage: null,
    ...overrides
  }) as any;

let create = (input: Record<string, unknown>, canReadInferenceLogs = true) =>
  aiGatewayLogDrainService.create({
    instance,
    auditScope,
    canReadInferenceLogs,
    input: { name: 'Drain', includeContent: false, ...input } as any
  });

describe('aiGatewayLogDrainService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.gateway.logDrain.create.mockImplementation(async input => logDrain(input));
    mocks.gateway.logDrain.update.mockImplementation(async input => logDrain(input));
  });

  describe('destination URLs', () => {
    it.each([
      ['webhook', 'url', { url: 'http://127.0.0.1/hook' }],
      ['webhook', 'url', { url: 'https://localhost/hook' }],
      ['otlp', 'endpoint', { endpoint: 'http://10.0.0.5:4318', protocol: 'http/json' }],
      ['splunk', 'url', { url: 'https://169.254.169.254/services/collector' }],
      [
        's3',
        'endpoint',
        { bucket: 'logs', region: 'us-east-1', endpoint: 'ftp://minio.example.com' }
      ]
    ])('rejects a private or unsupported %s %s', async (provider, field, config) => {
      await expect(create({ provider, config })).rejects.toThrow(
        new RegExp(`config\\.${field} is not allowed`)
      );
      expect(mocks.gateway.logDrain.create).not.toHaveBeenCalled();
    });

    it('accepts public destinations', async () => {
      await create({ provider: 'webhook', config: { url: 'https://hooks.example.com/aigw' } });

      expect(mocks.gateway.logDrain.create).toHaveBeenCalledWith(
        expect.objectContaining({ provider: 'webhook', organizationId: 'org_1' })
      );
    });

    it('checks changed URLs on update', async () => {
      await expect(
        aiGatewayLogDrainService.update({
          instance,
          auditScope,
          canReadInferenceLogs: true,
          logDrain: logDrain({
            provider: 'webhook',
            config: { url: 'https://a.example.com' }
          }),
          input: { config: { url: 'http://192.168.1.1' } }
        })
      ).rejects.toThrow(/config\.url is not allowed/);
    });
  });

  describe('prompt and completion content', () => {
    it('requires inference log access to send content', async () => {
      await expect(
        create(
          { provider: 'datadog', config: { site: 'datadoghq.com' }, includeContent: true },
          false
        )
      ).rejects.toThrow(/requires access to inference logs/);

      await create({
        provider: 'datadog',
        config: { site: 'datadoghq.com' },
        includeContent: true
      });
      expect(mocks.gateway.logDrain.create).toHaveBeenCalledTimes(1);
    });

    it('only checks access when an update turns content on', async () => {
      let update = (current: boolean, next: boolean) =>
        aiGatewayLogDrainService.update({
          instance,
          auditScope,
          canReadInferenceLogs: false,
          logDrain: logDrain({ includeContent: current }),
          input: { includeContent: next }
        });

      await expect(update(false, true)).rejects.toThrow(/requires access to inference logs/);
      await expect(update(true, true)).resolves.toBeDefined();
      await expect(update(true, false)).resolves.toBeDefined();
    });
  });

  it('checks filter consumers against the instance', async () => {
    await create({
      provider: 'datadog',
      config: { site: 'datadoghq.com' },
      filter: { consumerRefs: ['csm_1', 'csm_2'] }
    });

    expect(mocks.resolveRef).toHaveBeenCalledWith({ instance, consumerId: 'csm_1' });
    expect(mocks.resolveRef).toHaveBeenCalledWith({ instance, consumerId: 'csm_2' });
  });

  it('never puts secrets into audit events', async () => {
    mocks.gateway.logDrain.rotateSecret.mockResolvedValue({
      ...logDrain({ provider: 'webhook', config: { url: 'https://a.example.com' } }),
      signingSecret: 'metorial_aigw_whsec_supersecret'
    });

    await create({
      provider: 'datadog',
      config: { site: 'datadoghq.com' },
      secret: { apiKey: 'dd-api-key-secret' }
    });
    await aiGatewayLogDrainService.rotateSecret({
      instance,
      auditScope,
      logDrain: logDrain({ provider: 'webhook' })
    });

    expect(mocks.fire).toHaveBeenCalledWith(
      'ai_gateway.log_drain.created:after',
      expect.objectContaining({ logDrain: expect.objectContaining({ secretHint: '…1234' }) })
    );
    expect(mocks.fire).toHaveBeenCalledWith(
      'ai_gateway.log_drain.secret_rotated:after',
      expect.anything()
    );

    let audited = JSON.stringify(mocks.fire.mock.calls, (_, value) =>
      typeof value == 'bigint' ? value.toString() : value
    );
    expect(audited).not.toContain('dd-api-key-secret');
    expect(audited).not.toContain('supersecret');
  });
});
