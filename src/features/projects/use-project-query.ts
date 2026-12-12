import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';

type QueryState<T> =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: T };

/** Call with a stable query (module function or useCallback) to observe metadata. */
export function useProjectQuery<T>(query: () => Promise<T>) {
  const [result, setResult] = useState<{
    query: () => Promise<T>;
    state: QueryState<T>;
  }>();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    const subscription = liveQuery(query).subscribe({
      next: (data) => {
        if (active) setResult({ query, state: { status: 'ready', data } });
      },
      error: () => {
        if (active) setResult({ query, state: { status: 'error' } });
      },
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [query, revision]);
  const state: QueryState<T> =
    result?.query === query ? result.state : { status: 'loading' };
  return { state, retry: () => setRevision((value) => value + 1) };
}
