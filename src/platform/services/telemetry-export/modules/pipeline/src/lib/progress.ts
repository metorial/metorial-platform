export type EntryPosition = { seq: bigint; index: number };

// Entries are sent strictly in order. After a batch lands, every chunk before the next unsent
// entry's chunk is complete, even chunks whose records were all filtered out or dropped.
export let completedSeqAfter = (d: {
  lastSentIndex: number;
  entries: EntryPosition[];
  lastChunkSeq: bigint;
}) => {
  let next = d.entries[d.lastSentIndex + 1];
  if (!next) return d.lastChunkSeq;

  return next.seq - 1n;
};
