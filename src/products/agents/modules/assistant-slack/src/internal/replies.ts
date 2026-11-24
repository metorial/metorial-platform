import {
  ignoreSlackErrors,
  markdownBlock,
  resolvedBlocks,
  type SlackBlock,
  type SlackClient
} from '@metorial/module-slack';
import { placeholderBlocks } from '../lib/blocks';
import { currentTaskTitle, type RenderedState } from '../lib/render';

let STREAM_MAX_MS = 9 * 60 * 1000;
let STREAM_MAX_CHARS = 11_000;
let PLACEHOLDER_MAX_CHARS = 11_000;

let streamGoneErrors = [
  'message_not_found',
  'invalid_ts',
  'stream_not_found',
  'stream_already_stopped'
];

export type SlackReplyFinish = {
  blocks: SlackBlock[];
  note?: string | null;
  fallbackText?: string | null;
};

export interface SlackReply {
  readonly ts: string | null;
  readonly textOffset: number;
  push(rendered: RenderedState): Promise<void>;
  finish(d: SlackReplyFinish): Promise<void>;
  close(): Promise<void>;
}

export class StreamReply implements SlackReply {
  ts: string | null = null;
  textOffset: number;

  private startedAt = 0;
  private streamChars = 0;
  private sentTasks = new Map<string, string>();

  constructor(
    private readonly d: {
      client: SlackClient;
      channel: string;
      threadTs: string;
      recipientUserId: string;
      recipientTeamId: string;
      textOffset: number;
      knownTasks?: RenderedState['tasks'];
      onStart?: (ts: string) => Promise<void>;
    }
  ) {
    this.textOffset = d.textOffset;
    for (let task of d.knownTasks ?? [])
      this.sentTasks.set(task.id, `${task.status}|${task.title}`);
  }

  async push(rendered: RenderedState) {
    let taskChunks: Record<string, unknown>[] = [];
    for (let task of rendered.tasks) {
      let signature = `${task.status}|${task.title}`;
      if (this.sentTasks.get(task.id) == signature) continue;

      this.sentTasks.set(task.id, signature);
      taskChunks.push({
        type: 'task_update',
        id: task.id,
        title: task.title,
        status: task.status
      });
    }

    let text =
      rendered.text.length > this.textOffset ? rendered.text.slice(this.textOffset) : '';
    this.textOffset = Math.max(this.textOffset, rendered.text.length);

    if (taskChunks.length) await this.send(taskChunks, 0);

    while (text) {
      if (this.ts && this.streamChars >= STREAM_MAX_CHARS) await this.rotate();

      let room = STREAM_MAX_CHARS - this.streamChars;
      let piece = text.slice(0, room);
      text = text.slice(piece.length);

      await this.send([{ type: 'markdown_text', text: piece }], piece.length);
    }
  }

  async finish(d: SlackReplyFinish) {
    let chunks = d.note ? [{ type: 'markdown_text', text: `\n\n_${d.note}_` }] : [];

    if (!this.ts) {
      let text = d.fallbackText ?? d.note ?? null;
      if (!text && !d.blocks.length) return;

      await this.d.client.chat.postMessage({
        channel: this.d.channel,
        thread_ts: this.d.threadTs,
        text: text ?? 'Done.',
        blocks: [...(text ? [markdownBlock(text)] : []), ...d.blocks] as any
      });
      return;
    }

    await ignoreSlackErrors(
      this.d.client.apiCall('chat.stopStream', {
        channel: this.d.channel,
        ts: this.ts,
        ...(chunks.length ? { chunks } : {}),
        ...(d.blocks.length ? { blocks: d.blocks } : {})
      }),
      streamGoneErrors
    );
    this.ts = null;
  }

  async close() {
    if (!this.ts) return;

    await ignoreSlackErrors(
      this.d.client.apiCall('chat.stopStream', { channel: this.d.channel, ts: this.ts }),
      streamGoneErrors
    );
    this.ts = null;
  }

  private async rotate() {
    await this.close();
  }

