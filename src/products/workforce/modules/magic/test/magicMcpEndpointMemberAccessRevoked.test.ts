import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  listeners: new Map<string, (event: any) => Promise<void>>(),
  afterTransactionHooks: [] as (() => any)[],
  getConsumerAccessContextForConsumerProfile: vi.fn(),
  removeMembers: vi.fn(),
  migrateEndpointServersToMembers: vi.fn(),
  endpointUpdatedQueueAdd: vi.fn()
}));

vi.mock('@metorial/queue', () => ({
  createQueue: vi.fn(config => ({
    name: config.name,
    add: vi.fn(),
    addMany: vi.fn(),
    process: vi.fn(handler => ({ handler }))
  }))
}));

vi.mock('@metorial/db', () => ({
  db: {
    consumerProfile: { findUnique: vi.fn() },
    consumerGroup: { findFirst: vi.fn() },
    magicMcpEndpoint: { findMany: vi.fn(), findUnique: vi.fn() },
    magicMcpEndpointMember: { findMany: vi.fn() },
    magicMcpEndpointServer: { findUnique: vi.fn() },
    magicMcpServer: { findFirst: vi.fn() }
  },
  addAfterTransactionHook: vi.fn(async (hook: () => any) => {
    mocks.afterTransactionHooks.push(hook);
  })
}));

vi.mock('@metorial/fabric', () => ({
  Fabric: {
    listen: vi.fn((name: string, handler: (event: any) => Promise<void>) => {
      mocks.listeners.set(name, handler);
    })
  }
}));

vi.mock('@metorial/consumer-auth', () => ({
  consumerSessionInclude: { consumerProfile: { include: { surface: true } } },
  getConsumerAccessContextForConsumerProfile: mocks.getConsumerAccessContextForConsumerProfile
}));

vi.mock('@metorial/module-access', () => ({
  consumerMagicMcpReadRoles: ['consumer#instance.magic_mcp:read'],
  consumerMagicMcpWriteRoles: ['consumer#instance.magic_mcp:write']
}));

vi.mock('@metorial/audit-scope', () => ({
  createSystemAuditScope: vi.fn(d => ({ system: d }))
}));

vi.mock('../src/services/magicMcpEndpoint', () => ({
  magicMcpEndpointService: { removeMembers: mocks.removeMembers }
}));

vi.mock('../src/lib/endpointMembers', async importOriginal => ({
  ...(await importOriginal<typeof import('../src/lib/endpointMembers')>()),
  migrateEndpointServersToMembers: mocks.migrateEndpointServersToMembers
}));

vi.mock('../src/queues/lifecycle/magicMcpEndpoint', () => ({
  magicMcpEndpointUpdatedQueue: { add: mocks.endpointUpdatedQueueAdd }
}));

import { db } from '@metorial/db';
import {
  magicMcpEndpointMemberAccessRevokedManyQueue,
  magicMcpEndpointMemberAccessRevokedManyQueueProcessor,
  magicMcpEndpointMemberAccessRevokedSingleQueue,
  magicMcpEndpointMemberAccessRevokedSingleQueueProcessor
} from '../src/queues/lifecycle/magicMcpEndpointMemberAccess';
import {
  legacyMagicMcpEndpointServerAccessRevokedManyQueueProcessor,
  legacyMagicMcpEndpointServerAccessRevokedSingleQueueProcessor
} from '../src/queues/lifecycle/magicMcpEndpointServerAccessLegacy';

let runMany = (data: any) =>
  (magicMcpEndpointMemberAccessRevokedManyQueueProcessor as any).handler(data);

let runSingle = (data: any) =>
  (magicMcpEndpointMemberAccessRevokedSingleQueueProcessor as any).handler(data);

let runLegacyMany = (data: any) =>
  (legacyMagicMcpEndpointServerAccessRevokedManyQueueProcessor as any).handler(data);

let runLegacySingle = (data: any) =>
  (legacyMagicMcpEndpointServerAccessRevokedSingleQueueProcessor as any).handler(data);

