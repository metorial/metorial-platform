export type PlaygroundImage = {
  id: string;
  name: string;
  mediaType: string;
  dataUrl: string;
};

export type PlaygroundTurn =
  | { role: 'user'; text: string; images?: PlaygroundImage[] }
  | { role: 'assistant'; text: string };

export type PlaygroundParams = {
  temperature: number | null;
  maxOutputTokens: number | null;
  reasoningEffort: string | null;
};

export type PlaygroundCacheMode = 'default' | 'skip' | 'refresh';

export type PlaygroundTool = {
  type: 'function';
  function: { name: string; description?: string; parameters: Record<string, unknown> };
};

export let defaultPlaygroundParams: PlaygroundParams = {
  temperature: null,
  maxOutputTokens: null,
  reasoningEffort: null
};

export let maxPlaygroundImageBytes = 5 * 1024 * 1024;

let userContent = (turn: Extract<PlaygroundTurn, { role: 'user' }>) => {
  if (!turn.images?.length) return turn.text;

  return [
    ...(turn.text ? [{ type: 'text', text: turn.text }] : []),
    ...turn.images.map(image => ({ type: 'image_url', image_url: { url: image.dataUrl } }))
  ];
};

export let toChatMessages = (input: {
  systemPrompt?: string | null;
  turns: PlaygroundTurn[];
}) => {
  let system = input.systemPrompt?.trim();

  return [
    ...(system ? [{ role: 'system', content: system }] : []),
    ...input.turns.flatMap(turn => {
      if (turn.role == 'user') return [{ role: 'user', content: userContent(turn) }];
      return turn.text ? [{ role: 'assistant', content: turn.text }] : [];
    })
  ];
};

export let buildChatBody = (input: {
  model: string;
  systemPrompt?: string | null;
  turns: PlaygroundTurn[];
  params?: Partial<PlaygroundParams>;
  tools?: PlaygroundTool[];
  stream?: boolean;
}) => {
  let params = input.params ?? {};
  let stream = input.stream ?? true;

  return {
    model: input.model,
    messages: toChatMessages(input),
    ...(params.temperature !== null && params.temperature !== undefined
      ? { temperature: params.temperature }
      : {}),
    ...(params.maxOutputTokens ? { max_completion_tokens: params.maxOutputTokens } : {}),
    ...(params.reasoningEffort ? { reasoning_effort: params.reasoningEffort } : {}),
    ...(input.tools?.length ? { tools: input.tools } : {}),
    ...(stream ? { stream: true, stream_options: { include_usage: true } } : {})
  };
};

export let shortenDataUrls = (value: unknown): unknown => {
  if (typeof value == 'string') {
    return value.replace(/^(data:[^;,]+;base64,).{48,}$/s, '$1…');
  }
  if (Array.isArray(value)) return value.map(shortenDataUrls);
  if (!value || typeof value != 'object') return value;

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
      key,
      shortenDataUrls(entry)
    ])
  );
};

export let toMetadata = (entries: { key: string; value: string }[]) => {
  let metadata: Record<string, string> = {};

  for (let entry of entries) {
    let key = entry.key.trim();
    if (key) metadata[key] = entry.value;
  }

  return Object.keys(metadata).length ? metadata : null;
};
