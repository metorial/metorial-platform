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

import { recordAssistantMemoryScopedFileDeleted } from './assistantProject';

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

describe('assistant project audit listeners', () => {
  beforeEach(() => {
    recordEvent.mockClear();
  });

  it('records a personal memory delete as a scoped file without any content', async () => {
    await recordAssistantMemoryScopedFileDeleted({
      scopedFile: {
        id: 'pasfile_1',
        area: 'personal_memories',
        path: '/MEMORY.md',
        byteSize: 42,
        version: 3
      },
      actor: {},
      auditScope
    } as any);

    expect(recordEvent).toHaveBeenCalledTimes(1);
    expect(recordEvent.mock.calls[0]!.slice(0, 3)).toEqual([
      auditScope,
      'assistant_scoped_file',
      'delete'
    ]);
    expect(recordEvent.mock.calls[0]![3].payload).toEqual({
      id: 'pasfile_1',
      area: 'personal_memories',
      path: '/MEMORY.md',
      byteSize: 42,
      version: 3,
      assistantProjectId: null,
      conversationId: null
    });
  });
});
