// The stringing guide beyond two pieces played as a film: one string per move, hole names, the
// weave, the machine's wording, the bench, and one-piece and around-the-world.
import { test, expect } from 'bun:test';
import {
  CLAMP_HOW, EMPTY_BENCH, METHOD_LABEL, PULL_HOW, STOCK_MACHINE, TENSIONERS, benchAfter, benchBefore, holeNamer, holeOf, holesOf, isOver, methodsOf, moveBy, moveOf,
  planOf, pullsOf, stringingSteps, tensionEnd, type EndRef, type LineRef, type Method, type Setup,
} from '../src/stringing';
import { catalog } from './models';

const patterns = [...new Set(catalog.racquets.map((r) => r.specs.stringPattern.join('x')))].map((p) => p.split('x').map(Number) as [number, number]);
const key = (l: LineRef) => `${l.axis}${l.index}`;
const endKey = (e: EndRef) => `${key(e)}${e.end}`;
const every = patterns.flatMap((p) => methodsOf(p).map((m) => [p[0], p[1], m] as [number, number, Method]));

test('every pattern can be strung in two pieces; one piece only where the mains are even', () => {
  for (const p of patterns) {
    const ms = methodsOf(p);
    expect(ms[0]).toBe('two-piece');
    expect(ms.length).toBeLessThanOrEqual(2);
    if (p[0] % 2 === 1) expect(ms).toEqual(['two-piece']);
    // Mains that end at the head go straight into the top cross; at the throat, round the world.
    if (ms[1]) expect(ms[1]).toBe(planOf(p).mainsTies[0].at.end === 'to' ? 'one-piece' : 'atw');
  }
  expect(methodsOf([16, 19])).toEqual(['two-piece', 'atw']);
  expect(methodsOf([18, 20])).toEqual(['two-piece', 'one-piece']);
  expect(Object.keys(METHOD_LABEL).sort()).toEqual(['atw', 'one-piece', 'two-piece']);
});

test('a method a frame cannot take falls back to two pieces', () => {
  const asked = stringingSteps([16, 19], { method: 'one-piece' });
  expect(asked.map((s) => s.title)).toEqual(stringingSteps([16, 19]).map((s) => s.title));
});

test.each(every)('%i × %i %s: every string once, each coming round from the far end of one already in', (mains, crosses, method) => {
  for (const single of [false, true]) {
    const steps = stringingSteps([mains, crosses], { method, single });
    const pulls = pullsOf(steps);
    expect(pulls.map((p) => key(p.line)).sort()).toEqual([
      ...Array.from({ length: mains }, (_, i) => `mains${i}`), ...Array.from({ length: crosses }, (_, i) => `crosses${i}`)].sort());
    const out = new Map<string, string>();
    for (const p of pulls) {
      if (p.after) expect({ line: key(p.line), after: endKey(p.after), ok: out.get(key(p.after)) === p.after.end }).toMatchObject({ ok: true });
      out.set(key(p.line), p.start === 'from' ? 'to' : 'from');
    }
    // What a step says is already in is what earlier steps pulled.
    let seen: string[] = [];
    for (const s of steps) {
      expect(s.strung.map(key)).toEqual(seen);
      seen = [...seen, ...s.beats.flatMap((b) => b.pulls.map((p) => key(p.line)))];
      expect(s.beats.length).toBeGreaterThan(0);
    }
    if (single) for (const s of steps) for (const b of s.beats) {
      // One string a move, but for the loop that goes in as the two centre mains.
      expect(b.pulls.length).toBeLessThanOrEqual(s.title.startsWith('Start at') ? 2 : 1);
      expect((b.does ?? []).length).toBeGreaterThan(0);
    }
  }
});

test.each(every.filter(([, , m]) => m !== 'two-piece'))('%i × %i %s: one string, so one free start and two knots', (mains, crosses, method) => {
  const steps = stringingSteps([mains, crosses], { method });
  const pulls = pullsOf(steps);
  // Only the two centre mains start free: every other string follows on from one before it.
  expect(pulls.filter((p) => !p.after).length).toBe(2);
  expect(steps.flatMap((s) => (s.knot ? [s.knot] : []))).toEqual(['double-half-hitch', 'parnell']);
  // The crosses still run from the head to the throat.
  const order = pulls.filter((p) => p.line.axis === 'crosses').map((p) => p.line.index);
  if (method === 'one-piece') expect(order).toEqual(Array.from({ length: crosses }, (_, i) => crosses - 1 - i));
  else {
    expect(order[0]).toBe(crosses - 1); // the top cross, by the short side
    expect(order[1]).toBe(0); // then the bottom one, on the way round
    expect(order.slice(2)).toEqual(Array.from({ length: crosses - 2 }, (_, i) => crosses - 2 - i));
    // The outermost mains go in after the top cross.
    const at = (l: string) => pulls.findIndex((p) => key(p.line) === l);
    expect(at('mains0')).toBeGreaterThan(at(`crosses${crosses - 1}`));
    expect(at(`mains${mains - 1}`)).toBeGreaterThan(at('crosses0'));
    expect(steps[0].says.join(' ')).toContain('not checked it against a published');
  }
  const plan = planOf([mains, crosses], null, method);
  expect(plan.shared.length).toBe(2);
});

