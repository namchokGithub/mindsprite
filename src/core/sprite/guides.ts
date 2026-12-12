import type { Rect } from '../models/frame';

/** Interior guide positions; image edges are always included. */
export function guideRects(
  size: { width: number; height: number },
  vertical: string,
  horizontal: string,
): Rect[] {
  const parse = (text: string, limit: number) => {
    const values =
      text.trim() === '' ? [] : text.split(',').map((v) => Number(v.trim()));
    if (values.some((n) => !Number.isSafeInteger(n) || n <= 0 || n >= limit))
      throw new Error(
        `Guides must be comma-separated whole pixels between 1 and ${limit - 1}.`,
      );
    return [0, ...[...new Set(values)].sort((a, b) => a - b), limit];
  };
  const xs = parse(vertical, size.width);
  const ys = parse(horizontal, size.height);
  if ((xs.length - 1) * (ys.length - 1) > 4096)
    throw new Error('Use at most 4096 guide regions.');
  const rects: Rect[] = [];
  for (let y = 1; y < ys.length; y++)
    for (let x = 1; x < xs.length; x++)
      rects.push({
        x: xs[x - 1]!,
        y: ys[y - 1]!,
        width: xs[x]! - xs[x - 1]!,
        height: ys[y]! - ys[y - 1]!,
      });
  return rects;
}
