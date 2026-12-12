import { runJob, toJobError } from './jobs';
import {
  transfersOf,
  type JobInput,
  type JobKind,
  type WorkerRequest,
  type WorkerResponse,
} from './protocol';

interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void;
}

const scope = self as unknown as WorkerScope;

/**
 * The manager sends one job at a time. A cancel message is only seen between
 * awaits (decode, job start); a synchronous kernel runs to completion unless
 * the manager terminates this worker.
 */
let current: { id: number; aborted: boolean } | null = null;

scope.onmessage = async ({ data: message }) => {
  if (message.type === 'cancel') {
    if (current?.id === message.id) current.aborted = true;
    return;
  }
  const job = { id: message.id, aborted: false };
  current = job;
  try {
    const output = await runJob(
      message.kind,
      message.input as JobInput<JobKind>,
      {
        signal: job,
        onProgress: (fraction) =>
          scope.postMessage({ type: 'progress', id: job.id, fraction }),
      },
    );
    scope.postMessage(
      { type: 'done', id: job.id, output },
      transfersOf(output),
    );
  } catch (error) {
    scope.postMessage({ type: 'failed', id: job.id, error: toJobError(error) });
  } finally {
    if (current === job) current = null;
  }
};
