import { validateDurations } from '../animation/playback';
import type { SpriteAnimation, SpriteCollection } from '../models/animation';
import type { Frame, FrameEdit, Rect } from '../models/frame';
import type { Project, SourceAsset } from '../models/project';
import { inspectGif } from '../image/gif';
import { editedSize, validateFrameEdit } from '../image/frame-edit';
import {
  inspectImageBlob,
  validateImageDimensions,
} from '../image/image-validation';
import {
  validateWorkspaceLayout,
  type WorkspaceRecord,
} from '../workspace/layout';

export const ARCHIVE_VERSION = 1;
export const ARCHIVE_SCHEMA_VERSION = 4;
export const MAX_ARCHIVE_BYTES = 256_000_000;
export const MAX_MANIFEST_BYTES = 8_000_000;
export const MAX_ARCHIVE_ENTRIES = 4096;
const MAX_RECORDS = 10_000;

export interface ProjectSnapshot {
  project: Project;
  assets: SourceAsset[];
  frames: Frame[];
  collections: SpriteCollection[];
  animations: SpriteAnimation[];
  workspace: WorkspaceRecord | null;
}
export interface ArchiveOptions {
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}
export function checkArchiveAbort(signal?: AbortSignal): void {
  if (signal?.aborted)
    throw new DOMException('Operation cancelled.', 'AbortError');
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function record(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) throw new Error('Invalid project archive record.');
  return value;
}
function text(value: unknown, max = 200): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    throw new Error(`Archive text must contain 1–${max} characters.`);
  return value;
}
function integer(value: unknown, min = 0): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min)
    throw new Error('Invalid archive integer.');
  return value;
}
function signedInteger(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value))
    throw new Error('Invalid archive offset.');
  return value;
}
function list(value: unknown, max = MAX_RECORDS): unknown[] {
  if (!Array.isArray(value) || value.length > max)
    throw new Error('Archive record count exceeds its limit.');
  return value;
}
function strings(value: unknown): string[] {
  return list(value).map((v) => text(v));
}
function unique(values: readonly string[]): void {
  if (new Set(values).size !== values.length)
    throw new Error('Duplicate archive references.');
}
function rectangle(value: unknown): Rect {
  const v = record(value);
  return {
    x: integer(v.x),
    y: integer(v.y),
    width: integer(v.width, 1),
    height: integer(v.height, 1),
  };
}
function edit(value: unknown): FrameEdit {
  const v = record(value);
  switch (v.type) {
    case 'crop':
    case 'erase':
    case 'restore':
      return { type: v.type, rect: rectangle(v.rect) };
    case 'resize': {
      if (v.interpolation !== 'nearest' && v.interpolation !== 'smooth')
        throw new Error('Invalid archive interpolation.');
      return {
        type: 'resize',
        width: integer(v.width, 1),
        height: integer(v.height, 1),
        interpolation: v.interpolation,
      };
    }
    case 'rotate': {
      if (v.quarterTurns !== 1 && v.quarterTurns !== 2 && v.quarterTurns !== 3)
        throw new Error('Invalid archive rotation.');
      return { type: 'rotate', quarterTurns: v.quarterTurns };
    }
    case 'flip': {
      if (v.axis !== 'horizontal' && v.axis !== 'vertical')
        throw new Error('Invalid archive flip.');
      return { type: 'flip', axis: v.axis };
    }
    case 'remove-background': {
      const color = list(v.color, 3);
      if (
        color.length !== 3 ||
        (v.mode !== 'contiguous' && v.mode !== 'global')
      )
        throw new Error('Invalid archive background operation.');
      return {
        type: 'remove-background',
        color: [integer(color[0]), integer(color[1]), integer(color[2])],
        tolerance: integer(v.tolerance),
        mode: v.mode,
      };
    }
    default:
      throw new Error('Unsupported archive edit operation.');
  }
}

