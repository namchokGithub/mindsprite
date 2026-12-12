import type { Rect } from '@/core/models/frame';
import type { GridSpec } from '@/core/sprite/grid';

export type SlicerMethod = 'grid' | 'auto' | 'manual' | 'guides';

export interface GridParams {
  mode: 'count' | 'cell';
  rows: number;
  columns: number;
  cellWidth: number;
  cellHeight: number;
  margin: number;
  spacing: number;
  skipEmpty: boolean;
}

export interface AutoParams {
  solidBackground?: boolean;
  backgroundTolerance?: number;
  alphaThreshold: number;
  minArea: number;
  mergeDistance: number;
}

/** At most one background task runs; any other change cancels it. */
export type SlicerTask =
  | { kind: 'idle' }
  /** Decoding source pixels to skip empty grid cells. */
  | { kind: 'checking' }
  | { kind: 'detecting'; progress: number }
  | { kind: 'applying' };

export interface SlicerNotice {
  tone: 'info' | 'error';
  text: string;
}

/**
 * The unapplied slice of one source image. `regions` is what the canvas
 * previews and what Apply turns into frames. Grid and Auto fill it from their
 * params; any canvas edit turns the draft into a Manual one seeded with them.
 */
export interface SlicerDraft {
  assetId: string | null;
  method: SlicerMethod;
  grid: GridParams;
  auto: AutoParams;
  guides: { vertical: string; horizontal: string };
  regions: Rect[];
  selected: number | null;
  task: SlicerTask;
  notice: SlicerNotice | null;
}

export type SlicerAction =
  /** The selected source image changed. */
  | { type: 'source'; assetId: string | null }
  | { type: 'method'; method: SlicerMethod }
  | { type: 'grid'; patch: Partial<GridParams> }
  | { type: 'auto'; patch: Partial<AutoParams> }
  | { type: 'guides'; patch: Partial<SlicerDraft['guides']> }
  /** Grid or Auto output replaces the regions and ends the task. */
  | { type: 'regions'; regions: Rect[]; notice?: SlicerNotice }
  | { type: 'task'; task: SlicerTask }
  | { type: 'fail'; text: string }
  | { type: 'add'; rect: Rect }
  | { type: 'change'; index: number; rect: Rect }
  | { type: 'remove'; index: number }
  | { type: 'select'; index: number | null }
  | { type: 'applied'; count: number; assetName: string };

const IDLE: SlicerTask = { kind: 'idle' };

export function initialDraft(assetId: string | null): SlicerDraft {
  return {
    assetId,
    method: 'grid',
    grid: {
      mode: 'count',
      rows: 4,
      columns: 4,
      cellWidth: 32,
      cellHeight: 32,
      margin: 0,
      spacing: 0,
      skipEmpty: false,
    },
    guides: { vertical: '', horizontal: '' },
    auto: { alphaThreshold: 0, minArea: 4, mergeDistance: 0 },
    regions: [],
    selected: null,
    task: IDLE,
    notice: null,
  };
}

export function toGridSpec(grid: GridParams): GridSpec {
  const { margin, spacing } = grid;
  return grid.mode === 'count'
    ? { mode: 'count', rows: grid.rows, columns: grid.columns, margin, spacing }
    : {
        mode: 'cell',
        cellWidth: grid.cellWidth,
        cellHeight: grid.cellHeight,
        margin,
        spacing,
      };
}

/** A canvas edit: the draft becomes Manual and any running task stops. */
function edit(draft: SlicerDraft, regions: Rect[], selected: number | null) {
  return {
    ...draft,
    method: 'manual' as const,
    regions,
    selected,
    task: IDLE,
    notice: null,
  };
}

export function reduceDraft(
  draft: SlicerDraft,
  action: SlicerAction,
): SlicerDraft {
  // While Apply writes frames, only its outcome or a source change counts.
  if (
    draft.task.kind === 'applying' &&
    !['applied', 'fail', 'source'].includes(action.type)
  )
    return draft;
  switch (action.type) {
    case 'source':
      return {
        ...draft,
        assetId: action.assetId,
        regions: [],
        selected: null,
        task: IDLE,
        notice: null,
      };
    case 'method':
      if (action.method === draft.method) return draft;
      return {
        ...draft,
        method: action.method,
        // Manual adopts the current preview so it can be adjusted.
        regions: action.method === 'manual' ? draft.regions : [],
        selected: null,
        task: IDLE,
        notice: null,
      };
    case 'grid':
      return { ...draft, grid: { ...draft.grid, ...action.patch } };
    case 'guides':
      return { ...draft, guides: { ...draft.guides, ...action.patch } };
    case 'auto':
      return { ...draft, auto: { ...draft.auto, ...action.patch } };
    case 'regions':
      return {
        ...draft,
        regions: action.regions,
        selected: null,
        task: IDLE,
        notice: action.notice ?? null,
      };
    case 'task':
      return { ...draft, task: action.task, notice: null };
    case 'fail':
      return {
        ...draft,
        task: IDLE,
        notice: { tone: 'error', text: action.text },
      };
    case 'add':
      return edit(draft, [...draft.regions, action.rect], draft.regions.length);
    case 'change':
      if (!draft.regions[action.index]) return draft;
      return edit(
        draft,
        draft.regions.map((rect, i) =>
          i === action.index ? action.rect : rect,
        ),
        action.index,
      );
    case 'remove':
      if (!draft.regions[action.index]) return draft;
      return edit(
        draft,
        draft.regions.filter((_, i) => i !== action.index),
        null,
      );
    case 'select':
      return {
        ...draft,
        selected:
          action.index !== null && draft.regions[action.index]
            ? action.index
            : null,
      };
    case 'applied':
      return {
        ...draft,
        method: 'manual',
        regions: [],
        selected: null,
        task: IDLE,
        notice: {
          tone: 'info',
          text: `Created ${action.count} ${action.count === 1 ? 'frame' : 'frames'} from ${action.assetName}.`,
        },
      };
  }
}
