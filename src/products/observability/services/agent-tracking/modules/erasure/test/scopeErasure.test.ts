import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  db: {
    organization: { findFirst: vi.fn() },
    project: { findFirst: vi.fn() },
    instance: { findFirst: vi.fn() }
  },
  start: vi.fn(),
  markOrganizationErasing: vi.fn(async ({ organization }: any) => organization),
  markProjectErasing: vi.fn(async ({ project }: any) => project),
  markInstanceErasing: vi.fn()
}));

vi.mock('@mtsrc/agent-tracking-db', () => ({ db: mocks.db }));
vi.mock('@mtsrc/agent-tracking-module-scope', () => ({
  organizationService: { markOrganizationErasing: mocks.markOrganizationErasing },
  projectService: { markProjectErasing: mocks.markProjectErasing },
  instanceService: { markInstanceErasing: mocks.markInstanceErasing }
}));
vi.mock('../src/queues/eraseScope', () => ({
  eraseScopeJob: { start: mocks.start },
  scopeErasureSubjectId: (kind: string, id: string) => `${kind}:${id}`
}));

let { scopeErasureService } = await import('../src/services/scopeErasure');

let organization = { oid: 1n, id: 'org_1' };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.db.organization.findFirst.mockResolvedValue(organization);
});

describe('scopeErasureService', () => {
  it('reports an unknown organization as deleted without starting anything', async () => {
    mocks.db.organization.findFirst.mockResolvedValue(null);

    expect(await scopeErasureService.eraseOrganization({ organizationId: 'org_x' })).toEqual({
      status: 'deleted'
    });
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('marks an organization as erasing and starts its purge', async () => {
    expect(await scopeErasureService.eraseOrganization({ organizationId: 'org_1' })).toEqual({
      status: 'deleting'
    });
    expect(mocks.markOrganizationErasing).toHaveBeenCalledWith({ organization });
    expect(mocks.start).toHaveBeenCalledWith('organization:org_1', {
      deduplication: { id: 'organization:org_1:1', ttl: 300_000 }
    });
  });

  it('reports a project that is already gone as deleted', async () => {
    mocks.db.project.findFirst.mockResolvedValue(null);

    expect(
      await scopeErasureService.eraseProject({ organizationId: 'org_1', projectId: 'proj_1' })
    ).toEqual({ status: 'deleted' });
    expect(mocks.markProjectErasing).not.toHaveBeenCalled();
  });

  it('starts an instance purge keyed by the instance id', async () => {
    mocks.db.instance.findFirst.mockResolvedValue({ oid: 3n, id: 'inst_1' });

    expect(
      await scopeErasureService.eraseInstance({
        organizationId: 'org_1',
        instanceId: 'inst_ref'
      })
    ).toEqual({ status: 'deleting' });
    expect(mocks.start).toHaveBeenCalledWith('instance:inst_1', {
      deduplication: { id: 'instance:inst_1:3', ttl: 300_000 }
    });
  });
});
