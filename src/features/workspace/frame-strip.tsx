import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { ImageOff } from 'lucide-react';
import type { Frame } from '@/core/models/frame';
import { gestureFromEvent } from '@/core/workspace/frame-selection';
import {
  FrameStripActions,
  FrameStripList,
} from '@/features/frame-editor/frame-strip-slots';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { useFrames, usePixelJobs } from './workspace-context';

const THUMBNAIL_SIZE = 56;

function FrameThumbnail({ frame }: { frame: Frame }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pixels = usePixelJobs();
  const [failed, setFailed] = useState<Frame | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const thumbnail = canvas.current;
    void pixels
      .renderFrame(frame, { signal: controller.signal })
      .then((result) => {
        const element = canvas.current;
        if (controller.signal.aborted || !element) return;
        if (result.status !== 'done') {
          if (result.status === 'failed') setFailed(frame);
          return;
        }
        const bitmap = result.output;
        const scale = Math.min(
          THUMBNAIL_SIZE / bitmap.width,
          THUMBNAIL_SIZE / bitmap.height,
        );
        element.width = Math.max(1, Math.round(bitmap.width * scale));
        element.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = element.getContext('2d');
        if (!context) return;
        context.imageSmoothingEnabled = scale < 1;
        context.drawImage(bitmap, 0, 0, element.width, element.height);
      });
    return () => {
      controller.abort();
      if (thumbnail) {
        thumbnail.width = 0;
        thumbnail.height = 0;
      }
    };
  }, [frame, pixels]);
  return failed === frame ? (
    <ImageOff size={20} aria-label="Preview unavailable" />
  ) : (
    <canvas ref={canvas} width={1} height={1} aria-hidden="true" />
  );
}

/** One strip entry. Forwards ref and DOM props so PR7 can make it sortable. */
export function FrameStripItem({
  frame,
  index,
  selected,
  active,
  className,
  ...props
}: {
  frame: Frame;
  index: number;
  selected: boolean;
  active: boolean;
} & ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cn('workspace-frame', className)}
      aria-label={`Frame ${index + 1}`}
      aria-pressed={selected}
      aria-current={active || undefined}
      data-frame-id={frame.id}
      {...props}
    >
      <FrameThumbnail frame={frame} />
      <span className="font-mono text-[10px]">{index + 1}</span>
    </button>
  );
}

export function FrameStrip() {
  const { status, frames, selection, select, retry } = useFrames();
  return (
    <section className="workspace-strip" aria-label="Frames">
      <header className="flex items-center gap-3 px-3 py-1">
        <h2 className="text-xs font-medium">Frames</h2>
        <span className="text-xs text-muted-foreground" role="status">
          {status === 'ready'
            ? `${frames.length} frames · ${selection.ids.size} selected`
            : ''}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <FrameStripActions />
        </div>
      </header>
      {status === 'error' ? (
        <p className="flex items-center gap-2 px-3 text-xs" role="alert">
          Frames could not be loaded.
          <Button variant="outline" size="sm" onClick={retry}>
            Retry frames
          </Button>
        </p>
      ) : status === 'ready' && frames.length === 0 ? (
        <p className="px-3 text-xs text-muted-foreground">
          No frames yet. Use the Slicer to create frames from a source image.
        </p>
      ) : (
        <FrameStripList
          frames={frames}
          renderItem={(frame, index) => (
            <FrameStripItem
              key={frame.id}
              frame={frame}
              index={index}
              selected={selection.ids.has(frame.id)}
              active={selection.activeId === frame.id}
              onClick={(event) => select(frame.id, gestureFromEvent(event))}
            />
          )}
        />
      )}
    </section>
  );
}
