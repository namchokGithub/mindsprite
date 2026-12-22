import { useEffect, useRef, useState } from 'react';
import type Konva from 'konva';
import { Layer, Rect as KonvaRect, Shape, Transformer } from 'react-konva';
import type { Rect } from '@/core/models/frame';
import {
  clampMove,
  clampResize,
  rectFromPoints,
  regionAt,
  regionsAt,
  type Point,
} from '@/core/sprite/regions';
import { isShortcutBlocked } from '@/features/workspace/keyboard';
import {
  useWorkspace,
  useWorkspaceSession,
} from '@/features/workspace/workspace-context';
import { useRegionLabels, useSlicer, useSlicerDraft } from './slicer-store';

type Gesture =
  | { kind: 'draw'; origin: Point }
  | {
      kind: 'move';
      index: number;
      grab: Point;
      start: Rect;
      cycleTo: number | null;
    };

/** A region while it is being drawn (`index` null) or moved. */
type Live = { index: number | null; rect: Rect | null };

/** Covers the whole stage so a drag may start outside the image. */
const HIT_EXTENT = 1e6;
const LABEL_FONT_PX = 11;

function tokenColors() {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return {
    border: read('--editor-slice-border'),
    invalid: read('--editor-invalid'),
    selection: read('--editor-selection'),
    label: read('--canvas-background'),
  };
}

