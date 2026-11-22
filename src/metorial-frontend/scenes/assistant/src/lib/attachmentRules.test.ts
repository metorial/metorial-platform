import { describe, expect, it } from 'vitest';
import {
  allowedAttachmentTypesMessage,
  attachmentAccept,
  attachmentLimits,
  formatBytes,
  validateAttachmentBatch,
  validateAttachmentFile
} from './attachmentRules';

describe('attachment rules', () => {
  it.each(['notes.md', 'data.JSON', 'main.ts', 'report.csv', 'run.log', 'script.py'])(
    'accepts the text file %s',
    name => {
      expect(validateAttachmentFile({ name, size: 100, type: 'text/plain' })).toEqual({
        ok: true,
        kind: 'text'
      });
    }
  );

  it('accepts text files without a MIME type', () => {
    expect(validateAttachmentFile({ name: 'config.yaml', size: 10 })).toEqual({
      ok: true,
      kind: 'text'
    });
  });

  it('rejects text files over the size limit and accepts the limit itself', () => {
    expect(
      validateAttachmentFile({ name: 'a.txt', size: attachmentLimits.maxTextBytes })
    ).toEqual({ ok: true, kind: 'text' });

    let result = validateAttachmentFile({
      name: 'a.txt',
      size: attachmentLimits.maxTextBytes + 1
    });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.message).toContain('256.0 KB');
  });

  it.each(['image/png', 'image/jpeg', 'image/gif', 'image/webp'])(
    'accepts %s images',
    type => {
      expect(validateAttachmentFile({ name: 'shot', size: 1000, type })).toEqual({
        ok: true,
        kind: 'image'
      });
    }
  );

  it('detects images by extension when the MIME type is empty', () => {
    expect(validateAttachmentFile({ name: 'pasted.PNG', size: 1000 })).toEqual({
      ok: true,
      kind: 'image'
    });
  });

  it('rejects images over the size limit', () => {
    let result = validateAttachmentFile({
      name: 'big.png',
      size: attachmentLimits.maxImageBytes + 1,
      type: 'image/png'
    });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.message).toContain('5.0 MB');
  });

  it('rejects unsupported image types', () => {
    let result = validateAttachmentFile({ name: 'icon.svg', size: 10, type: 'image/svg+xml' });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.message).toContain('PNG, JPEG, GIF, or WebP');
  });

  it('rejects PDFs and binaries with the allowed types message', () => {
    for (let name of ['paper.pdf', 'archive.zip', 'program.exe', 'noextension']) {
      let result = validateAttachmentFile({
        name,
        size: 10,
        type: 'application/octet-stream'
      });
      expect(result.ok).toBe(false);
      expect(!result.ok && result.message).toContain(allowedAttachmentTypesMessage);
    }
  });

  it('rejects empty files', () => {
    expect(validateAttachmentFile({ name: 'a.txt', size: 0 }).ok).toBe(false);
    expect(validateAttachmentFile({ name: 'a.png', size: 0, type: 'image/png' }).ok).toBe(
      false
    );
  });

  it('builds an accept string with images and text extensions', () => {
    expect(attachmentAccept).toContain('image/png');
    expect(attachmentAccept).toContain('.md');
    expect(attachmentAccept).not.toContain('pdf');
  });

  it('formats bytes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.0 MB');
  });

  describe('batches', () => {
    let file = (name: string) => ({ name, size: 10, type: 'text/plain' });

    it('accepts valid files and reports invalid ones separately', () => {
      let { accepted, errors } = validateAttachmentBatch(
        [file('a.txt'), file('b.pdf'), file('c.md')],
        0
      );

      expect(accepted.map(a => a.file.name)).toEqual(['a.txt', 'c.md']);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('b.pdf');
    });

    it('caps the number of attachments per message including existing ones', () => {
      let files = Array.from({ length: 5 }, (_, i) => file(`f${i}.txt`));
      let { accepted, errors } = validateAttachmentBatch(files, 8);

      expect(accepted).toHaveLength(2);
      expect(errors).toHaveLength(3);
      expect(errors[0]).toContain(`up to ${attachmentLimits.maxPerMessage}`);
    });

    it('accepts exactly ten files from an empty composer', () => {
      let files = Array.from({ length: 11 }, (_, i) => file(`f${i}.txt`));
      let { accepted, errors } = validateAttachmentBatch(files, 0);

      expect(accepted).toHaveLength(10);
      expect(errors).toHaveLength(1);
    });
  });
});
