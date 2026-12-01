import { test } from 'vitest';
import { createPlaceholders, redact, scan } from '../src';
import { buildPrompt, everyCheck } from './fixtures';

let prompt = buildPrompt(100 * 1024);

test('a 100 KB prompt with every check on', { timeout: 60_000 }, async ({ bench }) => {
  await bench.compare(
    bench('scan', () => {
      scan(prompt, everyCheck);
    }),
    bench('scan and redact', () => {
      redact(prompt, scan(prompt, everyCheck), createPlaceholders());
    }),
    { time: 1000 }
  );
});
