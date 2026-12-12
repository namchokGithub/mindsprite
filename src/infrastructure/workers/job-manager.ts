import type { RgbaBuffer } from '../../core/image/rgba-buffer';
import {
  transfersOf,
  type JobError,
  type JobInput,
  type JobKind,
  type JobResult,
  type WorkerRequest,
  type WorkerResponse,
} from './protocol';

/** What the manager needs from a worker. `spawn` wires its events. */
export interface WorkerPort {
  postMessage(message: WorkerRequest, transfer: Transferable[]): void;
  terminate(): void;
}

export interface WorkerEvents {
  onMessage(message: WorkerResponse): void;
  /** Uncaught worker error, load failure, or an uncloneable message. */
  onError(message: string): void;
}

export type JobState = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';

const NEXT: Record<JobState, readonly JobState[]> = {
  queued: ['running', 'cancelled'],
  running: ['done', 'failed', 'cancelled'],
  done: [],
  failed: [],
  cancelled: [],
};

export interface JobHandle<K extends JobKind> {
  readonly id: number;
  readonly state: JobState;
  /** Always resolves; failures and cancellation are typed results. */
  readonly result: Promise<JobResult<K>>;
  /** Settles the job as cancelled at once. Safe to call in any state. */
  cancel(): void;
}

export interface RunOptions {
  /** Fractions in [0, 1], in worker order, only while the job is running. */
  onProgress?(fraction: number): void;
  signal?: AbortSignal;
}

export interface JobManagerOptions {
  spawn(events: WorkerEvents): WorkerPort;
  /** Decodes blob sources before posting, for workers that cannot decode. */
  decodeOnMainThread?(blob: Blob): Promise<RgbaBuffer>;
  /** How long a cancelled job may keep the worker before it is terminated. */
  cancelGraceMs?: number;
  /** Release an unused worker; the next job lazily respawns it. */
  idleMs?: number;
}

interface Job {
  id: number;
  kind: JobKind;
  input: JobInput<JobKind>;
  state: JobState;
  onProgress?: (fraction: number) => void;
  settle(result: JobResult<JobKind>): void;
}

/**
 * Runs pixel jobs on one reusable worker, one job at a time. Serializing keeps
 * peak memory to one decoded source plus its output (a 4096² sheet is 64 MiB
 * per copy), keeps results in submission order, and makes terminating the
 * worker affect only the job that holds it.
 *
 * Cancellation settles the caller's job immediately. The worker then gets a
 * cancel message; kernels see it only between awaits, so a worker still busy
 * after `cancelGraceMs` is terminated and respawned for the next job.
 */
