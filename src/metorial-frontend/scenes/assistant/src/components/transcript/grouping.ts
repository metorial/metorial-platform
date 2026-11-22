import type { AssistantLiveStateItem } from '@metorial/state';

export type StateItemOf<T extends AssistantLiveStateItem['type']> = Extract<
  AssistantLiveStateItem,
  { type: T }
>;

export type StepStatus = 'running' | 'completed' | 'failed' | 'cancelled';

export type WriteChanges = StateItemOf<'files/write'>['changes'];
export type ToolCall = StateItemOf<'tool'>['calls'][number];
export type ApprovalDecision = 'approve' | 'deny';
export type DocumentOperation = StateItemOf<'document/edit'>['operations'][number];
export type SkillFileChange = StateItemOf<'skill/changes'>['changes'][number];

export type Step = { id: string; status: StepStatus } & (
  | { kind: 'read'; path: string; fromLine?: number; toLine?: number; preview?: string }
  | {
      kind: 'search';
      pattern: string;
      path: string | null;
      matches?: number;
      hits?: { location: string; text: string }[];
    }
  | { kind: 'list'; path: string; count?: number; entries?: string[] }
  | {
      kind: 'shell';
      command: string;
      stdout: string;
      stderr: string;
      exitCode: number | null;
    }
  | { kind: 'edit' | 'create' | 'delete'; path: string; changes: WriteChanges }
  | {
      kind: 'web_search';
      query: string;
      results?: { title: string; url: string }[];
    }
  | { kind: 'web_fetch'; url: string; title?: string; content?: string }
  | {
      kind: 'tool';
      name: string;
      title?: string;
      provider?: string;
      input: unknown;
      output?: unknown;
      error?: string;
      decision?: ApprovalDecision;
    }
  | { kind: 'tool_search'; query: string; results: string[] }
  | {
      kind: 'document_edit';
      review: StateItemOf<'document/edit'>['review'];
      operations: DocumentOperation[];
      error?: string;
    }
  | { kind: 'skill_changes'; changes: SkillFileChange[] }
  | { kind: 'reasoning'; seconds?: number; text: string }
  | { kind: 'todo'; count: number }
  | {
      kind: 'subagent';
      name: string;
      task: string;
      steps: Step[];
      result?: string;
      error?: string;
      seconds?: number;
    }
);

export type StepKind = Step['kind'];

export type BreakEntry =
  | { type: 'message'; id: string; item: StateItemOf<'message'> }
  | { type: 'question'; id: string; item: StateItemOf<'question'> }
  | { type: 'approval'; id: string; item: StateItemOf<'tool'>; call: ToolCall }
  | { type: 'agent_handoff'; id: string; item: StateItemOf<'agent_handoff'> }
  | { type: 'compaction'; id: string; item: StateItemOf<'compaction'> }
  | { type: 'error'; id: string; item: StateItemOf<'error'> };

export type Entry = { type: 'step'; id: string; step: Step } | BreakEntry;

export type GroupSegment = { type: 'group'; id: string; steps: Step[] };

export type Segment = GroupSegment | BreakEntry;

export type TurnStatus = 'running' | 'waiting' | 'completed' | 'failed' | 'cancelled';

export type Verbosity = 'summary' | 'all';

export type AgentCapabilities = {
  todos: boolean;
  questions: boolean;
};

export let PINNED = new Set<Segment['type']>(['agent_handoff']);

export let plural = (n: number, word: string, pluralWord?: string) =>
  `${n} ${n === 1 ? word : (pluralWord ?? `${word}s`)}`;

let capFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export let formatDuration = (seconds: number) => {
  let s = Math.max(0, Math.round(seconds));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
};

export let splitPath = (path: string) => {
  let i = path.lastIndexOf('/');
  return i < 0 ? (['', path] as const) : ([path.slice(0, i), path.slice(i + 1)] as const);
};

let sandboxPrefixes = [
  '/project/sandbox/repo/',
  '/project/sandbox/',
  '/project/',
  '/workspace/'
];

export let displayPath = (path: string | null | undefined) => {
  if (!path) return '';
  for (let prefix of sandboxPrefixes) {
    if (path.startsWith(prefix)) return path.slice(prefix.length);
  }
  return path;
};

