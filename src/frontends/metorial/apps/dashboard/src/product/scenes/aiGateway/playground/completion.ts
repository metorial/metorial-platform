import { describeGatewayError, type PlaygroundError } from './errors';

export type CompletionToolCall = {
  index: number;
  id: string | null;
  name: string;
  arguments: string;
};

export type CompletionUsage = {
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cachedTokens: number;
  costUsd: number | null;
};

export type CompletionState = {
  model: string | null;
  text: string;
  reasoning: string;
  toolCalls: CompletionToolCall[];
  finishReason: string | null;
  usage: CompletionUsage | null;
  error: PlaygroundError | null;
  done: boolean;
};

export let createCompletionState = (): CompletionState => ({
  model: null,
  text: '',
  reasoning: '',
  toolCalls: [],
  finishReason: null,
  usage: null,
  error: null,
  done: false
});

let isObject = (value: unknown): value is Record<string, any> =>
  !!value && typeof value == 'object' && !Array.isArray(value);

let num = (value: unknown) => (typeof value == 'number' && Number.isFinite(value) ? value : 0);

let readUsage = (usage: Record<string, any>): CompletionUsage => ({
  inputTokens: num(usage.prompt_tokens),
  outputTokens: num(usage.completion_tokens),
  reasoningTokens: num(usage.completion_tokens_details?.reasoning_tokens),
  cachedTokens: num(usage.prompt_tokens_details?.cached_tokens),
  costUsd: typeof usage.cost == 'number' ? usage.cost : null
});

let mergeToolCalls = (current: CompletionToolCall[], deltas: unknown[]) => {
  let next = current.map(call => ({ ...call }));

  for (let delta of deltas) {
    if (!isObject(delta)) continue;

    let index = typeof delta.index == 'number' ? delta.index : next.length;
    let existing = next.find(call => call.index == index);
    let name = typeof delta.function?.name == 'string' ? delta.function.name : '';
    let args = typeof delta.function?.arguments == 'string' ? delta.function.arguments : '';

    if (existing) {
      if (name) existing.name = name;
      if (typeof delta.id == 'string') existing.id = delta.id;
      existing.arguments += args;
    } else {
      next.push({
        index,
        id: typeof delta.id == 'string' ? delta.id : null,
        name,
        arguments: args
      });
    }
  }

  return next.sort((a, b) => a.index - b.index);
};

export let hasCompletionOutput = (state: CompletionState) =>
  !!state.text || !!state.reasoning || state.toolCalls.length > 0;

export let applyCompletionEvent = (state: CompletionState, data: string): CompletionState => {
  if (data.trim() == '[DONE]') return { ...state, done: true };

  let chunk: unknown;
  try {
    chunk = JSON.parse(data);
  } catch {
    return state;
  }

  if (!isObject(chunk)) return state;

  if (isObject(chunk.error)) {
    return {
      ...state,
      error: describeGatewayError({ status: null, body: chunk }),
      done: true
    };
  }

  let next = { ...state };
  if (typeof chunk.model == 'string') next.model = chunk.model;
  if (isObject(chunk.usage)) next.usage = readUsage(chunk.usage);

  let choice = Array.isArray(chunk.choices) ? chunk.choices.find(isObject) : null;
  if (!choice) return next;

  let delta = isObject(choice.delta) ? choice.delta : {};
  if (typeof delta.content == 'string') next.text += delta.content;
  if (typeof delta.reasoning_content == 'string') next.reasoning += delta.reasoning_content;
  if (Array.isArray(delta.tool_calls))
    next.toolCalls = mergeToolCalls(next.toolCalls, delta.tool_calls);
  if (typeof choice.finish_reason == 'string') next.finishReason = choice.finish_reason;

  return next;
};
