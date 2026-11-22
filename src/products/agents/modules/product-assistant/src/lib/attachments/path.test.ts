import { describe, expect, it } from 'vitest';
import { attachmentNameMaxLength } from './limits';
import { attachmentMountPath, dedupeAttachmentName, normalizeAttachmentName } from './path';

describe('normalizeAttachmentName', () => {
  it('keeps plain names', () => {
    expect(normalizeAttachmentName('report.md')).toBe('report.md');
  });

  it('drops directories and traversal', () => {
    expect(normalizeAttachmentName('../../etc/passwd')).toBe('passwd');
    expect(normalizeAttachmentName('C:\\Users\\me\\notes.txt')).toBe('notes.txt');
    expect(normalizeAttachmentName('a/b/')).toBe('attachment');
  });

  it('replaces control characters and handles empty names', () => {
    expect(normalizeAttachmentName('a\u0000b\nc.txt')).toBe('a_b_c.txt');
    expect(normalizeAttachmentName('')).toBe('attachment');
    expect(normalizeAttachmentName('..')).toBe('attachment');
    expect(normalizeAttachmentName('   ')).toBe('attachment');
  });

  it('truncates long names but keeps the extension', () => {
    let name = normalizeAttachmentName(`${'a'.repeat(300)}.csv`);

    expect(name.length).toBe(attachmentNameMaxLength);
    expect(name.endsWith('.csv')).toBe(true);
  });
});

describe('dedupeAttachmentName', () => {
  it('returns the name when it is free', () => {
    expect(dedupeAttachmentName('a.txt', ['b.txt'])).toBe('a.txt');
  });

  it('adds a numeric suffix before the extension', () => {
    expect(dedupeAttachmentName('a.txt', ['a.txt'])).toBe('a-2.txt');
    expect(dedupeAttachmentName('a.txt', ['a.txt', 'a-2.txt'])).toBe('a-3.txt');
    expect(dedupeAttachmentName('Dockerfile', ['Dockerfile'])).toBe('Dockerfile-2');
  });

  it('stays within the length limit', () => {
    let name = normalizeAttachmentName(`${'a'.repeat(300)}.csv`);
    let next = dedupeAttachmentName(name, [name]);

    expect(next).not.toBe(name);
    expect(next.length).toBeLessThanOrEqual(attachmentNameMaxLength);
    expect(next.endsWith('-2.csv')).toBe(true);
  });
});

describe('attachmentMountPath', () => {
  it('mounts under /attachments', () => {
    expect(attachmentMountPath('a.txt')).toBe('/attachments/a.txt');
  });
});