  private async send(chunks: Record<string, unknown>[], textChars: number) {
    if (this.ts && Date.now() - this.startedAt > STREAM_MAX_MS) await this.rotate();

    if (!this.ts) {
      let response = (await this.d.client.apiCall('chat.startStream', {
        channel: this.d.channel,
        thread_ts: this.d.threadTs,
        recipient_user_id: this.d.recipientUserId,
        recipient_team_id: this.d.recipientTeamId,
        task_display_mode: 'timeline',
        chunks
      })) as { ts?: string };

      this.ts = response.ts ?? null;
      this.startedAt = Date.now();
      this.streamChars = textChars;
      if (this.ts) await this.d.onStart?.(this.ts);
      return;
    }

    try {
      await this.d.client.apiCall('chat.appendStream', {
        channel: this.d.channel,
        ts: this.ts,
        chunks
      });
      this.streamChars += textChars;
    } catch (error) {
      this.ts = null;
      await this.send(chunks, textChars);
      if (!this.ts) throw error;
    }
  }
}

export class PlaceholderReply implements SlackReply {
  ts: string | null = null;
  textOffset: number;

  private messageOffset: number;
  private lastPayload = '';
  private currentText: string | null = null;

  constructor(
    private readonly d: {
      client: SlackClient;
      channel: string;
      slackMessageId: string;
      textOffset: number;
      onStart?: (ts: string) => Promise<void>;
    }
  ) {
    this.textOffset = d.textOffset;
    this.messageOffset = d.textOffset;
  }

  async start() {
    await this.render({ text: '', status: 'Thinking…', stoppable: true });
  }

  async push(rendered: RenderedState) {
    this.textOffset = Math.max(this.textOffset, rendered.text.length);
    let text = rendered.text.slice(this.messageOffset);

    while (text.length > PLACEHOLDER_MAX_CHARS) {
      let cut = text.lastIndexOf('\n', PLACEHOLDER_MAX_CHARS);
      if (cut < PLACEHOLDER_MAX_CHARS / 2) cut = PLACEHOLDER_MAX_CHARS;

      await this.render({ text: text.slice(0, cut), status: null, stoppable: false });
      this.messageOffset += cut;
      this.ts = null;
      this.lastPayload = '';
      text = text.slice(cut);
    }

    await this.render({
      text,
      status: currentTaskTitle(rendered.tasks) ?? (text ? null : 'Thinking…'),
      stoppable: true
    });
  }

  async finish(d: SlackReplyFinish) {
    let current = this.currentText ?? '';
    let text = current || d.fallbackText || '';
    let blocks = [
      ...(text ? [markdownBlock(text)] : []),
      ...(d.note ? resolvedBlocks(`_${d.note}_`) : []),
      ...d.blocks
    ];

    await this.write(blocks, text || d.note || 'Done.');
  }

  async close() {
    await this.render({ text: this.currentText ?? '', status: null, stoppable: false });
  }

  private async render(d: { text: string; status: string | null; stoppable: boolean }) {
    this.currentText = d.text;

    let blocks = placeholderBlocks({
      text: d.text,
      status: d.status,
      slackMessageId: d.stoppable ? this.d.slackMessageId : null
    });

    await this.write(blocks, d.text || d.status || 'Working on it…');
  }

  private async write(blocks: SlackBlock[], fallback: string) {
    let payload = JSON.stringify(blocks);
    if (payload == this.lastPayload) return;
    this.lastPayload = payload;

    let text = fallback.slice(0, 3000);

    if (this.ts) {
      let updated = await ignoreSlackErrors(
        this.d.client.chat.update({
          channel: this.d.channel,
          ts: this.ts,
          text,
          blocks: blocks as any
        }),
        ['message_not_found', 'cant_update_message']
      );
      if (updated) return;
    }

    let response = await this.d.client.chat.postMessage({
      channel: this.d.channel,
      text,
      blocks: blocks as any
    });
    this.ts = response.ts ?? null;
    if (this.ts) await this.d.onStart?.(this.ts);
  }
}
