import { describe, expect, it } from 'vitest';
import {
  compileGuardrailPolicy,
  createPlaceholders,
  createValueReplacer,
  GuardrailPolicyError,
  isGuardrailPolicyEmpty,
  redact,
  scan,
  validateGuardrailPolicy
} from '../src';

let fake = (...parts: string[]) => parts.join('');

let everything = compileGuardrailPolicy({
  pii: { input: 'redact', output: 'flag' },
  secrets: { input: 'block' },
  blockedTerms: { input: 'flag', terms: ['project falcon'] }
});

describe('scan', () => {
  it('reports matches of every enabled check in text order', () => {
    let key = fake('AKIA', 'IOSFODNN7EXAMPLE');
    let text = `Mail jane@doe.org about Project Falcon, key ${key}, card 4111 1111 1111 1111`;

    expect(scan(text, everything).map(match => [match.check, match.type])).toEqual([
      ['pii', 'email'],
      ['blocked_terms', 'term'],
      ['secrets', 'aws_access_key'],
      ['pii', 'credit_card']
    ]);
  });

  it('only runs the requested checks and PII types', () => {
    let text = 'jane@doe.org 192.168.0.1 project falcon';
    let emailsOnly = compileGuardrailPolicy({ pii: { input: 'flag', types: ['email'] } });

    expect(scan(text, emailsOnly).map(match => match.type)).toEqual(['email']);
    expect(scan(text, everything, { checks: ['blocked_terms'] }).map(m => m.check)).toEqual([
      'blocked_terms'
    ]);
  });

  it('counts a value once when two detectors of a check overlap', () => {
    let text = '+4111111111111111';
    let matches = scan(text, compileGuardrailPolicy({ pii: { input: 'flag' } }));

    expect(matches).toHaveLength(1);
  });
});

describe('redact', () => {
  it('gives the same value the same placeholder within a request', () => {
    let placeholders = createPlaceholders();
    let first = 'From jane@doe.org to bob@corp.com';
    let second = 'Reply to jane@doe.org';

    expect(redact(first, scan(first, everything), placeholders)).toBe(
      'From [EMAIL_1] to [EMAIL_2]'
    );
    expect(redact(second, scan(second, everything), placeholders)).toBe('Reply to [EMAIL_1]');
    expect([...placeholders.replacements()]).toEqual([
      ['jane@doe.org', '[EMAIL_1]'],
      ['bob@corp.com', '[EMAIL_2]']
    ]);
  });

  it('numbers secrets and each PII type separately', () => {
    let text = fake(
      'sk-',
      'Z'.repeat(48),
      ' 4111 1111 1111 1111 ',
      'AKIA',
      'IOSFODNN7EXAMPLE'
    );

    expect(redact(text, scan(text, everything))).toBe('[SECRET_1] [CREDIT_CARD_1] [SECRET_2]');
  });

  it('replaces redacted values anywhere in other strings', () => {
    let replace = createValueReplacer(
      new Map([
        ['jane@doe.org', '[EMAIL_1]'],
        ['jane@doe.org.uk', '[EMAIL_2]']
      ])
    );

    expect(replace('to jane@doe.org.uk and jane@doe.org')).toBe('to [EMAIL_2] and [EMAIL_1]');
    expect(replace('nothing here')).toBe('nothing here');
    expect(createValueReplacer(new Map())('same')).toBe('same');
  });
});

describe('policies', () => {
  it('treats a policy without checks as empty', () => {
    expect(isGuardrailPolicyEmpty(null)).toBe(true);
    expect(isGuardrailPolicyEmpty({})).toBe(true);
    expect(isGuardrailPolicyEmpty({ blockedTerms: { input: 'block', terms: [] } })).toBe(true);
    expect(isGuardrailPolicyEmpty({ secrets: { input: 'flag' } })).toBe(false);
  });

  it('rejects terms that are blank or too large in total', () => {
    expect(() =>
      validateGuardrailPolicy({ blockedTerms: { input: 'block', terms: ['ok', '   '] } })
    ).toThrow(GuardrailPolicyError);

    let terms = Array.from({ length: 500 }, (_, i) => `${'ü'.repeat(49)}${i}`);
    expect(() => validateGuardrailPolicy({ blockedTerms: { input: 'block', terms } })).toThrow(
      /50000 bytes/
    );

    expect(() =>
      validateGuardrailPolicy({ blockedTerms: { input: 'flag', terms: ['acme', 'falcon'] } })
    ).not.toThrow();
  });
});
