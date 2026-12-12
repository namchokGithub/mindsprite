import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRgbaBuffer } from '../../core/image/rgba-buffer';
import { createJobManager, type WorkerEvents } from './job-manager';
import type { RunRequest, WorkerRequest } from './protocol';

function fakeWorkers() {
  const ports: {
    events: WorkerEvents;
    sent: { message: WorkerRequest; transfer: Transferable[] }[];
    terminated: boolean;
  }[] = [];
  const spawn = (events: WorkerEvents) => {
    const port = {
      events,
      sent: [] as (typeof ports)[number]['sent'],
      terminated: false,
    };
    ports.push(port);
    return {
      postMessage: (message: WorkerRequest, transfer: Transferable[]) =>
        port.sent.push({ message, transfer }),
      terminate: () => {
        port.terminated = true;
      },
    };
  };
  const runs = () =>
    ports.flatMap((port) =>
      port.sent
        .map((s) => s.message)
        .filter((m): m is RunRequest => m.type === 'run'),
    );
  return { ports, spawn, runs };
}

const blob = new Blob(['png']);
const sliceInput = { source: { kind: 'blob', blob } as const, params: {} };

afterEach(() => {
  vi.useRealTimers();
});

describe('job manager', () => {
  it('reports progress in order, resolves output, and runs jobs one at a time', async () => {
    const workers = fakeWorkers();
    const manager = createJobManager({ spawn: workers.spawn });
    const progress: number[] = [];
    const first = manager.run('auto-slice', sliceInput, {
      onProgress: (f) => progress.push(f),
    });
    const second = manager.run('auto-slice', sliceInput);

    expect(workers.runs().map((r) => r.id)).toEqual([first.id]);
    expect(second.state).toBe('queued');
    const { events } = workers.ports[0]!;
    for (const fraction of [0.25, 0.5, 1]) {
      events.onMessage({ type: 'progress', id: first.id, fraction });
    }
    const rects = [{ x: 1, y: 2, width: 3, height: 4 }];
    events.onMessage({ type: 'done', id: first.id, output: rects });

    expect(await first.result).toEqual({ status: 'done', output: rects });
    expect(progress).toEqual([0.25, 0.5, 1]);
    expect(workers.runs().map((r) => r.id)).toEqual([first.id, second.id]);
    expect(second.state).toBe('running');
    expect(workers.ports).toHaveLength(1);
  });

  it('cancels a queued job without sending it', async () => {
    const workers = fakeWorkers();
    const manager = createJobManager({ spawn: workers.spawn });
    const first = manager.run('auto-slice', sliceInput);
    const second = manager.run('auto-slice', sliceInput);
    second.cancel();
    workers.ports[0]!.events.onMessage({
      type: 'done',
      id: first.id,
      output: [],
    });

    expect(await second.result).toEqual({ status: 'cancelled' });
    expect(workers.runs().map((r) => r.id)).toEqual([first.id]);
  });

  it('settles a running job at once, drops its progress, and reuses the worker after the ack', async () => {
    const workers = fakeWorkers();
    const manager = createJobManager({ spawn: workers.spawn });
    const progress: number[] = [];
    const job = manager.run('auto-slice', sliceInput, {
      onProgress: (f) => progress.push(f),
    });
    const next = manager.run('auto-slice', sliceInput);
    const { events, sent } = workers.ports[0]!;
    events.onMessage({ type: 'progress', id: job.id, fraction: 0.1 });
    job.cancel();

    expect(await job.result).toEqual({ status: 'cancelled' });
    expect(sent.at(-1)!.message).toEqual({ type: 'cancel', id: job.id });
    events.onMessage({ type: 'progress', id: job.id, fraction: 0.2 });
    expect(next.state).toBe('queued');

    events.onMessage({
      type: 'failed',
      id: job.id,
      error: { code: 'aborted', message: 'Kernel aborted' },
    });
    expect(progress).toEqual([0.1]);
    expect(next.state).toBe('running');
    expect(workers.ports).toHaveLength(1);
    expect(workers.ports[0]!.terminated).toBe(false);
  });

  it('terminates and respawns a worker that ignores cancel past the grace period', async () => {
    vi.useFakeTimers();
    const workers = fakeWorkers();
    const manager = createJobManager({
      spawn: workers.spawn,
      cancelGraceMs: 100,
    });
    const job = manager.run('auto-slice', sliceInput);
    const next = manager.run('auto-slice', sliceInput);
    job.cancel();

    vi.advanceTimersByTime(99);
    expect(workers.ports[0]!.terminated).toBe(false);
    vi.advanceTimersByTime(1);

    expect(await job.result).toEqual({ status: 'cancelled' });
    expect(workers.ports[0]!.terminated).toBe(true);
    expect(workers.ports).toHaveLength(2);
    expect(workers.ports[1]!.sent.map((s) => s.message)).toMatchObject([
      { type: 'run', id: next.id },
    ]);
    workers.ports[0]!.events.onError('late terminated worker error');
    expect(next.state).toBe('running');
    expect(workers.ports[1]!.terminated).toBe(false);
    workers.ports[1]!.events.onMessage({
      type: 'done',
      id: next.id,
      output: [],
    });
    expect(await next.result).toEqual({ status: 'done', output: [] });
  });

  it('surfaces worker failures as typed results and continues the queue', async () => {
    const workers = fakeWorkers();
    const manager = createJobManager({ spawn: workers.spawn });
    const job = manager.run('auto-slice', sliceInput);
    const next = manager.run('auto-slice', sliceInput);
    const error = { code: 'decode-failed', message: 'bad image' } as const;
    workers.ports[0]!.events.onMessage({ type: 'failed', id: job.id, error });

    expect(await job.result).toEqual({ status: 'failed', error });
    expect(next.state).toBe('running');
  });

  it('fails the running job when the worker crashes, then respawns for the next job', async () => {
    const workers = fakeWorkers();
    const manager = createJobManager({ spawn: workers.spawn });
    const job = manager.run('auto-slice', sliceInput);
    const next = manager.run('auto-slice', sliceInput);
    workers.ports[0]!.events.onError('boom');

    expect(await job.result).toEqual({
      status: 'failed',
      error: { code: 'worker-crashed', message: 'boom' },
    });
    expect(workers.ports[0]!.terminated).toBe(true);
    expect(workers.ports[1]!.sent[0]!.message).toMatchObject({ id: next.id });
  });

  it('cancels through an AbortSignal, including one already aborted', async () => {
    const workers = fakeWorkers();
    const manager = createJobManager({ spawn: workers.spawn });
    const controller = new AbortController();
    const running = manager.run('auto-slice', sliceInput, {
      signal: controller.signal,
    });
    const early = manager.run('auto-slice', sliceInput, {
      signal: AbortSignal.abort(),
    });
    controller.abort();

    expect(await running.result).toEqual({ status: 'cancelled' });
    expect(await early.result).toEqual({ status: 'cancelled' });
  });

  it('decodes on the main thread when asked and transfers the pixel buffer', async () => {
    const workers = fakeWorkers();
    const pixels = createRgbaBuffer(2, 2);
    const manager = createJobManager({
      spawn: workers.spawn,
      decodeOnMainThread: async () => pixels,
    });
    manager.run('auto-slice', sliceInput);
    await Promise.resolve();
    await Promise.resolve();

    const [{ message, transfer }] = workers.ports[0]!.sent as [
      { message: RunRequest; transfer: Transferable[] },
    ];
    expect(message.input.source).toEqual({ kind: 'pixels', pixels });
    expect(transfer).toEqual([pixels.data.buffer]);
  });

  it('dispose cancels every job and terminates the worker', async () => {
    const workers = fakeWorkers();
    const manager = createJobManager({ spawn: workers.spawn });
    const running = manager.run('auto-slice', sliceInput);
    const queued = manager.run('auto-slice', sliceInput);
    manager.dispose();

    expect(await running.result).toEqual({ status: 'cancelled' });
    expect(await queued.result).toEqual({ status: 'cancelled' });
    expect(workers.ports[0]!.terminated).toBe(true);
  });
});

it('reuses a warm worker and releases it after the idle window', async () => {
  vi.useFakeTimers();
  const workers = fakeWorkers();
  const manager = createJobManager({ spawn: workers.spawn, idleMs: 100 });
  const first = manager.run('auto-slice', sliceInput);
  workers.ports[0]!.events.onMessage({
    type: 'done',
    id: first.id,
    output: [],
  });
  await first.result;
  vi.advanceTimersByTime(99);
  const second = manager.run('auto-slice', sliceInput);
  expect(workers.ports).toHaveLength(1);
  vi.advanceTimersByTime(1000);
  expect(workers.ports[0]!.terminated).toBe(false);
  workers.ports[0]!.events.onMessage({
    type: 'done',
    id: second.id,
    output: [],
  });
  await second.result;
  vi.advanceTimersByTime(100);
  expect(workers.ports[0]!.terminated).toBe(true);
  const third = manager.run('auto-slice', sliceInput);
  expect(workers.ports).toHaveLength(2);
  manager.dispose();
  expect(await third.result).toEqual({ status: 'cancelled' });
});