export function SlicerOverlay() {
  const slicer = useSlicer();
  const { assets } = useWorkspace();
  const selectedId = useWorkspaceSession((state) => state.selectedId);
  const scale = useWorkspaceSession((state) => state.viewport.scale);
  const regions = useSlicerDraft((draft) => draft.regions);
  const labels = useRegionLabels();
  const selected = useSlicerDraft((draft) => draft.selected);
  const locked = useSlicerDraft((draft) => draft.task.kind === 'applying');
  const asset = assets.find((candidate) => candidate.id === selectedId);
  const [colors] = useState(tokenColors);
  const [live, setLive] = useState<Live | null>(null);
  const layer = useRef<Konva.Layer>(null);
  const selectedNode = useRef<Konva.Rect>(null);
  const transformer = useRef<Konva.Transformer>(null);
  const endGesture = useRef<(() => void) | null>(null);

  const selectedRect =
    selected === null
      ? null
      : live && live.index === selected
        ? live.rect
        : (regions[selected] ?? null);

  useEffect(() => {
    transformer.current?.nodes(
      selectedRect && selectedNode.current ? [selectedNode.current] : [],
    );
  }, [selectedRect]);

  useEffect(() => () => endGesture.current?.(), []);

  // Delete and Esc act only while the canvas itself has focus.
  useEffect(() => {
    const host = layer.current
      ?.getStage()
      ?.container()
      .closest<HTMLElement>('.workspace-canvas');
    if (!host) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.target !== host ||
        isShortcutBlocked(event) ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      if (event.key === 'Escape') {
        event.preventDefault();
        if (endGesture.current) endGesture.current();
        else slicer.select(null);
      } else if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        selected !== null &&
        !locked
      ) {
        event.preventDefault();
        endGesture.current?.();
        slicer.remove(selected);
      }
    };
    host.addEventListener('keydown', onKeyDown);
    return () => host.removeEventListener('keydown', onKeyDown);
  }, [slicer, selected, locked]);

  if (!asset) return null;
  const bounds = { width: asset.width, height: asset.height };
  const rectAt = (index: number) =>
    live && live.index === index ? live.rect : regions[index];

  const pointer = (event?: PointerEvent): Point | null => {
    const node = layer.current;
    if (!node) return null;
    if (event) node.getStage()?.setPointersPositions(event);
    return node.getRelativePointerPosition();
  };

  const begin = (event: Konva.KonvaEventObject<PointerEvent>) => {
    const stage = layer.current?.getStage();
    if (event.evt.button !== 0 || locked || !stage || stage.draggable()) return;
    const start = pointer();
    if (!start) return;
    const hits = event.evt.shiftKey ? [] : regionsAt(regions, start);
    const selectedPos = selected !== null ? hits.indexOf(selected) : -1;
    let gesture: Gesture;
    if (hits.length === 0) {
      gesture = { kind: 'draw', origin: start };
      slicer.select(null);
    } else if (selectedPos >= 0 && selected !== null) {
      gesture = {
        kind: 'move',
        index: selected,
        grab: start,
        start: regions[selected]!,
        cycleTo:
          hits.length > 1 ? hits[(selectedPos + 1) % hits.length]! : null,
      };
    } else {
      const index = hits[0]!;
      gesture = {
        kind: 'move',
        index,
        grab: start,
        start: regions[index]!,
        cycleTo: null,
      };
      slicer.select(index);
    }
    let current: Live | null = null;
    let moved = false;
    const onMove = (moveEvent: PointerEvent) => {
      const point = pointer(moveEvent);
      if (!point) return;
      if (gesture.kind === 'draw') {
        current = {
          index: null,
          rect: rectFromPoints(gesture.origin, point, bounds),
        };
      } else {
        const nextRect = clampMove(
          {
            ...gesture.start,
            x: gesture.start.x + point.x - gesture.grab.x,
            y: gesture.start.y + point.y - gesture.grab.y,
          },
          bounds,
        );
        if (nextRect.x !== gesture.start.x || nextRect.y !== gesture.start.y)
          moved = true;
        current = { index: gesture.index, rect: nextRect };
      }
      setLive(current);
    };
    const stop = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', stop);
      endGesture.current = null;
      setLive(null);
    };
    const onUp = () => {
      stop();
      const rect = current?.rect;
      if (gesture.kind === 'draw') {
        if (rect) slicer.add(rect);
      } else if (
        moved &&
        rect &&
        (rect.x !== gesture.start.x || rect.y !== gesture.start.y)
      ) {
        slicer.change(gesture.index, rect);
      } else if (!moved && gesture.cycleTo !== null) {
        slicer.select(gesture.cycleTo);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', stop);
    endGesture.current = stop;
  };

  const resized = () => {
    const node = selectedNode.current;
    if (!node) return null;
    const rect = clampResize(
      {
        x: node.x(),
        y: node.y(),
        width: node.width() * node.scaleX(),
        height: node.height() * node.scaleY(),
      },
      bounds,
    );
    node.setAttrs({ ...rect, scaleX: 1, scaleY: 1 });
    return rect;
  };

  return (
    <Layer ref={layer}>
      <KonvaRect
        name="slicer-hit-area"
        x={-HIT_EXTENT}
        y={-HIT_EXTENT}
        width={2 * HIT_EXTENT}
        height={2 * HIT_EXTENT}
        fill="transparent"
        onPointerDown={begin}
        onPointerMove={(event) => {
          const stage = event.target.getStage();
          if (!stage || stage.draggable()) return;
          const point = pointer();
          stage.container().style.cursor =
            !event.evt.shiftKey && point && regionAt(regions, point) >= 0
              ? 'move'
              : 'crosshair';
        }}
        onPointerLeave={(event) => {
          const stage = event.target.getStage();
          if (stage && !stage.draggable()) stage.container().style.cursor = '';
        }}
      />
      <Shape
        listening={false}
        sceneFunc={(context) => {
          // One screen pixel wide at any zoom, offset half a pixel so a line on
          // a pixel boundary covers one device pixel instead of blurring two.
          const line = 1 / scale;
          const half = line / 2;
          context.setAttr('lineWidth', line);
          regions.forEach((_, index) => {
            const rect = rectAt(index);
            if (!rect || index === selected) return;
            context.setAttr('strokeStyle', colors.border);
            context.strokeRect(
              rect.x + half,
              rect.y + half,
              rect.width,
              rect.height,
            );
          });
          if (selectedRect) {
            context.save();
            context.setAttr('globalAlpha', 0.12);
            context.setAttr('fillStyle', colors.selection);
            context.fillRect(
              selectedRect.x,
              selectedRect.y,
              selectedRect.width,
              selectedRect.height,
            );
            context.restore();
          }
          if (live?.index === null && live.rect) {
            context.setAttr('strokeStyle', colors.selection);
            context.setLineDash([4 * line, 3 * line]);
            const { x, y, width, height } = live.rect;
            context.strokeRect(x + half, y + half, width, height);
            context.setLineDash([]);
          }
          // Index labels at a constant screen size, where they fit.
          const font = LABEL_FONT_PX * line;
          context.setAttr(
            'font',
            `${font}px "JetBrains Mono Variable", monospace`,
          );
          context.setAttr('textBaseline', 'top');
          regions.forEach((_, index) => {
            const rect = rectAt(index);
            if (!rect || rect.width * scale < 18 || rect.height * scale < 16)
              return;
            const text = String(labels[index]);
            const width = context.measureText(text).width + 4 * line;
            context.setAttr(
              'fillStyle',
              index === selected ? colors.selection : colors.border,
            );
            context.fillRect(rect.x, rect.y, width, font + 3 * line);
            context.setAttr('fillStyle', colors.label);
            context.fillText(text, rect.x + 2 * line, rect.y + 2 * line);
          });
        }}
      />
      {selectedRect && (
        <KonvaRect
          ref={selectedNode}
          name="slicer-selected-region"
          {...selectedRect}
          stroke={colors.selection}
          strokeWidth={2}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
      <Transformer
        ref={transformer}
        rotateEnabled={false}
        flipEnabled={false}
        keepRatio={false}
        ignoreStroke
        borderEnabled={false}
        anchorSize={8}
        anchorStroke={colors.selection}
        anchorFill={colors.label}
        onTransform={resized}
        onTransformEnd={() => {
          const rect = resized();
          if (rect && selected !== null) slicer.change(selected, rect);
        }}
      />
    </Layer>
  );
}