let toStepStatus = (status: string | undefined): StepStatus => {
  if (status == 'running' || status == 'pending' || status == 'waiting_for_user') {
    return 'running';
  }
  if (status == 'failed') return 'failed';
  if (status == 'cancelled') return 'cancelled';
  return 'completed';
};

export let isOpenApproval = (call: ToolCall) =>
  call.status == 'waiting_for_user' && !!call.approval && !call.approval.decision;

let toolLabels: Record<string, { running: string; done: string }> = {
  read_document: { running: 'Reading document', done: 'Read document' },
  update_skill_metadata: { running: 'Updating skill details', done: 'Updated skill details' },
  write_client_description: {
    running: 'Writing client description',
    done: 'Wrote client description'
  }
};

let toolStep = (item: StateItemOf<'tool'>, call: ToolCall): Step => {
  let decision = call.approval?.decision;
  let label = toolLabels[item.tool.key];
  let running = call.status == 'running' || call.status == 'pending';

  return {
    id: `${item.id}:${call.id}`,
    status: decision == 'deny' ? 'cancelled' : toStepStatus(call.status),
    kind: 'tool',
    name: item.tool.name,
    title:
      call.approval?.title ?? (label ? (running ? label.running : label.done) : undefined),
    provider: item.tool.provider,
    input: call.input,
    output: unwrapToolOutput(call.output),
    error: decision == 'deny' ? undefined : call.error?.message,
    decision
  };
};

export let unwrapToolOutput = (value: unknown): unknown => {
  if (!Array.isArray(value)) return value;

  let text = value
    .map(block => {
      let record = asRecord(block);
      return record?.type == 'text' && typeof record.text == 'string' ? record.text : null;
    })
    .filter((part): part is string => part != null);
  if (!text.length) return value;

  let combined = text.join('');
  try {
    return JSON.parse(combined);
  } catch {
    return combined;
  }
};

let asRecord = (value: unknown) =>
  value && typeof value == 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

let numberField = (value: unknown, key: string) => {
  let field = asRecord(value)?.[key];
  return typeof field == 'number' ? field : undefined;
};

let stringField = (value: unknown, key: string) => {
  let field = asRecord(value)?.[key];
  return typeof field == 'string' ? field : undefined;
};

let secondsBetween = (start?: string, end?: string) => {
  if (!start || !end) return undefined;
  let ms = new Date(end).getTime() - new Date(start).getTime();
  return Number.isFinite(ms) && ms >= 0 ? Math.max(1, Math.round(ms / 1000)) : undefined;
};

let exploreStep = (
  item: StateItemOf<'files/explore'>,
  op: StateItemOf<'files/explore'>['operations'][number]
): Step => {
  let base = { id: `${item.id}:${op.id}`, status: toStepStatus(op.status) };

  if (op.type == 'read') {
    return {
      ...base,
      kind: 'read',
      path: displayPath(op.path),
      fromLine: numberField(op.output, 'fromLine'),
      toLine: numberField(op.output, 'toLine'),
      preview: stringField(op.output, 'content')
    };
  }

  if (op.pattern) {
    let matches = asRecord(op.output)?.matches;
    return {
      ...base,
      kind: 'search',
      pattern: op.pattern,
      path: op.path ? displayPath(op.path) : null,
      matches: numberField(op.output, 'matchCount'),
      hits: Array.isArray(matches)
        ? matches.slice(0, 20).map(match => ({
            location: `${stringField(match, 'file') ?? ''}:${numberField(match, 'line') ?? ''}`,
            text: stringField(match, 'content') ?? ''
          }))
        : undefined
    };
  }

  let entries = asRecord(op.output)?.entries;
  return {
    ...base,
    kind: 'list',
    path: displayPath(op.path) || '.',
    count: numberField(op.output, 'totalCount'),
    entries: Array.isArray(entries)
      ? entries.map(entry =>
          stringField(entry, 'type') == 'directory'
            ? `${stringField(entry, 'name')}/`
            : (stringField(entry, 'name') ?? '')
        )
      : undefined
  };
};

