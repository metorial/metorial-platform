import type { AssistantLiveStateItem } from '@metorial/state';
import { describe, expect, it } from 'vitest';
import {
  allSteps,
  buildTurnLayout,
  changedFiles,
  collapseContext,
  diffLines,
  flattenItems,
  formatDuration,
  groupFailedCount,
  groupRunningLabel,
  latestTodos,
  pendingApprovals,
  pendingQuestion,
  segment,
  subagentCurrentLabel,
  summarize,
  type GroupSegment,
  type Step
} from './grouping';

let read = (id: string, path: string): AssistantLiveStateItem => ({
  id,
  type: 'files/explore',
  operations: [
    {
      id: `${id}_op`,
      type: 'read',
      path,
      input: {},
      output: { fromLine: 1, toLine: 40, content: 'hello' },
      status: 'completed'
    }
  ]
});

let grep = (id: string, pattern: string): AssistantLiveStateItem => ({
  id,
  type: 'files/explore',
  operations: [
    {
      id: `${id}_op`,
      type: 'explore',
      path: '/project/sandbox/repo/src',
      pattern,
      input: {},
      output: { matchCount: 2, matches: [{ file: 'a.ts', line: 3, content: 'foo()' }] },
      status: 'completed'
    }
  ]
});

let shell = (id: string, exitCode: number): AssistantLiveStateItem => ({
  id,
  type: 'shell',
  status: 'completed',
  toolCallId: `${id}_call`,
  command: 'bun test',
  stdout: 'ok',
  stderr: '',
  exitCode,
  input: {}
});

let edit = (id: string, path: string, status: 'completed' | 'failed' = 'completed') =>
  ({
    id,
    type: 'files/write',
    status,
    toolCallId: `${id}_call`,
    operation: 'edit',
    path,
    input: {},
    changes: { type: 'replace', oldString: 'a\nb', newString: 'a\nc\nd', replaceAll: false }
  }) as AssistantLiveStateItem;

let message = (
  id: string,
  text: string,
  status: 'running' | 'completed' = 'completed'
): AssistantLiveStateItem => ({
  id,
  type: 'message',
  status,
  message: { role: 'assistant', parts: [{ type: 'text', text }] }
});

let question = (
  id: string,
  status: 'waiting_for_user' | 'completed' | 'cancelled',
  dismissed?: boolean
): AssistantLiveStateItem => ({
  id,
  type: 'question',
  status,
  toolCallId: `${id}_call`,
  toolName: 'askUser',
  questions: [{ id: 'q1', title: 'Which team?', multiSelect: false, allowOther: true }],
  dismissed
});

let todos = (id: string): AssistantLiveStateItem => ({
  id,
  type: 'todos',
  toolCallId: `${id}_call`,
  todos: [
    { id: 't1', content: 'Read files', status: 'completed' },
    { id: 't2', content: 'Write code', status: 'in_progress' }
  ]
});

let handoff = (id: string): AssistantLiveStateItem => ({
  id,
  type: 'agent_handoff',
  status: 'completed',
  toolCallId: `${id}_call`,
  assistant: { slug: 'skills', name: 'Skills Agent' },
  conversationId: 'conv_1',
  title: 'Build a skill'
});

describe('flattenItems', () => {
  it('maps explore operations to read and search steps with parsed outputs', () => {
    let entries = flattenItems([
      read('r1', '/project/sandbox/repo/src/index.ts'),
      grep('g1', 'foo')
    ]);
    let steps = entries.map(entry => (entry.type == 'step' ? entry.step : null)) as Step[];

    expect(steps[0]).toMatchObject({
      kind: 'read',
      path: 'src/index.ts',
      fromLine: 1,
      toLine: 40,
      preview: 'hello'
    });
    expect(steps[1]).toMatchObject({
      kind: 'search',
      pattern: 'foo',
      path: 'src',
      matches: 2,
      hits: [{ location: 'a.ts:3', text: 'foo()' }]
    });
  });

  it('marks shell commands with a non-zero exit code as failed', () => {
    let [entry] = flattenItems([shell('s1', 1)]);
    expect(entry?.type == 'step' && entry.step.status).toBe('failed');
  });

  it('drops todos and questions when the capability is disabled', () => {
    let items = [todos('t'), question('q', 'completed'), message('m', 'done')];

    expect(flattenItems(items, { todos: false, questions: false }).map(e => e.type)).toEqual([
      'message'
    ]);
    expect(flattenItems(items).map(e => e.type)).toEqual(['step', 'question', 'message']);
  });

  it('skips user messages and empty completed reasoning', () => {
    let entries = flattenItems([
      {
        id: 'u',
        type: 'message',
        status: 'completed',
        message: { role: 'user', parts: [{ type: 'text', text: 'hi' }] }
      },
      { id: 'r', type: 'reasoning', status: 'completed', text: '  ' }
    ]);
    expect(entries).toEqual([]);
  });
});

