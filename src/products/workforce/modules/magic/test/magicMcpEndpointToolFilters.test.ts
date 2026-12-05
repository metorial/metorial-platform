import { beforeEach, describe, expect, it, vi } from 'vitest';

let { db, ensureMagicMcpEndpointBackingMock } = vi.hoisted(() => {
  let db = {
    magicMcpServer: {
      findMany: vi.fn()
    },
    magicMcpEndpointServer: {
      findMany: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn()
    },
    magicMcpEndpointMember: {
      createMany: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn()
    },
    magicMcpSession: {
      updateMany: vi.fn()
    },
    magicMcpEndpoint: {
      update: vi.fn(),
      findUniqueOrThrow: vi.fn()
    },
    instance: {
      findUniqueOrThrow: vi.fn()
    }
  };

  return {
    db,
    ensureMagicMcpEndpointBackingMock: vi.fn()
  };
});

vi.mock('@metorial-subspace/module-tenant', () => ({
  assertCanAttachCoreOwnedResources: vi.fn(),
  assertCanChangeCoreOwnerLock: vi.fn(),
  assertCanChangeCoreOwnerOnlyVisibility: vi.fn(),
  assertCanSeeCoreOwnedResource: vi.fn(),
  assertCanUseCoreOwnedResources: vi.fn(),
  getOwnershipAccessor: vi.fn(),
  internalOwnershipAccessor: { kind: 'internal' },
  ownedCoreResourceWhere: vi.fn(() => ({ AND: [] })),
  subspaceScopeService: { ensureForInstance: vi.fn() }
}));

vi.mock('@metorial/db', () => ({
  db,
  ID: {
    generateId: vi.fn(async (prefix: string) => `${prefix}_new`)
  },
  Prisma: {
    JsonNull: 'JSON_NULL'
  },
  withTransaction: async (cb: (db: any) => Promise<any>) => await cb(db)
}));

vi.mock('@metorial/fabric', () => ({
  Fabric: {
    fire: vi.fn()
  }
}));

vi.mock('@metorial/module-flags', () => ({
  flagService: { getFlags: vi.fn() },
  isFlagEnabled: (flag: unknown) => flag === true
}));

vi.mock('@metorial/module-access', () => ({
  consumerMagicMcpReadRoles: ['consumer_magic_mcp_read'],
  consumerMagicMcpWriteRoles: ['consumer_magic_mcp_write']
}));

vi.mock('../src/queues/lifecycle/magicMcpEndpoint', () => ({
  magicMcpEndpointDeletedQueue: { add: vi.fn() }
}));

vi.mock('../src/lib/backing', () => ({
  ensureMagicMcpEndpointBacking: ensureMagicMcpEndpointBackingMock
}));

import { magicMcpEndpointService } from '../src/services/magicMcpEndpoint';

let endpoint = {
  oid: 10n,
  id: 'mep_1',
  instanceOid: 20n
} as any;

let server = {
  oid: 30n,
  id: 'mms_1',
  status: 'active'
};

