import { useEffect, useRef, useState } from 'react';
export interface TaskOptions {
  signal: AbortSignal;
  onProgress: (fraction: number) => void;
}
/** One cancellable operation per mounted surface. */
export function useExportTask() {
  const controller = useRef<AbortController | null>(null);
  const active = useRef(false);
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('');
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      controller.current?.abort();
    };
  }, []);
  async function run<T>(
    action: (options: TaskOptions) => Promise<T>,
  ): Promise<T | undefined> {
    if (controller.current) return;
    const current = new AbortController();
    controller.current = current;
    setPending(true);
    setProgress(0);
    setMessage('Working…');
    try {
      const result = await action({
        signal: current.signal,
        onProgress: (fraction) => {
          if (active.current && !current.signal.aborted)
            setProgress(Math.max(0, Math.min(1, fraction)));
        },
      });
      if (active.current) {
        setProgress(1);
        setMessage('Complete.');
      }
      if (active.current) return result;
    } catch (error) {
      if (active.current)
        setMessage(
          current.signal.aborted
            ? 'Cancelled.'
            : error instanceof Error
              ? error.message
              : 'This operation failed. Try again.',
        );
    } finally {
      if (controller.current === current) controller.current = null;
      if (active.current) setPending(false);
    }
  }
  return {
    pending,
    progress,
    message,
    run,
    cancel: () => controller.current?.abort(),
  };
}
