/** Fixed-width horizontal window. Keep a small overscan for keyboard dragging. */
export function frameWindow(
  count: number,
  scrollLeft: number,
  width: number,
  stride = 80,
  overscan = 4,
) {
  const visible = Math.max(1, Math.ceil(Math.max(0, width) / stride));
  const first = Math.max(0, Math.floor(Math.max(0, scrollLeft) / stride));
  return {
    start: Math.max(0, Math.min(count, first - overscan)),
    end: Math.min(count, first + visible + overscan),
  };
}
