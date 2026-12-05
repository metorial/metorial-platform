export type SseEvent = { event?: string; data: string };

export let createSseParser = () => {
  let buffer = '';
  let dataLines: string[] = [];
  let eventName: string | undefined;

  let dispatch = (out: SseEvent[]) => {
    if (dataLines.length) {
      out.push({ data: dataLines.join('\n'), ...(eventName ? { event: eventName } : {}) });
    }

    dataLines = [];
    eventName = undefined;
  };

  let processLine = (line: string, out: SseEvent[]) => {
    if (line === '') return dispatch(out);
    if (line.startsWith(':')) return;

    let colon = line.indexOf(':');
    let field = colon == -1 ? line : line.slice(0, colon);
    let value = colon == -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);

    if (field == 'data') dataLines.push(value);
    else if (field == 'event') eventName = value;
  };

  return {
    push: (text: string) => {
      buffer += text;

      let out: SseEvent[] = [];
      let start = 0;

      for (let i = 0; i < buffer.length; i++) {
        let char = buffer[i];
        if (char != '\n' && char != '\r') continue;

        // A trailing \r may be the first half of a \r\n split across chunks.
        if (char == '\r' && i == buffer.length - 1) break;

        processLine(buffer.slice(start, i), out);
        if (char == '\r' && buffer[i + 1] == '\n') i++;
        start = i + 1;
      }

      buffer = buffer.slice(start);
      return out;
    },

    end: () => {
      let out: SseEvent[] = [];

      if (buffer) processLine(buffer.replace(/\r$/, ''), out);
      buffer = '';
      dispatch(out);

      return out;
    }
  };
};

export let parseSse = async (
  stream: ReadableStream<Uint8Array>,
  onEvent: (event: SseEvent) => void
) => {
  let reader = stream.getReader();
  let decoder = new TextDecoder();
  let parser = createSseParser();

  try {
    while (true) {
      let { done, value } = await reader.read();
      if (done) break;

      parser.push(decoder.decode(value, { stream: true })).forEach(onEvent);
    }

    parser.push(decoder.decode()).forEach(onEvent);
    parser.end().forEach(onEvent);
  } finally {
    reader.releaseLock();
  }
};