export function createJobManager({
  spawn,
  decodeOnMainThread,
  cancelGraceMs = 250,
  idleMs = 30_000,
}: JobManagerOptions) {
  const queue: Job[] = [];
  let nextId = 1;
  let worker: WorkerPort | null = null;
  let workerEpoch = 0;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  /** The job occupying the worker; it may already be cancelled. */
  let busy: {
    job: Job;
    posted: boolean;
    timer?: ReturnType<typeof setTimeout>;
  } | null = null;

  function transition(job: Job, next: JobState): boolean {
    if (!NEXT[job.state].includes(next)) return false;
    job.state = next;
    return true;
  }

  function finish(job: Job, result: JobResult<JobKind>): void {
    if (transition(job, result.status)) job.settle(result);
  }

  function fail(job: Job, error: JobError): void {
    finish(job, { status: 'failed', error });
  }

  function port(): WorkerPort {
    if (!worker) {
      const epoch = ++workerEpoch;
      worker = spawn({
        onMessage: (message) => {
          if (epoch === workerEpoch) onMessage(message);
        },
        onError: (message) => {
          if (epoch === workerEpoch) onError(message);
        },
      });
    }
    return worker;
  }

  function terminate(): void {
    workerEpoch++;
    worker?.terminate();
    worker = null;
  }

  function release(): void {
    if (busy?.timer) clearTimeout(busy.timer);
    busy = null;
    pump();
  }

  function post(job: Job, input: JobInput<JobKind>): void {
    if (!busy || busy.job !== job) return;
    if (job.state !== 'running') return release();
    busy.posted = true;
    const message = { type: 'run', id: job.id, kind: job.kind, input };
    try {
      port().postMessage(message as WorkerRequest, transfersOf(input));
    } catch (error) {
      fail(job, { code: 'job-failed', message: String(error) });
      release();
    }
  }

  function pump(): void {
    if (busy) return;
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = undefined;
    const job = queue.shift();
    if (!job) {
      if (worker)
        idleTimer = setTimeout(() => {
          idleTimer = undefined;
          if (!busy) terminate();
        }, idleMs);
      return;
    }
    transition(job, 'running');
    busy = { job, posted: false };
    const { source } = job.input;
    if (!decodeOnMainThread || source.kind !== 'blob') {
      post(job, job.input);
      return;
    }
    decodeOnMainThread(source.blob).then(
      (pixels) =>
        post(job, { ...job.input, source: { kind: 'pixels', pixels } }),
      (error: unknown) => {
        fail(job, {
          code: 'decode-failed',
          message: error instanceof Error ? error.message : String(error),
        });
        if (busy?.job === job) release();
      },
    );
  }

  function onMessage(message: WorkerResponse): void {
    if (!busy || message.id !== busy.job.id) return;
    const { job } = busy;
    if (message.type === 'progress') {
      if (job.state === 'running') job.onProgress?.(message.fraction);
      return;
    }
    if (message.type === 'done') {
      finish(job, { status: 'done', output: message.output });
    } else if (message.error.code === 'aborted') {
      finish(job, { status: 'cancelled' });
    } else {
      fail(job, message.error);
    }
    release();
  }

  function onError(message: string): void {
    terminate();
    if (!busy) return;
    fail(busy.job, { code: 'worker-crashed', message });
    release();
  }

  function cancel(job: Job): void {
    if (job.state === 'queued') {
      queue.splice(queue.indexOf(job), 1);
      finish(job, { status: 'cancelled' });
      return;
    }
    if (!transition(job, 'cancelled')) return;
    job.settle({ status: 'cancelled' });
    // Not yet posted: `post` releases the worker once main-thread decode ends.
    if (busy?.job !== job || !busy.posted || busy.timer) return;
    worker?.postMessage({ type: 'cancel', id: job.id }, []);
    busy.timer = setTimeout(() => {
      terminate();
      release();
    }, cancelGraceMs);
  }

  function run<K extends JobKind>(
    kind: K,
    input: JobInput<K>,
    { onProgress, signal }: RunOptions = {},
  ): JobHandle<K> {
    let settle!: (result: JobResult<K>) => void;
    const result = new Promise<JobResult<K>>((resolve) => (settle = resolve));
    const onAbort = () => cancel(job);
    const job: Job = {
      id: nextId++,
      kind,
      input,
      state: 'queued',
      onProgress,
      settle: (value) => {
        signal?.removeEventListener('abort', onAbort);
        settle(value as JobResult<K>);
      },
    };
    queue.push(job);
    if (signal?.aborted) cancel(job);
    else signal?.addEventListener('abort', onAbort, { once: true });
    pump();
    return {
      id: job.id,
      get state() {
        return job.state;
      },
      result,
      cancel: onAbort,
    };
  }

  /** Cancels every job and terminates the worker. Later runs respawn it. */
  function dispose(): void {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = undefined;
    for (const job of [...queue]) cancel(job);
    if (busy) {
      cancel(busy.job);
      if (busy.timer) clearTimeout(busy.timer);
      busy = null;
    }
    terminate();
  }

  return { run, dispose };
}

export type JobManager = ReturnType<typeof createJobManager>;
