import { describe, expect, it } from 'vitest';
import { moveSprite } from './movement';

describe('playground movement', () => {
  it('uses the latest held direction, elapsed time and bounded coordinates', () => {
    const initial = { x: 50, y: 50, direction: 'down' as const };
    const bounds = { width: 100, height: 100 };
    expect(moveSprite(initial, ['w', 'd'], 100, 200, bounds)).toEqual({
      x: 70,
      y: 50,
      direction: 'right',
      moving: true,
    });
    expect(moveSprite(initial, ['w'], 100, 200, bounds).y).toBe(30);
    expect(moveSprite(initial, ['a'], 100, 1000, bounds).x).toBe(0);
    expect(moveSprite(initial, [], 100, 200, bounds)).toEqual({
      ...initial,
      moving: false,
    });
    expect(moveSprite(initial, ['s'], 10000, 200, bounds).y).toBe(70);
  });
});
