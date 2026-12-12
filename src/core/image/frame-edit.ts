import type { FrameEdit, Rect } from '../models/frame';
import { MAX_IMAGE_DIMENSION } from './image-validation';

export type Size = Pick<Rect, 'width' | 'height'>;

export type FrameEditField =
  | 'type'
  | 'x'
  | 'y'
  | 'width'
  | 'height'
  | 'interpolation'
  | 'quarterTurns'
  | 'axis'
  | 'color'
  | 'tolerance'
  | 'mode';

export interface FrameEditIssue {
  field: FrameEditField;
  message: string;
}

/** Output size of a frame of `size` after `edits`, without rendering pixels. */
export function editedSize(size: Size, edits: readonly FrameEdit[]): Size {
  return edits.reduce<Size>((current, edit) => {
    switch (edit.type) {
      case 'crop':
        return { width: edit.rect.width, height: edit.rect.height };
      case 'resize':
        return { width: edit.width, height: edit.height };
      case 'rotate':
        return edit.quarterTurns === 2
          ? current
          : { width: current.height, height: current.width };
      case 'erase':
      case 'restore':
      case 'flip':
      case 'remove-background':
        return current;
    }
  }, size);
}

const isInt = (value: number) => Number.isInteger(value);

/**
 * Checks one edit against the frame it will be appended to (`size` is the
 * frame as rendered by its existing edits). Returns no issues when the edit
 * can be stored. Values are checked at runtime, so this also guards data that
 * did not come from typed code.
 */
export function validateFrameEdit(
  edit: FrameEdit,
  size: Size,
): FrameEditIssue[] {
  const issues: FrameEditIssue[] = [];
  const fail = (field: FrameEditField, message: string) =>
    issues.push({ field, message });
  const dimension = (field: 'width' | 'height', value: number) => {
    if (!isInt(value) || value < 1)
      fail(field, `${label(field)} must be a whole number of at least 1.`);
  };
  switch (edit.type) {
    case 'erase':
    case 'restore':
    case 'crop': {
      const { x, y, width, height } = edit.rect;
      if (!isInt(x) || x < 0) fail('x', 'X must be a whole number ≥ 0.');
      if (!isInt(y) || y < 0) fail('y', 'Y must be a whole number ≥ 0.');
      dimension('width', width);
      dimension('height', height);
      if (isInt(x) && isInt(width) && x + width > size.width)
        fail('width', `Crop ends past the frame width (${size.width} px).`);
      if (isInt(y) && isInt(height) && y + height > size.height)
        fail('height', `Crop ends past the frame height (${size.height} px).`);
      break;
    }
    case 'resize': {
      const { width, height } = edit;
      dimension('width', width);
      dimension('height', height);
      if (width > MAX_IMAGE_DIMENSION)
        fail('width', `Width can be at most ${MAX_IMAGE_DIMENSION} px.`);
      if (height > MAX_IMAGE_DIMENSION)
        fail('height', `Height can be at most ${MAX_IMAGE_DIMENSION} px.`);
      if (edit.interpolation !== 'nearest' && edit.interpolation !== 'smooth')
        fail('interpolation', 'Choose nearest or smooth interpolation.');
      break;
    }
    case 'rotate':
      if (![1, 2, 3].includes(edit.quarterTurns))
        fail('quarterTurns', 'Rotate by 90°, 180° or 270°.');
      break;
    case 'flip':
      if (edit.axis !== 'horizontal' && edit.axis !== 'vertical')
        fail('axis', 'Flip horizontally or vertically.');
      break;
    case 'remove-background':
      if (
        edit.color.length !== 3 ||
        edit.color.some(
          (channel) => !isInt(channel) || channel < 0 || channel > 255,
        )
      )
        fail('color', 'Color channels must be whole numbers from 0 to 255.');
      if (!isInt(edit.tolerance) || edit.tolerance < 0 || edit.tolerance > 255)
        fail('tolerance', 'Tolerance must be a whole number from 0 to 255.');
      if (edit.mode !== 'contiguous' && edit.mode !== 'global')
        fail('mode', 'Choose contiguous or global removal.');
      break;
    default:
      fail('type', 'Unknown edit type.');
  }
  return issues;
}

function label(field: 'width' | 'height') {
  return field === 'width' ? 'Width' : 'Height';
}
