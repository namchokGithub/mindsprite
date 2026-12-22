import {
  cloneElement,
  isValidElement,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import {
  SortableContext,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CopyPlus, ListChecks, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Frame } from '@/core/models/frame';
import { useHorizontalWindow } from '@/features/workspace/use-horizontal-window';
import { moveId, orderWithCopies } from '@/core/sprite/frame-order';
import { isShortcutBlocked } from '@/features/workspace/keyboard';
import {
  useFrameCommands,
  useFrameHistory,
  useFrames,
  useWorkspace,
  useWorkspaceSession,
} from '@/features/workspace/workspace-context';
import { NumberInput } from '@/shared/components/ui/number-input';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { useFrameEditor, withDraft } from './draft';

const isMac =
  typeof navigator !== 'undefined' &&
  /Mac|iP(hone|ad)/.test(navigator.platform);
const modifier = isMac ? 'Meta' : 'Control';

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Try again.';

const plural = (count: number) => `${count} frame${count === 1 ? '' : 's'}`;

/** Duplicate, delete and select-all for the current frame selection. */
function useFrameActions() {
  const { session } = useWorkspace();
  const commands = useFrameCommands();
  const { pending } = useFrameHistory();
  const { frames, selection, selectedFrames } = useFrames();
  const setNotice = useFrameEditor((state) => state.setNotice);
  const report = (action: string) => (error: unknown) =>
    setNotice(`${action} failed: ${errorText(error)}`);
  const hasSelection = selectedFrames.length > 0;

  const duplicate = async () => {
    if (!hasSelection || pending) return;
    const label = `Duplicate ${plural(selectedFrames.length)}`;
    const copies = await commands.group(label, async () => {
      const created = await commands.create(
        selectedFrames.map(
          ({ sourceAssetId, sourceRect, edits, placement, pivot }) => ({
            sourceAssetId,
            sourceRect,
            edits,
            placement,
            ...(pivot === undefined ? {} : { pivot }),
          }),
        ),
        label,
      );
      const pairs = new Map(
        selectedFrames.map((frame, index) => [frame.id, created[index]!.id]),
      );
      const appended = [...frames, ...created].map((frame) => frame.id);
      await commands.reorder(orderWithCopies(appended, pairs), label);
      return pairs;
    });
    const firstCopy = copies.values().next().value ?? null;
    session.getState().setFrameSelection({
      ids: new Set(copies.values()),
      activeId:
        (selection.activeId && copies.get(selection.activeId)) || firstCopy,
      anchorId: firstCopy,
    });
    const text = `Duplicated ${plural(copies.size)}.`;
    setNotice(text);
    toast.success(text);
  };

  const remove = async () => {
    if (!hasSelection || pending) return;
    const label = `Delete ${plural(selectedFrames.length)}`;
    await commands.remove(
      selectedFrames.map((frame) => frame.id),
      label,
    );
    const text = `Deleted ${plural(selectedFrames.length)}.`;
    setNotice(text);
    toast.success(text);
  };

  const selectAll = () => {
    const ids = frames.map((frame) => frame.id);
    if (ids.length === 0) return;
    session.getState().setFrameSelection({
      ids: new Set(ids),
      activeId: selection.activeId ?? ids[0]!,
      anchorId: ids[0]!,
    });
  };

  return {
    canEdit: hasSelection && !pending,
    canSelectAll: frames.length > 0,
    duplicate: () => duplicate().catch(report('Duplicate')),
    remove: () => remove().catch(report('Delete')),
    selectAll,
  };
}

/**
 * Strip header actions. Their shortcuts (Delete, Cmd/Ctrl+D, Cmd/Ctrl+A)
 * fire only while the strip, or the canvas in Frame Editor mode, has focus,
 * so browser defaults such as Cmd+D bookmarking work everywhere else.
 */
export function FrameStripActions() {
  const actions = useFrameActions();
  const mode = useWorkspaceSession((state) => state.mode);
  const notice = useFrameEditor((state) => state.notice);
  useEffect(() => () => useFrameEditor.getState().setNotice(''), []);
  // Notices describe the last action; clear them before they go stale.
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(
      () => useFrameEditor.getState().setNotice(''),
      4000,
    );
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || isShortcutBlocked(event)) return;
      const target = event.target instanceof Element ? event.target : null;
      const focused =
        target?.closest('.workspace-strip') ||
        (mode === 'frame-editor' && target?.closest('.workspace-canvas'));
      if (!focused) return;
      const withModifier = isMac ? event.metaKey : event.ctrlKey;
      const key = event.key.toLowerCase();
      if (withModifier && !event.shiftKey && key === 'a') actions.selectAll();
      else if (withModifier && !event.shiftKey && key === 'd')
        void actions.duplicate();
      else if (
        !event.metaKey &&
        !event.ctrlKey &&
        (event.key === 'Delete' || event.key === 'Backspace')
      )
        void actions.remove();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [actions, mode]);
  return (
    <>
      <span
        className="max-w-64 truncate text-xs text-muted-foreground"
        role="status"
        title={notice}
      >
        {notice}
      </span>
      <Button
        variant="ghost"
        size="sm"
        disabled={!actions.canSelectAll}
        aria-keyshortcuts={`${modifier}+A`}
        onClick={actions.selectAll}
      >
        <ListChecks aria-hidden="true" />
        Select all
      </Button>
      <Button
        variant="ghost"
        size="sm"
        disabled={!actions.canEdit}
        aria-keyshortcuts={`${modifier}+D`}
        onClick={() => void actions.duplicate()}
      >
        <CopyPlus aria-hidden="true" />
        Duplicate
      </Button>
      <Button
        variant="ghost"
        size="sm"
        disabled={!actions.canEdit}
        aria-keyshortcuts="Delete"
        onClick={() => void actions.remove()}
      >
        <Trash2 aria-hidden="true" />
        Delete
      </Button>
    </>
  );
}

