import type { DestinationLimits } from './destination';

export type EncodedEntry<Meta> = { json: string; bytes: number; meta: Meta };

export type BatchPlan<Meta> = {
  batches: EncodedEntry<Meta>[][];
  oversized: EncodedEntry<Meta>[];
};

let encoder = new TextEncoder();

export let encodeEntry = <Meta>(value: unknown, meta: Meta): EncodedEntry<Meta> => {
  let json = JSON.stringify(value);
  return { json, bytes: encoder.encode(json).byteLength, meta };
};

export let planBatches = <Meta>(
  entries: EncodedEntry<Meta>[],
  limits: DestinationLimits
): BatchPlan<Meta> => {
  let batches: EncodedEntry<Meta>[][] = [];
  let oversized: EncodedEntry<Meta>[] = [];

  let current: EncodedEntry<Meta>[] = [];
  let currentBytes = limits.batchOverheadBytes;

  for (let entry of entries) {
    if (entry.bytes > limits.maxEntryBytes) {
      oversized.push(entry);
      continue;
    }

    let addedBytes = entry.bytes + (current.length ? limits.entrySeparatorBytes : 0);
    let full =
      current.length >= limits.maxBatchCount ||
      currentBytes + addedBytes > limits.maxBatchBytes;

    if (full && current.length) {
      batches.push(current);
      current = [];
      currentBytes = limits.batchOverheadBytes;
      addedBytes = entry.bytes;
    }

    current.push(entry);
    currentBytes += addedBytes;
  }

  if (current.length) batches.push(current);

  return { batches, oversized };
};
