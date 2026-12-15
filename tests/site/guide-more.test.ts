// The stringing guide's scene beyond the wall film: the other methods, the racquet on a machine,
// one move held, the scrubber, the knots tied in 3D, the hole names; and the printed card's facts.
import { test, expect, spyOn } from 'bun:test';
import { Box3, Raycaster, Vector3, type Mesh, type Object3D } from 'three';
import { bedLines } from '../../src/restring';
import { KNOTS, TENSIONERS, benchBefore, holesOf, lengthsOf, methodsOf, planOf, stringingSteps, STOCK_SETUP, type KnotId, type Setup } from '../../src/stringing';
import { GuideScene } from '../../site/src/guide-scene';
import { cardRows } from '../../site/src/guide-card';
import { anchorLine, knotStages, stageStops } from '../../site/src/knot-3d';
import { catalog, load } from '../models';

const byPattern = [...new Map(catalog.racquets.map((r) => [r.specs.stringPattern.join('x'), r.id])).values()];
const files = byPattern.map((id) => catalog.files.find((f) => f.id === id)!.path);
/** One instant for every tick: the film is moved by seeking, not by the clock. */
const T = 1000;
const shown = (o: Object3D) => {
  for (let a: Object3D | null = o; a; a = a.parent) if (!a.visible) return false;
  return true;
};
/** Every mesh on show has a place: nothing at NaN or flung out of the room. */
function sane(scene: GuideScene, reach: number) {
  scene.root.updateMatrixWorld(true);
  let n = 0;
  scene.node.traverse((o) => {
    if (!(o as Mesh).isMesh || !shown(o)) return;
    const box = new Box3().setFromObject(o);
    if (box.isEmpty()) return;
    n++;
    for (const p of [box.min, box.max]) expect({ name: o.name, ok: Number.isFinite(p.x + p.y + p.z) && p.length() < reach }).toMatchObject({ ok: true });
  });
  return n;
}

test.each(files)('%s: one piece or round the world, one move at a time, on the wall and on a machine', async (path) => {
  const root = await load(path);
  const beds = bedLines(root)!;
  const pattern = [beds.mains.lines.length, beds.crosses.lines.length] as const;
  const scene = new GuideScene(root, beds);
  const places = scene.place(holesOf(pattern));
  expect(places.length).toBe(holesOf(pattern).length);
  for (const p of places) expect(Number.isFinite(p.at.x + p.at.y + p.at.z)).toBe(true);
  for (const method of methodsOf(pattern)) {
    for (const machine of [null, { tensioner: TENSIONERS[method === 'atw' ? 0 : 2], clamps: method === 'atw' ? 'flying' : 'fixed' } as const]) {
      scene.stand(machine);
      expect(!!scene.rig).toBe(!!machine);
      const steps = stringingSteps(pattern, { method, single: true, machine });
      steps.forEach((step, at) => step.beats.forEach((b, i) => {
        scene.show(step, { reduced: false, only: i, bench: benchBefore(steps, at, 0, pattern[0]) });
        // Early in the move on the wall, late in it on the machine (the pull and the clamp).
        for (const u of [machine ? 0.9 : 0.3]) {
          scene.seek(u);
          scene.tick(T, null);
          expect(sane(scene, 2)).toBeGreaterThan(0);
        }
        const shot = scene.shot(b.view ?? step.view, i);
        if (shot.kind === 'box') {
          expect(shot.box.isEmpty()).toBe(false);
          expect(shot.space).toBe(machine ? 'room' : 'racquet');
          expect(Number.isFinite(shot.from.length())).toBe(true);
        }
      }));
    }
  }
  scene.stand(null);
  expect(root.position.length()).toBe(0);
  expect(root.quaternion.angleTo(root.quaternion.clone().identity())).toBe(0);
  scene.dispose();
}, 40_000);

test('the scrubber: a pass has a mark for each beat, and seeking goes there', async () => {
  const root = await load(files[0]);
  const beds = bedLines(root)!;
  const scene = new GuideScene(root, beds);
  const steps = stringingSteps([beds.mains.lines.length, beds.crosses.lines.length]);
  const step = steps.find((s) => s.beats.length > 3)!;
  let heard = -1;
  scene.onBeat = (i) => (heard = i);
  scene.show(step, { reduced: false });
  expect(scene.marks.length).toBe(step.beats.length);
  expect(scene.marks[0]).toBe(0);
  for (let i = 1; i < scene.marks.length; i++) expect(scene.marks[i]).toBeGreaterThan(scene.marks[i - 1]);
  scene.marks.forEach((m, i) => {
    scene.seek(m + 0.001);
    scene.tick(T, null);
    expect(heard).toBe(i);
    expect(scene.progress).toBeCloseTo(m + 0.001, 3);
  });
  // Stopped, the film stays where it is; at half speed it runs half as far.
  scene.seek(0.2);
  scene.paused = true;
  const t = T;
  scene.tick(t, null);
  scene.tick(t + 500, null);
  expect(scene.progress).toBeCloseTo(0.2, 3);
  scene.paused = false;
  scene.speed = 1;
  scene.tick(t + 500, null);
  scene.tick(t + 700, null);
  const full = scene.progress - 0.2;
  scene.seek(0.2);
  scene.speed = 0.5;
  scene.tick(t + 700, null);
  scene.tick(t + 900, null);
  expect(scene.progress - 0.2).toBeCloseTo(full / 2, 3);
  // Held on one move, the pass is that move alone.
  scene.show(step, { reduced: false, only: 2 });
  expect(scene.marks).toEqual([0]);
  scene.dispose();
});

