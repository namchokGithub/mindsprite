import type { ExportGroup } from './grouping';
import { editedSize } from '../image/frame-edit';
import { validateImageDimensions } from '../image/image-validation';
import type { Frame } from '../models/frame';
import {
  MAX_EXPORT_FRAMES,
  MAX_EXPORT_WORK_PIXELS,
  validateSettings,
  type ExportSettings,
} from './export-settings';

export function frameSize(frame: Frame): { width: number; height: number } {
  const size = frame.placement
    ? {
        width: frame.placement.canvasWidth,
        height: frame.placement.canvasHeight,
      }
    : editedSize(frame.sourceRect, frame.edits);
  validateImageDimensions(size.width, size.height);
  return size;
}
export function scaledSize(
  size: { width: number; height: number },
  scale: number,
) {
  const result = {
    width: Math.round(size.width * scale),
    height: Math.round(size.height * scale),
  };
  validateImageDimensions(result.width, result.height);
  return result;
}
/** Pad the canvas without resampling frame pixels. */
export function textureSize(
  size: { width: number; height: number },
  settings: ExportSettings,
) {
  const result = settings.powerOfTwo
    ? {
        width: 2 ** Math.ceil(Math.log2(size.width)),
        height: 2 ** Math.ceil(Math.log2(size.height)),
      }
    : size;
  validateImageDimensions(result.width, result.height);
  if (
    result.width > settings.maxTextureSize ||
    result.height > settings.maxTextureSize
  )
    throw new Error(
      `Output exceeds the maximum texture size of ${settings.maxTextureSize} pixels. Reduce scale or change the layout.`,
    );
  return result;
}
export function validateFrames(frames: readonly Frame[]): void {
  if (!frames.length || frames.length > MAX_EXPORT_FRAMES)
    throw new Error(`Select 1–${MAX_EXPORT_FRAMES} frame entries to export.`);
  if (
    frames.reduce((sum, frame) => {
      const size = frameSize(frame);
      return sum + size.width * size.height;
    }, 0) > MAX_EXPORT_WORK_PIXELS
  )
    throw new Error(
      'The export exceeds the 128 million pixel work limit. Export fewer frames.',
    );
}
export interface SheetPosition {
  frameId: string;
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface SheetLayout {
  width: number;
  height: number;
  cellWidth: number;
  cellHeight: number;
  columns: number;
  rows: number;
  positions: SheetPosition[];
}
export function calculateLayout(
  frames: readonly Frame[],
  settings: ExportSettings,
  groups: ExportGroup[] = [],
): SheetLayout {
  validateSettings(settings);
  validateFrames(frames);
  const sizes = frames.map(frameSize);
  const cellWidth =
    settings.cellWidth || Math.max(...sizes.map((s) => s.width));
  const cellHeight =
    settings.cellHeight || Math.max(...sizes.map((s) => s.height));
  if (sizes.some((size) => size.width > cellWidth || size.height > cellHeight))
    throw new Error('Cell dimensions must fit every rendered frame.');
  const count = frames.length;
  if (groups.length && settings.layout !== 'grid')
    throw new Error('Action/direction grouping uses the uniform grid layout.');
  const columns =
    settings.layout === 'horizontal'
      ? count
      : settings.layout === 'vertical'
        ? 1
        : settings.columns ||
          (settings.rows
            ? Math.ceil(count / settings.rows)
            : groups.length
              ? Math.max(...groups.map((group) => group.indices.length))
              : Math.ceil(Math.sqrt(count)));
  const groupSlots = new Map<number, number>();
  let groupRows = 0;
  for (const group of groups) {
    group.indices.forEach((frameIndex, index) =>
      groupSlots.set(frameIndex, groupRows * columns + index),
    );
    groupRows += Math.ceil(group.indices.length / columns);
  }
  const neededRows = groups.length ? groupRows : Math.ceil(count / columns);
  const rows =
    settings.layout === 'horizontal'
      ? 1
      : settings.layout === 'vertical'
        ? count
        : settings.rows || neededRows;
  if (rows < neededRows)
    throw new Error('Rows and columns do not have room for every frame.');
  const unscaled = {
    width:
      settings.padding * 2 +
      columns * cellWidth +
      Math.max(0, columns - 1) * settings.spacing,
    height:
      settings.padding * 2 +
      rows * cellHeight +
      Math.max(0, rows - 1) * settings.spacing,
  };
  const output = textureSize(scaledSize(unscaled, settings.scale), settings);
  const positions = sizes.map((size, index) => {
    const slot = groupSlots.get(index) ?? index;
    const x =
      settings.padding +
      (slot % columns) * (cellWidth + settings.spacing) +
      Math.floor((cellWidth - size.width) / 2);
    const y =
      settings.padding +
      Math.floor(slot / columns) * (cellHeight + settings.spacing) +
      Math.floor((cellHeight - size.height) / 2);
    // Round both edges, matching the actual destination rectangle in the renderer.
    const left = Math.round(x * settings.scale);
    const top = Math.round(y * settings.scale);
    const width = Math.round((x + size.width) * settings.scale) - left;
    const height = Math.round((y + size.height) * settings.scale) - top;
    if (width < 1 || height < 1)
      throw new Error('This scale makes a frame smaller than one pixel.');
    return {
      frameId: frames[index]!.id,
      index,
      x: left,
      y: top,
      width,
      height,
    };
  });
  return {
    ...output,
    cellWidth: Math.round(cellWidth * settings.scale),
    cellHeight: Math.round(cellHeight * settings.scale),
    columns,
    rows,
    positions,
  };
}
