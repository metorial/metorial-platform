import { compileGuardrailPolicy } from '../src';

let paragraphs = [
  'The quarterly report is attached. Revenue grew 12.5% to $4,210,000 compared to Q2 2025, and the',
  'team closed 318 tickets (median time 4h 12m). Contact jane.doe@example.com or call',
  '+1 415 555 2671 if anything is unclear. Server 10.20.30.40 restarted at 12:30:45 UTC.',
  '```ts\nexport let handler = async (event: { id: string; items: number[] }) => {\n',
  '  let total = event.items.reduce((sum, item) => sum + item, 0);\n  return { id: event.id, total };\n};\n```',
  '{"order_id": "ord_8f3k2l", "amount": 1999, "currency": "usd", "created": 1700000000, "items": [1, 2, 3]}',
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et',
  'dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip.',
  'See https://docs.example.com/v2/guides/getting-started?ref=nav#install for the 3.4.1 release notes.',
  'Dates: 2026-11-23, 23/11/2026, Nov 23. Versions: v1.2.3, 2.0.0-beta.4. Hash: 9f86d081884c7d659a2feb.'
];

export let buildPrompt = (bytes: number) => {
  let parts: string[] = [];
  let length = 0;

  for (let i = 0; length < bytes; i++) {
    let paragraph = paragraphs[i % paragraphs.length]!;
    parts.push(paragraph);
    length += paragraph.length + 1;
  }

  return parts.join('\n').slice(0, bytes);
};

export let blockedTerms = Array.from({ length: 200 }, (_, i) => `codename term ${i}`).concat([
  'project falcon',
  'acme internal',
  'confidential roadmap'
]);

export let everyCheck = compileGuardrailPolicy({
  pii: { input: 'redact', output: 'flag' },
  secrets: { input: 'block', output: 'flag' },
  blockedTerms: { input: 'block', output: 'flag', terms: blockedTerms }
});
