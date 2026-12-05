export type GatewayDialect = 'openai_chat' | 'anthropic_messages' | 'open_responses';

export type GatewayContentPart =
  | { type: 'text'; text: string }
  | { type: 'reasoning'; text: string }
  | { type: 'image'; url: string | null }
  | { type: 'file'; name: string | null }
  | { type: 'tool_call'; id: string | null; name: string; input: unknown }
  | { type: 'tool_result'; id: string | null; output: unknown; isError: boolean }
  | { type: 'other'; kind: string; value: unknown };

export type GatewayContentMessage = {
  role: string;
  origin: 'request' | 'response';
  parts: GatewayContentPart[];
};

type Json = Record<string, any>;

let isObject = (value: unknown): value is Json =>
  typeof value == 'object' && value !== null && !Array.isArray(value);

let asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

let parseJson = (value: unknown) => {
  if (typeof value != 'string') return value;

  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

let textPart = (text: unknown): GatewayContentPart[] =>
  typeof text == 'string' && text.length ? [{ type: 'text', text }] : [];

let imageUrl = (value: unknown) => {
  if (typeof value == 'string') return value;
  if (isObject(value) && typeof value.url == 'string') return value.url;
  return null;
};

let message = (
  role: unknown,
  origin: GatewayContentMessage['origin'],
  parts: GatewayContentPart[]
): GatewayContentMessage => ({ role: typeof role == 'string' ? role : 'user', origin, parts });

let nonEmpty = (messages: GatewayContentMessage[]) =>
  messages.filter(item => item.parts.length > 0);

let openAiPart = (part: unknown): GatewayContentPart[] => {
  if (typeof part == 'string') return textPart(part);
  if (!isObject(part)) return [];

  switch (part.type) {
    case 'text':
      return textPart(part.text);
    case 'image_url':
      return [{ type: 'image', url: imageUrl(part.image_url) }];
    case 'file':
      return [{ type: 'file', name: part.file?.filename ?? null }];
    case 'refusal':
      return textPart(part.refusal);
    default:
      return [{ type: 'other', kind: String(part.type ?? 'unknown'), value: part }];
  }
};

let openAiContent = (content: unknown): GatewayContentPart[] =>
  typeof content == 'string' ? textPart(content) : asArray(content).flatMap(openAiPart);

let openAiToolCalls = (calls: unknown): GatewayContentPart[] =>
  asArray(calls).flatMap(call =>
    isObject(call)
      ? [
          {
            type: 'tool_call' as const,
            id: call.id ?? null,
            name: call.function?.name ?? call.name ?? 'tool',
            input: parseJson(call.function?.arguments ?? call.arguments)
          }
        ]
      : []
  );

let openAiReasoning = (value: Json): GatewayContentPart[] => {
  let reasoning = value.reasoning_content ?? value.reasoning;
  return typeof reasoning == 'string' && reasoning
    ? [{ type: 'reasoning', text: reasoning }]
    : [];
};

let openAiChatMessage = (
  item: unknown,
  origin: GatewayContentMessage['origin']
): GatewayContentMessage[] => {
  if (!isObject(item)) return [];

  if (item.role == 'tool') {
    return [
      message('tool', origin, [
        {
          type: 'tool_result',
          id: item.tool_call_id ?? null,
          output: parseJson(
            typeof item.content == 'string' ? item.content : openAiContent(item.content)
          ),
          isError: false
        }
      ])
    ];
  }

  return [
    message(item.role, origin, [
      ...openAiReasoning(item),
      ...openAiContent(item.content),
      ...openAiToolCalls(item.tool_calls)
    ])
  ];
};

let normalizeOpenAiChat = (request: Json, response: Json | null) => [
  ...asArray(request.messages).flatMap(item => openAiChatMessage(item, 'request')),
  ...asArray(response?.choices).flatMap(choice =>
    isObject(choice)
      ? openAiChatMessage({ role: 'assistant', ...choice.message }, 'response')
      : []
  )
];

let anthropicBlock = (block: unknown): GatewayContentPart[] => {
  if (typeof block == 'string') return textPart(block);
  if (!isObject(block)) return [];

  switch (block.type) {
    case 'text':
      return textPart(block.text);
    case 'thinking':
      return block.thinking ? [{ type: 'reasoning', text: block.thinking }] : [];
    case 'redacted_thinking':
      return [{ type: 'reasoning', text: '[Redacted]' }];
    case 'image':
      return [
        {
          type: 'image',
          url: block.source?.type == 'url' ? (block.source.url ?? null) : null
        }
      ];
    case 'document':
      return [{ type: 'file', name: block.title ?? null }];
    case 'tool_use':
    case 'server_tool_use':
      return [
        {
          type: 'tool_call',
          id: block.id ?? null,
          name: block.name ?? 'tool',
          input: block.input
        }
      ];
    case 'tool_result':
      return [
        {
          type: 'tool_result',
          id: block.tool_use_id ?? null,
          output:
            typeof block.content == 'string'
              ? parseJson(block.content)
              : asArray(block.content).flatMap(anthropicBlock),
          isError: block.is_error === true
        }
      ];
    default:
      return [{ type: 'other', kind: String(block.type ?? 'unknown'), value: block }];
  }
};

let anthropicContent = (content: unknown) =>
  typeof content == 'string' ? textPart(content) : asArray(content).flatMap(anthropicBlock);

let normalizeAnthropic = (request: Json, response: Json | null) => [
  ...(request.system ? [message('system', 'request', anthropicContent(request.system))] : []),
  ...asArray(request.messages).flatMap(item =>
    isObject(item) ? [message(item.role, 'request', anthropicContent(item.content))] : []
  ),
  ...(response
    ? [message(response.role ?? 'assistant', 'response', anthropicContent(response.content))]
    : [])
];

let responsesPart = (part: unknown): GatewayContentPart[] => {
  if (typeof part == 'string') return textPart(part);
  if (!isObject(part)) return [];

  switch (part.type) {
    case 'input_text':
    case 'output_text':
    case 'text':
      return textPart(part.text);
    case 'refusal':
      return textPart(part.refusal);
    case 'input_image':
      return [{ type: 'image', url: imageUrl(part.image_url) }];
    case 'input_file':
      return [{ type: 'file', name: part.filename ?? null }];
    default:
      return [{ type: 'other', kind: String(part.type ?? 'unknown'), value: part }];
  }
};

let responsesItem = (
  item: unknown,
  origin: GatewayContentMessage['origin']
): GatewayContentMessage[] => {
  if (typeof item == 'string') return [message('user', origin, textPart(item))];
  if (!isObject(item)) return [];

  let assistant = 'assistant';

  switch (item.type) {
    case undefined:
    case 'message':
      return [
        message(
          item.role ?? (origin == 'response' ? assistant : 'user'),
          origin,
          typeof item.content == 'string'
            ? textPart(item.content)
            : asArray(item.content).flatMap(responsesPart)
        )
      ];
    case 'function_call':
      return [
        message(assistant, origin, [
          {
            type: 'tool_call',
            id: item.call_id ?? item.id ?? null,
            name: item.name ?? 'tool',
            input: parseJson(item.arguments)
          }
        ])
      ];
    case 'function_call_output':
      return [
        message('tool', origin, [
          {
            type: 'tool_result',
            id: item.call_id ?? null,
            output: parseJson(item.output),
            isError: false
          }
        ])
      ];
    case 'reasoning': {
      let text = [...asArray(item.summary), ...asArray(item.content)]
        .map(entry => (isObject(entry) && typeof entry.text == 'string' ? entry.text : ''))
        .filter(Boolean)
        .join('\n\n');
      return text ? [message(assistant, origin, [{ type: 'reasoning', text }])] : [];
    }
    default:
      return [
        message(assistant, origin, [{ type: 'other', kind: String(item.type), value: item }])
      ];
  }
};

let mergeAdjacent = (messages: GatewayContentMessage[]) =>
  messages.reduce<GatewayContentMessage[]>((merged, item) => {
    let last = merged[merged.length - 1];
    if (last && last.origin == item.origin && last.role == item.role && item.role != 'tool') {
      last.parts.push(...item.parts);
    } else {
      merged.push({ ...item, parts: [...item.parts] });
    }
    return merged;
  }, []);

let normalizeResponses = (request: Json, response: Json | null) =>
  mergeAdjacent([
    ...(typeof request.instructions == 'string'
      ? [message('system', 'request', textPart(request.instructions))]
      : []),
    ...(typeof request.input == 'string'
      ? [message('user', 'request', textPart(request.input))]
      : asArray(request.input).flatMap(item => responsesItem(item, 'request'))),
    ...asArray(response?.output).flatMap(item => responsesItem(item, 'response'))
  ]);

export let normalizeDialectContent = (
  dialect: GatewayDialect,
  content: { request: Record<string, any>; response: Record<string, any> | null } | null
): GatewayContentMessage[] => {
  if (!content || !isObject(content.request)) return [];

  let response = isObject(content.response) ? content.response : null;

  if (dialect == 'anthropic_messages') {
    return nonEmpty(normalizeAnthropic(content.request, response));
  }
  if (dialect == 'open_responses')
    return nonEmpty(normalizeResponses(content.request, response));
  return nonEmpty(normalizeOpenAiChat(content.request, response));
};
