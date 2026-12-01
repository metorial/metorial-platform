import type { Worker } from 'bullmq';
import { reportBullMqError } from './reportBullMqError';

let minRetryDelayMs = 10_000;
let retryJitterMs = 10_000;

type WorkerErrorSource = Pick<Worker, 'isRunning' | 'isPaused' | 'pause' | 'resume'> & {
  on(event: 'error', listener: (error: Error) => void): void;
  once(event: 'closing', listener: () => void): void;
};

export let observeBullMqWorkerErrors = (worker: WorkerErrorSource, operation: string) => {
  let closing = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  worker.once('closing', () => {
    closing = true;
    clearTimeout(retryTimer);
  });

  worker.on('error', error => {
    reportBullMqError(operation, error);
    if (
      !error.message.startsWith('OOM command not allowed') ||
      closing ||
      retryTimer ||
      !worker.isRunning() ||
      worker.isPaused()
    ) {
      return;
    }

    // BullMQ's fetch loop emits Redis command errors without waiting for its network retry delay.
    let pause = Promise.resolve()
      .then(() => {
        if (!closing) return worker.pause(true);
      })
      .catch(error => reportBullMqError(operation, error));

    retryTimer = setTimeout(
      async () => {
        await pause;
        retryTimer = undefined;
        if (closing || !worker.isPaused()) return;

        await worker.resume().catch(error => reportBullMqError(operation, error));
      },
      minRetryDelayMs + Math.random() * retryJitterMs
    );
    retryTimer.unref();
  });
};
