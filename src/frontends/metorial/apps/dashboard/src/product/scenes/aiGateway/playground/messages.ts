import type { CompletionToolCall, CompletionUsage } from './completion';
import type { PlaygroundError } from './errors';
import type { PlaygroundImage, PlaygroundTurn } from './request';

export type PlaygroundUserMessage = {
  id: string;
  role: 'user';
  text: string;
  images: PlaygroundImage[];
};

export type PlaygroundReplyStatus = 'pending' | 'streaming' | 'done' | 'cancelled' | 'error';

export type PlaygroundAssistantMessage = {
  id: string;
  role: 'assistant';
  status: PlaygroundReplyStatus;
  requestedModel: string;
  text: string;
  reasoning: string;
  toolCalls: CompletionToolCall[];
  finishReason: string | null;
  requestId: string | null;
  servedModel: string | null;
  provider: string | null;
  cache: { status: string; ageSeconds: number | null } | null;
  usage: CompletionUsage | null;
  timeToFirstTokenMs: number | null;
  totalMs: number | null;
  error: PlaygroundError | null;
};

export type PlaygroundMessage = PlaygroundUserMessage | PlaygroundAssistantMessage;

let counter = 0;

export let generateMessageId = () =>
  `msg_${Date.now().toString(36)}_${(counter++).toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

export let createUserMessage = (text: string, images: PlaygroundImage[] = []) =>
  ({ id: generateMessageId(), role: 'user', text, images }) satisfies PlaygroundUserMessage;

export let createAssistantMessage = (requestedModel: string): PlaygroundAssistantMessage => ({
  id: generateMessageId(),
  role: 'assistant',
  status: 'pending',
  requestedModel,
  text: '',
  reasoning: '',
  toolCalls: [],
  finishReason: null,
  requestId: null,
  servedModel: null,
  provider: null,
  cache: null,
  usage: null,
  timeToFirstTokenMs: null,
  totalMs: null,
  error: null
});

export let isReplyActive = (message: PlaygroundMessage) =>
  message.role == 'assistant' &&
  (message.status == 'pending' || message.status == 'streaming');

export let toTurns = (messages: PlaygroundMessage[]): PlaygroundTurn[] =>
  messages.flatMap((message): PlaygroundTurn[] => {
    if (message.role == 'user') {
      return [{ role: 'user', text: message.text, images: message.images }];
    }

    if (message.status == 'error' || !message.text) return [];
    return [{ role: 'assistant', text: message.text }];
  });

export let fromTurns = (turns: PlaygroundTurn[], model: string): PlaygroundMessage[] =>
  turns.map(turn =>
    turn.role == 'user'
      ? createUserMessage(turn.text, turn.images ?? [])
      : { ...createAssistantMessage(model), status: 'done', text: turn.text }
  );

export let normalizeRestoredMessages = (messages: PlaygroundMessage[]) =>
  messages.map(message =>
    isReplyActive(message) ? { ...message, status: 'cancelled' as const } : message
  );