function SortableFrame({
  id,
  drafted,
  children,
}: {
  id: string;
  drafted: boolean;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  if (!isValidElement<ComponentProps<'button'>>(children)) return children;
  // Keep the item's own role and aria-pressed (selection); add drag semantics.
  return cloneElement(children, {
    ref: setNodeRef,
    ...listeners,
    'aria-roledescription': attributes['aria-roledescription'],
    'aria-describedby': attributes['aria-describedby'],
    className: cn(
      children.props.className,
      drafted && 'ring-1 ring-(--editor-guide)',
      isDragging && 'relative z-10 opacity-80',
    ),
    style: {
      ...children.props.style,
      transform: transform
        ? `translate3d(${Math.round(transform.x)}px, ${Math.round(transform.y)}px, 0)`
        : undefined,
      transition,
    },
  });
}

/**
 * Sortable strip: drag with a pointer, or focus a frame and press Space,
 * arrow keys, then Space. A drop writes the full order with one reorder.
 * Thumbnails show a pending alignment draft before it is applied.
 */
export function FrameStripList({
  frames,
  renderItem,
}: {
  frames: Frame[];
  renderItem: (frame: Frame, index: number) => ReactNode;
}) {
  const { host, window, scrollTo } = useHorizontalWindow(frames.length, 80);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [target, setTarget] = useState('1');
  const { selection } = useFrames();
  const commands = useFrameCommands();
  const draft = useFrameEditor((state) => state.draft);
  const setNotice = useFrameEditor((state) => state.setNotice);
  // The dropped order, shown until the stored frames catch up.
  const [dropped, setDropped] = useState<{
    basis: Frame[];
    ids: string[];
  } | null>(null);
  const ids =
    dropped?.basis === frames ? dropped.ids : frames.map((frame) => frame.id);
  const preview = useMemo(
    () => new Map(withDraft(frames, draft).map((frame) => [frame.id, frame])),
    [frames, draft],
  );
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: {
        start: ['Space'],
        cancel: ['Escape'],
        end: ['Space', 'Enter'],
      },
    }),
  );
  const visibleIndices = Array.from(
    { length: window.end - window.start },
    (_, index) => window.start + index,
  );
  const draggingIndex = draggingId ? ids.indexOf(draggingId) : -1;
  if (draggingIndex >= 0 && !visibleIndices.includes(draggingIndex))
    visibleIndices.push(draggingIndex);
  visibleIndices.sort((a, b) => a - b);
  const targetIndex = Number(target) - 1;
  const targetValid =
    Number.isInteger(targetIndex) &&
    targetIndex >= 0 &&
    targetIndex < ids.length;
  const jump = () => {
    if (!targetValid || !host.current) return;
    scrollTo(targetIndex);
  };
  const position = (id: UniqueIdentifier) => ids.indexOf(String(id)) + 1;
  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `Picked up frame ${position(active.id)} of ${ids.length}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `Frame ${position(active.id)} is over position ${position(over.id)} of ${ids.length}.`
        : `Frame ${position(active.id)} is no longer over a position.`,
    onDragEnd: ({ active, over }) =>
      over
        ? `Frame ${position(active.id)} was dropped at position ${position(over.id)} of ${ids.length}.`
        : `Frame ${position(active.id)} was dropped.`,
    onDragCancel: ({ active }) =>
      `Moving was cancelled. Frame ${position(active.id)} returned to its place.`,
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDraggingId(null);
    if (!over) return;
    const next = moveId(ids, String(active.id), String(over.id));
    if (!next) return;
    setDropped({ basis: frames, ids: next });
    commands.reorder(next).catch((error: unknown) => {
      setDropped(null);
      setNotice(`Reorder failed: ${errorText(error)}`);
    });
  };
  return (
    <>
      {frames.length > 40 && (
        <div className="flex flex-wrap items-center gap-2 px-3 text-xs">
          <label className="flex items-center gap-2">
            Frame number
            <NumberInput
              aria-label="Frame number"
              min={1}
              max={frames.length}
              className="h-7 w-28"
              inputClassName="text-xs"
              value={target}
              onChange={(event) => setTarget(event.target.value)}
            />
          </label>
          <Button
            size="sm"
            variant="ghost"
            disabled={!targetValid}
            onClick={jump}
          >
            Show frame
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!targetValid || !selection.activeId}
            onClick={() => {
              const next =
                selection.activeId && ids[targetIndex]
                  ? moveId(ids, selection.activeId, ids[targetIndex]!)
                  : null;
              if (next)
                commands
                  .reorder(next)
                  .then(jump, (error: unknown) =>
                    setNotice(`Reorder failed: ${errorText(error)}`),
                  );
            }}
          >
            Move active here
          </Button>
          <span className="text-muted-foreground">
            Showing {window.start + 1}–{window.end} of {ids.length}
          </span>
        </div>
      )}
      <div
        ref={host}
        className="workspace-frames"
        aria-label="Scrollable frame strip"
      >
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={({ active }) => setDraggingId(String(active.id))}
          onDragCancel={() => setDraggingId(null)}
          onDragEnd={onDragEnd}
          accessibility={{
            announcements,
            screenReaderInstructions: {
              draggable:
                'To reorder, press Space to pick up the frame, use the arrow keys to move it, then press Space to drop it or Escape to cancel.',
            },
          }}
        >
          <SortableContext items={ids} strategy={horizontalListSortingStrategy}>
            <div
              className="relative min-h-24 shrink-0"
              style={{ width: Math.max(0, ids.length * 80 - 8) }}
            >
              {visibleIndices.map((index) => {
                const id = ids[index]!;
                const frame = preview.get(id);
                if (!frame) return null;
                return (
                  <SortableFrame
                    key={id}
                    id={id}
                    drafted={!!draft?.placements.has(id)}
                  >
                    {(() => {
                      const item = renderItem(frame, index);
                      return isValidElement<ComponentProps<'button'>>(item)
                        ? cloneElement(item, {
                            style: {
                              ...item.props.style,
                              position: 'absolute',
                              left: index * 80,
                            },
                          })
                        : item;
                    })()}
                  </SortableFrame>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      </div>
    </>
  );
}
