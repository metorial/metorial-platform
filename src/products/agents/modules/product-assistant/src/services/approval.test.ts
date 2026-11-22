import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  respondToApprovals: vi.fn(async (_d: unknown) => {}),
  updatePreference: vi.fn(async (_d: unknown) => ({})),
  setWriteApprovalGrant: vi.fn(async (_d: unknown) => {}),
  getAssistantMessageById: vi.fn(async (d: { messageId: string }) => ({
    requested: d.messageId
  }))
}));

vi.mock('./request', () => ({
  productAssistantRequestService: { respondToApprovals: mocks.respondToApprovals }
}));
vi.mock('./actorPreference', () => ({
  productAssistantActorPreferenceService: { update: mocks.updatePreference }
}));
vi.mock('./conversation', () => ({
  productAssistantConversationService: { setWriteApprovalGrant: mocks.setWriteApprovalGrant }
}));
vi.mock('./message', () => ({
  productAssistantMessageService: { getAssistantMessageById: mocks.getAssistantMessageById }
}));

import { productAssistantApprovalService } from './approval';

let approvalFor = (effect: 'read' | 'write' | 'destructive') => ({
  approvalId: `approval-${effect}`,
  operationKey: `op-${effect}`,
  group: 'group',
  title: 'title',
  method: 'POST',
  path: '/x',
  effect,
  input: {}
});

let call = (id: string, effect: 'read' | 'write' | 'destructive', decision?: 'approve') => ({
  id,
  input: {},
  status: 'waiting_for_user' as const,
  approval: { ...approvalFor(effect), decision }
});

let setup = () => {
  let conversation = { oid: 1n, assistant: { oid: 2n, id: 'pas_1' } } as any;
  let item = {
    message: {
      id: 'msg_1',
      state: {
        items: [
          {
            id: 'item_1',
            type: 'tool',
            tool: { key: 'api', name: 'API' },
            calls: [
              call('write-call', 'write'),
              call('destructive-call', 'destructive'),
              call('decided-call', 'write', 'approve')
            ]
          }
        ]
      }
    }
  } as any;

  return {
    project: {} as any,
    instance: {} as any,
    actor: { oid: 3n } as any,
    conversation,
    item,
    auditScope: {} as any
  };
};

let respond = (
  responses: { toolCallId: string; decision: 'approve' | 'deny' }[],
  remember?: 'conversation' | 'always'
) =>
  productAssistantApprovalService.respond({
    ...setup(),
    input: { responses, remember }
  });

describe('productAssistantApprovalService', () => {
  beforeEach(() => {
    Object.values(mocks).forEach(mock => mock.mockClear());
  });

  it('forwards the responses without remembering anything by default', async () => {
    let result = await respond([{ toolCallId: 'write-call', decision: 'approve' }]);

    expect(mocks.respondToApprovals).toHaveBeenCalledTimes(1);
    expect(mocks.setWriteApprovalGrant).not.toHaveBeenCalled();
    expect(mocks.updatePreference).not.toHaveBeenCalled();
    expect(result).toEqual({ requested: 'msg_1' });
  });

  it('grants the conversation before resuming the run', async () => {
    let order: string[] = [];
    mocks.setWriteApprovalGrant.mockImplementationOnce(async () => {
      order.push('grant');
    });
    mocks.respondToApprovals.mockImplementationOnce(async () => {
      order.push('respond');
    });

    await respond([{ toolCallId: 'write-call', decision: 'approve' }], 'conversation');

    expect(order).toEqual(['grant', 'respond']);
    expect(mocks.setWriteApprovalGrant).toHaveBeenCalledWith(
      expect.objectContaining({ grant: 'allow_all' })
    );
    expect(mocks.updatePreference).not.toHaveBeenCalled();
  });

  it('stores an allow_all preference for always', async () => {
    await respond([{ toolCallId: 'write-call', decision: 'approve' }], 'always');

    expect(mocks.updatePreference).toHaveBeenCalledWith(
      expect.objectContaining({
        writeApproval: 'allow_all',
        assistant: { oid: 2n, id: 'pas_1' }
      })
    );
    expect(mocks.setWriteApprovalGrant).not.toHaveBeenCalled();
  });

  it('never remembers destructive approvals or denials', async () => {
    await respond([{ toolCallId: 'destructive-call', decision: 'approve' }], 'always');
    await respond([{ toolCallId: 'write-call', decision: 'deny' }], 'conversation');

    expect(mocks.updatePreference).not.toHaveBeenCalled();
    expect(mocks.setWriteApprovalGrant).not.toHaveBeenCalled();
    expect(mocks.respondToApprovals).toHaveBeenCalledTimes(2);
  });

  it('remembers when a write is approved alongside a destructive call', async () => {
    await respond(
      [
        { toolCallId: 'write-call', decision: 'approve' },
        { toolCallId: 'destructive-call', decision: 'approve' }
      ],
      'conversation'
    );

    expect(mocks.setWriteApprovalGrant).toHaveBeenCalledTimes(1);
  });

  it('rejects calls that are not waiting for approval before changing anything', async () => {
    for (let toolCallId of ['unknown-call', 'decided-call']) {
      await expect(
        respond([{ toolCallId, decision: 'approve' }], 'always')
      ).rejects.toMatchObject({ data: { code: 'bad_request' } });
    }
    await expect(respond([], 'always')).rejects.toMatchObject({
      data: { code: 'bad_request' }
    });

    expect(mocks.updatePreference).not.toHaveBeenCalled();
    expect(mocks.respondToApprovals).not.toHaveBeenCalled();
  });
});
