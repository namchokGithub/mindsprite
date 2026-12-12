import type { RgbColor } from '@/core/models/frame';

let probe: CanvasRenderingContext2D | null = null;

/** Reads one pixel's RGB from a bitmap. Call while the bitmap is still open. */
export function readPixel(bitmap: ImageBitmap, x: number, y: number): RgbColor {
  if (!probe) {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    probe = canvas.getContext('2d', { willReadFrequently: true });
    if (!probe) throw new Error('Canvas 2D is not available.');
  }
  probe.clearRect(0, 0, 1, 1);
  probe.drawImage(bitmap, -x, -y);
  const [r = 0, g = 0, b = 0] = probe.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

export function cssToken(name: string): string {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
}

const CHECKER_CELL = 12;
let checker: HTMLCanvasElement | null = null;

/** A 2×2-cell tile matching the CSS canvas checkerboard. */
export function checkerTile(): HTMLCanvasElement {
  if (checker) return checker;
  const canvas = document.createElement('canvas');
  canvas.width = CHECKER_CELL * 2;
  canvas.height = CHECKER_CELL * 2;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = cssToken('--canvas-checker-dark');
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = cssToken('--canvas-checker-light');
    context.fillRect(CHECKER_CELL, 0, CHECKER_CELL, CHECKER_CELL);
    context.fillRect(0, CHECKER_CELL, CHECKER_CELL, CHECKER_CELL);
  }
  checker = canvas;
  return canvas;
}
