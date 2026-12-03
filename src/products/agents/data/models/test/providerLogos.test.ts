import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { providerLogosBaseUrl, readProviderLogos } from '../src/sources/providerLogos';

describe('readProviderLogos', () => {
  it('builds CDN urls for labs and providers that have a file', async () => {
    let root = await mkdtemp(path.join(tmpdir(), 'provider-logos-'));
    await mkdir(path.join(root, 'ai', 'labs'), { recursive: true });
    await mkdir(path.join(root, 'ai', 'providers'), { recursive: true });
    await writeFile(path.join(root, 'ai', 'labs', 'openai.svg'), '<svg/>');
    await writeFile(path.join(root, 'ai', 'providers', 'fireworks-ai.svg'), '<svg/>');

    let logos = await readProviderLogos(root);

    expect(logos.urlFor('labs', ['openai'])).toBe(`${providerLogosBaseUrl}/labs/openai.svg`);
    expect(logos.urlFor('providers', ['fireworks', 'fireworks-ai'])).toBe(
      `${providerLogosBaseUrl}/providers/fireworks-ai.svg`
    );
    expect(logos.urlFor('providers', ['openai'])).toBeNull();
  });
});
