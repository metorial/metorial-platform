import type { GuardrailCheck, PiiType } from '@mtsrc/ai-gateway-spec';
import { detectCards } from './detectors/card';
import { detectEmails } from './detectors/email';
import { detectIbans } from './detectors/iban';
import { detectIps } from './detectors/ip';
import { detectPhones } from './detectors/phone';
import { detectSecrets } from './detectors/secrets';
import { detectSsns } from './detectors/ssn';
import type { Detector, GuardrailMatch, Span } from './lib/types';
import type { CompiledGuardrailPolicy } from './policy';

let piiDetectors: Record<PiiType, Detector> = {
  email: detectEmails,
  phone: detectPhones,
  credit_card: detectCards,
  iban: detectIbans,
  ssn: detectSsns,
  ip_address: detectIps
};

let byPosition = (a: Span, b: Span) => a.start - b.start || b.end - a.end;

// Keeps the earliest, then longest, of overlapping spans, so one value is never counted twice
// (a card number is not also a phone number).
export let withoutOverlaps = <T extends Span>(spans: T[]) => {
  let sorted = [...spans].sort(byPosition);
  let kept: T[] = [];
  let lastEnd = -1;

  for (let span of sorted) {
    if (span.start < lastEnd) continue;
    kept.push(span);
    lastEnd = span.end;
  }

  return kept;
};

let tagged = (check: GuardrailCheck, spans: Span[]): GuardrailMatch[] =>
  withoutOverlaps(spans).map(span => ({ ...span, check }));

export let scan = (
  text: string,
  policy: CompiledGuardrailPolicy,
  options: { checks?: GuardrailCheck[] } = {}
): GuardrailMatch[] => {
  let enabled = (check: GuardrailCheck) => !options.checks || options.checks.includes(check);
  let matches: GuardrailMatch[] = [];

  if (policy.pii && enabled('pii')) {
    let spans: Span[] = [];
    for (let type of policy.pii.types) piiDetectors[type](text, spans);
    matches.push(...tagged('pii', spans));
  }

  if (policy.secrets && enabled('secrets')) {
    let spans: Span[] = [];
    detectSecrets(text, spans);
    matches.push(...tagged('secrets', spans));
  }

  if (policy.blockedTerms && enabled('blocked_terms')) {
    let spans = policy.blockedTerms.matcher
      .find(text)
      .map(match => ({ type: 'term', start: match.start, end: match.end }));
    matches.push(...tagged('blocked_terms', spans));
  }

  return matches.sort(byPosition);
};
