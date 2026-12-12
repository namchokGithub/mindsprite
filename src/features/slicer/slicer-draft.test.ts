import { describe, expect, it } from 'vitest';
import {
  initialDraft,
  reduceDraft,
  type SlicerAction,
  type SlicerDraft,
} from './slicer-draft';

const cell = (x: number, y: number) => ({ x, y, width: 16, height: 16 });

function run(draft: SlicerDraft, ...actions: SlicerAction[]): SlicerDraft {
  return actions.reduce(reduceDraft, draft);
}

const gridPreview = run(initialDraft('a'), {
  type: 'regions',
  regions: [cell(0, 0), cell(16, 0)],
});

describe('reduceDraft', () => {
  it('seeds Manual with the current preview when switching to it', () => {
    const draft = run(gridPreview, { type: 'method', method: 'manual' });
    expect(draft.method).toBe('manual');
    expect(draft.regions).toEqual([cell(0, 0), cell(16, 0)]);
  });

  it('clears regions when switching to Grid or Auto, which refill them', () => {
    const draft = run(
      gridPreview,
      { type: 'method', method: 'manual' },
      { type: 'method', method: 'auto' },
    );
    expect(draft.regions).toEqual([]);
  });

  it('turns a canvas edit on a Grid preview into a Manual draft', () => {
    const draft = run(gridPreview, {
      type: 'change',
      index: 1,
      rect: { x: 20, y: 2, width: 10, height: 12 },
    });
    expect(draft.method).toBe('manual');
    expect(draft.regions).toEqual([
      cell(0, 0),
      { x: 20, y: 2, width: 10, height: 12 },
    ]);
    expect(draft.selected).toBe(1);
  });

  it('selects a drawn region and drops the selection on delete', () => {
    const drawn = run(gridPreview, { type: 'add', rect: cell(32, 0) });
    expect(drawn.selected).toBe(2);
    const removed = run(drawn, { type: 'remove', index: 0 });
    expect(removed.regions).toEqual([cell(16, 0), cell(32, 0)]);
    expect(removed.selected).toBeNull();
  });

  it('ignores edits to a region that does not exist', () => {
    expect(run(gridPreview, { type: 'remove', index: 9 })).toBe(gridPreview);
    expect(run(gridPreview, { type: 'select', index: 9 }).selected).toBeNull();
  });

  it('stops a running detection when the user edits the canvas', () => {
    const draft = run(
      gridPreview,
      { type: 'method', method: 'auto' },
      { type: 'task', task: { kind: 'detecting', progress: 0.5 } },
      { type: 'add', rect: cell(0, 0) },
    );
    expect(draft.task).toEqual({ kind: 'idle' });
    expect(draft.method).toBe('manual');
  });

  it('holds the draft while Apply runs, then clears it', () => {
    const applying = run(gridPreview, {
      type: 'task',
      task: { kind: 'applying' },
    });
    expect(run(applying, { type: 'remove', index: 0 })).toBe(applying);
    expect(run(applying, { type: 'method', method: 'auto' })).toBe(applying);
    const applied = run(applying, {
      type: 'applied',
      count: 2,
      assetName: 'sheet.png',
    });
    expect(applied.regions).toEqual([]);
    expect(applied.task).toEqual({ kind: 'idle' });
    expect(applied.notice).toEqual({
      tone: 'info',
      text: 'Created 2 frames from sheet.png.',
    });
  });

  it('keeps the regions when Apply fails', () => {
    const draft = run(
      gridPreview,
      { type: 'task', task: { kind: 'applying' } },
      { type: 'fail', text: 'Storage is full.' },
    );
    expect(draft.regions).toHaveLength(2);
    expect(draft.notice).toEqual({ tone: 'error', text: 'Storage is full.' });
  });

  it('resets regions but keeps method and params for a new source', () => {
    const draft = run(
      gridPreview,
      { type: 'grid', patch: { rows: 2 } },
      { type: 'source', assetId: 'b' },
    );
    expect(draft).toMatchObject({ assetId: 'b', method: 'grid', regions: [] });
    expect(draft.grid.rows).toBe(2);
  });
});
