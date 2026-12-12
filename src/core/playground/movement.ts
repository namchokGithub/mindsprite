export type Direction = 'up' | 'down' | 'left' | 'right';
export interface Movement {
  x: number;
  y: number;
  direction: Direction;
  moving: boolean;
}

/** Four directions only: the most recently pressed held key takes priority. */
export function moveSprite(
  position: Pick<Movement, 'x' | 'y' | 'direction'>,
  keys: readonly string[],
  elapsedMs: number,
  speed: number,
  bounds: { width: number; height: number },
): Movement {
  const key = keys.at(-1);
  const direction =
    key === 'w'
      ? 'up'
      : key === 's'
        ? 'down'
        : key === 'a'
          ? 'left'
          : key === 'd'
            ? 'right'
            : position.direction;
  const distance =
    (Math.max(0, Math.min(100, elapsedMs)) * Math.max(0, speed)) / 1000;
  const moving = key !== undefined;
  return {
    x: Math.max(
      0,
      Math.min(
        bounds.width,
        position.x +
          (moving && direction === 'right'
            ? distance
            : moving && direction === 'left'
              ? -distance
              : 0),
      ),
    ),
    y: Math.max(
      0,
      Math.min(
        bounds.height,
        position.y +
          (moving && direction === 'down'
            ? distance
            : moving && direction === 'up'
              ? -distance
              : 0),
      ),
    ),
    direction,
    moving,
  };
}
