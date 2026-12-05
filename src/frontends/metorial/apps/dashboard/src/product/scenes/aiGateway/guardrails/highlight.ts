export type GuardrailMatchRange = {
  check: string;
  type: string;
  action: 'block' | 'redact' | 'flag';
  start: number;
  end: number;
};

export type HighlightSegment =
  { kind: 'text'; text: string } | { kind: 'match'; text: string; match: GuardrailMatchRange };

export let getHighlightSegments = (
  text: string,
  matches: GuardrailMatchRange[]
): HighlightSegment[] => {
  let sorted = matches
    .filter(match => match.end > match.start && match.start < text.length)
    .sort((a, b) => a.start - b.start || b.end - a.end);

  let segments: HighlightSegment[] = [];
  let cursor = 0;

  for (let match of sorted) {
    if (match.start < cursor) continue;

    let end = Math.min(match.end, text.length);
    if (match.start > cursor) {
      segments.push({ kind: 'text', text: text.slice(cursor, match.start) });
    }
    segments.push({ kind: 'match', text: text.slice(match.start, end), match });
    cursor = end;
  }

  if (cursor < text.length) segments.push({ kind: 'text', text: text.slice(cursor) });

  return segments;
};
