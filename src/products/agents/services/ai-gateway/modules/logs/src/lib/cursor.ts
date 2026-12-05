import { badRequestError, ServiceError } from '@lowerdeck/error';
import type { InferenceLogDocument } from '@mtsrc/ai-gateway-store';

export type LogCursor = { receivedAt: Date; id: string };

// Logs are ordered by `(timing.receivedAt, _id)`: ids alone are not ordered by receipt, and many logs
// can share a receivedAt.
export let encodeLogCursor = (log: Pick<InferenceLogDocument, '_id' | 'timing'>) =>
  `${log.timing.receivedAt.getTime()}:${log._id}`;

export let decodeLogCursor = (cursor: string): LogCursor => {
  let separator = cursor.indexOf(':');
  let receivedAtMs = Number(cursor.slice(0, separator));
  let id = cursor.slice(separator + 1);

  if (separator < 1 || !Number.isSafeInteger(receivedAtMs) || !id) {
    throw new ServiceError(badRequestError({ message: 'The cursor is invalid.' }));
  }

  return { receivedAt: new Date(receivedAtMs), id };
};

export let olderThanCursor = (cursor: LogCursor) => ({
  $or: [
    { 'timing.receivedAt': { $lt: cursor.receivedAt } },
    { 'timing.receivedAt': cursor.receivedAt, _id: { $lt: cursor.id } }
  ]
});

export let newerThanCursor = (cursor: LogCursor) => ({
  $or: [
    { 'timing.receivedAt': { $gt: cursor.receivedAt } },
    { 'timing.receivedAt': cursor.receivedAt, _id: { $gt: cursor.id } }
  ]
});
