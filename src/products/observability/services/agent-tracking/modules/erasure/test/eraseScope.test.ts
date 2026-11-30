import { describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  scan: vi.fn(),
  del: vi.fn(),
  eraseEntitiesChunk: vi.fn()
}));

vi.mock('@mtsrc/agent-tracking-db', () => ({ db: {} }));
vi.mock('@mtsrc/agent-tracking-module-entities', () => ({
  eraseEntitiesChunk: mocks.eraseEntitiesChunk
}));
vi.mock('@mtsrc/agent-tracking-module-ingest-access', () => ({ ingestCredentialService: {} }));
vi.mock('@mtsrc/agent-tracking-module-query', () => ({ getExportStore: () => null }));
vi.mock('@mtsrc/agent-tracking-module-records', () => ({ recordErasureService: {} }));
vi.mock('@mtsrc/agent-tracking-redis', () => ({
  getCoordinationRedis: () => ({ scan: mocks.scan, del: mocks.del }),
  redisKey: (...parts: string[]) => ['at', ...parts].join(':')
}));
vi.mock('@lowerdeck/retention-runner', async importOriginal => ({
  ...(await importOriginal<object>()),
  createPhasedJob: () => ({ processor: {}, start: vi.fn() })
}));
vi.mock('../src/env', () => ({ env: { service: { REDIS_URL: 'redis://localhost' } } }));

let { eraseScopePhases } = await import('../src/queues/eraseScope');

let phase = (name: string) => eraseScopePhases.find(phase => phase.name == name)!;

let organizationSubject = {
  kind: 'organization',
  organization: { oid: 1n, id: 'org_1' },
  projectOid: null,
  projectId: null,
  instanceOid: null,
  instanceId: null,
  instanceIds: ['inst_1']
} as any;

describe('eraseScopePhases', () => {
  it('drops credentials and records first, entities after their tokens, scope rows last', () => {
    let names = eraseScopePhases.map(phase => phase.name);

    expect(names.slice(0, 2)).toEqual(['credentialCache', 'records']);
    expect(names.indexOf('ingestTokens')).toBeLessThan(names.indexOf('entities'));
    expect(names.indexOf('entities')).toBeLessThan(names.indexOf('remainingEntities'));
    expect(names.at(-1)).toBe('scopeRows');
    expect(new Set(names).size).toBe(names.length);
  });

  it('pages entity erasure on the cursor the entities module hands back', async () => {
    mocks.eraseEntitiesChunk.mockResolvedValueOnce({ cursor: '42' });
    expect(await phase('entities').run(organizationSubject)).toEqual({
      hasMore: true,
      cursor: '42'
    });

    mocks.eraseEntitiesChunk.mockResolvedValueOnce({ cursor: null });
    expect(await phase('entities').run(organizationSubject, '42')).toEqual({ hasMore: false });
    expect(mocks.eraseEntitiesChunk).toHaveBeenLastCalledWith({
      organizationId: 'org_1',
      projectId: undefined,
      instanceId: undefined,
      cursor: '42'
    });
  });

  it('scans the organization key patterns in turn, then drops its singleton keys', async () => {
    let run = phase('redisKeys').run;

    mocks.scan.mockResolvedValueOnce(['7', ['at:ent:org_1:a']]);
    expect(await run(organizationSubject)).toEqual({ hasMore: true, cursor: '0:7' });
    expect(mocks.scan).toHaveBeenLastCalledWith('0', 'MATCH', 'at:ent:org_1:*', 'COUNT', 1000);
    expect(mocks.del).toHaveBeenLastCalledWith('at:ent:org_1:a');

    mocks.scan.mockResolvedValueOnce(['0', []]);
    expect(await run(organizationSubject, '0:7')).toEqual({ hasMore: true, cursor: '1:0' });

    mocks.scan.mockResolvedValueOnce(['0', []]);
    expect(await run(organizationSubject, '1:0')).toEqual({ hasMore: true, cursor: '2:0' });

    expect(await run(organizationSubject, '2:0')).toEqual({ hasMore: false });
    expect(mocks.del).toHaveBeenLastCalledWith(
      'at:attribution:version:org_1',
      'at:pricing:version:org_1',
      'at:atq:running:org_1'
    );
  });

  it('leaves Redis alone for narrower scopes', async () => {
    mocks.scan.mockClear();

    expect(
      await phase('redisKeys').run({ ...organizationSubject, kind: 'project', projectOid: 2n })
    ).toEqual({ hasMore: false });
    expect(mocks.scan).not.toHaveBeenCalled();
  });
});
