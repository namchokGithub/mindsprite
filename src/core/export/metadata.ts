import type { ExportRequest } from './export-settings';
import { calculateLayout, frameSize, scaledSize } from './layout';
import { exportBasename, frameFilename } from './naming';

export function exportMetadata(request: ExportRequest) {
  const { frames, settings, animation } = request;
  const sheet =
    settings.format === 'sheet' || settings.format === 'json'
      ? calculateLayout(frames, settings)
      : null;
  const available = new Set(frames.map((frame) => frame.id));
  const occurrences = new Map<string, number[]>();
  const firstOccurrences = new Map<string, number>();
  frames.forEach((frame, index) => {
    const positions = occurrences.get(frame.id) ?? [];
    positions.push(index);
    occurrences.set(frame.id, positions);
    if (!firstOccurrences.has(frame.id)) firstOccurrences.set(frame.id, index);
  });
  return {
    format: 'mindsprite-export',
    version: 1,
    name: settings.name,
    scale: settings.scale,
    sheet: sheet && {
      filename: `${exportBasename(settings.name)}.png`,
      width: sheet.width,
      height: sheet.height,
      columns: sheet.columns,
      rows: sheet.rows,
      cellWidth: sheet.cellWidth,
      cellHeight: sheet.cellHeight,
    },
    frames: frames.map((frame, index) => ({
      index,
      filename: frameFilename(settings, index),
      frameId: frame.id,
      sourceAssetId: frame.sourceAssetId,
      sourceRect: frame.sourceRect,
      edits: frame.edits,
      placement: frame.placement,
      size: sheet
        ? {
            width: sheet.positions[index]!.width,
            height: sheet.positions[index]!.height,
          }
        : scaledSize(frameSize(frame), settings.scale),
      rect: sheet?.positions[index] ?? null,
    })),
    animation:
      animation && animation.frameIds.every((id) => available.has(id))
        ? {
            name: animation.name,
            action: animation.action,
            direction: animation.direction,
            fps: animation.fps,
            loopMode: animation.loopMode,
            sequence: animation.frameIds.map((frameId) => ({
              frameId,
              entryIndex:
                occurrences.get(frameId)?.shift() ??
                firstOccurrences.get(frameId)!,
            })),
          }
        : null,
  };
}
