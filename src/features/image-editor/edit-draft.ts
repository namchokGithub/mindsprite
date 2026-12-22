import type { Size } from '@/core/image/frame-edit';
import type { Frame, FrameEdit, Rect, RgbColor } from '@/core/models/frame';

export type EditKind = FrameEdit['type'];
export type EditOf<K extends EditKind> = Extract<FrameEdit, { type: K }>;

/** Where the background color came from; a corner read never overrides a pick. */
export type ColorSource = 'default' | 'corner' | 'picked';

export type PreviewStatus =
  | { status: 'idle' }
  | { status: 'rendering'; progress: number }
  | { status: 'failed'; message: string };

/**
 * Session state of the Image Editor. The pending edit is `edits[kind]`; each
 * kind keeps its own parameters so switching tools does not lose them. `size`
 * is the active frame as rendered by its stored edits, which the draft edit
 * applies to.
 */
export interface EditorState {
  frameKey: string | null;
  size: Size;
  kind: EditKind;
  /** True when the Canvas size (normalize/pad) tool is active. */
  canvasMode: boolean;
  edits: { [K in EditKind]: EditOf<K> };
  lockAspect: boolean;
  colorSource: ColorSource;
  /** Show the frame without any edits instead of the preview. */
  comparing: boolean;
  /** The next canvas click reads a background color. */
  picking: boolean;
  preview: PreviewStatus;
}

export type EditorAction =
  /** The active frame or its stored edits changed. */
  | { type: 'seed'; frameKey: string; size: Size }
  | { type: 'corner'; frameKey: string; color: RgbColor }
  | { type: 'pick'; color: RgbColor }
  | { type: 'choose'; kind: EditKind }
  | { type: 'canvas-mode'; active: boolean }
  | { type: 'set'; edit: FrameEdit }
  | { type: 'resize-width'; width: number }
  | { type: 'resize-height'; height: number }
  | { type: 'lock-aspect'; locked: boolean }
  | { type: 'compare'; comparing: boolean }
  | { type: 'picking'; picking: boolean }
  | { type: 'preview'; preview: PreviewStatus };

const fullRect = ({ width, height }: Size): Rect => ({
  x: 0,
  y: 0,
  width,
  height,
});

export function initialEditorState(): EditorState {
  const size = { width: 1, height: 1 };
  return {
    frameKey: null,
    size,
    kind: 'crop',
    canvasMode: false,
    edits: {
      crop: { type: 'crop', rect: fullRect(size) },
      erase: { type: 'erase', rect: fullRect(size) },
      restore: { type: 'restore', rect: fullRect(size) },
      resize: { type: 'resize', ...size, interpolation: 'nearest' },
      rotate: { type: 'rotate', quarterTurns: 1 },
      flip: { type: 'flip', axis: 'horizontal' },
      'remove-background': {
        type: 'remove-background',
        color: [255, 0, 255],
        tolerance: 0,
        mode: 'contiguous',
      },
    },
    lockAspect: true,
    colorSource: 'default',
    comparing: false,
    picking: false,
    preview: { status: 'idle' },
  };
}

