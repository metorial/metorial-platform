import { expect, test } from 'bun:test';
import { formatSpdx, parseSpdx, spdxIds } from '../src/spdx';

test('parses compound expressions with precedence', () => {
  expect(formatSpdx(parseSpdx('MIT OR Apache-2.0 AND BSD-3-Clause'))).toBe(
    '(MIT OR (Apache-2.0 AND BSD-3-Clause))'
  );
});

test('treats the Cargo slash separator as OR', () => {
  expect(formatSpdx(parseSpdx('MIT/Apache-2.0'))).toBe('(MIT OR Apache-2.0)');
});

test('normalizes deprecated GPL identifiers', () => {
  expect(spdxIds(parseSpdx('GPL-3.0'))).toEqual(['GPL-3.0-only']);
  expect(spdxIds(parseSpdx('LGPL-2.1+'))).toEqual(['LGPL-2.1-only']);
});

test('keeps WITH exceptions attached to their license', () => {
  expect(formatSpdx(parseSpdx('GPL-2.0-only WITH Classpath-exception-2.0'))).toBe(
    'GPL-2.0-only WITH Classpath-exception-2.0'
  );
});

test('rejects malformed expressions', () => {
  expect(() => parseSpdx('(MIT OR')).toThrow();
  expect(() => parseSpdx('MIT AND')).toThrow();
  expect(() => parseSpdx('MIT Apache-2.0')).toThrow();
});
