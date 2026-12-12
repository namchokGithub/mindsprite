import type { Frame } from '../models/frame';

/**
 * One frame record diff. `before: null` is a create, `after: null` is a delete,
 * both present is an update. Commands are data, so undo is the inverse diff.
 */
export type FrameChange =
  { before: null; after: Frame } | { before: Frame; after: Frame | null };

/** Persists a diff, e.g. through FrameRepository in one transaction. */
export type ApplyFrameChanges = (
  changes: readonly FrameChange[],
) => Promise<void>;

export interface HistorySnapshot {
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  /** True while execute/undo/redo calls are queued or applying. */
  pending: boolean;
}

export interface FrameHistory {
  /** Applies `changes`, then records them; a rejected apply records nothing. */
  execute(label: string, changes: readonly FrameChange[]): Promise<void>;
  /** Resolves with the diff that was applied, or null when nothing to undo. */
  undo(): Promise<readonly FrameChange[] | null>;
  redo(): Promise<readonly FrameChange[] | null>;
  /** Merges executes until the matching endGroup into one entry. Nestable; the outer label wins. */
  beginGroup(label: string): void;
  /** Resolves once the closed group is recorded (after its queued executes). */
  endGroup(): Promise<void>;
  getSnapshot(): HistorySnapshot;
  subscribe(listener: () => void): () => void;
}

interface Entry {
  label: string;
  changes: readonly FrameChange[];
}

export const DEFAULT_HISTORY_LIMIT = 50;

/**
 * Collapses changes so each frame id appears once with its first `before` and
 * last `after`: create→update is a create, update→delete keeps the original,
 * create→delete disappears.
 */
export function composeChanges(changes: readonly FrameChange[]): FrameChange[] {
  const byId = new Map<string, { before: Frame | null; after: Frame | null }>();
  for (const change of changes) {
    const id = change.before === null ? change.after.id : change.before.id;
    const prior = byId.get(id);
    byId.set(id, {
      before: prior ? prior.before : change.before,
      after: change.after,
    });
  }
  return [...byId.values()].filter(
    (change): change is FrameChange =>
      change.before !== null || change.after !== null,
  );
}

export function invertChanges(changes: readonly FrameChange[]): FrameChange[] {
  return changes
    .map(
      ({ before, after }) => ({ before: after, after: before }) as FrameChange,
    )
    .reverse();
}

/** Session-only undo/redo stack; nothing here is persisted. */
export function createFrameHistory({
  apply,
  limit = DEFAULT_HISTORY_LIMIT,
}: {
  apply: ApplyFrameChanges;
  limit?: number;
}): FrameHistory {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('History limit must be a positive integer.');
  }
  const past: Entry[] = [];
  const future: Entry[] = [];
  const listeners = new Set<() => void>();
  let group: { label: string; depth: number; changes: FrameChange[] } | null =
    null;
  let queued = 0;
  let tail: Promise<unknown> = Promise.resolve();
  let snapshot = takeSnapshot();

  function takeSnapshot(): HistorySnapshot {
    return {
      canUndo: past.length > 0,
      canRedo: future.length > 0,
      undoLabel: past.at(-1)?.label ?? null,
      redoLabel: future.at(-1)?.label ?? null,
      pending: queued > 0,
    };
  }

  function notify() {
    snapshot = takeSnapshot();
    for (const listener of listeners) listener();
  }

  function push(entry: Entry) {
    if (entry.changes.length === 0) return;
    past.push(entry);
    if (past.length > limit) past.shift();
    future.length = 0;
  }

  /** Runs tasks one at a time in call order; a failure does not block later tasks. */
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    queued += 1;
    if (queued === 1) notify();
    const result = tail.then(task).finally(() => {
      queued -= 1;
      notify();
    });
    tail = result.catch(() => undefined);
    return result;
  }

  function move(from: Entry[], to: Entry[], forward: boolean) {
    return enqueue(async () => {
      const entry = from.at(-1);
      if (!entry) return null;
      const changes = forward ? entry.changes : invertChanges(entry.changes);
      await apply(changes);
      from.pop();
      to.push(entry);
      return changes;
    });
  }

  function rejectInGroup(action: string) {
    return Promise.reject(
      new Error(`Cannot ${action} while a history group is open.`),
    );
  }

  return {
    execute(label, changes) {
      const composed = composeChanges(changes);
      const target = group;
      return enqueue(async () => {
        await apply(composed);
        if (target) target.changes.push(...composed);
        else push({ label, changes: composed });
      });
    },
    undo: () => (group ? rejectInGroup('undo') : move(past, future, false)),
    redo: () => (group ? rejectInGroup('redo') : move(future, past, true)),
    beginGroup(label) {
      if (group) group.depth += 1;
      else group = { label, depth: 1, changes: [] };
    },
    endGroup() {
      if (!group) throw new Error('endGroup called without beginGroup.');
      group.depth -= 1;
      if (group.depth > 0) return Promise.resolve();
      const { label, changes } = group;
      group = null;
      // Executes called inside the group may still be queued; they write to
      // this group's array, so push only after them.
      return enqueue(async () => {
        push({ label, changes: composeChanges(changes) });
      });
    },
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
