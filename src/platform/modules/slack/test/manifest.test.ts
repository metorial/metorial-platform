import { describe, expect, it } from 'vitest';
import { buildSlackAppManifest } from '../src/lib/app';

describe('buildSlackAppManifest', () => {
  it('points every Slack URL at the Slack route prefix', () => {
    let manifest = buildSlackAppManifest({ publicUrl: 'https://api.example.com/' });
    let prefix = 'https://api.example.com/_metorial_slack_';

    expect(manifest.settings.event_subscriptions.request_url).toBe(`${prefix}/events`);
    expect(manifest.settings.interactivity.request_url).toBe(`${prefix}/interactivity`);
    expect(manifest.features.slash_commands[0]!.url).toBe(`${prefix}/commands`);
    expect(manifest.oauth_config.redirect_urls).toEqual([
      `${prefix}/oauth/callback`,
      `${prefix}/oidc/callback`
    ]);
  });
});
