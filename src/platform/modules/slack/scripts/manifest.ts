import { buildSlackAppManifest } from '../src/lib/app';

let publicUrl = process.argv[2] ?? process.env.SLACK_PUBLIC_URL ?? process.env.API_URL;
if (!publicUrl) {
  console.error('Usage: bun run slack:manifest <public url>');
  process.exit(1);
}

console.log(
  JSON.stringify(buildSlackAppManifest({ publicUrl, name: process.argv[3] }), null, 2)
);
