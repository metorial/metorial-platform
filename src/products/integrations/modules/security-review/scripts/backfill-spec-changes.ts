import { v } from '@lowerdeck/validation';

let input = v.object({ since: v.date(), until: v.date() }).validate({
  since: process.argv[2],
  until: process.argv[3]
});

if (!input.success || process.argv.length != 4) {
  throw new Error(
    'Usage: bun run backfill:spec-changes <start ISO timestamp> <end ISO timestamp>'
  );
}

if (process.env.LOWERDECK_OFFLINE == '1')
  throw new Error('Backfill requires a Redis connection');

let { enqueueSecurityReviewSpecChangeBackfill } =
  await import('../src/queues/specChangeQueue');
await enqueueSecurityReviewSpecChangeBackfill(input.value);

console.log('Queued the provider spec-change review backfill.');
process.exit(0);
