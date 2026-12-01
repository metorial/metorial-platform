import { delay } from '@lowerdeck/delay';
import type { ExecutionContext } from '@lowerdeck/execution-context';
import {
  createExecutionContext,
  provideExecutionContext,
  withExecutionContextOptional
} from '@lowerdeck/execution-context';
import { generateSnowflakeId } from '@lowerdeck/id';
import { memo } from '@lowerdeck/memo';
import { parseRedisUrl } from '@lowerdeck/redis';
import { getSentry } from '@lowerdeck/sentry';
import {
  hasActiveTraceContext,
  isTelemetryEnabled,
  SpanKind,
  SpanStatusCode,
  trace
} from '@lowerdeck/telemetry';
import type {
  DeduplicationOptions,
  Job,
  JobsOptions,
  JobType,
  QueueOptions,
  WorkerOptions
} from 'bullmq';
import { DelayedError, Queue, QueueEvents, Worker } from 'bullmq';
import { getDatabaseConflictCode } from '../lib/databaseConflict';
import { observeBullMqWorkerErrors } from '../lib/observeBullMqWorkerErrors';
import { queueObserver } from '../lib/observer';
import { QueueRetryError } from '../lib/queueRetryError';
import { reportBullMqError } from '../lib/reportBullMqError';
import type { IQueue } from '../types';

// @ts-ignore
import SuperJson from 'superjson';

let Sentry = getSentry();

let debugLog = (message: string) => {
  if (process.env.QUEUE_DEBUG_LOGGING === 'true') console.log('[QUEUE MANAGER]:', message);
};

let anyQueueStartedRef = { started: false };
let tracer = trace.getTracer('lowerdeck.queue.bullmq');

let compactAttributes = (
  attributes: Record<string, string | number | boolean | undefined>
) => {
  let out: Record<string, string | number | boolean> = {};

  for (let [key, value] of Object.entries(attributes)) {
    if (value !== undefined) out[key] = value;
  }

  return out;
};

let withQueueSpan = async <T>(
  d: {
    name: string;
    kind: SpanKind;
    queueName: string;
    operation: 'publish' | 'process';
    attributes?: Record<string, string | number | boolean | undefined>;
    createSpan?: boolean;
  },
  cb: () => Promise<T>
) => {
  if (d.createSpan === false || !isTelemetryEnabled() || !hasActiveTraceContext()) {
    return await cb();
  }

  return await tracer.startActiveSpan(
    d.name,
    {
      kind: d.kind,
      attributes: compactAttributes({
        'sentry.op': `queue.${d.operation}`,
        'messaging.system': 'bullmq',
        'messaging.operation': d.operation,
        'messaging.destination.name': d.queueName,
        ...d.attributes
      })
    },
    async span => {
      try {
        return await cb();
      } catch (error) {
        if (error instanceof DelayedError) throw error;

        span.recordException(error as Error);
        span.setStatus({
          code: SpanStatusCode.ERROR,
          message: error instanceof Error ? error.message : String(error)
        });
        throw error;
      } finally {
        span.end();
      }
    }
  );
};

let getSerializedExecutionContext = (
  ctx: ExecutionContext | null
): ExecutionContext | null => {
  if (ctx) {
    return createExecutionContext({ ...ctx });
  }

  if (!isTelemetryEnabled() || !hasActiveTraceContext()) {
    return null;
  }

  // Preserve the active trace even when queue publish happens outside an execution context.
  return createExecutionContext({
    type: 'unknown',
    contextId: generateSnowflakeId()
  });
};

let sanitizeJobId = (jobId?: string) => {
  if (jobId && /^-?\d+$/.test(jobId)) return `job_${jobId}`;

  return jobId?.replace(/:/g, '_');
};

// Matched by shape so the queue does not depend on @lowerdeck/lock.
let isLockContentionError = (error: unknown) => {
  let seen = new Set<unknown>();
  let current = error;

  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current);

    let candidate = current as { name?: unknown; isContention?: unknown; cause?: unknown };
    if (candidate.name === 'LockAcquisitionError' && candidate.isContention === true) {
      return true;
    }

    current = candidate.cause;
  }

  return false;
};

// Jobs that fail together (e.g. a cron burst contending on one lock) would otherwise all
// retry at the same instant and collide again, so each retry is spread over 0.5x-1.5x.
export let getBackoffDelayMs = (attemptsMade: number, random: () => number = Math.random) => {
  let baseDelay = 1000;
  let maxDelay = 1000 * 60 * 10; // 10 minutes

  let delay = baseDelay * Math.pow(2, attemptsMade - 1) * (0.5 + random());

  return Math.min(delay, maxDelay);
};

export interface BullMqQueueOptions {
  delay?: number;
  id?: string;
  deduplication?: DeduplicationOptions;
}

