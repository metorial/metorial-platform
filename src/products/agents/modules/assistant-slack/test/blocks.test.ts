import { describe, expect, it, vi } from 'vitest';

vi.mock('@metorial/multi-region', () => ({ deploymentIdentifier: 'us1' }));

let { approvalBlocks } = await import('../src/lib/blocks');
let { escapeMrkdwn } = await import('@metorial/module-slack/src/lib/blocks');
let { assistantSlackActionIds } = await import('../src/lib/actions');

let approval = (effect: string) =>
  ({
    toolCallId: 'tool_1',
    title: 'Delete <server>',
    method: 'delete',
    path: '/servers/srv_1',
    effect,
    input: null
  }) as any;

let getButtons = (blocks: any[]) => blocks.find(block => block.type == 'actions')!.elements;

describe('approvalBlocks', () => {
  it('offers every approval option for normal writes', () => {
    let buttons = getButtons(
      approvalBlocks({
        approval: approval('write'),
        slackConversationId: 'conv',
        assistantMessageId: 'msg'
      })
    );

    expect(buttons.map((button: any) => button.action_id)).toEqual([
      assistantSlackActionIds.approve,
      assistantSlackActionIds.approveConversation,
      assistantSlackActionIds.approveAlways,
      assistantSlackActionIds.deny
    ]);
    expect(JSON.parse(buttons[0].value)).toEqual({
      c: 'us1',
      s: 'conv',
      m: 'msg',
      t: 'tool_1'
    });
  });

  it('only allows a confirmed one-time approval for destructive actions', () => {
    let buttons = getButtons(
      approvalBlocks({
        approval: approval('destructive'),
        slackConversationId: 'conv',
        assistantMessageId: 'msg'
      })
    );

    expect(buttons.map((button: any) => button.action_id)).toEqual([
      assistantSlackActionIds.approve,
      assistantSlackActionIds.deny
    ]);
    expect(buttons[0].confirm).toBeDefined();
  });

  it('escapes Slack control characters in titles', () => {
    let [header] = approvalBlocks({
      approval: approval('write'),
      slackConversationId: 'conv',
      assistantMessageId: 'msg'
    });

    expect((header as any).text.text).toContain('Delete &lt;server&gt;');
    expect(escapeMrkdwn('a & <b>')).toBe('a &amp; &lt;b&gt;');
  });
});
