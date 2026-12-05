import { describe, expect, it, vi } from 'vitest';

vi.mock('@metorial/db', () => ({
  ID: { generateId: vi.fn() },
  Prisma: { JsonNull: 'JSON_NULL' },
  withTransaction: vi.fn()
}));

import { doMembersMatchServerLinks, getEndpointServerMembers } from '../src/lib/endpointMembers';

let serverA = { oid: 1n };
let serverB = { oid: 2n };
let filter = { type: 'allow_list', tools: ['search'] };

let link = (id: string, magicMcpServer: { oid: bigint }, toolFilters: unknown = null) => ({
  id,
  toolFilters,
  magicMcpServer
});

let member = (
  id: string,
  magicMcpServer: { oid: bigint },
  d: { toolFilters?: unknown; legacyEndpointServerId?: string | null } = {}
) => ({
  id,
  type: 'magic_mcp_server',
  toolFilters: d.toolFilters ?? null,
  legacyEndpointServerId: d.legacyEndpointServerId ?? null,
  magicMcpServer
});

describe('getEndpointServerMembers', () => {
  it('keeps the link id towards the backing for members copied from links', () => {
    let before = getEndpointServerMembers({ members: [], servers: [link('mgep_1', serverA)] });
    let after = getEndpointServerMembers({
      members: [member('mgepm_1', serverA, { legacyEndpointServerId: 'mgep_1' })],
      servers: [link('mgep_1', serverA)]
    });

    expect(before.map(m => m.backingMemberId)).toEqual(['mgep_1']);
    expect(after.map(m => m.backingMemberId)).toEqual(['mgep_1']);
    expect(after.map(m => m.id)).toEqual(['mgepm_1']);
  });

  it('uses the member id for members added after the conversion', () => {
    let members = getEndpointServerMembers({
      members: [member('mgepm_2', serverB)],
      servers: []
    });

    expect(members.map(m => m.backingMemberId)).toEqual(['mgepm_2']);
  });

  it('ignores the links once the endpoint has members', () => {
    let members = getEndpointServerMembers({
      members: [member('mgepm_1', serverA)],
      servers: [link('mgep_1', serverA), link('mgep_2', serverB)]
    });

    expect(members.map(m => m.magicMcpServer)).toEqual([serverA]);
  });
});

describe('doMembersMatchServerLinks', () => {
  it('matches when members route to the same servers with the same filters', () => {
    expect(
      doMembersMatchServerLinks({
        members: [
          member('mgepm_2', serverB, { toolFilters: filter }),
          member('mgepm_1', serverA)
        ],
        servers: [link('mgep_1', serverA), link('mgep_2', serverB, filter)]
      })
    ).toBe(true);
  });

  it('fails when a server is missing', () => {
    expect(
      doMembersMatchServerLinks({
        members: [member('mgepm_1', serverA)],
        servers: [link('mgep_1', serverA), link('mgep_2', serverB)]
      })
    ).toBe(false);
  });

  it('fails when tool filters differ', () => {
    expect(
      doMembersMatchServerLinks({
        members: [member('mgepm_1', serverA)],
        servers: [link('mgep_1', serverA, filter)]
      })
    ).toBe(false);
  });
});
