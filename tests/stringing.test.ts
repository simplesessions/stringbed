import { test, expect } from 'bun:test';
import { bedLines } from '../src/restring';
import { KNOTS, SET_M, SHARED_WAYS, STOCK_SETUP, holeOf, planOf, sharedHoles, beatMs, isHybrid, lengthsOf, mainOrder, phaseStarts, pullsOf, stepMs, stringingSteps, type LineRef, type Setup } from '../src/stringing';
import { catalog, load } from './models';

const patterns = [...new Set(catalog.racquets.map((r) => r.specs.stringPattern.join('x')))].map((p) => p.split('x').map(Number) as [number, number]);
const key = (l: LineRef) => `${l.axis}${l.index}`;
const hybrid: Setup = {
  mains: { name: 'Luxilon ALU Power', about: '1.25 mm, silver', tensionLb: 52 },
  crosses: { name: 'Babolat Touch VS', about: '1.30 mm, natural', tensionLb: 50, natural: true },
};

test.each(patterns)('%i × %i: every string goes in once, mains then crosses', (mains, crosses) => {
  const steps = stringingSteps([mains, crosses]);
  const order = pullsOf(steps).map((p) => p.line);
  expect(order.map(key).sort()).toEqual([
    ...Array.from({ length: mains }, (_, i) => `mains${i}`),
    ...Array.from({ length: crosses }, (_, i) => `crosses${i}`),
  ].sort());
  expect(order.findLastIndex((l) => l.axis === 'mains')).toBeLessThan(order.findIndex((l) => l.axis === 'crosses'));
  // What a step says is already in is exactly what earlier steps pulled.
  let seen: string[] = [];
  for (const s of steps) {
    expect(s.strung.map(key)).toEqual(seen);
    seen = [...seen, ...s.beats.flatMap((b) => b.pulls.map((p) => key(p.line)))];
    expect(s.beats.length).toBeGreaterThan(0);
  }
  expect(Object.values(phaseStarts(steps)).every((i) => i >= 0)).toBe(true);
});

test.each(patterns)('%i × %i: a handful of steps a stringer would name, not one per string', (mains, crosses) => {
  const steps = stringingSteps([mains, crosses]);
  expect(steps.length).toBeLessThanOrEqual(9);
  expect(steps.map((s) => s.title)).toContain('Work the mains outwards');
  // However many beats, a step plays through in well under half a minute.
  for (const s of steps) expect(stepMs(s)).toBeLessThanOrEqual(12_000);
  expect(beatMs(1)).toBeGreaterThan(beatMs(20));
});

test.each(patterns)('%i × %i: starts at the centre mains from the throat, works outwards, crosses from the head down', (mains, crosses) => {
  const steps = stringingSteps([mains, crosses]);
  const pulls = pullsOf(steps);
  const { left, right } = mainOrder(mains);
  expect(pulls.slice(0, 2).map((p) => p.line.index)).toEqual([left[0], right[0]]);
  expect(pulls.slice(0, 2).every((p) => p.start === 'from' && p.after === null)).toBe(true);
  expect(Math.abs(left[0] + right[0] - (mains - 1))).toBeLessThanOrEqual(1);
  // Each string leaves from the end the one before it on that side finished at, a hole further on.
  for (const p of pulls) {
    if (!p.after) continue;
    expect(p.after.axis).toBe(p.line.axis);
    expect(Math.abs(p.after.index - p.line.index)).toBe(1);
    expect(p.after.end).toBe(p.start);
  }
  const crossPulls = pulls.filter((p) => p.line.axis === 'crosses');
  expect(crossPulls.map((p) => p.line.index)).toEqual(Array.from({ length: crosses }, (_, j) => crosses - 1 - j));
  // Every cross weaves the other way from the one above it.
  crossPulls.forEach((p, i) => i && expect(p.over).toBe(!crossPulls[i - 1].over));
});

test('the three most common knots: a double half hitch for the mains, a starting knot and a Parnell for the crosses', () => {
  expect(stringingSteps([16, 19]).map((s) => s.knot).filter(Boolean)).toEqual(['double-half-hitch', 'starting', 'parnell']);
  for (const k of Object.values(KNOTS)) expect(k.steps.length).toBe(4);
});

test('mains finish at the throat with an even count a side, at the head with an odd one', () => {
  const tie = (p: [number, number]) => stringingSteps(p).find((s) => s.knot === 'double-half-hitch')!.beats[0].marks;
  expect(tie([16, 19]).flatMap((m) => m.kind === 'tie' ? [m.at.end] : [])).toEqual(['from', 'from']);
  expect(tie([18, 20]).flatMap((m) => m.kind === 'tie' ? [m.at.end] : [])).toEqual(['to', 'to']);
});

