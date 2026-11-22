import type { AgentApiCallResult } from './types';

export interface AgentApiSpillOptions {
  writeFile: (path: string, content: string) => Promise<void>;
  mkdir: (path: string) => Promise<void>;
  dir: string;
  thresholdBytes: number;
}

export type AgentApiToolOutput =
  | { ok: true; status: number; body: unknown }
  | {
      ok: true;
      status: number;
      spilled: true;
      path?: string;
      byteSize: number;
      recordCount?: number;
      preview: string;
      note: string;
    }
  | { ok: false; status: number; error: { message: string; [k: string]: unknown } };

let previewLimit = 2_000;

let countRecords = (body: unknown): number | undefined => {
  if (Array.isArray(body)) return body.length;
  if (body && typeof body == 'object' && Array.isArray((body as any).items)) {
    return (body as any).items.length;
  }
  return undefined;
};

let buildPreview = (body: unknown) => {
  let shown =
    body &&
    typeof body == 'object' &&
    !Array.isArray(body) &&
    Array.isArray((body as any).items)
      ? { ...(body as object), items: (body as any).items.slice(0, 2) }
      : Array.isArray(body)
        ? body.slice(0, 2)
        : body;

  let text = typeof shown == 'string' ? shown : JSON.stringify(shown, null, 1);
  return text.length > previewLimit ? `${text.slice(0, previewLimit)}\n… [truncated]` : text;
};

let safeFileName = (toolCallId: string) =>
  toolCallId.replace(/[^a-zA-Z0-9_-]/g, '_') || 'result';

export let spillLargeResult = async (d: {
  result: AgentApiCallResult;
  toolCallId: string;
  spill: AgentApiSpillOptions;
}): Promise<AgentApiToolOutput> => {
  let { result, spill } = d;
  if (!result.ok) return result;

  let text =
    typeof result.body == 'string' ? result.body : JSON.stringify(result.body ?? null);
  let byteSize = new TextEncoder().encode(text).length;
  if (byteSize <= spill.thresholdBytes) return result;

  let recordCount = countRecords(result.body);
  let preview = buildPreview(result.body);
  let path = `${spill.dir.replace(/\/+$/, '')}/${safeFileName(d.toolCallId)}.json`;

  try {
    await spill.mkdir(spill.dir);
    await spill.writeFile(path, text);
  } catch {
    return {
      ok: true,
      status: result.status,
      spilled: true,
      byteSize,
      recordCount,
      preview,
      note: 'The response was too large to show in full and could not be saved to a file. Narrow the request with filters or a smaller limit.'
    };
  }

  return {
    ok: true,
    status: result.status,
    spilled: true,
    path,
    byteSize,
    recordCount,
    preview,
    note: `The full response (${byteSize} bytes) was saved to ${path}. Inspect it with bash, for example: jq '.items[0]' ${path}`
  };
};