describe('magicMcpEndpointService endpoint member tool filters', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.magicMcpServer.findMany.mockResolvedValue([server]);
    db.magicMcpEndpointServer.findMany.mockResolvedValue([]);
    db.magicMcpEndpointMember.findMany.mockResolvedValue([
      { oid: 1n, id: 'mgepm_1', magicMcpServerOid: server.oid, magicMcpServer: server }
    ]);
    db.magicMcpEndpointMember.upsert.mockResolvedValue({});
    db.magicMcpEndpoint.update.mockResolvedValue(endpoint);
    db.magicMcpEndpoint.findUniqueOrThrow.mockResolvedValue(endpoint);
    db.instance.findUniqueOrThrow.mockResolvedValue({ oid: endpoint.instanceOid });
    ensureMagicMcpEndpointBackingMock.mockResolvedValue({
      hasSubspaceBacking: true,
      subspaceEphemeralManagedSessionId: 'ems_1',
      isSubspaceBackingReconciling: false
    });
  });

  it('preserves existing member filters when toolFilters is omitted', async () => {
    await magicMcpEndpointService.addServersToEndpoint({
      endpoint,
      servers: [{ magicMcpServerId: server.id }],
      auditScope: {} as any
    });

    expect(db.magicMcpEndpointMember.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: {}
      })
    );
  });

  it('clears member filters when toolFilters is explicitly null', async () => {
    await magicMcpEndpointService.addServersToEndpoint({
      endpoint,
      servers: [{ magicMcpServerId: server.id, toolFilters: null }],
      auditScope: {} as any
    });

    expect(db.magicMcpEndpointMember.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: {
          toolFilters: 'JSON_NULL'
        }
      })
    );
  });

  it('copies legacy server links into members and keeps the links', async () => {
    db.magicMcpEndpointServer.findMany.mockResolvedValue([
      { id: 'mgep_legacy', magicMcpServerOid: server.oid, toolFilters: null }
    ]);
    db.magicMcpEndpointMember.createMany.mockResolvedValue({ count: 1 });

    await magicMcpEndpointService.addServersToEndpoint({
      endpoint,
      servers: [{ magicMcpServerId: server.id }],
      auditScope: {} as any
    });

    expect(db.magicMcpEndpointMember.createMany).toHaveBeenCalledWith({
      data: [
        {
          id: 'magicMcpEndpointMember_new',
          type: 'magic_mcp_server',
          magicMcpEndpointOid: endpoint.oid,
          magicMcpServerOid: server.oid,
          toolFilters: 'JSON_NULL',
          legacyEndpointServerId: 'mgep_legacy'
        }
      ],
      skipDuplicates: true
    });
    expect(db.magicMcpEndpointServer.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          magicMcpEndpointOid: endpoint.oid,
          magicMcpServer: {
            endpointMembers: { none: { magicMcpEndpointOid: endpoint.oid } }
          }
        }
      })
    );
    expect(db.magicMcpEndpointServer.deleteMany).not.toHaveBeenCalled();
    expect(db.magicMcpEndpointServer.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          magicMcpEndpointOid_magicMcpServerOid: {
            magicMcpEndpointOid: endpoint.oid,
            magicMcpServerOid: server.oid
          }
        }
      })
    );
  });

  it('removes members that are left out when members are set', async () => {
    let otherServer = { oid: 31n, id: 'mms_2', status: 'active', name: 'Other' };
    db.magicMcpEndpointMember.findMany.mockResolvedValue([
      { oid: 1n, id: 'mgepm_1', magicMcpServerOid: server.oid, magicMcpServer: server },
      {
        oid: 2n,
        id: 'mgepm_2',
        magicMcpServerOid: otherServer.oid,
        magicMcpServer: otherServer
      }
    ]);

    await magicMcpEndpointService.setMembers({
      endpoint,
      members: [{ type: 'magic_mcp_server', magicMcpServerId: server.id }],
      auditScope: {} as any
    });

    expect(db.magicMcpEndpointMember.deleteMany).toHaveBeenCalledWith({
      where: { oid: { in: [2n] } }
    });
    expect(db.magicMcpSession.updateMany).toHaveBeenCalledWith({
      where: { magicMcpEndpointOid: endpoint.oid },
      data: { isConsumerReconciled: false }
    });
  });

  it('removes members by id', async () => {
    db.magicMcpEndpointMember.findMany
      .mockResolvedValueOnce([{ id: 'mgepm_1' }])
      .mockResolvedValueOnce([
        { oid: 1n, id: 'mgepm_1', magicMcpServerOid: server.oid, magicMcpServer: server }
      ]);

    await magicMcpEndpointService.removeMembers({
      endpoint,
      magicMcpEndpointMemberIds: ['mgepm_1'],
      auditScope: {} as any
    });

    expect(db.magicMcpEndpointMember.upsert).not.toHaveBeenCalled();
    expect(db.magicMcpEndpointMember.deleteMany).toHaveBeenCalledWith({
      where: { oid: { in: [1n] } }
    });
  });
});
