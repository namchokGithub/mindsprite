/**
 * Straight (non-premultiplied) RGBA pixels, row-major, 4 bytes per pixel.
 * Same layout as ImageData, without depending on DOM types, so kernels run in
 * Node, workers, and tests.
 */
export interface RgbaBuffer {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/**
 * Cooperative cancellation and progress for long kernels. `signal` is
 * structurally compatible with AbortSignal but does not require it.
 */
export interface KernelOptions {
  signal?: { readonly aborted: boolean };
  /** Called with a fraction in [0, 1]; ends with 1 on success. */
  onProgress?(fraction: number): void;
}

/** Thrown when `signal.aborted` is observed mid-kernel. */
export class KernelAbortedError extends Error {
  constructor() {
    super('Kernel aborted');
    this.name = 'KernelAbortedError';
  }
}

export function throwIfAborted(options: KernelOptions | undefined): void {
  if (options?.signal?.aborted) throw new KernelAbortedError();
}

/** Allocates a transparent buffer. Throws RangeError for non-integer or negative sizes. */
export function createRgbaBuffer(width: number, height: number): RgbaBuffer {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 0 ||
    height < 0
  ) {
    throw new RangeError(`Invalid buffer size ${width}x${height}`);
  }
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}
