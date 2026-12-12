// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  draftEdit,
  editorReducer,
  initialEditorState,
  isIdentityEdit,
  type EditorAction,
  type EditorState,
} from './edit-draft';

const run = (...actions: EditorAction[]): EditorState =>
  actions.reduce(editorReducer, initialEditorState());

const seed: EditorAction = {
  type: 'seed',
  frameKey: 'a',
  size: { width: 32, height: 16 },
};

describe('editorReducer', () => {
  it('seeds crop and resize from the active frame size', () => {
    const state = run(seed);
    expect(draftEdit(state)).toEqual({
      type: 'crop',
      rect: { x: 0, y: 0, width: 32, height: 16 },
    });
    expect(isIdentityEdit(draftEdit(state), state.size)).toBe(true);
    const resize = run(seed, { type: 'choose', kind: 'resize' });
    expect(draftEdit(resize)).toEqual({
      type: 'resize',
      width: 32,
      height: 16,
      interpolation: 'nearest',
    });
  });

  it('keeps per-kind parameters when switching tools and reseeding', () => {
    const state = run(
      seed,
      { type: 'set', edit: { type: 'rotate', quarterTurns: 3 } },
      {
        type: 'set',
        edit: {
          type: 'crop',
          rect: { x: 2, y: 2, width: 4, height: 4 },
        },
      },
      { type: 'choose', kind: 'rotate' },
      { type: 'seed', frameKey: 'b', size: { width: 8, height: 8 } },
    );
    expect(draftEdit(state)).toEqual({ type: 'rotate', quarterTurns: 3 });
    expect(state.edits.crop.rect).toEqual({ x: 0, y: 0, width: 8, height: 8 });
  });

  it('ignores a seed for the frame it already holds', () => {
    const edited = run(seed, {
      type: 'set',
      edit: { type: 'crop', rect: { x: 1, y: 1, width: 2, height: 2 } },
    });
    expect(editorReducer(edited, seed)).toBe(edited);
  });

  it('locks the aspect ratio of resize to the frame size', () => {
    const doubled = run(seed, { type: 'resize-width', width: 64 });
    expect([doubled.edits.resize.width, doubled.edits.resize.height]).toEqual([
      64, 32,
    ]);
    const tiny = run(seed, { type: 'resize-height', height: 1 });
    expect([tiny.edits.resize.width, tiny.edits.resize.height]).toEqual([2, 1]);
    const free = run(
      seed,
      { type: 'lock-aspect', locked: false },
      { type: 'resize-width', width: 5 },
    );
    expect([free.edits.resize.width, free.edits.resize.height]).toEqual([
      5, 16,
    ]);
    const cleared = run(seed, { type: 'resize-width', width: NaN });
    expect(cleared.edits.resize.height).toBeNaN();
  });

  it('uses the corner color until the user picks one', () => {
    const cornered = run(seed, {
      type: 'corner',
      frameKey: 'a',
      color: [255, 0, 255],
    });
    expect(cornered.edits['remove-background'].color).toEqual([255, 0, 255]);
    expect(cornered.colorSource).toBe('corner');

    const picked = run(
      seed,
      { type: 'picking', picking: true },
      { type: 'pick', color: [1, 2, 3] },
      { type: 'corner', frameKey: 'a', color: [9, 9, 9] },
    );
    expect(picked.edits['remove-background'].color).toEqual([1, 2, 3]);
    expect(picked.picking).toBe(false);

    const stale = run(seed, {
      type: 'corner',
      frameKey: 'old',
      color: [9, 9, 9],
    });
    expect(stale.colorSource).toBe('default');
  });
});

describe('isIdentityEdit', () => {
  it('treats only full-frame crops and same-size resizes as no-ops', () => {
    const size = { width: 4, height: 4 };
    expect(
      isIdentityEdit(
        { type: 'crop', rect: { x: 0, y: 0, width: 4, height: 3 } },
        size,
      ),
    ).toBe(false);
    expect(
      isIdentityEdit(
        { type: 'resize', width: 4, height: 4, interpolation: 'smooth' },
        size,
      ),
    ).toBe(true);
    expect(isIdentityEdit({ type: 'flip', axis: 'vertical' }, size)).toBe(
      false,
    );
  });
});