test('the chosen strings and tensions are named where they are used', () => {
  const said = stringingSteps([16, 19], { setup: hybrid }).map((s) => s.says.join(' '));
  expect(said[0]).toContain('Mains: Luxilon ALU Power, 1.25 mm, silver, at 52 lb.');
  expect(said[0]).toContain('Crosses: Babolat Touch VS, 1.30 mm, natural, at 50 lb.');
  expect(said[0]).toContain('hybrid');
  expect(said[0]).toContain('Natural gut');
  expect(said.find((s) => s.includes('Start at the two') || s.includes('centre holes'))).toContain('to 52 lb');
  const crossesStart = stringingSteps([16, 19], { setup: hybrid }).find((s) => s.knot === 'starting')!.says.join(' ');
  expect(crossesStart).toContain('to 50 lb');
  expect(crossesStart).toContain('Babolat Touch VS');
  // About 10% more on the tie-off strings.
  expect(stringingSteps([16, 19], { setup: hybrid }).find((s) => s.knot === 'parnell')!.says.join(' ')).toContain('about 55 lb');
  const stock = stringingSteps([16, 19]).map((s) => s.says.join(' ')).join(' ');
  expect(stock).not.toContain(' lb');
  expect(isHybrid(STOCK_SETUP)).toBe(false);
  expect(isHybrid(hybrid)).toBe(true);
  expect(isHybrid({ mains: hybrid.mains, crosses: { ...hybrid.mains, tensionLb: 50 } })).toBe(false);
});

test('cutting lengths for a real racquet are what stringers cut', async () => {
  const beds = bedLines(await load('realistic/babolat-pure-aero-100.glb'))!;
  const lengths = lengthsOf(beds);
  // Two-piece jobs usually cut about 18-22 ft a piece from a 40 ft set.
  for (const m of [lengths.mainsM, lengths.crossesM]) {
    expect(m).toBeGreaterThan(5);
    expect(m).toBeLessThan(7);
  }
  expect(lengths.mainsM + lengths.crossesM).toBeLessThanOrEqual(SET_M);
  expect(stringingSteps([16, 19], { lengths })[0].says.join(' ')).toContain('One 40 ft set covers both pieces.');
  // A hybrid is two strings, so never one set.
  const h = stringingSteps([16, 19], { lengths, setup: hybrid })[0].says.join(' ');
  expect(h).not.toContain('One 40 ft set');
  expect(h).toContain('half set');
});

test.each(patterns)('%i × %i: the holes that take two strings are known from the start and met in order', (mains, crosses) => {
  const steps = stringingSteps([mains, crosses]);
  const holes = sharedHoles([mains, crosses]);
  const hk = (e: { axis: string; index: number; end: string }) => `${e.axis}${e.index}${e.end}`;
  expect(holes).toHaveLength(3);
  expect(new Set(holes.map((h) => hk(h.at))).size).toBe(3);
  const marked = (s: (typeof steps)[number]) => s.beats.flatMap((b) => b.marks.flatMap((m) => m.kind === 'shared' ? [hk(m.at)] : []));
  // Shown when you get ready, and again when each loop goes in.
  expect(marked(steps[0]).sort()).toEqual(holes.map((h) => hk(h.at)).sort());
  expect(steps[0].shared.join(' ')).toContain('pliers');
  const outward = steps.find((s) => s.title === 'Work the mains outwards')!;
  expect(marked(outward).sort()).toEqual(holes.map((h) => hk(h.at)).sort());
  // Each is marked again on the beat its own main is pulled through.
  for (const b of outward.beats) for (const m of b.marks) if (m.kind === 'shared') expect(b.pulls.some((p) => p.line.index === m.at.index)).toBe(true);
  // Every tie-off goes into a shared hole, through a main already in.
  const ties = steps.flatMap((s) => s.beats.flatMap((b) => b.marks.flatMap((m) => m.kind === 'tie' ? [m] : [])));
  expect(ties.map((t) => hk(t.into)).sort()).toEqual(holes.map((h) => hk(h.at)).sort());
  for (const t of ties) {
    const tieStep = steps.findIndex((s) => s.beats.some((b) => b.marks.includes(t)));
    expect(steps[tieStep].strung.map(key).concat(steps[tieStep].beats.flatMap((b) => b.pulls.map((p) => key(p.line))))).toContain(key(t.into));
    expect(steps[tieStep].shared.length).toBeGreaterThan(0);
  }
  // The mains tie into the main next in, at the end they finish.
  for (const t of ties.filter((t) => t.at.axis === 'mains')) {
    expect(t.into.end).toBe(t.at.end);
    expect(Math.abs(t.into.index - t.at.index)).toBe(1);
  }
});

test('ways through a shared hole start gentle and keep the awl off the grommet', () => {
  expect(SHARED_WAYS[0].title).toContain('point');
  expect(SHARED_WAYS.some((w) => /pull loop/i.test(w.title + w.says))).toBe(false);
  const awl = SHARED_WAYS.find((w) => w.title.includes('awl'))!;
  expect(awl.says).toContain('rounded tip');
  expect(awl.says).toContain('not the grommet wall');
  expect(SHARED_WAYS.findIndex((w) => w === awl)).toBeGreaterThan(2);
});

