import { describe, expect, it, vi } from 'vitest';
import { attachmentImageMaxBytes, attachmentTextMaxBytes } from './limits';
import {
  decodeAttachmentText,
  sniffImageMediaType,
  validateAttachmentContent
} from './validate';

vi.mock('@metorial/module-file', () => ({
  textFileExtensions: new Set(['txt', 'md', 'csv', 'json', 'ts', 'svg'])
}));

let encode = (value: string) => new TextEncoder().encode(value);

let png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
let jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
let gif = encode('GIF89a......');
let webp = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20
]);

let rejects = (run: () => unknown, pattern: RegExp) => {
  try {
    run();
  } catch (error: any) {
    expect(JSON.stringify(error.data ?? error)).toMatch(pattern);
    return;
  }

  throw new Error('expected the call to throw');
};

describe('sniffImageMediaType', () => {
  it('detects image types by magic bytes', () => {
    expect(sniffImageMediaType(png)).toBe('image/png');
    expect(sniffImageMediaType(jpeg)).toBe('image/jpeg');
    expect(sniffImageMediaType(gif)).toBe('image/gif');
    expect(sniffImageMediaType(webp)).toBe('image/webp');
    expect(sniffImageMediaType(encode('hello world'))).toBeNull();
  });
});

describe('validateAttachmentContent', () => {
  it('accepts allowed text files', () => {
    expect(validateAttachmentContent({ fileName: 'notes.md', bytes: encode('# Hi') })).toEqual(
      {
        kind: 'text',
        mediaType: 'text/markdown',
        byteSize: 4
      }
    );
    expect(
      validateAttachmentContent({ fileName: 'a.ts', bytes: encode('let a = 1') }).kind
    ).toBe('text');
  });

  it('accepts images and ignores the client file name for the media type', () => {
    expect(validateAttachmentContent({ fileName: 'photo.png', bytes: png })).toMatchObject({
      kind: 'image',
      mediaType: 'image/png'
    });
    expect(validateAttachmentContent({ fileName: 'renamed.txt', bytes: jpeg })).toMatchObject({
      kind: 'image',
      mediaType: 'image/jpeg'
    });
  });

  it('rejects an image extension whose content is not an image', () => {
    rejects(
      () => validateAttachmentContent({ fileName: 'x.png', bytes: encode('not a png') }),
      /does not match/
    );
  });

  it('rejects SVG by extension and by content', () => {
    rejects(
      () => validateAttachmentContent({ fileName: 'x.svg', bytes: encode('<svg></svg>') }),
      /SVG/
    );
    rejects(
      () =>
        validateAttachmentContent({ fileName: 'x.txt', bytes: encode('  <svg xmlns="a">') }),
      /SVG/
    );
  });

  it('rejects unknown and missing extensions and names the allowed types', () => {
    rejects(
      () => validateAttachmentContent({ fileName: 'x.exe', bytes: encode('MZ') }),
      /Allowed types/
    );
    rejects(
      () => validateAttachmentContent({ fileName: 'Makefile', bytes: encode('all:') }),
      /without an extension/
    );
  });

  it('rejects invalid UTF-8 and NUL bytes', () => {
    rejects(
      () =>
        validateAttachmentContent({ fileName: 'x.txt', bytes: Uint8Array.from([0xc3, 0x28]) }),
      /UTF-8/
    );
    rejects(
      () => validateAttachmentContent({ fileName: 'x.txt', bytes: encode('a\u0000b') }),
      /NUL/
    );
  });

  it('enforces the size limits', () => {
    rejects(
      () =>
        validateAttachmentContent({
          fileName: 'big.txt',
          bytes: new Uint8Array(attachmentTextMaxBytes + 1).fill(97)
        }),
      /limit/
    );

    let bigImage = new Uint8Array(attachmentImageMaxBytes + 1);
    bigImage.set(png);
    rejects(
      () => validateAttachmentContent({ fileName: 'big.png', bytes: bigImage }),
      /limit/
    );

    expect(
      validateAttachmentContent({
        fileName: 'ok.txt',
        bytes: new Uint8Array(attachmentTextMaxBytes).fill(97)
      }).kind
    ).toBe('text');
  });
});

describe('decodeAttachmentText', () => {
  it('strips a UTF-8 BOM', () => {
    let bytes = Uint8Array.from([0xef, 0xbb, 0xbf, ...encode('hello')]);

    expect(decodeAttachmentText(bytes)).toBe('hello');
  });
});
