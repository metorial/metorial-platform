import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { observeBullMqWorkerErrors } from './observeBullMqWorkerErrors';

let createWorker = () => {
  let paused = false;
  let worker = Object.assign(new EventEmitter(), {
    isPaused: () => paused,
    isRunning: () => true,
    pause: vi.fn(async () => {
      paused = true;
    }),
    resume: vi.fn(async () => {
      paused = false;
    })
  });

  observeBullMqWorkerErrors(worker, 'Worker for queue test');
  return worker;
};

describe('observeBullMqWorkerErrors', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('pauses on Redis memory errors without waiting for active jobs, then resumes once', async () => {
    let worker = createWorker();
    let error = new Error("OOM command not allowed when used memory > 'maxmemory'.");

    worker.emit('error', error);
    worker.emit('error', error);
    await vi.advanceTimersByTimeAsync(0);

    expect(worker.pause).toHaveBeenCalledExactlyOnceWith(true);
    expect(worker.isPaused()).toBe(true);

    await vi.advanceTimersByTimeAsync(14_999);
    expect(worker.resume).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(worker.resume).toHaveBeenCalledOnce();
    expect(worker.isPaused()).toBe(false);

    worker.emit('error', error);
    await vi.advanceTimersByTimeAsync(0);
    expect(worker.pause).toHaveBeenCalledTimes(2);
  });

  it('does not pause for other errors', async () => {
    let worker = createWorker();

    worker.emit('error', new Error('Connection closed'));
    await vi.runAllTimersAsync();

    expect(worker.pause).not.toHaveBeenCalled();
    expect(worker.resume).not.toHaveBeenCalled();
  });

  it('cancels the pending resume when the worker closes', async () => {
    let worker = createWorker();

    worker.emit('error', new Error('OOM command not allowed'));
    await vi.advanceTimersByTimeAsync(0);
    worker.emit('closing', 'closing queue');
    worker.emit('error', new Error('OOM command not allowed'));
    await vi.runAllTimersAsync();

    expect(worker.pause).toHaveBeenCalledOnce();
    expect(worker.resume).not.toHaveBeenCalled();
  });
});
