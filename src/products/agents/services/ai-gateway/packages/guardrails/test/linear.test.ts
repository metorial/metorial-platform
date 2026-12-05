import { describe, expect, it } from 'vitest';
import {
  createTermMatcher,
  detectCards,
  detectEmails,
  detectIbans,
  detectIps,
  detectPhones,
  detectSecrets,
  detectSsns,
  type Detector,
  type Span
} from '../src';

// A quadratic or exponential matcher takes minutes on a megabyte of adversarial input; a linear
// one takes milliseconds. The bound is loose enough for slow CI machines.
let maxMs = 1500;
let size = 1024 * 1024;

let adversarial = (unit: string) => unit.repeat(Math.ceil(size / unit.length)).slice(0, size);

let timed = (run: () => void) => {
  let started = performance.now();
  run();
  return performance.now() - started;
};

let cases: [string, Detector, string[]][] = [
  ['email', detectEmails, ['@', 'a@', 'a.', 'a-', '.@a', 'a@b.', 'a@b-']],
  ['phone', detectPhones, ['1', '1 ', '+1 ', '(1', '1-', '(415) ', '+1(', '1.']],
  ['card', detectCards, ['4', '4 ', '4111-', '4111 1111 ', '-4']],
  ['iban', detectIbans, ['DE89', 'DE89 ', 'GB82WEST', 'DE891', 'D']],
  ['ssn', detectSsns, ['123-45-', '1-', '123-', '-1']],
  ['ip', detectIps, ['1.', '255.255.', ':', 'a:', 'ffff:', '1::', '1.1.1.1.']],
  [
    'secrets',
    detectSecrets,
    [
      'a',
      'AKIA',
      'sk-',
      'sk-ant-',
      'eyJ',
      'eyJa.',
      'eyJaaaaaaaaa.',
      'ghp_',
      'xoxb-',
      'metorial_ab_',
      '-----BEGIN PRIVATE KEY-----',
      '-----BEGIN ',
      '-----END RSA '
    ]
  ]
];

describe('detectors run in linear time', () => {
  for (let [name, detector, units] of cases) {
    it.each(units)(`${name} on 1 MB of %j`, unit => {
      let text = adversarial(unit);
      let spans: Span[] = [];

      expect(timed(() => detector(text, spans))).toBeLessThan(maxMs);
    });
  }

  it('secrets on a single 1 MB token', () => {
    let text = `ghp_${'a'.repeat(size)}`;
    expect(timed(() => detectSecrets(text, []))).toBeLessThan(maxMs);
  });
});

describe('blocked terms run in linear time', () => {
  it('on nested prefixes of a repeated letter', () => {
    let terms = Array.from({ length: 99 }, (_, i) => 'a'.repeat(i + 2));
    let matcher = createTermMatcher(terms);
    let text = adversarial('a');

    expect(timed(() => matcher.find(text))).toBeLessThan(maxMs);
  });

  it('on nested phrases of a repeated word', () => {
    let terms = Array.from({ length: 49 }, (_, i) =>
      Array(i + 2)
        .fill('a')
        .join(' ')
    );
    let matcher = createTermMatcher(terms);
    let text = adversarial('a ');

    expect(timed(() => matcher.find(text))).toBeLessThan(maxMs);
  });

  it('on phrases whose starts are never word boundaries', () => {
    let terms = Array.from({ length: 49 }, (_, i) =>
      Array(i + 2)
        .fill('a')
        .join(' b')
    );
    let matcher = createTermMatcher(terms);
    let text = adversarial('a b');

    expect(timed(() => matcher.find(text))).toBeLessThan(maxMs);
  });
});