/** Parse into fresh typed objects; never trust archive objects as persisted rows. */
export async function parseManifest(
  value: unknown,
  files: ReadonlyMap<string, Uint8Array>,
  options: ArchiveOptions = {},
): Promise<ProjectSnapshot> {
  checkArchiveAbort(options.signal);
  const root = record(value);
  if (
    root.format !== 'mindsprite' ||
    root.version !== ARCHIVE_VERSION ||
    root.schemaVersion !== ARCHIVE_SCHEMA_VERSION
  )
    throw new Error('Unsupported Mindsprite archive or schema version.');
  const p = record(root.project);
  const project: Project = {
    id: text(p.id),
    name: text(p.name),
    createdAt: integer(p.createdAt),
    updatedAt: integer(p.updatedAt),
    revision: integer(p.revision),
  };
  const projectId = project.id;
  const owner = (v: Record<string, unknown>) => {
    if (v.projectId !== projectId)
      throw new Error('Archive data belongs to another project.');
  };
  const assets: SourceAsset[] = [];
  const paths: string[] = [];
  for (const value of list(root.assets, MAX_ARCHIVE_ENTRIES - 1)) {
    checkArchiveAbort(options.signal);
    const v = record(value);
    owner(v);
    const path = text(v.path);
    if (!/^assets\/source-\d+\.bin$/.test(path))
      throw new Error('Invalid archive source path.');
    paths.push(path);
    const bytes = files.get(path);
    if (!bytes || bytes.byteLength !== integer(v.size, 1))
      throw new Error('Archive source data is missing or has the wrong size.');
    const type = text(v.type);
    const blob = new Blob([new Uint8Array(bytes)], { type });
    const width = integer(v.width, 1);
    const height = integer(v.height, 1);
    validateImageDimensions(width, height);
    const header =
      blob.type === 'image/gif'
        ? {
            ...inspectGif(new Uint8Array(await blob.arrayBuffer())),
            type: 'image/gif',
          }
        : await inspectImageBlob(blob);
    if (!(
      (header.width === width && header.height === height) ||
      (type === 'image/jpeg' &&
        header.width === height &&
        header.height === width)
    ))
      throw new Error('Archive source dimensions do not match its image.');
    assets.push({
      id: text(v.id),
      projectId,
      name: text(v.name),
      width,
      height,
      createdAt: integer(v.createdAt),
      blob,
    });
  }
  unique(paths);
  unique(assets.map((a) => a.id));
  if (files.size !== paths.length + 1 || !files.has('manifest.json'))
    throw new Error('Archive contains unexpected files.');
  const byAsset = new Map(assets.map((a) => [a.id, a]));
  const frames = list(root.frames)
    .map((value): Frame => {
      checkArchiveAbort(options.signal);
      const v = record(value);
      owner(v);
      const sourceAssetId = text(v.sourceAssetId);
      const asset = byAsset.get(sourceAssetId);
      if (!asset) throw new Error('Archive frame references a missing source.');
      const sourceRect = rectangle(v.sourceRect);
      if (
        sourceRect.x + sourceRect.width > asset.width ||
        sourceRect.y + sourceRect.height > asset.height
      )
        throw new Error('Archive frame lies outside its source image.');
      const edits = list(v.edits, 128).map(edit);
      let size = { width: sourceRect.width, height: sourceRect.height };
      for (const operation of edits) {
        if (validateFrameEdit(operation, size).length)
          throw new Error('Archive frame contains invalid edits.');
        size = editedSize(size, [operation]);
        validateImageDimensions(size.width, size.height);
      }
      let placement = null;
      if (v.placement !== null) {
        const place = record(v.placement);
        placement = {
          canvasWidth: integer(place.canvasWidth, 1),
          canvasHeight: integer(place.canvasHeight, 1),
          offsetX: signedInteger(place.offsetX),
          offsetY: signedInteger(place.offsetY),
        };
        validateImageDimensions(placement.canvasWidth, placement.canvasHeight);
      }
      let pivot: Frame['pivot'];
      if (v.pivot !== undefined && v.pivot !== null) {
        const anchor = record(v.pivot);
        if (
          typeof anchor.x !== 'number' ||
          typeof anchor.y !== 'number' ||
          !Number.isFinite(anchor.x) ||
          !Number.isFinite(anchor.y) ||
          anchor.x < 0 ||
          anchor.x > 1 ||
          anchor.y < 0 ||
          anchor.y > 1
        )
          throw new Error('Invalid archive pivot.');
        pivot = { x: anchor.x, y: anchor.y };
      } else if (v.pivot === null) pivot = null;
      return {
        id: text(v.id),
        projectId,
        sourceAssetId,
        order: integer(v.order),
        sourceRect,
        edits,
        placement,
        ...(pivot !== undefined ? { pivot } : {}),
        createdAt: integer(v.createdAt),
      };
    })
    .sort((a, b) => a.order - b.order);
  unique(frames.map((f) => f.id));
  if (frames.some((f, i) => f.order !== i))
    throw new Error('Archive frame order must be dense.');
  const frameIds = new Set(frames.map((f) => f.id));
  const collections = list(root.collections).map((value): SpriteCollection => {
    const v = record(value);
    owner(v);
    const refs = strings(v.frameIds);
    unique(refs);
    if (refs.some((id) => !frameIds.has(id)))
      throw new Error('Archive collection references a missing frame.');
    const directions = strings(v.directions);
    unique(directions);
    if (!directions.length || directions.some((d) => d.length > 120))
      throw new Error('Archive collection needs valid directions.');
    return {
      id: text(v.id),
      projectId,
      name: text(v.name, 120),
      frameIds: refs,
      directions,
      revision: integer(v.revision),
    };
  });
  unique(collections.map((c) => c.id));
  const byCollection = new Map(collections.map((c) => [c.id, c]));
  const collectionFrames = new Map(
    collections.map((c) => [c.id, new Set(c.frameIds)]),
  );
  const animations = list(root.animations).map((value): SpriteAnimation => {
    const v = record(value);
    owner(v);
    const collectionId = text(v.collectionId);
    const collection = byCollection.get(collectionId);
    if (!collection)
      throw new Error('Archive animation references a missing collection.');
    const refs = strings(v.frameIds);
    if (refs.some((id) => !collectionFrames.get(collectionId)?.has(id)))
      throw new Error(
        'Archive sequence references a missing collection frame.',
      );
    const direction = text(v.direction, 120);
    if (!collection.directions.includes(direction))
      throw new Error('Archive animation references a missing direction.');
    if (
      typeof v.fps !== 'number' ||
      !Number.isFinite(v.fps) ||
      v.fps < 1 ||
      v.fps > 60
    )
      throw new Error('Archive FPS must be 1–60.');
    if (
      v.loopMode !== 'loop' &&
      v.loopMode !== 'once' &&
      v.loopMode !== 'ping-pong'
    )
      throw new Error('Invalid archive playback mode.');
    const durations =
      v.frameDurationsMs === undefined
        ? undefined
        : list(v.frameDurationsMs).map((ms) => integer(ms, 1));
    validateDurations(refs.length, durations);
    return {
      id: text(v.id),
      projectId,
      collectionId,
      name: text(v.name, 120),
      action: text(v.action, 120),
      direction,
      fps: v.fps,
      loopMode: v.loopMode,
      frameIds: refs,
      ...(durations ? { frameDurationsMs: durations } : {}),
      revision: integer(v.revision),
    };
  });
  unique(animations.map((a) => a.id));
  let workspace: WorkspaceRecord | null = null;
  if (root.workspace !== null) {
    const v = record(root.workspace);
    owner(v);
    if (
      typeof v.explorerCollapsed !== 'boolean' ||
      typeof v.inspectorCollapsed !== 'boolean'
    )
      throw new Error('Invalid archive panel state.');
    workspace = {
      projectId,
      explorerWidth: integer(v.explorerWidth),
      inspectorWidth: integer(v.inspectorWidth),
      explorerCollapsed: v.explorerCollapsed,
      inspectorCollapsed: v.inspectorCollapsed,
    };
    validateWorkspaceLayout(workspace);
  }
  checkArchiveAbort(options.signal);
  return { project, assets, frames, collections, animations, workspace };
}

export function archiveManifest(snapshot: ProjectSnapshot) {
  return {
    format: 'mindsprite',
    version: ARCHIVE_VERSION,
    schemaVersion: ARCHIVE_SCHEMA_VERSION,
    project: snapshot.project,
    assets: snapshot.assets.map(({ blob, ...asset }, index) => ({
      ...asset,
      path: `assets/source-${index}.bin`,
      size: blob.size,
      type: blob.type,
    })),
    frames: snapshot.frames,
    collections: snapshot.collections,
    animations: snapshot.animations,
    workspace: snapshot.workspace,
  };
}
