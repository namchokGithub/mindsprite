import {
  createFrameHistory,
  type FrameChange,
  type FrameHistory,
} from '../../core/history/frame-history';
import type { Frame } from '../../core/models/frame';
import type {
  FrameInput,
  FramePatch,
  FrameRepository,
} from '../../infrastructure/repositories/frame-repository';

/**
 * Undoable frame edits for one project. Each call reads the stored frames,
 * builds a diff and runs it through history. Await each call before the next:
 * overlapping calls see the same frames, so the later one rejects with
 * FrameConflictError instead of overwriting.
 */
export interface FrameCommands {
  /** Appends frames in input order and resolves with them. */
  create(inputs: FrameInput[], label?: string): Promise<Frame[]>;
  /** Replaces the given fields; omitted fields are kept. */
  update(patches: FramePatch[], label?: string): Promise<void>;
  /** Deletes frames and closes the order gaps. */
  remove(ids: string[], label?: string): Promise<void>;
  /** `orderedIds` must list every frame of the project exactly once. */
  reorder(orderedIds: string[], label?: string): Promise<void>;
  /** Commands awaited inside `run` undo as one step named `label`. */
  group<T>(label: string, run: () => Promise<T>): Promise<T>;
}

/** Order updates that make `frames` dense in their array order. */
function renumber(frames: readonly Frame[]): FrameChange[] {
  return frames.flatMap((frame, order) =>
    frame.order === order
      ? []
      : [{ before: frame, after: { ...frame, order } }],
  );
}

export function createFrameEditing(
  projectId: string,
  repository: FrameRepository,
): { history: FrameHistory; commands: FrameCommands } {
  const history = createFrameHistory({
    apply: (changes) => repository.applyFrameChanges(projectId, changes),
  });
  const list = (): Promise<Frame[]> => repository.listFrames(projectId);
  const byId = (frames: Frame[], id: string) => {
    const frame = frames.find((candidate) => candidate.id === id);
    if (!frame) throw new Error('Frame not found in this project.');
    return frame;
  };
  const commands: FrameCommands = {
    async create(inputs, label = 'Create frames') {
      const count = (await list()).length;
      const createdAt = Date.now();
      const created = inputs.map((input, index): Frame => ({
        id: crypto.randomUUID(),
        projectId,
        sourceAssetId: input.sourceAssetId,
        order: count + index,
        sourceRect: { ...input.sourceRect },
        edits: input.edits ?? [],
        placement: input.placement ?? null,
        ...(input.pivot !== undefined ? { pivot: input.pivot } : {}),
        createdAt,
      }));
      await history.execute(
        label,
        created.map((after) => ({ before: null, after })),
      );
      return created;
    },
    async update(patches, label = 'Edit frames') {
      const frames = await list();
      await history.execute(
        label,
        patches.map(({ id, sourceRect, edits, placement, pivot }) => {
          const before = byId(frames, id);
          const after: Frame = {
            ...before,
            sourceRect: sourceRect ?? before.sourceRect,
            edits: edits ?? before.edits,
            ...(pivot !== undefined ? { pivot } : {}),
            placement: placement === undefined ? before.placement : placement,
          };
          return { before, after };
        }),
      );
    },
    async remove(ids, label = 'Delete frames') {
      const frames = await list();
      const removed = new Set(ids);
      for (const id of removed) byId(frames, id);
      await history.execute(label, [
        ...frames
          .filter((frame) => removed.has(frame.id))
          .map((before): FrameChange => ({ before, after: null })),
        ...renumber(frames.filter((frame) => !removed.has(frame.id))),
      ]);
    },
    async reorder(orderedIds, label = 'Reorder frames') {
      const frames = await list();
      if (
        orderedIds.length !== frames.length ||
        new Set(orderedIds).size !== frames.length
      )
        throw new Error(
          'The frame list changed. Reload frames before reordering.',
        );
      await history.execute(
        label,
        renumber(orderedIds.map((id) => byId(frames, id))),
      );
    },
    async group(label, run) {
      history.beginGroup(label);
      try {
        return await run();
      } finally {
        await history.endGroup();
      }
    },
  };
  return { history, commands };
}
