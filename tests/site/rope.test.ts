// The stringing guide's rope: where its knots sit, which knot a point picks, and its sag.
import { test, expect } from 'bun:test';
import { placeOf, sagAt, stopAt } from '../../site/src/rope';

test('the knots run evenly from end to end', () => {
  expect(placeOf(0, 9)).toBe(0);
  expect(placeOf(8, 9)).toBe(1);
  expect(placeOf(4, 9)).toBe(0.5);
  expect(placeOf(0, 1)).toBe(0);
});

test('a point on the rope picks the nearest knot, and never one past the ends', () => {
  expect(stopAt(0, 9)).toBe(0);
  expect(stopAt(1, 9)).toBe(8);
  expect(stopAt(0.49, 9)).toBe(4);
  expect(stopAt(0.06, 9)).toBe(0);
  expect(stopAt(0.07, 9)).toBe(1);
  expect(stopAt(-1, 9)).toBe(0);
  expect(stopAt(2, 9)).toBe(8);
  for (let i = 0; i < 9; i++) expect(stopAt(placeOf(i, 9), 9)).toBe(i);
});

test('it hangs lowest in the middle, the same at both ends', () => {
  expect(sagAt(0)).toBe(sagAt(1));
  expect(sagAt(0.5)).toBeGreaterThan(sagAt(0.25));
  expect(sagAt(0.25)).toBeGreaterThan(sagAt(0));
});
