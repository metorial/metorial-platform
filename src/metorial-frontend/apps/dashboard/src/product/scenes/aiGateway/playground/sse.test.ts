import { describe, expect, it } from 'vitest';
import { createSseParser, parseSse, type SseEvent } from './sse';

let feed = (chunks: string[]) => {
  let parser = createSseParser();
  return [...chunks.flatMap(chunk => parser.push(chunk)), ...parser.end()];
};

let streamOf = (chunks: (string | Uint8Array)[]) => {
  let encoder = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    start: controller => {
      for (let chunk of chunks) {
        controller.enqueue(typeof chunk == 'string' ? encoder.encode(chunk) : chunk);
      }
      controller.close();
    }
  });
};

describe('createSseParser', () => {
  it('parses complete events', () => {
    expect(feed(['data: {"a":1}\n\ndata: [DONE]\n\n'])).toEqual([
      { data: '{"a":1}' },
      { data: '[DONE]' }
    ]);
  });

  it('joins events split across chunks at any byte', () => {
    let text = 'data: {"content":"Hel"}\n\ndata: {"content":"lo"}\n\n';
    let expected = [{ data: '{"content":"Hel"}' }, { data: '{"content":"lo"}' }];

    for (let cut = 1; cut < text.length; cut++) {
      expect(feed([text.slice(0, cut), text.slice(cut)])).toEqual(expected);
    }
  });

  it('handles one character per chunk', () => {
    expect(feed([...'data: x\n\ndata: y\n\n'])).toEqual([{ data: 'x' }, { data: 'y' }]);
  });

  it('ignores comments and keep-alive pings', () => {
    expect(feed([': ping\n\n', 'data: a\n\n', ': ping\n\n'])).toEqual([{ data: 'a' }]);
  });

  it('supports CRLF and CR line endings, including a CRLF split across chunks', () => {
    expect(feed(['data: a\r', '\n\r\ndata: b\r\r'])).toEqual([{ data: 'a' }, { data: 'b' }]);
  });

  it('joins multi-line data and keeps event names', () => {
    expect(feed(['event: message\ndata: one\ndata: two\n\n'])).toEqual([
      { event: 'message', data: 'one\ntwo' }
    ]);
  });

  it('strips only a single leading space and accepts fields without a space', () => {
    expect(feed(['data:a\n\ndata:  b\n\n'])).toEqual([{ data: 'a' }, { data: ' b' }]);
  });

  it('flushes a final event without a trailing blank line', () => {
    expect(feed(['data: last'])).toEqual([{ data: 'last' }]);
  });

  it('skips blank events and unknown fields', () => {
    expect(feed(['\n\nid: 1\nretry: 10\n\ndata: a\n\n'])).toEqual([{ data: 'a' }]);
  });
});

describe('parseSse', () => {
  it('decodes multi-byte characters split across chunks', async () => {
    let bytes = new TextEncoder().encode('data: {"content":"héllo 👋"}\n\n');
    let events: SseEvent[] = [];

    await parseSse(
      streamOf([bytes.slice(0, 18), bytes.slice(18, 27), bytes.slice(27)]),
      event => events.push(event)
    );

    expect(events).toEqual([{ data: '{"content":"héllo 👋"}' }]);
  });

  it('emits events in order and handles a stream ending mid-event', async () => {
    let events: SseEvent[] = [];
    await parseSse(streamOf(['data: 1\n\nda', 'ta: 2\n\ndata: 3']), event =>
      events.push(event)
    );

    expect(events.map(event => event.data)).toEqual(['1', '2', '3']);
  });
});