describe('segment and summarize', () => {
  it('groups consecutive steps and breaks on messages', () => {
    let segments = segment(
      flattenItems([read('r1', 'a.ts'), read('r2', 'b.ts'), message('m', 'hi'), shell('s', 0)])
    );

    expect(segments.map(s => s.type)).toEqual(['group', 'message', 'group']);
    expect(segments[0]?.type == 'group' && segments[0].steps.length).toBe(2);
  });

  it('summarizes a group of steps', () => {
    let [group] = segment(
      flattenItems([read('r1', 'a.ts'), grep('g', 'x'), shell('s', 0), edit('e', 'a.ts')])
    );
    if (group?.type != 'group') throw new Error('expected group');

    expect(summarize(group.steps)).toBe(
      'Explored 1 file, 1 search, ran 1 command, edited 1 file'
    );
  });

  it('ignores failed writes in the summary', () => {
    let [group] = segment(flattenItems([edit('e', 'a.ts', 'failed'), shell('s', 0)]));
    if (group?.type != 'group') throw new Error('expected group');
    expect(summarize(group.steps)).toBe('Ran 1 command');
  });
});

describe('buildTurnLayout', () => {
  it('shows the thinking row for a running turn with no busy items', () => {
    let layout = buildTurnLayout({
      turnId: 't',
      items: [read('r1', 'a.ts')],
      status: 'running',
      durationSeconds: 3
    });

    expect(layout).toMatchObject({
      kind: 'live',
      showThinking: true,
      thinkingLabel: 'Thinking'
    });
    expect(layout.kind == 'live' && layout.activeGroupId).toBe('g_r1:r1_op');
  });

  it('hides the thinking row while a message streams', () => {
    let layout = buildTurnLayout({
      turnId: 't',
      items: [message('m', 'Hel', 'running')],
      status: 'running',
      durationSeconds: 1
    });
    expect(layout.kind == 'live' && layout.showThinking).toBe(false);
  });

  it('folds work above the final message and pins handoffs', () => {
    let layout = buildTurnLayout({
      turnId: 't',
      items: [
        read('r1', 'a.ts'),
        message('m1', 'interim'),
        handoff('h'),
        message('m2', 'final')
      ],
      status: 'completed',
      durationSeconds: 41
    });
    if (layout.kind != 'done') throw new Error('expected done');

    expect(layout.fold).toMatchObject({
      id: 'w_t',
      label: 'Worked for 41s',
      meta: '1 step',
      defaultOpen: false
    });
    expect(layout.fold?.segments.map(s => s.type)).toEqual(['group', 'message']);
    expect(layout.finalMessage?.id).toBe('m2');
    expect(layout.pinned.map(s => s.type)).toEqual(['agent_handoff']);
  });

  it('opens the fold of a failed turn', () => {
    let layout = buildTurnLayout({
      turnId: 't',
      items: [shell('s', 1)],
      status: 'failed',
      durationSeconds: 75
    });
    expect(layout.kind == 'done' && layout.fold).toMatchObject({
      label: 'Failed after 1m 15s',
      failed: true,
      defaultOpen: true
    });
  });

  it('labels a turn whose question was dismissed', () => {
    let layout = buildTurnLayout({
      turnId: 't',
      items: [read('r', 'a.ts'), question('q', 'cancelled', true)],
      status: 'cancelled',
      durationSeconds: 8
    });
    if (layout.kind != 'done') throw new Error('expected done');

    expect(layout.questionDismissed).toBe(true);
    expect(layout.fold?.label).toBe('Worked for 8s · question dismissed');
  });

  it('opens everything when verbosity is all', () => {
    let layout = buildTurnLayout({
      turnId: 't',
      items: [read('r', 'a.ts'), message('m', 'final')],
      status: 'completed',
      durationSeconds: 2,
      verbosity: 'all'
    });
    expect(layout.kind == 'done' && layout.fold?.defaultOpen).toBe(true);
  });
});

describe('diff helpers', () => {
  it('computes a line diff', () => {
    expect(diffLines('a\nb', 'a\nc')).toEqual([
      { type: 'context', text: 'a' },
      { type: 'remove', text: 'b' },
      { type: 'add', text: 'c' }
    ]);
  });

  it('collapses long unchanged runs', () => {
    let lines = Array.from({ length: 20 }, (_, i) => ({
      type: 'context' as const,
      text: `${i}`
    }));
    let collapsed = collapseContext(lines);

    expect(collapsed).toHaveLength(7);
    expect(collapsed[3]).toEqual({ type: 'fold', text: '14 unchanged lines' });
  });

  it('aggregates changed files and skips failed writes', () => {
    expect(
      changedFiles([edit('e1', 'a.ts'), edit('e2', 'a.ts'), edit('e3', 'b.ts', 'failed')])
    ).toEqual([{ path: 'a.ts', kind: 'edit', add: 4, del: 2 }]);
  });
});

