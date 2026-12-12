// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { FrameEdit } from '../models/frame';
import { applyEdits } from './apply-edits';
import { editedSize, validateFrameEdit } from './frame-edit';
import { createRgbaBuffer } from './rgba-buffer';

const frame = { width: 16, height: 8 };
const fields = (edit: FrameEdit) =>
  validateFrameEdit(edit, frame).map((issue) => issue.field);

describe('validateFrameEdit', () => {
  it('accepts a crop that fits the frame exactly', () => {
    expect(
      fields({ type: 'crop', rect: { x: 0, y: 0, width: 16, height: 8 } }),
    ).toEqual([]);
    expect(
      fields({ type: 'crop', rect: { x: 15, y: 7, width: 1, height: 1 } }),
    ).toEqual([]);
  });

  it('rejects crops outside the frame or with bad numbers', () => {
    expect(
      fields({ type: 'crop', rect: { x: 1, y: 0, width: 16, height: 8 } }),
    ).toEqual(['width']);
    expect(
      fields({ type: 'crop', rect: { x: 0, y: 4, width: 4, height: 5 } }),
    ).toEqual(['height']);
    expect(
      fields({ type: 'crop', rect: { x: -1, y: 0.5, width: 0, height: 2 } }),
    ).toEqual(['x', 'y', 'width']);
    expect(
      fields({ type: 'crop', rect: { x: 0, y: 0, width: NaN, height: 2 } }),
    ).toEqual(['width']);
  });

  it('accepts resizes within the import limits', () => {
    expect(
      fields({
        type: 'resize',
        width: 1,
        height: 8192,
        interpolation: 'smooth',
      }),
    ).toEqual([]);
  });

  it('rejects zero, fractional, oversized and unknown resizes', () => {
    expect(
      fields({
        type: 'resize',
        width: 0,
        height: 2.5,
        interpolation: 'nearest',
      }),
    ).toEqual(['width', 'height']);
    expect(
      fields({
        type: 'resize',
        width: 8193,
        height: 1,
        interpolation: 'nearest',
      }),
    ).toEqual(['width']);
    expect(
      fields({
        type: 'resize',
        width: 2,
        height: 2,
        interpolation: 'cubic' as 'smooth',
      }),
    ).toEqual(['interpolation']);
  });

  it('checks rotate, flip and unknown edits at runtime', () => {
    expect(fields({ type: 'rotate', quarterTurns: 3 })).toEqual([]);
    expect(fields({ type: 'rotate', quarterTurns: 4 as 3 })).toEqual([
      'quarterTurns',
    ]);
    expect(fields({ type: 'flip', axis: 'vertical' })).toEqual([]);
    expect(fields({ type: 'flip', axis: 'diagonal' as 'vertical' })).toEqual([
      'axis',
    ]);
    expect(fields({ type: 'blur' } as unknown as FrameEdit)).toEqual(['type']);
  });

  it('bounds background color and tolerance to 0–255', () => {
    const edit = (
      color: readonly [number, number, number],
      tolerance: number,
    ): FrameEdit => ({
      type: 'remove-background',
      color,
      tolerance,
      mode: 'global',
    });
    expect(fields(edit([0, 128, 255], 0))).toEqual([]);
    expect(fields(edit([0, 0, 0], 255))).toEqual([]);
    expect(fields(edit([256, 0, 0], 256))).toEqual(['color', 'tolerance']);
    expect(fields(edit([0, 0, 1.5], -1))).toEqual(['color', 'tolerance']);
  });
});

describe('editedSize', () => {
  it('matches the size the edit kernels render', () => {
    const edits: FrameEdit[] = [
      { type: 'crop', rect: { x: 1, y: 1, width: 10, height: 4 } },
      { type: 'rotate', quarterTurns: 1 },
      { type: 'flip', axis: 'horizontal' },
      { type: 'resize', width: 8, height: 20, interpolation: 'nearest' },
      { type: 'rotate', quarterTurns: 2 },
      { type: 'rotate', quarterTurns: 3 },
      {
        type: 'remove-background',
        color: [0, 0, 0],
        tolerance: 0,
        mode: 'global',
      },
    ];
    const rendered = applyEdits(createRgbaBuffer(16, 8), edits);
    expect(editedSize(frame, edits)).toEqual({
      width: rendered.width,
      height: rendered.height,
    });
    expect(editedSize(frame, [])).toEqual(frame);
  });
});
