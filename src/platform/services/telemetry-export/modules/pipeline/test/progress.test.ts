import { describe, expect, it } from 'vitest';
import { completedSeqAfter } from '../src/lib/progress';

let entries = [
  { seq: 3n, index: 0 },
  { seq: 3n, index: 1 },
  { seq: 5n, index: 2 },
  { seq: 7n, index: 3 }
];

describe('completedSeqAfter', () => {
  it('completes nothing new while the current chunk still has unsent entries', () => {
    expect(completedSeqAfter({ lastSentIndex: 0, entries, lastChunkSeq: 8n })).toBe(2n);
  });

  it('completes every chunk before the next unsent entry, including filtered-out ones', () => {
    expect(completedSeqAfter({ lastSentIndex: 1, entries, lastChunkSeq: 8n })).toBe(4n);
    expect(completedSeqAfter({ lastSentIndex: 2, entries, lastChunkSeq: 8n })).toBe(6n);
  });

  it('completes the whole pass after the last entry', () => {
    expect(completedSeqAfter({ lastSentIndex: 3, entries, lastChunkSeq: 8n })).toBe(8n);
  });

  it('completes the whole pass when nothing was selected', () => {
    expect(completedSeqAfter({ lastSentIndex: -1, entries: [], lastChunkSeq: 8n })).toBe(8n);
  });
});
