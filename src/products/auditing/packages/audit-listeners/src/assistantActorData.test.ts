import { beforeEach, describe, expect, it, vi } from 'vitest';

let { recordEvent, addAfterTransactionHook } = vi.hoisted(() => ({
  recordEvent: vi.fn(),
  addAfterTransactionHook: vi.fn(async (hook: () => Promise<void>) => await hook())
}));

vi.mock('@metorial/module-audit-tracker', () => ({
  auditTrackerService: {
    recordEvent
  }
}));

vi.mock('@metorial/db', () => ({
  addAfterTransactionHook
}));

vi.mock('@metorial/fabric', () => ({
  Fabric: {
    listen: vi.fn()
  }
}));

import {
  recordAssistantFileDeleted,
  recordAssistantPreferenceUpdated
} from './assistantActorData';

let auditScope = {
  organizationOid: 1n,
  instanceOid: 3n,
  organizationActorOid: 4n,
  actor: {
    type: 'org_actor' as const,
    id: 'oac_1'
  },
  context: {
    ip: '127.0.0.1'
  }
};

let assistant = { id: 'pas_1', name: 'Dashboard Agent' };

describe('assistant actor data audit listeners', () => {
  beforeEach(() => {
    recordEvent.mockClear();
  });

  it('records a preference update with the previous value', async () => {
    await recordAssistantPreferenceUpdated({
      assistant,
      actor: {},
      preference: { writeApproval: 'allow_all' },
      previousWriteApproval: 'ask',
      auditScope
    } as any);

    expect(recordEvent).toHaveBeenCalledWith(
      auditScope,
      'assistant_preference',
      'update',
      expect.objectContaining({
        payload: {
          assistantId: 'pas_1',
          assistantName: 'Dashboard Agent',
          writeApproval: 'allow_all'
        },
        previousPayload: {
          assistantId: 'pas_1',
          assistantName: 'Dashboard Agent',
          writeApproval: 'ask'
        }
      })
    );
  });

  it('records a file delete without any file content', async () => {
    await recordAssistantFileDeleted({
      assistant,
      actor: {},
      file: {
        id: 'pafile_1',
        area: 'memories',
        path: '/MEMORY.md',
        byteSize: 42,
        sha256: 'abc',
        content: new Uint8Array([1, 2, 3])
      },
      auditScope
    } as any);

    expect(recordEvent).toHaveBeenCalledTimes(1);
    let payload = recordEvent.mock.calls[0]![3].payload;
    expect(payload).toEqual({
      id: 'pafile_1',
      assistantId: 'pas_1',
      assistantName: 'Dashboard Agent',
      area: 'memories',
      path: '/MEMORY.md',
      byteSize: 42
    });
    expect(JSON.stringify(payload)).not.toContain('sha256');
  });
});
