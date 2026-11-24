import type {
  ItemStatus,
  Question,
  State,
  StateItem,
  ToolApprovalState
} from '@metorial/module-product-assistant';

export type SlackTaskStatus = 'pending' | 'in_progress' | 'complete' | 'error';

export type SlackTask = {
  id: string;
  title: string;
  status: SlackTaskStatus;
};

export type PendingApproval = Pick<
  ToolApprovalState,
  'title' | 'method' | 'path' | 'effect' | 'input'
> & {
  toolCallId: string;
};

export type PendingQuestion = {
  toolCallId: string;
  questions: Question[];
};

export type RenderedState = {
  text: string;
  tasks: SlackTask[];
  approvals: PendingApproval[];
  questions: PendingQuestion[];
  handoffToolCallIds: string[];
  errors: string[];
};

let TASK_TITLE_MAX = 120;

let truncate = (value: string, max: number) =>
  value.length > max ? `${value.slice(0, max - 1)}…` : value;

let taskStatus = (status: ItemStatus): SlackTaskStatus => {
  if (status == 'running') return 'in_progress';
  if (status == 'completed') return 'complete';
  if (status == 'failed' || status == 'cancelled') return 'error';
  return 'pending';
};

let hostname = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
};

let pushTask = (tasks: SlackTask[], id: string, title: string, status: ItemStatus) => {
  tasks.push({
    id,
    title: truncate(title.replace(/\s+/g, ' ').trim(), TASK_TITLE_MAX),
    status: taskStatus(status)
  });
};

let collect = (items: StateItem[], result: RenderedState, nested: boolean) => {
  for (let item of items) {
    switch (item.type) {
      case 'message': {
        if (nested || item.message.role != 'assistant') break;

        let text = item.message.parts
          .map(part => (part.type == 'text' ? part.text : ''))
          .join('')
          .trim();
        if (text) result.text = result.text ? `${result.text}\n\n${text}` : text;
        break;
      }

      case 'tool': {
        for (let call of item.calls) {
          pushTask(result.tasks, call.id, call.approval?.title ?? item.tool.name, call.status);

          if (nested || call.status != 'waiting_for_user') continue;

          if (call.approval && !call.approval.decision) {
            result.approvals.push({
              toolCallId: call.id,
              title: call.approval.title,
              method: call.approval.method,
              path: call.approval.path,
              effect: call.approval.effect,
              input: call.approval.input
            });
          } else if (call.handoff) {
            result.handoffToolCallIds.push(call.id);
          }
        }
        break;
      }

      case 'files/explore': {
        for (let operation of item.operations) {
          let title =
            operation.type == 'read'
              ? `Reading ${operation.path}`
              : `Searching ${operation.pattern ?? operation.path ?? 'files'}`;
          pushTask(result.tasks, operation.id, title, operation.status);
        }
        break;
      }

      case 'files/write': {
        let verb =
          item.operation == 'delete'
            ? 'Deleting'
            : item.operation == 'edit'
              ? 'Editing'
              : 'Writing';
        pushTask(result.tasks, item.toolCallId, `${verb} ${item.path}`, item.status);
        break;
      }

      case 'shell': {
        pushTask(result.tasks, item.toolCallId, `Running \`${item.command}\``, item.status);
        break;
      }

      case 'web': {
        for (let operation of item.operations) {
          let title =
            operation.type == 'search'
              ? `Searching the web for “${operation.query}”`
              : `Reading ${hostname(operation.url)}`;
          pushTask(result.tasks, operation.id, title, operation.status);
        }
        break;
      }

      case 'tool_search': {
        pushTask(result.tasks, item.toolCallId, 'Looking for tools', item.status);
        break;
      }

      case 'subagent': {
        pushTask(
          result.tasks,
          item.toolCallId,
          `${item.agent.name}: ${item.task}`,
          item.status
        );
        collect(item.items, result, true);
        break;
      }

      case 'agent_handoff': {
        pushTask(result.tasks, item.toolCallId, item.title, item.status);
        if (!nested && item.status == 'waiting_for_user') {
          result.handoffToolCallIds.push(item.toolCallId);
        }
        break;
      }

      case 'document/edit': {
        pushTask(result.tasks, item.toolCallId, 'Editing a document', item.status);
        break;
      }

      case 'skill/changes': {
        let failed = item.changes.some(change => change.status == 'failed');
        pushTask(
          result.tasks,
          item.id,
          'Updating skill files',
          failed ? 'failed' : 'completed'
        );
        break;
      }

      case 'question': {
        if (!nested && item.status == 'waiting_for_user') {
          result.questions.push({ toolCallId: item.toolCallId, questions: item.questions });
        }
        break;
      }

      case 'error': {
        if (!nested) result.errors.push(item.error.message);
        break;
      }
    }
  }
};

export let renderState = (state: State | null | undefined): RenderedState => {
  let result: RenderedState = {
    text: '',
    tasks: [],
    approvals: [],
    questions: [],
    handoffToolCallIds: [],
    errors: []
  };

  if (state?.items) collect(state.items, result, false);

  return result;
};

export let currentTaskTitle = (tasks: SlackTask[]) =>
  [...tasks].reverse().find(task => task.status == 'in_progress')?.title ?? null;
