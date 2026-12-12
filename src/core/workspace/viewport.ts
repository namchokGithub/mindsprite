export interface Point {
  x: number;
  y: number;
}
export interface Size {
  width: number;
  height: number;
}
export interface Viewport extends Point {
  scale: number;
}
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 16;

export function clampZoom(scale: number): number {
  return Math.max(
    MIN_ZOOM,
    Math.min(MAX_ZOOM, Number.isFinite(scale) ? scale : 1),
  );
}

export function zoomAround(
  viewport: Viewport,
  pointer: Point,
  requestedScale: number,
): Viewport {
  const scale = clampZoom(requestedScale);
  return {
    scale,
    x: pointer.x - ((pointer.x - viewport.x) / viewport.scale) * scale,
    y: pointer.y - ((pointer.y - viewport.y) / viewport.scale) * scale,
  };
}

export function fitViewport(area: Size, image: Size): Viewport {
  const scale = clampZoom(
    Math.min(
      Math.max(1, area.width - 64) / image.width,
      Math.max(1, area.height - 64) / image.height,
    ),
  );
  return {
    scale,
    x: (area.width - image.width * scale) / 2,
    y: (area.height - image.height * scale) / 2,
  };
}
