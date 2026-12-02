import { describe, expect, it, vi } from 'vitest';

vi.mock('@mtsrc/ai-gateway-db', () => ({ db: {} }));
vi.mock('@mtsrc/ai-gateway-module-access', () => ({ gatewayCredentialService: {} }));
vi.mock('@mtsrc/ai-gateway-module-credentials', () => ({}));
vi.mock('@mtsrc/ai-gateway-store', () => ({ isStoreConfigured: () => false }));
vi.mock('@lowerdeck/retention-runner', async importOriginal => ({
  ...(await importOriginal<object>()),
  createPhasedJob: () => ({ processor: {}, start: vi.fn() })
}));
vi.mock('../src/env', () => ({ env: { service: { REDIS_URL: 'redis://localhost' } } }));

let { eraseScopePhases, erasureSubjectId } = await import('../src/queues/eraseScope');

describe('eraseScopePhases', () => {
  it('drops dependants before secrets, and scope rows last', () => {
    expect(eraseScopePhases.map(phase => phase.name)).toEqual([
      'tokenCache',
      'inferenceLogs',
      'inferenceContents',
      'connectionChecks',
      'connectionSecrets',
      'providerConnections',
      'gatewayTokens',
      'virtualModels',
      'billingWindows',
      'nebulaTenant',
      'scopeRows'
    ]);
  });

  it('skips Mongo phases when no store is configured', async () => {
    let subject = { kind: 'organization', organization: { id: 'agor_1' } } as any;
    let phase = eraseScopePhases.find(phase => phase.name == 'inferenceLogs')!;

    expect(await phase.run(subject)).toEqual({ hasMore: false });
  });

  it('keys subjects by scope kind and id', () => {
    expect(erasureSubjectId('project', 'agpr_1')).toBe('project:agpr_1');
  });
});