test('a knot is tied at its hole in four stages, in step with the words', async () => {
  const root = await load(files[0]);
  const beds = bedLines(root)!;
  const pattern = [beds.mains.lines.length, beds.crosses.lines.length] as const;
  const scene = new GuideScene(root, beds);
  const steps = stringingSteps(pattern, { single: true });
  const tied: KnotId[] = [];
  for (const step of steps) step.beats.forEach((b, i) => {
    if (!b.knot) return;
    scene.show(step, { reduced: false, only: i });
    scene.tick(T, null);
    expect(scene.knotStage).toBeGreaterThanOrEqual(0);
    for (let stage = 0; stage < KNOTS[b.knot].steps.length; stage++) {
      scene.seekKnot(stage);
      expect(scene.paused).toBe(true);
      scene.tick(T, null);
      expect(scene.knotStage).toBe(stage);
      sane(scene, 2);
    }
    scene.paused = false;
    tied.push(b.knot);
  });
  expect(tied).toEqual(['double-half-hitch', 'double-half-hitch', 'starting', 'parnell']);
  // A move with no knot has no stage.
  scene.show(steps[2], { reduced: false, only: 0 });
  expect(scene.knotStage).toBe(-1);
  scene.dispose();
});

test.each(['starting', 'double-half-hitch', 'parnell'] as const)('the %s knot: a stage for each sentence, each piece joined to the last, close to its anchor', (id) => {
  const f = { at: new Vector3(0.1, 0.5, 0), along: new Vector3(0, 1, 0), out: new Vector3(1, 0, 0) };
  const stages = knotStages(id, f);
  expect(stages.length).toBe(KNOTS[id].steps.length);
  const [a, b] = anchorLine(f);
  expect(b.clone().sub(a).normalize().dot(f.along)).toBeCloseTo(1, 5);
  stages.forEach((points, i) => {
    expect(points.length).toBeGreaterThan(1);
    for (const p of points) expect(p.distanceTo(f.at)).toBeLessThan(0.08);
    // The next piece picks up near where the last left off: the curve joins them.
    if (i) expect(points[0].distanceTo(stages[i - 1][stages[i - 1].length - 1])).toBeLessThan(0.02);
  });
  const stops = stageStops(stages);
  expect(stops.length).toBe(stages.length);
  expect(stops[stops.length - 1]).toBeCloseTo(1, 5);
  for (let i = 1; i < stops.length; i++) expect(stops[i]).toBeGreaterThan(stops[i - 1]);
});

test('the card: the facts of a job, by method', async () => {
  const beds = bedLines(await load(files[0]))!;
  const pattern = [16, 19] as const;
  const of = (method: 'two-piece' | 'atw', setup: Setup = STOCK_SETUP) => Object.fromEntries(cardRows({ name: 'A', pattern, method, plan: planOf(pattern, null, method), holes: holesOf(pattern), lengths: lengthsOf(beds), setup, beds }));
  const two = of('two-piece');
  expect(two.Pattern).toBe('16 × 19, two-piece');
  expect(two.Cut).toMatch(/^mains .* ft \(.* m\), crosses .* ft/);
  expect(two['Mains skip']).toBe('no holes');
  expect(two['Mains tie off']).toContain('double half hitch');
  expect(two['Crosses start']).toBe('starting knot');
  expect(two['Crosses tie off']).toContain('parnell');
  expect(two.Tension).toBeUndefined();
  const round = of('atw', { mains: { name: 'X', about: '1.25 mm', tensionLb: 52 }, crosses: { name: 'Y', about: '1.30 mm', tensionLb: 50 } });
  expect(round.Pattern).toBe('16 × 19, around the world');
  expect(round.String).toBe('X, 1.25 mm'); // one string: the mains'
  expect(round.Tension).toBe('52 lb');
  expect(round.Cut).toContain('short side');
  expect(round['Short side ties off']).toContain('double half hitch');
  expect(round['Long side ties off']).toContain('parnell');
  expect(round.From).toContain('not checked against a published source');
  const hybrid = of('two-piece', { mains: { name: 'X', about: '1.25 mm', tensionLb: 52 }, crosses: { name: 'Y', about: '1.30 mm', tensionLb: 50 } });
  expect(hybrid.Mains).toBe('X, 1.25 mm');
  expect(hybrid.Crosses).toBe('Y, 1.30 mm');
  expect(hybrid.Tension).toBe('mains 52 lb, crosses 50 lb');
  // A maker's skips are named as their sheet names them.
  const made = catalog.racquets.find((r) => r.stringing?.mainsSkip.length);
  if (made) {
    const maker = { brand: made.brand, pattern: made.stringing! };
    const p = made.specs.stringPattern;
    const rows = Object.fromEntries(cardRows({ name: 'B', pattern: p, method: 'two-piece', plan: planOf(p, maker), holes: holesOf(p, planOf(p, maker).skips), lengths: null, setup: STOCK_SETUP, beds: null }));
    for (const hole of made.stringing!.mainsSkip) expect(rows['Mains skip']).toContain(hole);
    expect(rows.Cut).toBeUndefined();
  }
});

test('remounting the same frame reuses hole intersections without moving the labels', async () => {
  const root = await load('realistic/yonex-ezone-100-2022.glb');
  const scene = new GuideScene(root, bedLines(root)!);
  const rays = spyOn(Raycaster.prototype, 'intersectObjects');
  try {
    const holes = holesOf([16, 19]);
    const wall = scene.place(holes);
    expect(rays.mock.calls.length).toBeGreaterThan(0);
    scene.stand({ tensioner: 'crank', clamps: 'fixed' });
    const mounted = rays.mock.calls.length;
    expect(scene.place(holes)).toEqual(wall);
    expect(rays.mock.calls.length).toBe(mounted);
  } finally {
    rays.mockRestore();
    scene.dispose();
  }
});
