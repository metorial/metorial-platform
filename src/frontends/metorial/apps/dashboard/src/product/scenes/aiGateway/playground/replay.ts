import {
  defaultPlaygroundParams,
  type PlaygroundImage,
  type PlaygroundParams,
  type PlaygroundTurn
} from './request';

export type ReplayDialect = 'openai_chat' | 'anthropic_messages' | 'open_responses';

export type ReplayConversation = {
  model: string | null;
  systemPrompt: string;
  turns: PlaygroundTurn[];
  params: PlaygroundParams;
};

let isObject = (value: unknown): value is Record<string, any> =>
  !!value && typeof value == 'object' && !Array.isArray(value);

let str = (value: unknown) => (typeof value == 'string' ? value : null);

let num = (value: unknown) =>
  typeof value == 'number' && Number.isFinite(value) ? value : null;

let imageCounter = 0;

let image = (url: string, mediaType?: string | null): PlaygroundImage => ({
  id: `img_replay_${imageCounter++}`,
  name: 'image',
  mediaType: mediaType ?? url.match(/^data:([^;,]+)/)?.[1] ?? 'image/*',
  dataUrl: url
});

type Content = { text: string; images: PlaygroundImage[] };

let readParts = (content: unknown): Content => {
  if (typeof content == 'string') return { text: content, images: [] };
  if (!Array.isArray(content)) return { text: '', images: [] };

  let texts: string[] = [];
  let images: PlaygroundImage[] = [];

  for (let part of content) {
    if (typeof part == 'string') {
      texts.push(part);
      continue;
    }
    if (!isObject(part)) continue;

    let text = str(part.text);
    if (text !== null && ['text', 'input_text', 'output_text'].includes(part.type)) {
      texts.push(text);
    }

    if (part.type == 'image_url') {
      let url = isObject(part.image_url) ? str(part.image_url.url) : str(part.image_url);
      if (url) images.push(image(url));
    }

    if (part.type == 'input_image') {
      let url = str(part.image_url);
      if (url) images.push(image(url));
    }

    if (part.type == 'image' && isObject(part.source)) {
      if (part.source.type == 'base64' && str(part.source.data)) {
        let mediaType = str(part.source.media_type) ?? 'image/png';
        images.push(image(`data:${mediaType};base64,${part.source.data}`, mediaType));
      } else if (part.source.type == 'url' && str(part.source.url)) {
        images.push(image(part.source.url));
      }
    }
  }

  return { text: texts.join('\n\n'), images };
};

let toTurn = (role: unknown, content: unknown): PlaygroundTurn | null => {
  let parts = readParts(content);

  if (role == 'user') return { role: 'user', text: parts.text, images: parts.images };
  if (role == 'assistant') return { role: 'assistant', text: parts.text };
  return null;
};

let dropFinalAssistant = (turns: PlaygroundTurn[]) =>
  turns.length && turns[turns.length - 1].role == 'assistant' ? turns.slice(0, -1) : turns;

let fromOpenAiChat = (body: Record<string, any>): ReplayConversation => {
  let messages = Array.isArray(body.messages) ? body.messages.filter(isObject) : [];
  let system = messages
    .filter(message => message.role == 'system' || message.role == 'developer')
    .map(message => readParts(message.content).text)
    .filter(Boolean);

  return {
    model: str(body.model),
    systemPrompt: system.join('\n\n'),
    turns: messages.flatMap(message => toTurn(message.role, message.content) ?? []),
    params: {
      temperature: num(body.temperature),
      maxOutputTokens: num(body.max_completion_tokens) ?? num(body.max_tokens),
      reasoningEffort: str(body.reasoning_effort)
    }
  };
};

let fromAnthropic = (body: Record<string, any>): ReplayConversation => {
  let messages = Array.isArray(body.messages) ? body.messages.filter(isObject) : [];

  return {
    model: str(body.model),
    systemPrompt: readParts(body.system).text,
    turns: messages.flatMap(message => toTurn(message.role, message.content) ?? []),
    params: {
      temperature: num(body.temperature),
      maxOutputTokens: num(body.max_tokens),
      reasoningEffort: isObject(body.output_config) ? str(body.output_config.effort) : null
    }
  };
};

let fromResponses = (body: Record<string, any>): ReplayConversation => {
  let input =
    typeof body.input == 'string' ? [{ role: 'user', content: body.input }] : body.input;
  let items = Array.isArray(input) ? input.filter(isObject) : [];
  let system = items
    .filter(item => item.role == 'system' || item.role == 'developer')
    .map(item => readParts(item.content).text);

  return {
    model: str(body.model),
    systemPrompt: [str(body.instructions), ...system].filter(Boolean).join('\n\n'),
    turns: items.flatMap(item =>
      item.type === undefined || item.type == 'message'
        ? (toTurn(item.role, item.content) ?? [])
        : []
    ),
    params: {
      temperature: num(body.temperature),
      maxOutputTokens: num(body.max_output_tokens),
      reasoningEffort: isObject(body.reasoning) ? str(body.reasoning.effort) : null
    }
  };
};

export let fromReplayBody = (
  dialect: ReplayDialect,
  body: Record<string, any> | null | undefined
): ReplayConversation | null => {
  if (!isObject(body)) return null;

  let conversation =
    dialect == 'anthropic_messages'
      ? fromAnthropic(body)
      : dialect == 'open_responses'
        ? fromResponses(body)
        : fromOpenAiChat(body);

  return {
    ...conversation,
    params: { ...defaultPlaygroundParams, ...conversation.params },
    turns: dropFinalAssistant(conversation.turns)
  };
};