// Maker data: Wilson's Blade 98 16x19 v10 sheet. Mains from the head, skip 8H and 8T; two-piece: mains tie off
// at 6H, crosses start at 8H and tie off at 5H and 7T.
const blade = { brand: 'Wilson', pattern: { mainsStart: 'head' as const, mainsSkip: ['8H', '8T'], twoPiece: { mainsTieOff: ['6H'], crossesStart: '8H', crossesTieOff: ['5H', '7T'] }, source: { url: 'https://example.com/b.pdf', by: 'maker' as const } } };

test('maker hole labels count from the centre, skipped holes and past the last main are crosses', () => {
  const skips = { from: [8], to: [8] };
  const { left, right } = mainOrder(16);
  // The centre mains' holes, then the outer ones.
  expect(holeOf('1H', 'left', [16, 19], skips)).toEqual({ axis: 'mains', index: left[0], end: 'to' });
  expect(holeOf('1T', 'right', [16, 19], skips)).toEqual({ axis: 'mains', index: right[0], end: 'from' });
  expect(holeOf('7H', 'left', [16, 19], skips)).toEqual({ axis: 'mains', index: left[6], end: 'to' });
  // 8H is skipped: the top cross's hole. 9H is the last main; 10H the cross below the top.
  expect(holeOf('8H', 'left', [16, 19], skips)).toEqual({ axis: 'crosses', index: 18, end: 'from' });
  expect(holeOf('9H', 'left', [16, 19], skips)).toEqual({ axis: 'mains', index: left[7], end: 'to' });
  expect(holeOf('10H', 'right', [16, 19], skips)).toEqual({ axis: 'crosses', index: 17, end: 'to' });
  // At the throat, the bottom cross first.
  expect(holeOf('8T', 'right', [16, 19], skips)).toEqual({ axis: 'crosses', index: 0, end: 'to' });
  expect(holeOf('bad', 'left', [16, 19], skips)).toBeNull();
});

test('a maker’s plan: its tie-offs and crosses start are the shared holes, and the guide says them', () => {
  const plan = planOf([16, 19], blade);
  expect(plan.mainsFrom).toBe('to');
  expect(plan.mainsTies.map((t) => t.name)).toEqual(['6H on the left', '6H on the right']);
  expect(plan.crossesIn.name).toBe('8H on the left');
  expect(plan.crossesIn.at).toEqual({ axis: 'crosses', index: 18, end: 'from' });
  expect(plan.startTie?.name).toBe('5H on the left');
  expect(plan.crossesTie?.name).toBe('7T on the right');
  expect(sharedHoles([16, 19], blade).map((h) => h.what).sort()).toEqual(['crosses tie-off', 'crosses tie-off', 'mains tie-off', 'mains tie-off']);
  const steps = stringingSteps([16, 19], { maker: blade });
  expect(steps[0].source?.url).toBe(blade.pattern.source.url);
  const text = steps.flatMap((s) => s.says).join(' ');
  expect(text).toContain('Wilson');
  expect(text).toContain('8H');
  expect(text).not.toContain('We have not checked');
  // The crosses' tail is tied off in 5H, so no starting knot.
  expect(steps.flatMap((s) => s.knot ? [s.knot] : [])).not.toContain('starting');
  // Without maker data the guide says to check the maker's pattern.
  expect(stringingSteps([16, 19])[0].says.join(' ')).toContain('We have not checked');
});

test.each(catalog.racquets.filter((r) => r.stringing).map((r) => [r.id, r] as const))('%s: the maker’s holes all land on the model', (_, r) => {
  const plan = planOf(r.specs.stringPattern as [number, number], { brand: r.brand, pattern: r.stringing! });
  for (const t of plan.mainsTies) expect(t.into).not.toBeNull();
  if (plan.startTie) expect(plan.startTie.into).not.toBeNull();
  expect(plan.crossesTie?.into).not.toBeNull();
  expect(plan.shared.length).toBeGreaterThanOrEqual(3);
  expect(stringingSteps(r.specs.stringPattern as [number, number], { maker: { brand: r.brand, pattern: r.stringing! } }).length).toBe(9);
});

test('variants do not inherit a base frame’s maker data', () => {
  // The Percept 97H and 97L are on Yonex's sheet; the plain Percept 97 base is not.
  const by = (id: string) => catalog.racquets.find((r) => r.id === id)!;
  expect(by('yonex-percept-97h-2023').stringing).toBeDefined();
  expect(by('yonex-percept-97').stringing).toBeUndefined();
});

test('a pattern chart is named as such, never as the maker’s own instructions', () => {
  const chart = { brand: 'Babolat', pattern: { ...blade.pattern, source: { url: 'https://example.com/chart', by: 'chart' as const, name: 'Klipper USA' } } };
  const steps = stringingSteps([16, 19], { maker: chart });
  expect(steps[0].source?.name).toBe('Klipper USA’s stringing pattern for this frame');
  const text = steps.flatMap((s) => s.says).join(' ');
  expect(text).not.toContain('Babolat’s stringing instructions');
  expect(text).toContain('not Babolat’s own sheet');
  expect(text).toContain('Klipper USA ties the tail off');
  expect(stringingSteps([16, 19], { maker: blade })[0].source?.name).toBe('Wilson’s stringing instructions for this frame');
});
