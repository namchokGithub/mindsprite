import type { Frame } from '../models/frame';
import type { ExportRequest } from './export-settings';

export interface ExportGroup {
  action: string;
  direction: string;
  indices: number[];
}
/** A frame shared by animations belongs to the first action/direction alphabetically. */
export function groupExportFrames(request: ExportRequest): {
  frames: Frame[];
  groups: ExportGroup[];
} {
  if (
    !request.settings.groupByActionDirection ||
    !['sheet', 'json', 'zip'].includes(request.settings.format)
  )
    return { frames: request.frames, groups: [] };
  if (request.animation)
    throw new Error(
      'Choose project frames to group by action and direction. Saved animation order is preserved.',
    );
  const animations = [...(request.animations ?? [])].sort(
    (a, b) =>
      a.action.localeCompare(b.action, 'en') ||
      a.direction.localeCompare(b.direction, 'en') ||
      a.id.localeCompare(b.id, 'en'),
  );
  const membership = new Map<string, { action: string; direction: string }>();
  for (const animation of animations)
    for (const id of animation.frameIds)
      if (!membership.has(id)) membership.set(id, animation);
  const buckets = new Map<string, { group: ExportGroup; frames: Frame[] }>();
  for (const frame of request.frames) {
    const label = membership.get(frame.id) ?? {
      action: 'unassigned',
      direction: '',
    };
    const key = JSON.stringify([label.action, label.direction]);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        group: {
          action: label.action,
          direction: label.direction,
          indices: [],
        },
        frames: [],
      };
      buckets.set(key, bucket);
    }
    bucket.frames.push(frame);
  }
  const ordered = [...buckets.values()].sort(
    (a, b) =>
      a.group.action.localeCompare(b.group.action, 'en') ||
      a.group.direction.localeCompare(b.group.direction, 'en'),
  );
  const frames: Frame[] = [];
  for (const bucket of ordered) {
    bucket.group.indices = bucket.frames.map(
      (_, index) => frames.length + index,
    );
    frames.push(...bucket.frames);
  }
  return { frames, groups: ordered.map((bucket) => bucket.group) };
}