let webStep = (
  item: StateItemOf<'web'>,
  op: StateItemOf<'web'>['operations'][number]
): Step => {
  let base = { id: `${item.id}:${op.id}`, status: toStepStatus(op.status) };

  if (op.type == 'search') {
    return {
      ...base,
      kind: 'web_search',
      query: op.query,
      results: op.results?.map(result => ({ title: result.title, url: result.url }))
    };
  }

  return { ...base, kind: 'web_fetch', url: op.url, title: op.title, content: op.content };
};

export let flattenItems = (
  items: AssistantLiveStateItem[],
  capabilities: AgentCapabilities = { todos: true, questions: true }
): Entry[] => {
  let entries: Entry[] = [];
  let pushStep = (step: Step) => entries.push({ type: 'step', id: step.id, step });

  for (let item of items) {
    switch (item.type) {
      case 'files/explore':
        item.operations.forEach(op => pushStep(exploreStep(item, op)));
        break;

      case 'web':
        item.operations.forEach(op => pushStep(webStep(item, op)));
        break;

      case 'tool':
        item.calls.forEach(call => {
          if (isOpenApproval(call)) {
            entries.push({ type: 'approval', id: `${item.id}:${call.id}`, item, call });
            return;
          }
          pushStep(toolStep(item, call));
        });
        break;

      case 'tool_search':
        pushStep({
          id: item.id,
          status: toStepStatus(item.status),
          kind: 'tool_search',
          query: item.query,
          results: item.results
        });
        break;

      case 'document/edit':
        pushStep({
          id: item.id,
          status: toStepStatus(item.status),
          kind: 'document_edit',
          review: item.review,
          operations: item.operations,
          error: item.error?.message
        });
        break;

      case 'skill/changes':
        if (!item.changes.length) break;
        pushStep({
          id: item.id,
          status: item.changes.some(change => change.status == 'failed')
            ? 'failed'
            : 'completed',
          kind: 'skill_changes',
          changes: item.changes
        });
        break;

      case 'files/write':
        pushStep({
          id: item.id,
          status: toStepStatus(item.status),
          kind:
            item.operation == 'write'
              ? 'create'
              : item.operation == 'delete'
                ? 'delete'
                : 'edit',
          path: displayPath(item.path),
          changes: item.changes
        });
        break;

      case 'shell':
        pushStep({
          id: item.id,
          status:
            item.status == 'completed' && item.exitCode != null && item.exitCode != 0
              ? 'failed'
              : toStepStatus(item.status),
          kind: 'shell',
          command: item.command,
          stdout: item.stdout,
          stderr: item.stderr,
          exitCode: item.exitCode
        });
        break;

      case 'reasoning':
        if (item.status != 'running' && !item.text.trim()) break;
        pushStep({
          id: item.id,
          status: toStepStatus(item.status),
          kind: 'reasoning',
          seconds: secondsBetween(item.startedAt, item.completedAt),
          text: item.text
        });
        break;

      case 'todos':
        if (!capabilities.todos) break;
        pushStep({ id: item.id, status: 'completed', kind: 'todo', count: item.todos.length });
        break;

      case 'question':
        if (!capabilities.questions) break;
        entries.push({ type: 'question', id: item.id, item });
        break;

      case 'message':
        if (item.message.role != 'assistant') break;
        entries.push({ type: 'message', id: item.id, item });
        break;

      case 'subagent':
        pushStep({
          id: item.id,
          status: toStepStatus(item.status),
          kind: 'subagent',
          name: item.agent.name,
          task: item.task,
          steps: flattenItems(item.items, { todos: false, questions: false }).flatMap(entry =>
            entry.type == 'step' ? [entry.step] : []
          ),
          result: item.result,
          error: item.error?.message,
          seconds: secondsBetween(item.startedAt, item.completedAt)
        });
        break;

      case 'agent_handoff':
      case 'compaction':
      case 'error':
        entries.push({ type: item.type, id: item.id, item } as BreakEntry);
        break;
    }
  }

  return entries;
};

export let allSteps = (steps: Step[]): Step[] =>
  steps.flatMap(step => (step.kind == 'subagent' ? [step, ...allSteps(step.steps)] : [step]));