let subagent = (
  id: string,
  status: 'running' | 'completed' | 'failed',
  items: AssistantLiveStateItem[]
): AssistantLiveStateItem => ({
  id,
  type: 'subagent',
  status,
  toolCallId: `${id}_call`,
  agent: { name: 'explore' },
  task: `Task ${id}`,
  items,
  result: status == 'completed' ? 'Report' : undefined,
  error: status == 'failed' ? { message: 'Rate limited' } : undefined
});

let onlyGroup = (items: AssistantLiveStateItem[]) => {
  let segments = segment(flattenItems(items));
  expect(segments).toHaveLength(1);
  return segments[0] as GroupSegment;
};

describe('subagents', () => {
  it('nests inner steps and drops inner messages', () => {
    let [entry] = flattenItems([
      subagent('s1', 'completed', [read('r1', 'a.ts'), message('m1', 'done'), shell('sh1', 0)])
    ]);
    let step = entry?.type == 'step' ? entry.step : null;

    expect(step).toMatchObject({ kind: 'subagent', name: 'explore', result: 'Report' });
    expect(step?.kind == 'subagent' && step.steps.map(inner => inner.kind)).toEqual([
      'read',
      'shell'
    ]);
    expect(allSteps(step ? [step] : []).map(inner => inner.kind)).toEqual([
      'subagent',
      'read',
      'shell'
    ]);
  });

  it('never breaks the parent group', () => {
    let group = onlyGroup([
      read('r1', 'a.ts'),
      subagent('s1', 'completed', [message('m1', 'inner')]),
      subagent('s2', 'failed', []),
      read('r2', 'b.ts')
    ]);

    expect(group.steps.map(step => step.kind)).toEqual([
      'read',
      'subagent',
      'subagent',
      'read'
    ]);
    expect(summarize(group.steps)).toBe('Ran 2 agents, explored 2 files');
    expect(groupFailedCount(group)).toBe(1);
  });

  it('labels parallel runs and the current action of a single runner', () => {
    let parallel = onlyGroup([
      subagent('s1', 'running', []),
      subagent('s2', 'running', [read('r1', 'a.ts')])
    ]);
    expect(groupRunningLabel(parallel)).toBe('Running 2 agents in parallel');

    let single = onlyGroup([
      subagent('s1', 'completed', []),
      subagent('s2', 'running', [shell('sh1', 0)])
    ]);
    expect(groupRunningLabel(single)).toBe('Running Explore: Task s2');

    let runner = single.steps[1];
    expect(runner?.kind == 'subagent' && subagentCurrentLabel(runner)).toBe('Thinking');
  });

  it('includes subagent edits in changed files', () => {
    expect(changedFiles([subagent('s1', 'completed', [edit('e1', 'a.ts')])])).toEqual([
      { path: 'a.ts', kind: 'edit', add: 2, del: 1 }
    ]);
  });
});

describe('dock helpers', () => {
  it('finds the latest todos and the pending question', () => {
    let items = [todos('t'), question('q1', 'completed'), question('q2', 'waiting_for_user')];
    expect(latestTodos(items)?.length).toBe(2);
    expect(pendingQuestion(items)?.id).toBe('q2');
  });

  it('formats durations', () => {
    expect(formatDuration(9)).toBe('9s');
    expect(formatDuration(125)).toBe('2m 05s');
  });
});

let approvalTool = (decision?: 'approve' | 'deny'): AssistantLiveStateItem =>
  ({
    id: 'tool_1',
    type: 'tool',
    tool: { key: 'deleteThing', name: 'Delete thing' },
    calls: [
      {
        id: 'call_1',
        status: decision == 'deny' ? 'failed' : decision ? 'completed' : 'waiting_for_user',
        input: { id: 'thing_1' },
        error: decision == 'deny' ? { message: 'Denied' } : undefined,
        approval: {
          approvalId: 'approval_call_1',
          operationKey: 'things.delete',
          group: 'things',
          title: 'Delete thing',
          method: 'DELETE',
          path: '/things/:id',
          effect: 'destructive',
          input: { id: 'thing_1' },
          ...(decision ? { decision } : {})
        }
      }
    ]
  }) as unknown as AssistantLiveStateItem;

describe('approvals', () => {
  it('turns an open approval into a break entry', () => {
    let entries = flattenItems([approvalTool()]);

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ type: 'approval', call: { id: 'call_1' } });
    expect(pendingApprovals([approvalTool()])).toHaveLength(1);
  });

  it('shows a denied call as cancelled without an error', () => {
    let [entry] = flattenItems([approvalTool('deny')]);

    expect(entry).toMatchObject({
      type: 'step',
      step: { kind: 'tool', status: 'cancelled', decision: 'deny', title: 'Delete thing' }
    });
    expect(entry?.type == 'step' && entry.step.kind == 'tool' && entry.step.error).toBeFalsy();
    expect(pendingApprovals([approvalTool('deny')])).toHaveLength(0);
  });
});
