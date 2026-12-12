import { lazy, type ComponentType } from 'react';
import {
  Film,
  Clapperboard,
  ImageIcon,
  Scissors,
  WandSparkles,
  type LucideIcon,
} from 'lucide-react';

export type EditorModeId =
  'source' | 'slicer' | 'image-editor' | 'frame-editor' | 'animation';

/**
 * What a mode module exports. Slots take no props and read workspace state
 * through the hooks in `workspace-context.ts`. `CanvasOverlay` renders inside
 * the Konva Stage above the source image, so it must return Konva nodes.
 */
export interface EditorModeModule {
  Toolbar: ComponentType;
  Inspector: ComponentType;
  CanvasOverlay: ComponentType;
}

export interface EditorMode extends EditorModeModule {
  id: EditorModeId;
  label: string;
  icon: LucideIcon;
  /** A single key, pressed without modifiers outside text fields. */
  shortcut: string;
}

function lazySlots(load: () => Promise<EditorModeModule>): EditorModeModule {
  const slot = (name: keyof EditorModeModule) =>
    lazy(() => load().then((module) => ({ default: module[name] })));
  return {
    Toolbar: slot('Toolbar'),
    Inspector: slot('Inspector'),
    CanvasOverlay: slot('CanvasOverlay'),
  };
}

const MODES: Record<EditorModeId, Omit<EditorMode, 'id'>> = {
  source: {
    label: 'Source',
    icon: ImageIcon,
    shortcut: '1',
    ...lazySlots(() => import('./source-mode')),
  },
  slicer: {
    label: 'Slicer',
    icon: Scissors,
    shortcut: '2',
    ...lazySlots(() => import('../slicer/slicer-mode')),
  },
  'image-editor': {
    label: 'Image Editor',
    icon: WandSparkles,
    shortcut: '3',
    ...lazySlots(() => import('../image-editor/image-editor-mode')),
  },
  'frame-editor': {
    label: 'Frame Editor',
    icon: Film,
    shortcut: '4',
    ...lazySlots(() => import('../frame-editor/frame-editor-mode')),
  },
  animation: {
    label: 'Animation',
    icon: Clapperboard,
    shortcut: '5',
    ...lazySlots(() => import('../animation/animation-mode')),
  },
};

export const EDITOR_MODES: readonly EditorMode[] = (
  Object.keys(MODES) as EditorModeId[]
).map((id) => ({ id, ...MODES[id] }));

export function getEditorMode(id: EditorModeId): EditorMode {
  return EDITOR_MODES.find((mode) => mode.id === id) ?? EDITOR_MODES[0]!;
}