export let allItems = (items: AssistantLiveStateItem[]): AssistantLiveStateItem[] =>
  items.flatMap(item => (item.type == 'subagent' ? [item, ...allItems(item.items)] : [item]));

export let segment = (entries: Entry[]): Segment[] => {
  let segments: Segment[] = [];
  let group: GroupSegment | null = null;

  for (let entry of entries) {
    if (entry.type != 'step') {
      group = null;
      segments.push(entry);
      continue;
    }

    if (!group) {
      group = { type: 'group', id: `g_${entry.id}`, steps: [] };
      segments.push(group);
    }
    group.steps.push(entry.step);
  }

  return segments;
};

export let summarize = (steps: Step[]) => {
  let reads = new Set<string>();
  let edited = new Set<string>();
  let searches = 0;
  let lists = 0;
  let shells = 0;
  let created = 0;
  let deleted = 0;
  let web = 0;
  let pages = 0;
  let thought = 0;
  let todo = 0;
  let agents = 0;
  let toolSearches = 0;
  let documentEdits = 0;
  let drafts = 0;
  let skillFiles = 0;
  let tools = new Map<string, number>();

  for (let step of steps) {
    if (step.kind == 'subagent') agents++;
    if (
      step.status == 'failed' &&
      (step.kind == 'edit' || step.kind == 'create' || step.kind == 'delete')
    ) {
      continue;
    }

    if (step.kind == 'read') reads.add(step.path);
    if (step.kind == 'search') searches++;
    if (step.kind == 'list') lists++;
    if (step.kind == 'shell') shells++;
    if (step.kind == 'edit') edited.add(step.path);
    if (step.kind == 'create') created++;
    if (step.kind == 'delete') deleted++;
    if (step.kind == 'web_search') web++;
    if (step.kind == 'web_fetch') pages++;
    if (step.kind == 'reasoning') thought += step.seconds ?? 0;
    if (step.kind == 'todo') todo++;
    if (step.kind == 'tool_search') toolSearches++;
    if (step.kind == 'document_edit') {
      if (step.review == 'pending') drafts++;
      else documentEdits++;
    }
    if (step.kind == 'skill_changes') skillFiles += step.changes.length;
    if (step.kind == 'tool') {
      let key = step.provider ?? 'tool';
      tools.set(key, (tools.get(key) ?? 0) + 1);
    }
  }

  let parts: string[] = [];

  if (agents) parts.push(`ran ${plural(agents, 'agent')}`);

  let explore: string[] = [];
  if (reads.size) explore.push(plural(reads.size, 'file'));
  if (searches) explore.push(plural(searches, 'search', 'searches'));
  if (lists) explore.push(plural(lists, 'folder'));
  if (explore.length) parts.push(`explored ${explore.join(', ')}`);

  if (shells) parts.push(`ran ${plural(shells, 'command')}`);
  if (created) parts.push(`created ${plural(created, 'file')}`);
  if (edited.size) parts.push(`edited ${plural(edited.size, 'file')}`);
  if (deleted) parts.push(`deleted ${plural(deleted, 'file')}`);

  if (web) parts.push(`searched the web${pages ? ` and read ${plural(pages, 'page')}` : ''}`);
  else if (pages) parts.push(`read ${plural(pages, 'page')}`);

  if (toolSearches)
    parts.push(`searched tools ${toolSearches === 1 ? 'once' : `${toolSearches} times`}`);
  if (documentEdits)
    parts.push(`edited the document${documentEdits > 1 ? ` ${documentEdits} times` : ''}`);
  if (drafts) parts.push(`drafted ${plural(drafts, 'change')}`);
  if (skillFiles) parts.push(`saved ${plural(skillFiles, 'skill file')}`);

  for (let [provider, count] of tools) {
    parts.push(`${count} ${provider} ${count === 1 ? 'call' : 'calls'}`);
  }

  if (!parts.length && thought) parts.push(`thought for ${thought}s`);
  if (!parts.length && todo) parts.push('updated plan');

  return capFirst(parts.join(', ') || 'Worked');
};

export type GroupIcon = 'agent' | 'file' | 'terminal' | 'edit' | 'web' | 'plug';