let profile = {
  oid: 20n,
  id: 'cpf_1',
  organizationOid: 1n,
  surfaceOid: 5n,
  ssoGroupIds: ['sso-eng']
};

let consumerEndpoint = (d: { status?: string; consumerProfile?: any } = {}) => ({
  oid: 30n,
  id: 'mge_1',
  instanceOid: 2n,
  status: d.status ?? 'active',
  consumerProfile: d.consumerProfile === undefined ? profile : d.consumerProfile
});

let serverMember = { id: 'mgepm_1', type: 'magic_mcp_server', magicMcpServerOid: 10n };

let sharedServerAccess = { consumerGroupId: 'cgr_revoked', magicMcpServerId: 'mgs_shared' };

let revokedGroup = { oid: 40n, id: 'cgr_revoked' };
let otherGroup = { oid: 41n, id: 'cgr_other' };

let mockAccessContext = (groups: { oid: bigint; id: string }[]) =>
  mocks.getConsumerAccessContextForConsumerProfile.mockResolvedValue({
    ssoGroupIds: [],
    consumerGroups: groups,
    accessTags: groups.map(group => group.oid + 100n)
  });

describe('magic MCP endpoint member access revoked', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.afterTransactionHooks.length = 0;

    vi.mocked(db.magicMcpEndpoint.findMany).mockResolvedValue([]);
    vi.mocked(db.magicMcpEndpoint.findUnique).mockResolvedValue(consumerEndpoint() as any);
    vi.mocked(db.magicMcpEndpointMember.findMany).mockResolvedValue([serverMember] as any);
    vi.mocked(db.magicMcpServer.findFirst).mockResolvedValue(null);
    vi.mocked(db.consumerGroup.findFirst).mockResolvedValue(null);
    mocks.removeMembers.mockResolvedValue(undefined);
    mocks.migrateEndpointServersToMembers.mockResolvedValue(0);
    mockAccessContext([revokedGroup]);
  });

  describe('scan', () => {
    it('fans out the consumer endpoints that contain the server', async () => {
      vi.mocked(db.magicMcpEndpoint.findMany).mockResolvedValue([
        { id: 'mge_a' },
        { id: 'mge_b' }
      ] as any);

      await runMany(sharedServerAccess);

      expect(db.magicMcpEndpoint.findMany).toHaveBeenCalledWith({
        where: {
          id: undefined,
          status: 'active',
          consumerProfile: { isNot: null },
          OR: [
            {
              OR: [
                {
                  members: {
                    some: { type: 'magic_mcp_server', magicMcpServer: { id: 'mgs_shared' } }
                  }
                },
                {
                  members: { none: {} },
                  servers: { some: { magicMcpServer: { id: 'mgs_shared' } } }
                }
              ]
            },
            {
              members: {
                some: { type: 'magic_mcp_server', magicMcpServer: { id: 'mgs_shared' } }
              }
            }
          ]
        },
        orderBy: { id: 'asc' },
        take: 500,
        select: { id: true }
      });
      expect(magicMcpEndpointMemberAccessRevokedSingleQueue.addMany).toHaveBeenCalledWith([
        {
          magicMcpEndpointId: 'mge_a',
          revokedAccess: sharedServerAccess,
          memberOfConsumerGroupId: 'cgr_revoked'
        },
        {
          magicMcpEndpointId: 'mge_b',
          revokedAccess: sharedServerAccess,
          memberOfConsumerGroupId: 'cgr_revoked'
        }
      ]);
      expect(magicMcpEndpointMemberAccessRevokedManyQueue.add).not.toHaveBeenCalled();
    });

    it('continues from the last endpoint when a page is full', async () => {
      let page = Array.from({ length: 500 }, (_, index) => ({
        id: `mge_${String(index).padStart(3, '0')}`
      }));
      vi.mocked(db.magicMcpEndpoint.findMany).mockResolvedValue(page as any);

      await runMany({ ...sharedServerAccess, cursor: 'mge_' });

      expect(vi.mocked(db.magicMcpEndpoint.findMany).mock.calls[0]![0]!.where!.id).toEqual({
        gt: 'mge_'
      });
      expect(magicMcpEndpointMemberAccessRevokedManyQueue.add).toHaveBeenCalledWith(
        { ...sharedServerAccess, cursor: 'mge_499' },
        { delay: 1000 }
      );
    });

    it('scans the endpoints of a consumer removed from a group for servers shared with it', async () => {
      vi.mocked(db.consumerProfile.findUnique).mockResolvedValue({
        consumerOid: 7n,
        instanceOid: 2n
      } as any);
      vi.mocked(db.magicMcpEndpoint.findMany).mockResolvedValue([{ id: 'mge_a' }] as any);

      let revokedAccess = { consumerGroupId: 'cgr_revoked', consumerProfileId: 'cpf_1' };
      await runMany(revokedAccess);

      let where = vi.mocked(db.magicMcpEndpoint.findMany).mock.calls[0]![0]!.where!;
      expect(where.consumerProfile).toEqual({ consumerOid: 7n, instanceOid: 2n });
      expect((where.OR![0] as any).OR[0]).toEqual({
        members: {
          some: {
            type: 'magic_mcp_server',
            magicMcpServer: {
              consumerAccesses: { some: { consumerGroup: { id: 'cgr_revoked' } } }
            }
          }
        }
      });
      expect(magicMcpEndpointMemberAccessRevokedSingleQueue.addMany).toHaveBeenCalledWith([
        { magicMcpEndpointId: 'mge_a', revokedAccess, memberOfConsumerGroupId: undefined }
      ]);
    });

    it('does nothing for a profile that no longer exists', async () => {
      vi.mocked(db.consumerProfile.findUnique).mockResolvedValue(null);

      await runMany({ consumerGroupId: 'cgr_revoked', consumerProfileId: 'cpf_gone' });

      expect(db.magicMcpEndpoint.findMany).not.toHaveBeenCalled();
    });
  });

  describe('endpoint', () => {
    let runForSharedServer = (memberOfConsumerGroupId?: string) =>
      runSingle({
        magicMcpEndpointId: 'mge_1',
        revokedAccess: sharedServerAccess,
        memberOfConsumerGroupId
      });

    it('removes the member when the owner has no access left', async () => {
      await runForSharedServer('cgr_revoked');

      expect(mocks.migrateEndpointServersToMembers).toHaveBeenCalledWith({
        magicMcpEndpointOid: 30n
      });
      expect(db.magicMcpEndpointMember.findMany).toHaveBeenCalledWith({
        where: {
          magicMcpEndpointOid: 30n,
          type: 'magic_mcp_server',
          magicMcpServer: { id: 'mgs_shared' }
        },
        select: { id: true, type: true, magicMcpServerOid: true, connectionAccountOid: true }
      });
      expect(db.magicMcpServer.findFirst).toHaveBeenCalledWith({
        where: {
          oid: 10n,
          accessTagEntities: {
            some: {
              accessTagOid: { in: [140n] },
              accessTagPolicy: {
                roles: {
                  hasSome: [
                    'consumer#instance.magic_mcp:read',
                    'consumer#instance.magic_mcp:write'
                  ]
                }
              }
            }
          }
        },
        select: { oid: true }
      });
      expect(mocks.removeMembers).toHaveBeenCalledWith({
        endpoint: consumerEndpoint(),
        magicMcpEndpointMemberIds: ['mgepm_1'],
        auditScope: {
          system: {
            organization: { oid: 1n },
            instance: { oid: 2n },
            job: 'magic_mcp_endpoint_access_revocation'
          }
        }
      });
    });

    it('keeps the member when the owner still has access through another group', async () => {
      mockAccessContext([revokedGroup, otherGroup]);
      vi.mocked(db.magicMcpServer.findFirst).mockResolvedValue({ oid: 10n } as any);

      await runForSharedServer('cgr_revoked');

      expect(
        vi.mocked(db.magicMcpServer.findFirst).mock.calls[0]![0]!.where!.accessTagEntities
      ).toMatchObject({ some: { accessTagOid: { in: [140n, 141n] } } });
      expect(mocks.removeMembers).not.toHaveBeenCalled();
    });

    it('keeps the member when the owner never belonged to the revoked group', async () => {
      mockAccessContext([otherGroup]);

      await runForSharedServer('cgr_revoked');

      expect(db.consumerGroup.findFirst).toHaveBeenCalledWith({
        where: {
          id: 'cgr_revoked',
          status: { not: 'active' },
          surfaceOid: 5n,
          OR: [
            { isDefault: true },
            { profiles: { some: { profileOid: 20n } } },
            { ssoGroupIds: { hasSome: ['sso-eng'] } }
          ]
        },
        select: { oid: true }
      });
      expect(db.magicMcpServer.findFirst).not.toHaveBeenCalled();
      expect(mocks.removeMembers).not.toHaveBeenCalled();
    });

    it('removes the member for a member of a group that was archived', async () => {
      mockAccessContext([otherGroup]);
      vi.mocked(db.consumerGroup.findFirst).mockResolvedValue({ oid: 40n } as any);

      await runForSharedServer('cgr_revoked');

      expect(mocks.removeMembers).toHaveBeenCalledTimes(1);
    });

    it('checks only the remaining access for a consumer removed from a group', async () => {
      mockAccessContext([]);

      await runForSharedServer();

      expect(db.consumerGroup.findFirst).not.toHaveBeenCalled();
      expect(db.magicMcpServer.findFirst).not.toHaveBeenCalled();
      expect(mocks.removeMembers).toHaveBeenCalledTimes(1);
    });

    it('keeps the member for a removed consumer who still has access', async () => {
      mockAccessContext([otherGroup]);
      vi.mocked(db.magicMcpServer.findFirst).mockResolvedValue({ oid: 10n } as any);

      await runForSharedServer();

      expect(mocks.removeMembers).not.toHaveBeenCalled();
    });

    it('does nothing when the endpoint no longer has the server as a member', async () => {
      vi.mocked(db.magicMcpEndpointMember.findMany).mockResolvedValue([]);

      await runForSharedServer('cgr_revoked');

      expect(mocks.removeMembers).not.toHaveBeenCalled();
    });

    it.each([
      ['an endpoint that is gone', null],
      ['an endpoint that is not active', consumerEndpoint({ status: 'archived' })],
      ['an endpoint without a consumer owner', consumerEndpoint({ consumerProfile: null })]
    ])('ignores %s', async (_name, endpoint) => {
      vi.mocked(db.magicMcpEndpoint.findUnique).mockResolvedValue(endpoint as any);

      await runForSharedServer('cgr_revoked');

      expect(mocks.getConsumerAccessContextForConsumerProfile).not.toHaveBeenCalled();
      expect(mocks.removeMembers).not.toHaveBeenCalled();
    });

    it('queues an endpoint backing refresh when the removal fails', async () => {
      let failure = new Error('backing unavailable');
      mocks.removeMembers.mockRejectedValue(failure);

      await expect(runForSharedServer('cgr_revoked')).rejects.toBe(failure);

      expect(mocks.endpointUpdatedQueueAdd).toHaveBeenCalledWith({
        magicMcpEndpointId: 'mge_1'
      });
    });
  });

  describe('triggers', () => {
    it('starts a scan after access to a magic MCP server is deleted', async () => {
      await mocks.listeners.get('consumer.access.deleted:after')!({
        consumerAccess: {
          type: 'magic_mcp_server',
          magicMcpServer: { id: 'mgs_shared' },
          consumerGroup: { id: 'cgr_revoked' }
        }
      });

      expect(magicMcpEndpointMemberAccessRevokedManyQueue.add).not.toHaveBeenCalled();

      await mocks.afterTransactionHooks[0]!();

      expect(magicMcpEndpointMemberAccessRevokedManyQueue.add).toHaveBeenCalledWith({
        consumerGroupId: 'cgr_revoked',
        magicMcpServerId: 'mgs_shared'
      });
    });

    it('ignores deleted access to other targets', async () => {
      await mocks.listeners.get('consumer.access.deleted:after')!({
        consumerAccess: {
          type: 'skill',
          magicMcpServer: null,
          consumerGroup: { id: 'cgr_revoked' }
        }
      });

      expect(mocks.afterTransactionHooks).toHaveLength(0);
    });

    it('starts a scan after a consumer profile is removed from a group', async () => {
      await mocks.listeners.get('consumer.profile.group.removed:after')!({
        consumerProfile: { id: 'cpf_1' },
        consumerGroup: { id: 'cgr_revoked' }
      });
      await mocks.afterTransactionHooks[0]!();

      expect(magicMcpEndpointMemberAccessRevokedManyQueue.add).toHaveBeenCalledWith({
        consumerGroupId: 'cgr_revoked',
        consumerProfileId: 'cpf_1'
      });
    });
  });

  describe('legacy drain', () => {
    let forwardedSingleJob = () =>
      vi.mocked(magicMcpEndpointMemberAccessRevokedSingleQueue.add).mock.calls[0]![0];

    beforeEach(() => {
      vi.mocked(db.magicMcpEndpointServer.findUnique).mockResolvedValue({
        magicMcpServer: { id: 'mgs_shared' },
        magicMcpEndpoint: { id: 'mge_1' }
      } as any);
    });

    it('restarts a link scan as a member scan without its cursor', async () => {
      await runLegacyMany({ ...sharedServerAccess, cursor: 'mgeps_old' });

      expect(magicMcpEndpointMemberAccessRevokedManyQueue.add).toHaveBeenCalledWith(
        sharedServerAccess
      );
    });

    it('forwards a link revocation for a group member to the endpoint', async () => {
      await runLegacySingle({
        magicMcpEndpointServerId: 'mgeps_1',
        memberOfConsumerGroupId: 'cgr_revoked'
      });

      expect(forwardedSingleJob()).toEqual({
        magicMcpEndpointId: 'mge_1',
        revokedAccess: { consumerGroupId: 'cgr_revoked', magicMcpServerId: 'mgs_shared' },
        memberOfConsumerGroupId: 'cgr_revoked'
      });

      await runSingle(forwardedSingleJob());

      expect(mocks.removeMembers).toHaveBeenCalledTimes(1);
    });

    it('treats a forwarded revocation without a group as not group-scoped', async () => {
      mockAccessContext([otherGroup]);

      await runLegacySingle({ magicMcpEndpointServerId: 'mgeps_1' });

      expect(forwardedSingleJob()).toEqual({
        magicMcpEndpointId: 'mge_1',
        revokedAccess: { consumerGroupId: '', magicMcpServerId: 'mgs_shared' },
        memberOfConsumerGroupId: undefined
      });

      await runSingle(forwardedSingleJob());

      expect(db.consumerGroup.findFirst).not.toHaveBeenCalled();
      expect(db.magicMcpEndpointMember.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            magicMcpEndpointOid: 30n,
            type: 'magic_mcp_server',
            magicMcpServer: { id: 'mgs_shared' }
          }
        })
      );
      expect(mocks.removeMembers).toHaveBeenCalledTimes(1);
    });

    it('drops a revocation for a link that no longer exists', async () => {
      vi.mocked(db.magicMcpEndpointServer.findUnique).mockResolvedValue(null);

      await runLegacySingle({ magicMcpEndpointServerId: 'mgeps_gone' });

      expect(magicMcpEndpointMemberAccessRevokedSingleQueue.add).not.toHaveBeenCalled();
    });
  });
});
