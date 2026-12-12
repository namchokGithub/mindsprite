import { expect, it } from 'vitest';
import { frameWindow } from './virtual-window';
it('bounds mounted entries by viewport and overscan for arbitrarily long strips', () => {
  expect(frameWindow(10000, 0, 800)).toEqual({ start: 0, end: 14 });
  expect(frameWindow(10000, 400000, 800)).toEqual({ start: 4996, end: 5014 });
  expect(frameWindow(3, 0, 800)).toEqual({ start: 0, end: 3 });
  expect(frameWindow(0, 0, 800)).toEqual({ start: 0, end: 0 });
});