export function editorReducer(
  state: EditorState,
  action: EditorAction,
): EditorState {
  const { edits, size } = state;
  switch (action.type) {
    case 'seed':
      if (action.frameKey === state.frameKey) return state;
      return {
        ...state,
        frameKey: action.frameKey,
        size: action.size,
        edits: {
          ...edits,
          crop: { type: 'crop', rect: fullRect(action.size) },
          erase: { type: 'erase', rect: { x: 0, y: 0, width: 1, height: 1 } },
          restore: {
            type: 'restore',
            rect: { x: 0, y: 0, width: 1, height: 1 },
          },
          resize: { ...edits.resize, ...action.size },
        },
        colorSource: 'default',
        picking: false,
      };
    case 'corner':
      if (action.frameKey !== state.frameKey || state.colorSource !== 'default')
        return state;
      return {
        ...state,
        colorSource: 'corner',
        edits: {
          ...edits,
          'remove-background': {
            ...edits['remove-background'],
            color: action.color,
          },
        },
      };
    case 'pick':
      return {
        ...state,
        colorSource: 'picked',
        picking: false,
        edits: {
          ...edits,
          'remove-background': {
            ...edits['remove-background'],
            color: action.color,
          },
        },
      };
    case 'choose':
      return { ...state, kind: action.kind, canvasMode: false, picking: false };
    case 'canvas-mode':
      return { ...state, canvasMode: action.active, picking: false };
    case 'set':
      return { ...state, edits: { ...edits, [action.edit.type]: action.edit } };
    case 'resize-width': {
      const height = state.lockAspect
        ? scaled(action.width, size.height, size.width)
        : edits.resize.height;
      return withResize(state, action.width, height);
    }
    case 'resize-height': {
      const width = state.lockAspect
        ? scaled(action.height, size.width, size.height)
        : edits.resize.width;
      return withResize(state, width, action.height);
    }
    case 'lock-aspect':
      return { ...state, lockAspect: action.locked };
    case 'compare':
      return { ...state, comparing: action.comparing };
    case 'picking':
      return { ...state, picking: action.picking };
    case 'preview':
      return { ...state, preview: action.preview };
  }
}

/** `value × numerator / denominator`, rounded, at least 1; invalid stays NaN. */
function scaled(value: number, numerator: number, denominator: number) {
  if (!Number.isFinite(value)) return NaN;
  return Math.max(1, Math.round((value * numerator) / denominator));
}

function withResize(state: EditorState, width: number, height: number) {
  return {
    ...state,
    edits: { ...state.edits, resize: { ...state.edits.resize, width, height } },
  };
}

export function draftEdit(state: EditorState): FrameEdit {
  return state.edits[state.kind];
}

/** True when the draft would leave the frame unchanged. */
export function isIdentityEdit(edit: FrameEdit, size: Size): boolean {
  if (edit.type === 'crop')
    return (
      edit.rect.x === 0 &&
      edit.rect.y === 0 &&
      edit.rect.width === size.width &&
      edit.rect.height === size.height
    );
  if (edit.type === 'resize')
    return edit.width === size.width && edit.height === size.height;
  return false;
}

/** Identity of a frame's rendered pixels, for seeding the draft once per change. */
export function frameKeyOf(frame: Frame): string {
  return JSON.stringify([
    frame.id,
    frame.sourceAssetId,
    frame.sourceRect,
    frame.edits,
  ]);
}

export function toHex(color: RgbColor): string {
  return `#${color.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

export function fromHex(hex: string): RgbColor | null {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) return null;
  return [
    parseInt(match[1]!, 16),
    parseInt(match[2]!, 16),
    parseInt(match[3]!, 16),
  ];
}

const AXIS_LABEL = { horizontal: 'horizontally', vertical: 'vertically' };

/** Short human label for an edit, used in the edit list and undo history. */
export function describeEdit(edit: FrameEdit): string {
  switch (edit.type) {
    case 'erase':
    case 'restore':
      return `${edit.type === 'erase' ? 'Erase' : 'Restore'} ${edit.rect.width}×${edit.rect.height} at ${edit.rect.x},${edit.rect.y}`;
    case 'crop':
      return `Crop ${edit.rect.width}×${edit.rect.height} at ${edit.rect.x},${edit.rect.y}`;
    case 'resize':
      return `Resize to ${edit.width}×${edit.height} (${edit.interpolation})`;
    case 'rotate':
      return `Rotate ${edit.quarterTurns * 90}°`;
    case 'flip':
      return `Flip ${AXIS_LABEL[edit.axis]}`;
    case 'remove-background':
      return `Remove ${toHex(edit.color)} background (±${edit.tolerance}, ${edit.mode})`;
  }
}
