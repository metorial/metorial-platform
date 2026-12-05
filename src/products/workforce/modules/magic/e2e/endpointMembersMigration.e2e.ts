import { useOrganization } from '@metorial/e2e';
import { db, loadOrganizationFixture, type OrganizationFixture } from '@metorial/e2e/db';
import { describe, expect, it } from 'vitest';
import {
  doMembersMatchServerLinks,
  getEndpointServerMembers,
  magicMcpEndpointService,
  migrateEndpointServersToMembers
} from '../src';
import { createEndpoint, createServer, type MagicServer } from './_fixtures';

let filter = { type: 'tool_keys' as const, keys: ['echo'] };

let loadRouting = async (endpointOid: bigint) =>
  await db.magicMcpEndpoint.findUniqueOrThrow({
    where: { oid: endpointOid },
    select: {
      members: { include: { magicMcpServer: { select: { oid: true, id: true } } } },
      servers: { include: { magicMcpServer: { select: { oid: true, id: true } } } }
    }
  });

let linkedServerIds = async (endpointOid: bigint) =>
  (
    await db.magicMcpEndpointServer.findMany({
      where: { magicMcpEndpointOid: endpointOid },
      include: { magicMcpServer: { select: { id: true } } }
    })
  )
    .map(link => link.magicMcpServer.id)
    .sort();

let createLegacyEndpoint = async (fixture: OrganizationFixture, servers: MagicServer[]) => {
  let endpoint = await createEndpoint(fixture, servers);

  await db.magicMcpEndpointMember.deleteMany({ where: { magicMcpEndpointOid: endpoint.oid } });
  await db.magicMcpEndpointServer.updateMany({
    where: { magicMcpEndpointOid: endpoint.oid, magicMcpServerOid: servers[0]!.oid },
    data: { toolFilters: filter }
  });

  return endpoint;
};

describe('module-magic endpoint members migration', () => {
  let org = useOrganization();

  it('mirrors server members onto the legacy links', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    let first = await createServer(fixture);
    let second = await createServer(fixture);

    let endpoint = await createEndpoint(fixture, [first]);
    expect(await linkedServerIds(endpoint.oid)).toEqual([first.id]);

    await magicMcpEndpointService.addServersToEndpoint({
      endpoint,
      servers: [{ magicMcpServerId: second.id, toolFilters: filter }],
      auditScope: fixture.auditScope
    });
    expect(await linkedServerIds(endpoint.oid)).toEqual([first.id, second.id].sort());
    expect(
      (
        await db.magicMcpEndpointServer.findFirstOrThrow({
          where: { magicMcpEndpointOid: endpoint.oid, magicMcpServerOid: second.oid }
        })
      ).toolFilters
    ).toEqual(filter);

    await magicMcpEndpointService.setMembers({
      endpoint,
      members: [{ type: 'magic_mcp_server', magicMcpServerId: second.id }],
      auditScope: fixture.auditScope
    });
    expect(await linkedServerIds(endpoint.oid)).toEqual([second.id]);
    expect(doMembersMatchServerLinks(await loadRouting(endpoint.oid))).toBe(true);
  });

  it('converts a legacy endpoint without changing its routing or backing ids', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    let first = await createServer(fixture);
    let second = await createServer(fixture);
    let endpoint = await createLegacyEndpoint(fixture, [first, second]);

    let before = getEndpointServerMembers(await loadRouting(endpoint.oid));
    expect(before.map(member => member.magicMcpServer.id).sort()).toEqual(
      [first.id, second.id].sort()
    );

    expect(await migrateEndpointServersToMembers({ magicMcpEndpointOid: endpoint.oid })).toBe(
      2
    );

    let routing = await loadRouting(endpoint.oid);
    expect(routing.members).toHaveLength(2);
    expect(routing.servers).toHaveLength(2);
    expect(doMembersMatchServerLinks(routing)).toBe(true);

    let after = getEndpointServerMembers(routing);
    let byServer = (members: typeof after) =>
      Object.fromEntries(
        members.map(member => [
          member.magicMcpServer.id,
          { backingMemberId: member.backingMemberId, toolFilters: member.toolFilters }
        ])
      );
    expect(byServer(after)).toEqual(byServer(before));
    expect(byServer(after)[first.id]!.toolFilters).toEqual(filter);
  });

  it('is idempotent and only copies links that have no member yet', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    let first = await createServer(fixture);
    let second = await createServer(fixture);
    let endpoint = await createLegacyEndpoint(fixture, [first]);

    expect(await migrateEndpointServersToMembers({ magicMcpEndpointOid: endpoint.oid })).toBe(
      1
    );
    expect(await migrateEndpointServersToMembers({ magicMcpEndpointOid: endpoint.oid })).toBe(
      0
    );

    await db.magicMcpEndpointServer.create({
      data: { magicMcpEndpointOid: endpoint.oid, magicMcpServerOid: second.oid }
    });
    expect(await migrateEndpointServersToMembers({ magicMcpEndpointOid: endpoint.oid })).toBe(
      1
    );

    let routing = await loadRouting(endpoint.oid);
    expect(routing.members.map(member => member.magicMcpServer!.id).sort()).toEqual(
      [first.id, second.id].sort()
    );
    expect(doMembersMatchServerLinks(routing)).toBe(true);
  });

  it('moves a legacy endpoint over on its next membership change and keeps its links', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    let first = await createServer(fixture);
    let second = await createServer(fixture);
    let endpoint = await createLegacyEndpoint(fixture, [first]);
    let legacyLink = await db.magicMcpEndpointServer.findFirstOrThrow({
      where: { magicMcpEndpointOid: endpoint.oid }
    });

    await magicMcpEndpointService.addServersToEndpoint({
      endpoint,
      servers: [{ magicMcpServerId: second.id }],
      auditScope: fixture.auditScope
    });

    let routing = await loadRouting(endpoint.oid);
    expect(routing.members.map(member => member.magicMcpServer!.id).sort()).toEqual(
      [first.id, second.id].sort()
    );
    expect(
      routing.members.find(member => member.magicMcpServer!.id === first.id)
        ?.legacyEndpointServerId
    ).toBe(legacyLink.id);
    expect(await linkedServerIds(endpoint.oid)).toEqual([first.id, second.id].sort());
    expect(doMembersMatchServerLinks(routing)).toBe(true);
  });

  it('removes a server from a legacy endpoint by the link id it presented as a member id', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    let first = await createServer(fixture);
    let second = await createServer(fixture);
    let endpoint = await createLegacyEndpoint(fixture, [first, second]);

    let link = await db.magicMcpEndpointServer.findFirstOrThrow({
      where: { magicMcpEndpointOid: endpoint.oid, magicMcpServerOid: first.oid }
    });

    await magicMcpEndpointService.removeMembers({
      endpoint,
      magicMcpEndpointMemberIds: [link.id],
      auditScope: fixture.auditScope
    });

    let routing = await loadRouting(endpoint.oid);
    expect(routing.members.map(member => member.magicMcpServer?.id)).toEqual([second.id]);
    expect(await linkedServerIds(endpoint.oid)).toEqual([second.id]);
  });
});
