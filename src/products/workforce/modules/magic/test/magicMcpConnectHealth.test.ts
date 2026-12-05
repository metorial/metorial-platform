import { beforeEach, describe, expect, it, vi } from 'vitest';

let listServerProviders = vi.hoisted(() => vi.fn());

vi.mock('@metorial/db', () => ({
  db: {
    magicMcpServer: {
      findMany: vi.fn()
    }
  }
}));

vi.mock('@metorial-subspace/module-integration', () => ({
  magicMcpServerProviderService: {
    listMagicMcpServerProviders: vi.fn().mockResolvedValue({
      run: listServerProviders
    })
  }
}));

import {
  assertMagicMcpServerBackingProvidersActive,
  assertMagicMcpTargetLinkedResourcesActive
} from '../src/lib/magicMcpConnectHealth';

describe('magicMcpConnectHealth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects inactive member servers on endpoints', async () => {
    await expect(
      assertMagicMcpTargetLinkedResourcesActive({
        type: 'endpoint',
        target: {
          oid: 1n,
          status: 'active',
          members: [
            { id: 'mgepm_1', type: 'magic_mcp_server', magicMcpServer: { status: 'archived' } }
          ],
          servers: []
        }
      } as any)
    ).rejects.toThrow('no longer active');
  });

  it('falls back to legacy server links while an endpoint has no members', async () => {
    await expect(
      assertMagicMcpTargetLinkedResourcesActive({
        type: 'endpoint',
        target: {
          oid: 10n,
          status: 'active',
          members: [],
          servers: [{ id: 'mgep_1', magicMcpServer: { status: 'archived' } }]
        }
      } as any)
    ).rejects.toThrow('no longer active');
  });

  it('accepts endpoints whose member servers are all active', async () => {
    await assertMagicMcpTargetLinkedResourcesActive({
      type: 'endpoint',
      target: {
        oid: 10n,
        status: 'active',
        members: [
          { id: 'mgepm_1', type: 'magic_mcp_server', magicMcpServer: { status: 'active' } }
        ],
        servers: [{ id: 'mgep_1', magicMcpServer: { status: 'archived' } }]
      }
    } as any);
  });

  it('rejects servers without active subspace providers', async () => {
    listServerProviders.mockResolvedValue({
      items: []
    });

    await expect(
      assertMagicMcpServerBackingProvidersActive({
        instance: { id: 'ins_1' } as any,
        magicMcpServerBackingId: 'server_1'
      })
    ).rejects.toThrow('magic_mcp_backing_providers_unavailable');
  });
});
