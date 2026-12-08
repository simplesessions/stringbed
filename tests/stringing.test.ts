import { test, expect } from 'bun:test';
import { bedLines } from '../src/restring';
import { KNOTS, SET_M, lengthsOf, mainOrder, phaseStarts, stringingSteps, type LineRef, type Step } from '../src/stringing';
import { catalog, load } from './models';

const patterns = [...new Set(catalog.racquets.map((r) => r.specs.stringPattern.join('x')))].map((p) => p.split('x').map(Number) as [number, number]);
const key = (l: LineRef) => `${l.axis}${l.index}`;
const pulled = (steps: Step[]) => steps.flatMap((s) => s.pulls.map((p) => p.line));

test.each(patterns)('%i × %i: every string goes in once, mains then crosses', (mains, crosses) => {
  const steps = stringingSteps([mains, crosses]);
  const order = pulled(steps);
  expect(order.map(key).sort()).toEqual([
    ...Array.from({ length: mains }, (_, i) => `mains${i}`),
    ...Array.from({ length: crosses }, (_, i) => `crosses${i}`),
  ].sort());
  const lastMain = order.findLastIndex((l) => l.axis === 'mains');
  const firstCross = order.findIndex((l) => l.axis === 'crosses');
  expect(lastMain).toBeLessThan(firstCross);
  // What a step says is already in is exactly what earlier steps pulled.
  let seen: string[] = [];
  for (const s of steps) {
    expect(s.strung.map(key)).toEqual(seen);
    seen = [...seen, ...s.pulls.map((p) => key(p.line))];
  }
  expect(Object.values(phaseStarts(steps)).every((i) => i >= 0)).toBe(true);
});

test.each(patterns)('%i × %i: starts at the centre mains from the throat, works outwards, crosses from the head down', (mains, crosses) => {
  const steps = stringingSteps([mains, crosses]);
  const first = steps.find((s) => s.pulls.length)!;
  const { left, right } = mainOrder(mains);
  expect(first.pulls.map((p) => p.line.index)).toEqual([left[0], right[0]]);
  expect(first.pulls.every((p) => p.start === 'from' && p.after === null)).toBe(true);
  expect(Math.abs(left[0] + right[0] - (mains - 1))).toBeLessThanOrEqual(1);
  // Each main on a side leaves from the end the one before it finished at, a hole further out.
  for (const s of steps) for (const p of s.pulls) {
    if (!p.after) continue;
    expect(p.after.axis).toBe(p.line.axis);
    expect(Math.abs(p.after.index - p.line.index)).toBe(1);
    expect(p.after.end).toBe(p.start);
  }
  const crossOrder = pulled(steps).filter((l) => l.axis === 'crosses').map((l) => l.index);
  expect(crossOrder).toEqual(Array.from({ length: crosses }, (_, j) => crosses - 1 - j));
  // Every cross weaves the other way from the one above it.
  const weaves = steps.flatMap((s) => s.pulls.filter((p) => p.line.axis === 'crosses').map((p) => p.over));
  weaves.forEach((w, i) => i && expect(w).toBe(!weaves[i - 1]));
});

test('the three most common knots: a starting knot for the crosses, a double half hitch and a Parnell to tie off', () => {
  const steps = stringingSteps([16, 19]);
  expect(steps.map((s) => s.knot).filter(Boolean)).toEqual(['double-half-hitch', 'starting', 'parnell']);
  for (const k of Object.values(KNOTS)) expect(k.steps.length).toBe(4);
});

test('mains finish at the throat with an even count a side, at the head with an odd one', () => {
  const tie = (p: [number, number]) => stringingSteps(p).find((s) => s.knot === 'double-half-hitch')!.marks;
  expect(tie([16, 19]).map((m) => m.kind === 'tie' && m.at.end)).toEqual(['from', 'from']);
  expect(tie([18, 20]).map((m) => m.kind === 'tie' && m.at.end)).toEqual(['to', 'to']);
});

test('cutting lengths for a real racquet are what stringers cut', async () => {
  const beds = bedLines(await load('realistic/babolat-pure-aero-100.glb'))!;
  const { mainsM, crossesM } = lengthsOf(beds);
  // Two-piece jobs usually cut about 18-22 ft a piece from a 40 ft set.
  for (const m of [mainsM, crossesM]) {
    expect(m).toBeGreaterThan(5);
    expect(m).toBeLessThan(7);
  }
  expect(mainsM + crossesM).toBeLessThanOrEqual(SET_M);
  expect(stringingSteps([16, 19], { mainsM, crossesM })[0].says.join(' ')).toContain('One 40 ft set covers both pieces.');
});
