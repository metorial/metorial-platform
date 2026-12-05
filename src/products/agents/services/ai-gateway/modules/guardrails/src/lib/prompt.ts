import type { CallOptions } from '@mtsrc/ai-gateway-dialects';

type Prompt = CallOptions['prompt'];
type Message = Prompt[number];
type ToolResultOutput = Extract<
  Extract<Message, { role: 'tool' }>['content'][number],
  { type: 'tool-result' }
>['output'];

type Visit = (text: string) => string;

let mapJsonStrings = (value: unknown, visit: Visit): unknown => {
  if (typeof value == 'string') return visit(value);
  if (Array.isArray(value)) return value.map(entry => mapJsonStrings(entry, visit));
  if (value && typeof value == 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, mapJsonStrings(entry, visit)])
    );
  }

  return value;
};

let mapToolOutput = (output: ToolResultOutput, visit: Visit): ToolResultOutput => {
  switch (output.type) {
    case 'text':
    case 'error-text':
      return { ...output, value: visit(output.value) };
    case 'json':
    case 'error-json':
      return { ...output, value: mapJsonStrings(output.value, visit) as typeof output.value };
    case 'content':
      return {
        ...output,
        value: output.value.map(item =>
          item.type == 'text' ? { ...item, text: visit(item.text) } : item
        )
      };
    default:
      return output;
  }
};

let mapPart = <T extends { type: string }>(part: T, visit: Visit): T => {
  let value = part as unknown as Record<string, any>;

  if (part.type == 'text') return { ...part, text: visit(value.text) };
  if (part.type == 'tool-result')
    return { ...part, output: mapToolOutput(value.output, visit) };
  if (part.type == 'file' && value.data?.type == 'text') {
    return { ...part, data: { ...value.data, text: visit(value.data.text) } };
  }

  return part;
};

// The texts guardrails read, always in the same order: system prompts, text parts of user and
// assistant messages, inline text files and tool results. Images, other files, reasoning and tool
// call arguments are left alone.
export let mapPromptTexts = (prompt: Prompt, visit: Visit): Prompt =>
  prompt.map(message => {
    if (message.role == 'system') return { ...message, content: visit(message.content) };
    return {
      ...message,
      content: message.content.map(part => mapPart(part, visit))
    } as Message;
  });

export let collectPromptTexts = (prompt: Prompt) => {
  let texts: string[] = [];
  mapPromptTexts(prompt, text => {
    texts.push(text);
    return text;
  });

  return texts;
};

export let replacePromptTexts = (prompt: Prompt, texts: string[]) => {
  let index = 0;
  return mapPromptTexts(prompt, () => texts[index++]!);
};

let binaryKeys = new Set(['data', 'file_data', 'image_url', 'url', 'input_audio']);

// For request bodies in their wire format: replaces inside every string except binary payloads and
// URLs, which a value replacement could corrupt.
export let mapBodyStrings = (value: unknown, visit: Visit, key?: string): unknown => {
  if (typeof value == 'string') {
    if ((key && binaryKeys.has(key)) || value.startsWith('data:')) return value;
    return visit(value);
  }
  if (Array.isArray(value)) return value.map(entry => mapBodyStrings(entry, visit, key));
  if (value && typeof value == 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([entryKey, entry]) => [
        entryKey,
        mapBodyStrings(entry, visit, entryKey)
      ])
    );
  }

  return value;
};