test('one piece is one string: a hybrid is told so and shown the mains’ string', () => {
  const hybrid: Setup = { mains: { name: 'A', about: '1.25 mm', tensionLb: 52 }, crosses: { name: 'B', about: '1.30 mm', tensionLb: 50 } };
  const said = stringingSteps([18, 20], { method: 'one-piece', setup: hybrid }).flatMap((s) => [...s.says, ...s.beats.flatMap((b) => b.does ?? [])]).join(' ');
  expect(said).toContain('hybrid cannot be strung in one piece');
  expect(said).not.toContain('50 lb');
});

test.each(patterns)('%i × %i: every hole has one name, the same hole from either side of a label', (mains, crosses) => {
  const holes = holesOf([mains, crosses]);
  expect(new Set(holes.map((h) => endKey(h.at))).size).toBe(holes.length);
  expect(new Set(holes.map((h) => `${h.label}${h.side}`)).size).toBe(holes.length);
  // Every string end is a hole, but for a centre main's (an odd pattern's middle string has one name a side).
  expect(holes.length).toBeGreaterThanOrEqual(2 * (mains + crosses) - 2);
  const name = holeNamer([mains, crosses]);
  for (const h of holes) {
    expect(holeOf(h.label, h.side, [mains, crosses], { from: [], to: [] })).toEqual(h.at);
    expect(name(h.at)?.label).toBe(h.label);
    expect(h.label).toMatch(/^\d+[HT]$/);
  }
});

test('the weave: the top cross goes over the leftmost main and it alternates along every string', () => {
  const p = [16, 19] as const;
  expect(isOver(p, 0, 18)).toBe(true);
  for (let m = 0; m < 16; m++) for (let c = 0; c < 19; c++) {
    if (m) expect(isOver(p, m, c)).toBe(!isOver(p, m - 1, c));
    if (c) expect(isOver(p, m, c)).toBe(!isOver(p, m, c - 1));
  }
});

test('following along is worded for the machine: each tension head and each kind of clamp', () => {
  const said = (machine: typeof STOCK_MACHINE) => stringingSteps([16, 19], { single: true, machine }).flatMap((s) => s.beats.flatMap((b) => b.does ?? [])).join(' ');
  const texts = TENSIONERS.flatMap((tensioner) => (['fixed', 'flying'] as const).map((clamps) => said({ tensioner, clamps })));
  expect(new Set(texts).size).toBe(6);
  expect(said({ tensioner: 'drop-weight', clamps: 'fixed' })).toContain('level');
  expect(said({ tensioner: 'crank', clamps: 'fixed' })).toContain('locks');
  expect(said({ tensioner: 'crank', clamps: 'flying' })).toMatch(/flying clamp/i);
  for (const t of TENSIONERS) expect(PULL_HOW[t].says.length).toBeGreaterThan(20);
  expect(CLAMP_HOW.fixed).not.toBe(CLAMP_HOW.flying);
});

test('each cross says which way it starts, and it is the opposite of the one above', () => {
  const steps = stringingSteps([16, 19], { single: true });
  const starts = steps.flatMap((s) => s.beats).filter((b) => b.pulls[0]?.line.axis === 'crosses').map((b) => /: (over|under) the first main/.exec((b.does ?? []).join(' '))?.[1]);
  expect(starts.length).toBe(19);
  expect(starts.every(Boolean)).toBe(true);
  // 16 mains: a cross ends the opposite way to how it began, and the next comes back from that side.
  for (let i = 1; i < starts.length; i++) expect(starts[i]).toBe(starts[i - 1]);
  expect(steps.some((s) => s.beats.some((b) => b.marks.some((m) => m.kind === 'weave')))).toBe(true);
  expect(steps.some((s) => s.checks.length > 0)).toBe(true);
});

test('the bench: two clamps on the mains, the knots take them off, and the crosses have their own', () => {
  const steps = stringingSteps([16, 19], { single: true });
  let bench = EMPTY_BENCH;
  for (const s of steps) for (const b of s.beats) {
    bench = benchAfter(bench, b, 16);
    expect(bench.clamps.length).toBeLessThanOrEqual(2);
    const ended = tensionEnd(b);
    if (b.tensioned.length) expect(ended && key(ended)).toBe(key(b.tensioned[0]));
    else expect(ended).toBeNull();
  }
  expect(bench.clamps.length).toBeLessThanOrEqual(1); // the last knot holds the last cross
  expect(benchBefore(steps, 0, 0, 16)).toEqual(EMPTY_BENCH);
  const crossesFrom = steps.findIndex((s) => s.phase === 'crosses');
  expect(benchBefore(steps, crossesFrom, 0, 16).clamps).toEqual([]); // both mains knots are tied
  expect(benchBefore(steps, crossesFrom + 1, 1, 16).clamps.every((c) => c.axis === 'crosses')).toBe(true);
});

test('moves count every beat, and step from one to the next across steps', () => {
  const steps = stringingSteps([16, 19], { single: true });
  const total = steps.reduce((n, s) => n + s.beats.length, 0);
  expect(moveOf(steps, 0, 0)).toEqual({ move: 1, of: total });
  expect(moveBy(steps, 0, 0, -1)).toBeNull();
  let at: { step: number; beat: number } | null = { step: 0, beat: 0 };
  let n = 0;
  for (; at; n++) {
    expect(moveOf(steps, at.step, at.beat).move).toBe(n + 1);
    const next = moveBy(steps, at.step, at.beat, 1);
    if (next) expect(moveBy(steps, next.step, next.beat, -1)).toEqual(at);
    at = next;
  }
  expect(n).toBe(total);
});
