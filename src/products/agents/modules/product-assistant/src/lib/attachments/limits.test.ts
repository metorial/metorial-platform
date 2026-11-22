import { describe, expect, it } from 'vitest';
import {
  attachmentImageMaxBytes,
  attachmentsPerConversationMax,
  attachmentsPerMessageMax,
  attachmentTextInlineMaxBytes,
  attachmentTextMaxBytes,
  attachmentTextTotalMaxBytes
} from './limits';

describe('attachment limits', () => {
  it('match the documented caps', () => {
    expect(attachmentTextMaxBytes).toBe(256 * 1024);
    expect(attachmentImageMaxBytes).toBe(5_000_000);
    expect(attachmentsPerMessageMax).toBe(10);
    expect(attachmentsPerConversationMax).toBe(25);
    expect(attachmentTextTotalMaxBytes).toBe(4 * 1024 * 1024);
    expect(attachmentTextInlineMaxBytes).toBe(16 * 1024);
  });

  it('keep the per-file and total caps consistent', () => {
    expect(attachmentTextMaxBytes).toBeLessThan(attachmentTextTotalMaxBytes);
    expect(attachmentTextInlineMaxBytes).toBeLessThan(attachmentTextMaxBytes);
  });
});
