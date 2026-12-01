import type { Job } from 'bullmq';

export interface IQueueProcessor {
  start: () => Promise<{ close: () => any } | undefined | void>;
}

export interface QueueJobControls<JobData> {
  defer(delayMs: number, payload: JobData): Promise<never>;
}

export interface IQueue<JobData, QueueOptions> {
  name: string;
  getPendingJobCount(): Promise<number>;
  add(payload: JobData, opts?: QueueOptions): Promise<{}>;
  addMany(payloads: JobData[], opts?: QueueOptions): Promise<void>;
  addManyWithOps(
    payloads: {
      data: JobData;
      opts?: QueueOptions;
    }[]
  ): Promise<void>;
  process(
    cb: (payload: JobData, job: Job, controls: QueueJobControls<JobData>) => Promise<void>
  ): IQueueProcessor;
}
