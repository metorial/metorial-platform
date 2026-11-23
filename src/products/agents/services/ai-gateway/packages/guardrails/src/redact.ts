import type { GuardrailMatch, Span } from './lib/types';
import { withoutOverlaps } from './scan';
import { createTermMatcher } from './terms';

let piiLabels: Record<string, string> = {
  email: 'EMAIL',
  phone: 'PHONE',
  credit_card: 'CREDIT_CARD',
  iban: 'IBAN',
  ssn: 'SSN',
  ip_address: 'IP_ADDRESS'
};

let labelOf = (match: GuardrailMatch) => {
  if (match.check == 'secrets') return 'SECRET';
  if (match.check == 'blocked_terms') return 'TERM';
  return piiLabels[match.type] ?? 'REDACTED';
};

export type Placeholders = {
  get: (match: GuardrailMatch, value: string) => string;
  replacements: () => Map<string, string>;
};

// One numbering per request, so the same value always gets the same placeholder and the model can
// still tell `[EMAIL_1]` and `[EMAIL_2]` apart across messages.
export let createPlaceholders = (): Placeholders => {
  let byValue = new Map<string, string>();
  let counters = new Map<string, number>();
  let replacements = new Map<string, string>();

  return {
    get: (match, value) => {
      let label = labelOf(match);
      let key = `${label}\u0000${value}`;

      let existing = byValue.get(key);
      if (existing) return existing;

      let number = (counters.get(label) ?? 0) + 1;
      counters.set(label, number);

      let placeholder = `[${label}_${number}]`;
      byValue.set(key, placeholder);
      if (!replacements.has(value)) replacements.set(value, placeholder);

      return placeholder;
    },

    replacements: () => replacements
  };
};

export let redact = (
  text: string,
  matches: GuardrailMatch[],
  placeholders: Placeholders = createPlaceholders()
) => {
  let parts: string[] = [];
  let position = 0;

  for (let match of withoutOverlaps(matches)) {
    parts.push(text.slice(position, match.start));
    parts.push(placeholders.get(match, text.slice(match.start, match.end)));
    position = match.end;
  }

  parts.push(text.slice(position));

  return parts.join('');
};

// Replaces known values anywhere in a string, e.g. in request fields that were not scanned but
// repeat a redacted value. Linear in the text like the blocked-terms matcher it is built on.
export let createValueReplacer = (replacements: Map<string, string>) => {
  let values = [...replacements.keys()];
  if (!values.length) return (text: string) => text;

  let matcher = createTermMatcher(values, { exact: true, wholeWord: false });

  return (text: string) => {
    let spans: Span[] = matcher
      .find(text)
      .map(match => ({ type: values[match.term]!, start: match.start, end: match.end }));
    if (!spans.length) return text;

    let parts: string[] = [];
    let position = 0;

    for (let span of withoutOverlaps(spans)) {
      parts.push(text.slice(position, span.start), replacements.get(span.type)!);
      position = span.end;
    }

    parts.push(text.slice(position));

    return parts.join('');
  };
};
