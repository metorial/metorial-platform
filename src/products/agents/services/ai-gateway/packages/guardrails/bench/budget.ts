import { scan } from '../src';
import { buildPrompt, everyCheck } from './fixtures';

let budgetMs = 2;
let warmup = 200;
let iterations = 1000;

let prompt = buildPrompt(100 * 1024);

for (let i = 0; i < warmup; i++) scan(prompt, everyCheck);

let samples: number[] = [];
for (let i = 0; i < iterations; i++) {
  let started = performance.now();
  scan(prompt, everyCheck);
  samples.push(performance.now() - started);
}

samples.sort((a, b) => a - b);
let percentile = (p: number) =>
  samples[Math.min(samples.length - 1, Math.floor(samples.length * p))]!;
let p50 = percentile(0.5);
let p99 = percentile(0.99);

console.log(
  `guardrails scan, 100 KB, every check: p50 ${p50.toFixed(3)} ms, p99 ${p99.toFixed(3)} ms (budget ${budgetMs} ms)`
);

if (p99 > budgetMs) {
  console.error('The p99 scan time is over budget.');
  process.exit(1);
}