let groupIconByKind: Partial<Record<StepKind, GroupIcon>> = {
  subagent: 'agent',
  read: 'file',
  search: 'file',
  list: 'file',
  shell: 'terminal',
  edit: 'edit',
  create: 'edit',
  delete: 'edit',
  web_search: 'web',
  web_fetch: 'web',
  tool: 'plug',
  tool_search: 'plug',
  document_edit: 'edit',
  skill_changes: 'edit'
};

export let groupIcons = (steps: Step[]) => {
  let icons: GroupIcon[] = [];
  for (let step of steps) {
    let icon = groupIconByKind[step.kind];
    if (icon && !icons.includes(icon)) icons.push(icon);
  }
  return icons.slice(0, 3);
};

let shortCommand = (command: string) =>
  command.length > 48 ? `${command.slice(0, 46)}…` : command;

let stripProtocol = (url: string) => url.replace(/^https?:\/\//, '');

export let stepVerb = (step: Step) => {
  let running = step.status == 'running';

  switch (step.kind) {
    case 'read':
      return running ? 'Reading' : 'Read';
    case 'search':
      return running ? 'Searching for' : 'Searched';
    case 'list':
      return running ? 'Listing' : 'Listed';
    case 'shell':
      return running ? 'Running' : 'Ran';
    case 'edit':
      return running ? 'Editing' : 'Edited';
    case 'create':
      return running ? 'Creating' : 'Created';
    case 'delete':
      return running ? 'Deleting' : 'Deleted';
    case 'web_search':
      return running ? 'Searching the web for' : 'Searched the web';
    case 'web_fetch':
      return running ? 'Reading' : 'Read';
    case 'tool':
      if (step.title) return step.title;
      return running ? `Calling ${step.name}` : step.name;
    case 'tool_search':
      return running ? 'Searching tools for' : 'Searched tools for';
    case 'document_edit':
      return step.review == 'pending'
        ? running
          ? 'Drafting changes'
          : 'Drafted changes'
        : running
          ? 'Editing document'
          : 'Edited document';
    case 'skill_changes':
      return 'Saved skill files';
    case 'reasoning':
      return running ? 'Thinking' : step.seconds ? `Thought for ${step.seconds}s` : 'Thought';
    case 'todo':
      return running ? 'Updating plan' : 'Updated plan';
    case 'subagent':
      return running ? `Running ${agentName(step.name)}:` : agentName(step.name);
  }
};

export let agentName = (name: string) => capFirst(name);

export let stepPlainTarget = (step: Step) => {
  switch (step.kind) {
    case 'read':
    case 'edit':
    case 'create':
    case 'delete':
      return splitPath(step.path)[1];
    case 'search':
      return step.pattern;
    case 'list':
      return step.path;
    case 'shell':
      return shortCommand(step.command);
    case 'web_search':
    case 'tool_search':
      return step.query;
    case 'web_fetch':
      return stripProtocol(step.url).split('/')[0] ?? '';
    case 'subagent':
      return step.task;
    default:
      return '';
  }
};

export let runningLabel = (step: Step) => {
  let target = stepPlainTarget(step);
  return `${stepVerb(step)}${target ? ` ${target}` : ''}`;
};

export let groupRunningStep = (group: GroupSegment) =>
  [...group.steps].reverse().find(step => step.status == 'running') ?? null;

export let groupParallelAgents = (group: GroupSegment) =>
  group.steps.filter(step => step.kind == 'subagent' && step.status == 'running').length;

export let groupRunningLabel = (group: GroupSegment) => {
  let parallel = groupParallelAgents(group);
  if (parallel > 1) return `Running ${parallel} agents in parallel`;

  let running = groupRunningStep(group);
  return running ? runningLabel(running) : null;
};

export let subagentCurrentLabel = (step: Extract<Step, { kind: 'subagent' }>) => {
  let current = [...step.steps].reverse().find(inner => inner.status == 'running');
  if (current) return runningLabel(current);
  return step.steps.length ? 'Thinking' : 'Starting';
};

export let groupFailedCount = (group: GroupSegment) =>
  group.steps.filter(step => step.status == 'failed').length;

export type LiveTurnLayout = {
  kind: 'live';
  segments: Segment[];
  activeGroupId: string | null;
  showThinking: boolean;
  thinkingLabel: string;
};

export type DoneTurnLayout = {
  kind: 'done';
  fold: {
    id: string;
    label: string;
    meta: string | null;
    failed: boolean;
    defaultOpen: boolean;
    segments: Segment[];
  } | null;
  finalMessage: StateItemOf<'message'> | null;
  pinned: Segment[];
  questionDismissed: boolean;
};

export type TurnLayout = LiveTurnLayout | DoneTurnLayout;

let isEntryBusy = (entry: Entry) => {
  if (entry.type == 'step') return entry.step.status == 'running';
  if (entry.type == 'question') return entry.item.status == 'waiting_for_user';
  if (entry.type == 'approval') return true;
  if (entry.type == 'message' || entry.type == 'agent_handoff' || entry.type == 'compaction') {
    return entry.item.status == 'running';
  }
  return false;
};

export let buildTurnLayout = (d: {
  turnId: string;
  items: AssistantLiveStateItem[];
  status: TurnStatus;
  durationSeconds: number;
  capabilities?: AgentCapabilities;
  verbosity?: Verbosity;
}): TurnLayout => {
  let entries = flattenItems(d.items, d.capabilities);
  let segments = segment(entries);
  let verbosity = d.verbosity ?? 'summary';

  if (d.status == 'running' || d.status == 'waiting') {
    let last = segments[segments.length - 1];
    let busy = entries.some(isEntryBusy);

    return {
      kind: 'live',
      segments,
      activeGroupId: last?.type == 'group' ? last.id : null,
      showThinking: d.status == 'running' && !busy,
      thinkingLabel: entries.length ? 'Thinking' : 'Working on your request'
    };
  }

  let lastSegment = segments[segments.length - 1];
  let finalIndex =
    d.status == 'completed' && lastSegment?.type == 'message' ? segments.length - 1 : -1;
  let foldSegments = segments.filter((s, i) => i !== finalIndex && !PINNED.has(s.type));
  let pinned = segments.filter(s => PINNED.has(s.type));

  let questionDismissed =
    d.status == 'cancelled' &&
    entries.some(entry => entry.type == 'question' && entry.item.dismissed);

  let fold: DoneTurnLayout['fold'] = null;

  if (foldSegments.length) {
    let duration = formatDuration(d.durationSeconds);
    let stepCount = entries.filter(
      entry => entry.type == 'step' && entry.step.kind != 'todo'
    ).length;
    let answered = entries.filter(
      entry => entry.type == 'question' && entry.item.status == 'completed'
    ).length;

    let label =
      d.status == 'failed'
        ? `Failed after ${duration}`
        : d.status == 'cancelled'
          ? questionDismissed
            ? `Worked for ${duration} · question dismissed`
            : `Stopped after ${duration}`
          : `Worked for ${duration}`;

    let meta = [
      stepCount ? plural(stepCount, 'step') : null,
      answered ? `${answered} answered` : null
    ]
      .filter(Boolean)
      .join(' · ');

    fold = {
      id: `w_${d.turnId}`,
      label,
      meta: meta || null,
      failed: d.status == 'failed',
      defaultOpen:
        verbosity == 'all' ||
        d.status == 'failed' ||
        (finalIndex < 0 && d.status == 'completed'),
      segments: foldSegments
    };
  }

  let finalSegment = finalIndex >= 0 ? segments[finalIndex] : null;

  return {
    kind: 'done',
    fold,
    finalMessage: finalSegment?.type == 'message' ? finalSegment.item : null,
    pinned,
    questionDismissed
  };
};

export let groupDefaultOpen = (d: { active: boolean; verbosity?: Verbosity }) =>
  d.active || d.verbosity == 'all';

export type DiffLine = { type: 'context' | 'add' | 'remove' | 'fold'; text: string };

let simpleDiff = (oldLines: string[], newLines: string[]): DiffLine[] => [
  ...oldLines.map(text => ({ type: 'remove' as const, text })),
  ...newLines.map(text => ({ type: 'add' as const, text }))
];

export let diffLines = (oldText: string, newText: string): DiffLine[] => {
  let oldLines = oldText ? oldText.split('\n') : [];
  let newLines = newText ? newText.split('\n') : [];

  if (oldLines.length * newLines.length > 120000) return simpleDiff(oldLines, newLines);

  let table = Array.from({ length: oldLines.length + 1 }, () =>
    new Array<number>(newLines.length + 1).fill(0)
  );

  for (let i = oldLines.length - 1; i >= 0; i--) {
    for (let j = newLines.length - 1; j >= 0; j--) {
      table[i]![j] =
        oldLines[i] == newLines[j]
          ? table[i + 1]![j + 1]! + 1
          : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }

  let lines: DiffLine[] = [];
  let i = 0;
  let j = 0;

  while (i < oldLines.length && j < newLines.length) {
    if (oldLines[i] == newLines[j]) {
      lines.push({ type: 'context', text: oldLines[i]! });
      i++;
      j++;
    } else if (table[i + 1]![j]! >= table[i]![j + 1]!) {
      lines.push({ type: 'remove', text: oldLines[i++]! });
    } else {
      lines.push({ type: 'add', text: newLines[j++]! });
    }
  }

  while (i < oldLines.length) lines.push({ type: 'remove', text: oldLines[i++]! });
  while (j < newLines.length) lines.push({ type: 'add', text: newLines[j++]! });

  return lines;
};

export let collapseContext = (lines: DiffLine[]) => {
  let collapsed: DiffLine[] = [];
  let i = 0;

  while (i < lines.length) {
    if (lines[i]!.type != 'context') {
      collapsed.push(lines[i++]!);
      continue;
    }

    let start = i;
    while (i < lines.length && lines[i]!.type == 'context') i++;
    let run = lines.slice(start, i);

    if (run.length <= 8) {
      collapsed.push(...run);
      continue;
    }

    collapsed.push(...run.slice(0, 3));
    collapsed.push({ type: 'fold', text: `${run.length - 6} unchanged lines` });
    collapsed.push(...run.slice(-3));
  }

  return collapsed;
};

export let writeDiff = (changes: WriteChanges): DiffLine[] | null => {
  if (changes.type == 'replace') return diffLines(changes.oldString, changes.newString);
  if (changes.type == 'insert') {
    return changes.content.map(text => ({ type: 'add' as const, text }));
  }
  return null;
};

export let writeStats = (changes: WriteChanges) => {
  let lines = writeDiff(changes);
  if (!lines) return { add: 0, del: changes.type == 'delete' ? (changes.count ?? 0) : 0 };

  return {
    add: lines.filter(line => line.type == 'add').length,
    del: lines.filter(line => line.type == 'remove').length
  };
};

export type ChangedFile = {
  path: string;
  kind: 'edit' | 'create' | 'delete';
  add: number;
  del: number;
};

export let changedFiles = (items: AssistantLiveStateItem[]): ChangedFile[] => {
  let files = new Map<string, ChangedFile>();

  for (let item of allItems(items)) {
    if (item.type != 'files/write' || item.status == 'failed') continue;

    let path = displayPath(item.path);
    let kind: ChangedFile['kind'] =
      item.operation == 'write' ? 'create' : item.operation == 'delete' ? 'delete' : 'edit';
    let stats = writeStats(item.changes);
    let file = files.get(path) ?? { path, kind, add: 0, del: 0 };

    file.add += stats.add;
    file.del += stats.del;
    if (kind == 'create') file.kind = 'create';
    files.set(path, file);
  }

  return [...files.values()];
};

export let latestTodos = (items: AssistantLiveStateItem[]) => {
  for (let i = items.length - 1; i >= 0; i--) {
    let item = items[i]!;
    if (item.type == 'todos') return item.todos;
  }
  return null;
};

export type PendingApproval = { item: StateItemOf<'tool'>; call: ToolCall };

export let pendingApprovals = (items: AssistantLiveStateItem[]): PendingApproval[] =>
  items.flatMap(item =>
    item.type == 'tool' ? item.calls.filter(isOpenApproval).map(call => ({ item, call })) : []
  );

export let pendingQuestion = (items: AssistantLiveStateItem[]) => {
  for (let i = items.length - 1; i >= 0; i--) {
    let item = items[i]!;
    if (item.type == 'question' && item.status == 'waiting_for_user') return item;
  }
  return null;
};
