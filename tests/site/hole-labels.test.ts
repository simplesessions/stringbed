import { test, expect } from 'bun:test';
import { placeLabels } from '../../site/src/hole-labels';

const bounds = { width: 400, height: 300 };
const fitLabels = (...args: Parameters<typeof placeLabels>) => placeLabels(...args).map(Boolean);

test('the holes in use are always named; the rest only where there is room', () => {
  const spots = [
    { x: 100, y: 100, now: false },
    { x: 105, y: 102, now: true }, // crowds the first, and wins
    { x: 200, y: 100, now: false },
    { x: 210, y: 100, now: false }, // too close to the one before
    { x: 210, y: 140, now: false }, // clear of it, a row down
  ];
  expect(fitLabels(spots, 30, bounds)).toEqual([false, true, true, false, true]);
});

test('nothing off the stage or without a place is named, in use or not', () => {
  const spots = [{ x: -5, y: 10, now: true }, { x: 10, y: 400, now: false }, { x: Number.NaN, y: 10, now: true }, { x: 10, y: 10, now: false }];
  expect(fitLabels(spots, 30, bounds)).toEqual([false, false, false, true]);
});

test('zooming in spreads the names out, so more of them show', () => {
  const row = (step: number) => Array.from({ length: 10 }, (_, i) => ({ x: 20 + i * step, y: 50, now: false }));
  const few = fitLabels(row(12), 30, bounds).filter(Boolean).length;
  const all = fitLabels(row(36), 30, bounds).filter(Boolean).length;
  expect(few).toBeLessThan(all);
  expect(all).toBe(10);
});

test('neighbouring tie-offs keep separate labels inside the canvas', () => {
  const positions = placeLabels([{ x: 384, y: 286, now: true, tie: true }, { x: 366, y: 279, now: true, tie: true }], 36, bounds);
  const [a, b] = positions.map(p => p!);
  expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(a.height);
  for (const p of [a, b]) {
    expect(p.x + p.width / 2).toBeLessThanOrEqual(bounds.width);
    expect(p.y + p.height / 2).toBeLessThanOrEqual(bounds.height);
  }
});

test('labels leave room to see the string enter the working grommet', () => {
  const hole = { x: 150, y: 120, now: true };
  const [active, nearby] = placeLabels([hole, { ...hole, now: false }], 38, bounds);
  expect(Math.abs(active!.y - hole.y)).toBeGreaterThan(active!.height / 2);
  expect(nearby).toBeNull();
});