export interface BullMqCreateOptions {
  name: string;
  globalConcurrency?: number;
  jobOpts?: JobsOptions;
  queueOpts?: Omit<QueueOptions, 'connection'>;
  workerOpts?: Omit<WorkerOptions, 'connection'>;
  redisUrl: string;
}

export let createBullMqQueue = <JobData>(
  opts: BullMqCreateOptions
): IQueue<JobData, BullMqQueueOptions> => {
  let redisOpts = parseRedisUrl(opts.redisUrl);
  // Worker-only processes define hundreds of queues. Constructing every producer Queue
  // eagerly opens a Redis connection even when that process never publishes to it.
  let useQueue = memo(() => {
    let queue = new Queue<JobData>(opts.name, {
      ...opts.queueOpts,
      connection: redisOpts,
      defaultJobOptions: {
        removeOnComplete: true,
        removeOnFail: {
          age: 60 * 60 * 24 // 1 day
        },
        backoff: {
          type: 'custom'
        },
        attempts: 25,
        keepLogs: 10,
        ...opts.jobOpts
      }
    });
    queue.on('error', error => reportBullMqError(`Queue ${opts.name}`, error));
    return queue;
  });

  let useQueueEvents = memo(() => {
    let queueEvents = new QueueEvents(opts.name, { connection: redisOpts });
    queueEvents.on('error', error => reportBullMqError(`Queue events ${opts.name}`, error));
    return queueEvents;
  });

  let publishMany = async (
    payloads: Array<{
      data: JobData;
      opts?: BullMqQueueOptions;
    }>,
    queueAddOpts?: BullMqQueueOptions
  ) => {
    await withExecutionContextOptional(async ctx => {
      let serializedExecutionContext = getSerializedExecutionContext(ctx);

      await withQueueSpan(
        {
          name: `queue publish batch: ${opts.name}`,
          kind: SpanKind.PRODUCER,
          queueName: opts.name,
          operation: 'publish',
          attributes: {
            'messaging.batch.message_count': payloads.length
          }
        },
        async () =>
          await useQueue().addBulk(
            payloads.map(
              payload =>
                ({
                  name: 'j',
                  data: {
                    payload: SuperJson.serialize(payload.data),
                    $$execution_context$$: serializedExecutionContext
                  },
                  opts: {
                    delay: payload.opts?.delay ?? queueAddOpts?.delay,
                    jobId: sanitizeJobId(payload.opts?.id ?? queueAddOpts?.id),
                    deduplication: payload.opts?.deduplication ?? queueAddOpts?.deduplication
                  }
                }) as any
            )
          )
      );
    });
  };

  return {
    name: opts.name,

    getPendingJobCount: () =>
      useQueue().getJobCountByTypes(
        'waiting',
        // BullMQ's count script supports the paused list, which JobType omits.
        'paused' as JobType,
        'active',
        'delayed',
        'prioritized',
        'waiting-children'
      ),

    add: async (payload, queueAddOpts) => {
      let job = await withExecutionContextOptional(async ctx => {
        let serializedExecutionContext = getSerializedExecutionContext(ctx);

        return await withQueueSpan(
          {
            name: `queue publish: ${opts.name}`,
            kind: SpanKind.PRODUCER,
            queueName: opts.name,
            operation: 'publish'
          },
          async () =>
            await useQueue().add(
              'j' as any,
              {
                payload: SuperJson.serialize(payload),
                $$execution_context$$: serializedExecutionContext
              } as any,
              {
                delay: queueAddOpts?.delay,
                jobId: sanitizeJobId(queueAddOpts?.id),
                deduplication: queueAddOpts?.deduplication
              }
            )
        );
      });

      return {
        async waitUntilFinished(opts?: { timeout?: number }) {
          let events = useQueueEvents();
          await job.waitUntilFinished(events, opts?.timeout);
        }
      };
    },

    addMany: async (payloads, queueAddOpts) => {
      await publishMany(
        payloads.map(payload => ({ data: payload })),
        queueAddOpts
      );
    },

    addManyWithOps: async payloads => {
      await publishMany(payloads.map(payload => ({ data: payload.data, opts: payload.opts })));
    },

    process: cb => {
      let started = false;

      if (process.env.QUEUE_DEBUG_LOGGING === 'true') {
        setTimeout(() => {
          if (anyQueueStartedRef.started && !started) {
            debugLog(`Queue ${opts.name} was not started within 10 seconds`);
          }
        }, 10000);
      }

      return {
        start: async () => {
          debugLog(`Starting queue ${opts.name} using BullMQ`);
          started = true;
          anyQueueStartedRef.started = true;

          let runJob = async (job: Job<JobData>) => {
            let data = job.data as any;
            let parentExecutionContext = (data as any)
              .$$execution_context$$ as ExecutionContext;
            while (
              parentExecutionContext &&
              parentExecutionContext.type == 'job' &&
              parentExecutionContext.parent
            )
              parentExecutionContext = parentExecutionContext.parent;

            let jobExecutionContext = createExecutionContext({
              type: 'job',
              contextId: job.id ?? generateSnowflakeId(),
              queue: opts.name,
              parent: parentExecutionContext
            });

            let startedAt = performance.now();
            let observe = (outcome: 'completed' | 'failed') => {
              let event = {
                queue: opts.name,
                outcome,
                durationSeconds: (performance.now() - startedAt) / 1000,
                waitSeconds:
                  job.processedOn && job.timestamp
                    ? Math.max(0, (job.processedOn - job.timestamp) / 1000)
                    : undefined,
                attempt: job.attemptsMade + 1
              };

              for (let listener of [queueObserver.onJob, ...queueObserver.listeners]) {
                try {
                  listener?.(event);
                } catch {}
              }
            };

            return await provideExecutionContext(jobExecutionContext, async () => {
              try {
                let payload: any;

                try {
                  payload = SuperJson.deserialize(data.payload);
                } catch (e: any) {
                  payload = data.payload;
                }

                await withQueueSpan(
                  {
                    name: `queue process: ${opts.name}`,
                    kind: SpanKind.CONSUMER,
                    queueName: opts.name,
                    operation: 'process',
                    createSpan: true,
                    attributes: {
                      'messaging.message.id': job.id ? String(job.id) : undefined,
                      'messaging.message.retry.count': job.attemptsMade
                    }
                  },
                  async () =>
                    await cb(payload, job, {
                      defer: async (delayMs, nextPayload) => {
                        if (!job.token) throw new Error('Cannot defer a job without its lock');

                        await job.updateData({
                          ...data,
                          payload: SuperJson.serialize(nextPayload)
                        });
                        await job.moveToDelayed(Date.now() + delayMs, job.token);
                        throw new DelayedError();
                      }
                    })
                );

                observe('completed');
              } catch (e: any) {
                if (e instanceof DelayedError) throw e;

                observe('failed');

                let conflictCode = getDatabaseConflictCode(e);
                let attemptLimit = job.opts?.attempts ?? opts.jobOpts?.attempts ?? 25;

                if (e instanceof QueueRetryError) {
                  await delay(1000);
                  throw e;
                } else if (conflictCode && job.attemptsMade + 1 < attemptLimit) {
                  await delay(1000 + Math.random() * 10000);
                  throw e;
                } else if (isLockContentionError(e) && job.attemptsMade + 1 < attemptLimit) {
                  // Another holder had the lock for the whole acquisition window. The job is
                  // retried with backoff, so only an exhausted retry budget is worth reporting.
                  throw e;
                } else {
                  if (conflictCode) {
                    Sentry.setContext('databaseConflict', {
                      retryCount: job.attemptsMade,
                      attemptLimit,
                      code: conflictCode
                    });
                  }

                  Sentry.captureException(e);
                  reportBullMqError(`Job failed in queue ${opts.name}`, e);
                  throw e;
                }
              }
            });
          };

          queueObserver.stats.set(opts.name, async () => {
            let queue = useQueue();
            let counts = await queue.getJobCounts(
              'waiting',
              'active',
              'delayed',
              'failed',
              'prioritized'
            );
            let oldestWaitingAgeSeconds = 0;

            if ((counts.waiting ?? 0) > 0) {
              let [oldest] = await queue.getWaiting(0, 0);
              if (oldest?.timestamp) {
                oldestWaitingAgeSeconds = Math.max(0, (Date.now() - oldest.timestamp) / 1000);
              }
            }

            return { counts, oldestWaitingAgeSeconds };
          });

          let worker = new Worker<JobData>(
            opts.name,
            async job =>
              await Sentry.withIsolationScope(async scope => {
                scope.setTransactionName(`queue process: ${opts.name}`);
                scope.setTag('queue', opts.name);
                if (job.id) scope.setTag('queue.job_id', String(job.id));

                return await runJob(job);
              }),
            {
              concurrency: 5,
              ...opts.workerOpts,
              connection: redisOpts,
              autorun: false,

              settings: {
                ...opts.workerOpts?.settings,

                backoffStrategy: (attemptsMade: number) => getBackoffDelayMs(attemptsMade)
              }
            }
          );

          observeBullMqWorkerErrors(worker, `Worker for queue ${opts.name}`);

          // Do not let the processor-composition layer move on to the next queue until
          // this worker has an established Redis connection.
          try {
            await worker.waitUntilReady();
            if (opts.globalConcurrency !== undefined) {
              await useQueue().setGlobalConcurrency(opts.globalConcurrency);
            }
          } catch (error) {
            await worker.close(true);
            throw error;
          }
          void worker.run().catch(error => {
            Sentry.captureException(error, {
              tags: {
                queueName: opts.name,
                queueOperation: 'run'
              }
            });
            reportBullMqError(`Queue ${opts.name} stopped unexpectedly`, error);
          });

          return {
            close: () => {
              queueObserver.stats.delete(opts.name);
              return worker.close();
            }
          };
        }
      };
    }
  };
};
