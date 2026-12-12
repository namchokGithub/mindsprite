import { describe, expect, it } from 'vitest';
import type { Frame, FramePlacement } from '@/core/models/frame';
import { draftPatches, withDraft, type AlignmentDraft } from './draft';

function frame(id: string, placement: FramePlacement | null = null): Frame {
  return {
    id,
    projectId: 'p',
    sourceAssetId: 's',
    order: 0,
    sourceRect: { x: 0, y: 0, width: 8, height: 8 },
    edits: [],
    placement,
    createdAt: 0,
  };
}

const placed = (offsetY: number): FramePlacement => ({
  canvasWidth: 16,
  canvasHeight: 16,
  offsetX: 4,
  offsetY,
});

const draft: AlignmentDraft = {
  summary: 'Bottom-align 2 frames',
  placements: new Map([
    ['b', placed(8)],
    ['c', placed(3)],
  ]),
};

describe('withDraft', () => {
  it('shows drafted placements and leaves other frames alone', () => {
    const frames = [frame('a'), frame('b'), frame('c', placed(0))];
    const preview = withDraft(frames, draft);
    expect(preview.map((f) => f.placement)).toEqual([
      null,
      placed(8),
      placed(3),
    ]);
    expect(preview[0]).toBe(frames[0]);
    expect(frames[1]!.placement).toBeNull();
  });

  it('returns the frames unchanged without a draft', () => {
    const frames = [frame('a', placed(1))];
    expect(withDraft(frames, null)).toEqual(frames);
  });
});

describe('draftPatches', () => {
  it('patches drafted frames whose placement changes, in frame order', () => {
    const frames = [frame('c', placed(0)), frame('a'), frame('b')];
    expect(draftPatches(frames, draft)).toEqual([
      { id: 'c', placement: placed(3) },
      { id: 'b', placement: placed(8) },
    ]);
  });

  it('skips frames that already have the drafted placement', () => {
    const frames = [frame('b', placed(8)), frame('c')];
    expect(draftPatches(frames, draft)).toEqual([
      { id: 'c', placement: placed(3) },
    ]);
  });

  it('drops drafted frames that were deleted meanwhile', () => {
    expect(draftPatches([frame('a'), frame('c')], draft)).toEqual([
      { id: 'c', placement: placed(3) },
    ]);
  });
});
