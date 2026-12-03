import { describe, expect, it, vi } from 'vitest';

vi.mock('@mtsrc/ai-gateway-db', () => ({ db: {} }));
vi.mock('@mtsrc/ai-gateway-module-access', () => ({ gatewayCredentialService: {} }));
vi.mock('@mtsrc/ai-gateway-module-credentials', () => ({}));
let storeMock = vi.hoisted(() => ({
  configured: false,
  calls: [] as string[],
  contents: [] as { _id: string; objectKey?: string }[]
}));

vi.mock('@mtsrc/ai-gateway-store', () => ({
  isStoreConfigured: () => storeMock.configured,
  getStore: () => ({
    ready: async () => {},
    inferenceContents: {
      find: () => ({ limit: () => ({ lean: async () => storeMock.contents }) }),
      deleteMany: async (filter: { _id: { $in: string[] } }) => {
        storeMock.calls.push(`documents:${filter._id.$in.join(',')}`);
      }
    }
  }),
  deleteInferenceContentObjects: async (documents: { objectKey?: string }[]) => {
    storeMock.calls.push(
      `objects:${documents.flatMap(document => (document.objectKey ? [document.objectKey] : [])).join(',')}`
    );
  }
}));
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
      'modelAccessPolicies',
      'rulesets',
      'consumerGroups',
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

  it('deletes offloaded content objects before their documents', async () => {
    storeMock.configured = true;
    storeMock.contents = [{ _id: 'aglg_1', objectKey: 'k/1.json.gz' }, { _id: 'aglg_2' }];

    let subject = { kind: 'organization', organization: { id: 'agor_1' } } as any;
    let phase = eraseScopePhases.find(phase => phase.name == 'inferenceContents')!;

    expect(await phase.run(subject)).toEqual({ hasMore: false, deleted: 2 });
    expect(storeMock.calls).toEqual(['objects:k/1.json.gz', 'documents:aglg_1,aglg_2']);

    storeMock.configured = false;
  });

  it('keys subjects by scope kind and id', () => {
    expect(erasureSubjectId('project', 'agpr_1')).toBe('project:agpr_1');
  });
});
