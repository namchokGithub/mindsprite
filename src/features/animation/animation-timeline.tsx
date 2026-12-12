import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { Input } from '@/shared/components/ui/input';
import { GripVertical, X } from 'lucide-react';
import type { Frame } from '@/core/models/frame';
import { FrameStripItem } from '@/features/workspace/frame-strip';
import { Button } from '@/shared/components/ui/button';
import { useAnimation } from './animation-context';

function TimelineItem({ frame, index }: { frame: Frame; index: number }) {
  const a = useAnimation();
  const {
    setNodeRef,
    transform,
    transition,
    isDragging,
    attributes,
    listeners,
  } = useSortable({ id: `slot-${index}`, disabled: a.busy });
  return (
    <div
      ref={setNodeRef}
      className="shrink-0 rounded-md border bg-background p-1"
      style={{
        transform: transform
          ? `translate3d(${transform.x}px, ${transform.y}px, 0)`
          : undefined,
        transition: transition,
        opacity: isDragging ? 0.5 : 1,
      }}
    >
      <FrameStripItem
        frame={frame}
        index={index}
        selected={a.index === index}
        active={a.index === index}
        aria-label={`Timeline frame ${index + 1}`}
        onClick={() => a.seek(index)}
      />
      <label className="mt-1 grid gap-1 text-[10px] text-muted-foreground">
        Duration (ms)
        <Input
          key={`${a.animation?.id}:${a.animation?.revision}`}
          className="h-7 w-20 font-mono text-xs"
          type="number"
          min={1}
          max={60000}
          step={1}
          disabled={a.busy}
          aria-label={`Duration of timeline frame ${index + 1}`}
          defaultValue={
            a.animation?.frameDurationsMs?.[index] ??
            Math.round(1000 / (a.animation?.fps ?? 12))
          }
          onBlur={(event) => {
            const duration = event.target.valueAsNumber;
            if (
              !a.animation ||
              !Number.isSafeInteger(duration) ||
              duration < 1 ||
              duration > 60000
            ) {
              event.target.value = String(
                a.animation?.frameDurationsMs?.[index] ??
                  Math.round(1000 / (a.animation?.fps ?? 12)),
              );
              return;
            }
            const animation = a.animation;
            const durations = animation.frameDurationsMs
              ? [...animation.frameDurationsMs]
              : animation.frameIds.map(() => Math.round(1000 / animation.fps));
            if (durations[index] === duration) return;
            durations[index] = duration;
            void a.saveAnimation({
              ...a.animation,
              frameDurationsMs: durations,
            });
          }}
        />
      </label>
      <div className="flex justify-between">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="touch-none rounded p-1 focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`Move timeline frame ${index + 1}`}
          disabled={a.busy}
        >
          <GripVertical size={14} />
        </button>
        <Button
          size="icon"
          variant="ghost"
          className="size-6"
          aria-label={`Remove timeline frame ${index + 1}`}
          disabled={a.busy}
          onClick={() =>
            a.animation &&
            void a.saveAnimation({
              ...a.animation,
              frameIds: a.animation.frameIds.filter((_, i) => i !== index),
              ...(a.animation.frameDurationsMs
                ? {
                    frameDurationsMs: a.animation.frameDurationsMs.filter(
                      (_, i) => i !== index,
                    ),
                  }
                : {}),
            })
          }
        >
          <X size={14} />
        </Button>
      </div>
    </div>
  );
}
export function AnimationTimeline() {
  const a = useAnimation();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const ids = a.animation?.frameIds.map((_, i) => `slot-${i}`) ?? [];
  return (
    <section className="workspace-strip" aria-label="Animation timeline">
      <header className="flex items-center gap-3 px-3 py-1">
        <h2 className="text-xs font-medium">Timeline</h2>
        <span className="text-xs text-muted-foreground">
          {a.animation?.name ?? 'No animation'} · {ids.length} entries
        </span>
        <span className="ml-auto text-xs text-muted-foreground">
          Drag handles to reorder · Space and arrows with keyboard
        </span>
      </header>
      {!ids.length ? (
        <p className="px-3 py-4 text-xs text-muted-foreground">
          Add collection frames from the Inspector to build a sequence.
        </p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          accessibility={{
            announcements: {
              onDragStart: ({ active }) =>
                `Picked up timeline entry ${ids.indexOf(String(active.id)) + 1} of ${ids.length}.`,
              onDragOver: ({ over }) =>
                over
                  ? `Moving to position ${ids.indexOf(String(over.id)) + 1}.`
                  : 'Outside the timeline.',
              onDragEnd: ({ over }) =>
                over
                  ? `Dropped at position ${ids.indexOf(String(over.id)) + 1}.`
                  : 'Reordering cancelled.',
              onDragCancel: () => 'Reordering cancelled.',
            },
          }}
          onDragEnd={({ active, over }) => {
            if (!over || !a.animation || active.id === over.id || a.busy)
              return;
            const from = ids.indexOf(String(active.id));
            const to = ids.indexOf(String(over.id));
            if (from >= 0 && to >= 0)
              void a.saveAnimation({
                ...a.animation,
                frameIds: arrayMove(a.animation.frameIds, from, to),
                ...(a.animation.frameDurationsMs
                  ? {
                      frameDurationsMs: arrayMove(
                        a.animation.frameDurationsMs,
                        from,
                        to,
                      ),
                    }
                  : {}),
              });
          }}
        >
          <SortableContext items={ids} strategy={horizontalListSortingStrategy}>
            <div className="workspace-frames">
              {a.animation?.frameIds.map((id, i) => {
                const frame = a.frames.find((f) => f.id === id);
                return frame ? (
                  <TimelineItem key={`slot-${i}`} frame={frame} index={i} />
                ) : (
                  <p key={`slot-${i}`} role="alert">
                    Frame unavailable
                  </p>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </section>
  );
}
