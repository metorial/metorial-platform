export type MessagePart =
  | {
      type: 'text';
      text: string;
    }
  | {
      type: 'file';
      data: string;
      encoding: 'base64' | 'utf-8';
      filename?: string;
      mediaType: string;
    }
  | MessageAttachmentPart;

export type AttachmentKind = 'text' | 'image';

export type MessageAttachmentPart = {
  type: 'attachment';
  attachmentId: string;
  name: string;
  mediaType: string;
  kind: AttachmentKind;
  size: number;
};

export type InputMessagePart =
  Exclude<MessagePart, MessageAttachmentPart> | { type: 'attachment'; attachmentId: string };

export type InputMessage = {
  parts: InputMessagePart[];
};

export type ItemStatus =
  'pending' | 'running' | 'waiting_for_user' | 'completed' | 'failed' | 'cancelled';

export type ItemTiming = {
  startedAt?: string;
  completedAt?: string;
};

export type TodoStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';

export type Todo = {
  id: string;
  content: string;
  status: TodoStatus;
};

export type QuestionOption = {
  id: string;
  label: string;
  description?: string;
};

export type Question = {
  id: string;
  title: string;
  description?: string;
  options?: QuestionOption[];
  multiSelect: boolean;
  allowOther: boolean;
};

export type QuestionAnswer =
  | {
      optionIds: string[];
      other?: string;
    }
  | {
      skipped: true;
    };

export type Message = {
  role: 'user' | 'assistant' | 'system';
  parts: MessagePart[];
};

export type ToolApprovalState = {
  approvalId: string;
  operationKey: string;
  group: string;
  title: string;
  method: string;
  path: string;
  effect: 'read' | 'write' | 'destructive';
  input: unknown;
  decision?: 'approve' | 'deny';
  reason?: string;
};

export type ToolCallState = {
  id: string;
  input: unknown;
  output?: unknown;
  error?: { message: string };
  status: ItemStatus;
  handoff?: {
    title: string;
    description?: string;
  };
  approval?: ToolApprovalState;
};

export type FileExploreOperation = (
  | {
      type: 'read';
      path: string;
    }
  | {
      type: 'explore';
      path: string | null;
      pattern?: string;
    }
) & {
  id: string;
  input: unknown;
  output?: unknown;
  error?: { message: string };
  status: ItemStatus;
};

export type FileWriteChange =
  | {
      type: 'insert';
      line: number;
      content: string[];
    }
  | {
      type: 'replace';
      oldString: string;
      newString: string;
      replaceAll: boolean;
    }
  | {
      type: 'delete';
      line?: number;
      count?: number;
    };

export type WebSearchResult = {
  title: string;
  url: string;
  description?: string;
  category?: string;
};

export type WebOperation = (
  | {
      type: 'search';
      query: string;
      country?: string;
      searchType?: string;
      results?: WebSearchResult[];
    }
  | {
      type: 'fetch';
      url: string;
      title?: string;
      content?: string;
    }
) & {
  id: string;
  input: unknown;
  output?: unknown;
  error?: { message: string };
  status: ItemStatus;
};

export type DocumentEditOperationKind =
  'replace' | 'insert_before' | 'insert_after' | 'delete';

export type DocumentEditOperation = {
  kind: DocumentEditOperationKind;
  target: string;
  targetEnd?: string;
  ref?: string;
  refEnd?: string;
  content: string;
  finished: boolean;
  error?: string;
};

export type DocumentEditReview = 'direct' | 'pending';

export type SkillWorkspaceChange = {
  op: 'create' | 'modify' | 'delete' | 'move';
  path: string;
  fromPath?: string;
  kind: 'document' | 'file' | 'directory';
  status: 'committed' | 'failed';
  error?: string;
  storeItemId?: string;
};

export type StateItem = {
  id: string;
} & ItemTiming &
  (
    | {
        type: 'tool';
        tool: { key: string; name: string; provider?: string };
        calls: ToolCallState[];
      }
    | {
        type: 'files/explore';
        operations: FileExploreOperation[];
      }
    | {
        type: 'files/write';
        status: ItemStatus;
        toolCallId: string;
        operation: 'write' | 'edit' | 'delete';
        path: string;
        input: unknown;
        output?: unknown;
        error?: { message: string };
        changes: FileWriteChange;
      }
    | {
        type: 'shell';
        status: ItemStatus;
        toolCallId: string;
        command: string;
        stdout: string;
        stderr: string;
        exitCode: number | null;
        input: unknown;
        output?: unknown;
        error?: { message: string };
      }
    | {
        type: 'web';
        operations: WebOperation[];
      }
    | {
        type: 'message';
        status: ItemStatus;
        message: Message;
      }
    | {
        type: 'reasoning';
        status: ItemStatus;
        text: string;
      }
    | {
        type: 'compaction';
        status: ItemStatus;
        reason?: 'overflow' | 'manual';
        summary?: string;
        tokensBefore?: number;
        tokensAfter?: number;
        tokensRemoved?: number;
        messagesRemoved?: number;
      }
    | {
        type: 'todos';
        toolCallId: string;
        todos: Todo[];
      }
    | {
        type: 'question';
        status: ItemStatus;
        toolCallId: string;
        toolName: string;
        questions: Question[];
        answers?: Record<string, QuestionAnswer>;
        dismissed?: boolean;
      }
    | {
        type: 'agent_handoff';
        status: ItemStatus;
        toolCallId: string;
        assistant: { slug: string; name: string };
        conversationId?: string;
        title: string;
        description?: string;
        error?: { message: string };
      }
    | {
        type: 'subagent';
        status: ItemStatus;
        toolCallId: string;
        agent: { name: string };
        task: string;
        items: StateItem[];
        result?: string;
        error?: { message: string };
      }
    | {
        type: 'tool_search';
        toolCallId: string;
        status: ItemStatus;
        query: string;
        results: string[];
      }
    | {
        type: 'document/edit';
        toolCallId: string;
        documentId: string;
        status: ItemStatus;
        review: DocumentEditReview;
        operations: DocumentEditOperation[];
        output?: unknown;
        error?: { message: string };
      }
    | {
        type: 'skill/changes';
        changes: SkillWorkspaceChange[];
      }
    | {
        type: 'error';
        error: {
          message: string;
        };
      }
  );

export interface State {
  items: StateItem[];
}

export type MessageSerializedContent = {
  b: 'ai-sdk-1';
  messages: [number, unknown][];
};

export type RunUsage = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
};

export type RunCost = RunUsage & {
  inputCost: number;
  outputCost: number;
  totalCost: number;
  source?: 'gateway' | 'estimate';
};

export type RunMetadata = {
  startedAt?: string;
  completedAt?: string;
  failedAt?: string;
  durationMs?: number;
  activeDurationMs?: number;
  cancelledAt?: string;
  finalSnapshotIndex?: number;
  usage?: RunUsage;
  usageEvents?: ({ eventType: string } & RunUsage)[];
  compactions?: Extract<StateItem, { type: 'compaction' }>[];
  refused?: boolean;
  costUsd?: number;
  error?: {
    message: string;
  };
};

export type SubspaceMcpToolList = {
  tools: Array<{
    name: string;
    title?: string;
    description?: string;
    inputSchema: Record<string, unknown>;
    annotations?: Record<string, unknown>;
    _meta?: Record<string, unknown>;
  }>;
  nextCursor?: string;
};
