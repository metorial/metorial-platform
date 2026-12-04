import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({ guardedFetch: vi.fn() }));

vi.mock('../src/lib/fetch', async importOriginal => ({
  ...(await importOriginal<typeof import('../src/lib/fetch')>()),
  guardedFetch: mocks.guardedFetch
}));

import { downloadWebImage } from '../src/lib/downloadImage';
import { ImageRejectedError } from '../src/lib/imageProbe';

let pngBytes = () => {
  let bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  bytes.set([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 8);

  let view = new DataView(bytes.buffer);
  view.setUint32(16, 64);
  view.setUint32(20, 64);

  return bytes;
};

describe('downloadWebImage', () => {
  beforeEach(() => mocks.guardedFetch.mockReset());

  it('returns the bytes with the sniffed content type', async () => {
    mocks.guardedFetch.mockResolvedValue({
      bytes: pngBytes(),
      finalUrl: 'https://lumon.com/icon.png'
    });

    let image = await downloadWebImage('https://lumon.com/icon.png');

    expect(image.format).toBe('png');
    expect(image.contentType).toBe('image/png');
    expect(image.width).toBe(64);
  });

  it('returns clean svg images', async () => {
    mocks.guardedFetch.mockResolvedValue({
      bytes: new TextEncoder().encode(
        '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"></svg>'
      ),
      finalUrl: 'https://lumon.com/icon.svg'
    });

    let image = await downloadWebImage('https://lumon.com/icon.svg');

    expect(image.format).toBe('svg');
    expect(image.contentType).toBe('image/svg+xml');
  });

  it('rejects scripted svg and non-image responses', async () => {
    mocks.guardedFetch.mockResolvedValue({
      bytes: new TextEncoder().encode(
        '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><script>alert(1)</script></svg>'
      ),
      finalUrl: 'https://lumon.com/icon.svg'
    });
    await expect(downloadWebImage('https://lumon.com/icon.svg')).rejects.toBeInstanceOf(
      ImageRejectedError
    );

    mocks.guardedFetch.mockResolvedValue({
      bytes: new TextEncoder().encode('<html></html>'),
      finalUrl: 'https://lumon.com/'
    });
    await expect(downloadWebImage('https://lumon.com/')).rejects.toBeInstanceOf(
      ImageRejectedError
    );
  });
});
