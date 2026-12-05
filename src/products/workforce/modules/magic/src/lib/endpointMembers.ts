import { canonicalize } from '@lowerdeck/canonicalize';
import { ID, Prisma, withTransaction } from '@metorial/db';

// Endpoints created before members existed keep their server links until the members backfill
// or their next membership change moves them over, so readers fall back to them while an
// endpoint has no members yet.
export let endpointHasServerMemberWhere = (
  server: Prisma.MagicMcpServerWhereInput
): Prisma.MagicMcpEndpointWhereInput => ({
  OR: [
    { members: { some: { type: 'magic_mcp_server', magicMcpServer: server } } },
    { members: { none: {} }, servers: { some: { magicMcpServer: server } } }
  ]
});

export let serverMemberOfEndpointWhere = (
  endpoint: Prisma.MagicMcpEndpointWhereInput
): Prisma.MagicMcpServerWhereInput => ({
  OR: [
    { endpointMembers: { some: { type: 'magic_mcp_server', magicMcpEndpoint: endpoint } } },
    { endpoints: { some: { magicMcpEndpoint: { ...endpoint, members: { none: {} } } } } }
  ]
});

type EndpointMemberSource<S> = {
  members: {
    id: string;
    type: string;
    toolFilters: unknown;
    legacyEndpointServerId?: string | null;
    magicMcpServer: S | null;
  }[];
  servers: {
    id: string;
    toolFilters: unknown;
    magicMcpServer: S;
  }[];
};

export type EndpointServerMember<S> = {
  id: string;
  backingMemberId: string;
  toolFilters: unknown;
  magicMcpServer: S;
};

// A member copied from a server link keeps the link's id towards the backing, so converting an
// endpoint leaves its backing, and with it the session template, exactly as it was.
export let getEndpointServerMembers = <S>(
  endpoint: EndpointMemberSource<S>
): EndpointServerMember<S>[] => {
  if (!endpoint.members.length) {
    return endpoint.servers.map(server => ({
      id: server.id,
      backingMemberId: server.id,
      toolFilters: server.toolFilters,
      magicMcpServer: server.magicMcpServer
    }));
  }

  return endpoint.members.flatMap(member =>
    member.type === 'magic_mcp_server' && member.magicMcpServer
      ? [
          {
            id: member.id,
            backingMemberId: member.legacyEndpointServerId ?? member.id,
            toolFilters: member.toolFilters,
            magicMcpServer: member.magicMcpServer
          }
        ]
      : []
  );
};

export let getEndpointMemberServers = <S>(endpoint: EndpointMemberSource<S>) =>
  getEndpointServerMembers(endpoint).map(member => member.magicMcpServer);

let toRoutingKey = (members: EndpointServerMember<{ oid: bigint }>[]) =>
  JSON.stringify(
    members
      .map(member => [
        member.magicMcpServer.oid.toString(),
        canonicalize(member.toolFilters ?? null)
      ])
      .sort((a, b) => a.join('|').localeCompare(b.join('|')))
  );

// The server links stay as a mirror of the server members, so both must route identically.
export let doMembersMatchServerLinks = (endpoint: EndpointMemberSource<{ oid: bigint }>) =>
  toRoutingKey(getEndpointServerMembers(endpoint)) ===
  toRoutingKey(getEndpointServerMembers({ members: [], servers: endpoint.servers }));

// Copies server links that have no member yet into members. The links themselves stay and are
// kept in step with the server members, so a rollback to code that only reads links still sees
// the current servers.
export let migrateEndpointServersToMembers = async (d: { magicMcpEndpointOid: bigint }) =>
  await withTransaction(async db => {
    let servers = await db.magicMcpEndpointServer.findMany({
      where: {
        magicMcpEndpointOid: d.magicMcpEndpointOid,
        magicMcpServer: {
          endpointMembers: { none: { magicMcpEndpointOid: d.magicMcpEndpointOid } }
        }
      },
      orderBy: { oid: 'asc' }
    });
    if (!servers.length) return 0;

    let result = await db.magicMcpEndpointMember.createMany({
      data: await Promise.all(
        servers.map(async server => ({
          id: await ID.generateId('magicMcpEndpointMember'),
          type: 'magic_mcp_server' as const,
          magicMcpEndpointOid: d.magicMcpEndpointOid,
          magicMcpServerOid: server.magicMcpServerOid,
          toolFilters: server.toolFilters ?? Prisma.JsonNull,
          legacyEndpointServerId: server.id
        }))
      ),
      skipDuplicates: true
    });

    return result.count;
  });

// Mirrors server member writes onto the legacy links (see migrateEndpointServersToMembers).
export let mirrorServerMemberToLink = async (d: {
  magicMcpEndpointOid: bigint;
  magicMcpServerOid: bigint;
  toolFilters: Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined;
}) =>
  await withTransaction(
    async db => {
      await db.magicMcpEndpointServer.upsert({
        where: {
          magicMcpEndpointOid_magicMcpServerOid: {
            magicMcpEndpointOid: d.magicMcpEndpointOid,
            magicMcpServerOid: d.magicMcpServerOid
          }
        },
        create: {
          magicMcpEndpointOid: d.magicMcpEndpointOid,
          magicMcpServerOid: d.magicMcpServerOid,
          toolFilters: d.toolFilters ?? Prisma.JsonNull
        },
        update: d.toolFilters === undefined ? {} : { toolFilters: d.toolFilters }
      });
    },
    { ifExists: true }
  );

export let removeServerLinks = async (d: {
  magicMcpEndpointOid: bigint;
  magicMcpServerOids: bigint[];
}) => {
  if (!d.magicMcpServerOids.length) return;

  await withTransaction(
    async db => {
      await db.magicMcpEndpointServer.deleteMany({
        where: {
          magicMcpEndpointOid: d.magicMcpEndpointOid,
          magicMcpServerOid: { in: d.magicMcpServerOids }
        }
      });
    },
    { ifExists: true }
  );
};
