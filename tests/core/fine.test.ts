import { expect, test } from 'bun:test';
import * as THREE from 'three';
import { buildRacquet, triangleCount } from '../../src/core/build';
import { FINE_BUMPER_OUT, trimAllowance } from '../../src/core/detail';
import { computeLayout } from '../../src/core/layout';
import { HOOP_RADIAL } from '../../src/core/section';
import { loadAllSpecs, parseSpec, type RacquetSpec } from '../../src/core/spec';
import { CROSSES_Z, MAINS_Z, stringLines } from '../../src/core/strings';
import { bedLines } from '../../src/restring';
import { FINE_MAX_TRIANGLES } from '../../scripts/generate';

const specs = loadAllSpecs();
const fine = specs.filter((s) => s.geometry.detail === 'fine');
const base = fine.find((s) => s.id === 'babolat-pure-aero-100')!;
const standardOf = (s: RacquetSpec): RacquetSpec => ({ ...s, geometry: { ...s.geometry, detail: undefined } });
const layoutOf = (s: RacquetSpec) => computeLayout(s, HOOP_RADIAL[s.geometry.beam.profile]);
const part = (s: RacquetSpec, name: string) => buildRacquet(s).parts.find((p) => p.name === name)!;

/** Every triangle of a geometry: its corners, unit normal and centre. Zero-area ones are counted, not returned. */
function triangles(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position');
  const out: { n: THREE.Vector3; c: THREE.Vector3 }[] = [];
  let degenerate = 0;
  for (let t = 0; t < g.index!.count; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, g.index!.getX(t + k)));
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    if (n.length() < 1e-13) degenerate++;
    else out.push({ n: n.normalize(), c: a.add(b).add(c).divideScalar(3) });
  }
  return { tris: out, degenerate };
}

test('each 2025 and 2026 frame from the four brands and both EZONE generations has fine detail', () => {
  const counts = Object.groupBy(fine, (s) => s.variantOf ?? s.id);
  expect(counts['babolat-pure-aero-100']).toHaveLength(15);
  expect(counts['babolat-pure-drive-100']).toHaveLength(14);
  expect(counts['yonex-ezone-100']).toHaveLength(14);
  expect(counts['yonex-ezone-100-2022']).toHaveLength(15);
  for (const s of specs) {
    if (['Babolat', 'Head', 'Wilson', 'Yonex'].includes(s.brand) && [2025, 2026].includes(s.year)) expect(s.geometry.detail, s.id).toBe('fine');
  }
});

test('a fine model has the same named parts as a standard one', () => {
  const names = (s: RacquetSpec) => buildRacquet(s).parts.map((p) => p.name);
  expect(names(base)).toEqual(names(standardOf(base)));
});

test('every fine model is exactly its published length, measured over the bumper', () => {
  for (const s of fine) {
    const l = layoutOf(s);
    expect(trimAllowance(s)).toBe(FINE_BUMPER_OUT);
    expect(l.tipY).toBeCloseTo(l.totalLength - FINE_BUMPER_OUT, 9);
    const box = new THREE.Box3();
    const model = buildRacquet(s);
    for (const p of model.parts) {
      p.geometry.computeBoundingBox();
      box.union(p.geometry.boundingBox!);
    }
    expect(Math.abs(box.max.y - l.totalLength)).toBeLessThan(2e-5);
    expect(box.min.y).toBeCloseTo(0, 6);
    const bumper = model.parts.find(p => p.name === 'bumper')!.geometry;
    bumper.computeBoundingBox();
    expect(Math.abs(bumper.boundingBox!.max.y - l.totalLength)).toBeLessThan(2e-5);
  }
}, 30_000);

test('a standard model is untouched: the frame carries the whole length', () => {
  const s = standardOf(base);
  expect(trimAllowance(s)).toBe(0);
  expect(layoutOf(s).tipY).toBe(layoutOf(s).totalLength);
  expect(triangleCount(buildRacquet(s))).toBeLessThanOrEqual(15000);
});

test('fine models fit their own triangle budget and build the same twice', () => {
  for (const s of fine) {
    const n = triangleCount(buildRacquet(s));
    expect(n).toBeGreaterThan(15000);
    expect(n).toBeLessThanOrEqual(FINE_MAX_TRIANGLES);
  }
  const a = buildRacquet(base), b = buildRacquet(base);
  a.parts.forEach((p, i) => expect(Array.from(p.geometry.getAttribute('position').array)).toEqual(Array.from(b.parts[i].geometry.getAttribute('position').array)));
}, 30_000);

test('there is a grommet barrel at each end of every string, inside the hoop', () => {
  for (const s of [base, fine.find((f) => f.id === 'babolat-carlitos-junior-19')!, fine.find((f) => f.id === 'babolat-pure-aero-98-2026')!]) {
    const pos = part(s, 'grommets').geometry.getAttribute('position');
    const pts = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i));
    // A barrel's wall is 1.3 mm from the string's axis and starts within a few mm of the string's end.
    const near = (x: number, y: number, z: number) => pts.some((p) => Math.abs(p.z - z) < 0.0014 && Math.min(Math.abs(p.x - x), Math.abs(p.y - y)) < 0.0014 && Math.hypot(p.x - x, p.y - y) < 0.0065);
    const { mains, crosses } = stringLines(s, layoutOf(s));
    expect(mains.length).toBe(s.specs.stringPattern[0]);
    for (const l of mains) {
      expect(near(l.at, l.to, MAINS_Z)).toBe(true);
      expect(near(l.at, l.from, MAINS_Z)).toBe(true);
    }
    // A cross that stops at the bridge has no hole in the hoop, so only most of them are required.
    const ends = crosses.flatMap((l) => [near(l.from, l.at, CROSSES_Z), near(l.to, l.at, CROSSES_Z)]);
    expect(ends.filter(Boolean).length).toBeGreaterThanOrEqual(ends.length - 4);
  }
});

test('the grommets carry their own colours, with dark holes in the collars', () => {
  // One plain colour, so the only darker vertices are the holes.
  const plain: RacquetSpec = { ...base, parts: { ...base.parts, grommets: { color: '#808080', channel: 0.45 } } };
  const g = part(plain, 'grommets');
  expect(g.surface.vertexColors).toBe(true);
  const col = g.geometry.getAttribute('color');
  const brightness = Array.from({ length: col.count }, (_, i) => col.getX(i) + col.getY(i) + col.getZ(i));
  const full = Math.max(...brightness);
  // One hole per string end that comes out through the hoop: at least the tops of the mains and both ends of most crosses.
  expect(brightness.filter((b) => b < full * 0.2).length).toBeGreaterThan((16 + 2 * 15) * 10);
});

test('the Pure Aero’s grommets are yellow over the top and in the middle of the bridge, black elsewhere', () => {
  const g = part(base, 'grommets').geometry;
  const pos = g.getAttribute('position'), col = g.getAttribute('color');
  // Yellow is strong in green and weak in blue; the black pieces are grey.
  const yellowNear = (x: number, y: number, z: number) => {
    let seen = 0, yellow = 0;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getZ(i) - z) > 0.0014 || Math.hypot(pos.getX(i) - x, pos.getY(i) - y) > 0.0065 || Math.min(Math.abs(pos.getX(i) - x), Math.abs(pos.getY(i) - y)) > 0.0014) continue;
      seen++;
      if (col.getY(i) > 0.5 && col.getZ(i) < 0.2) yellow++;
    }
    return seen > 0 && yellow === seen;
  };
  const { mains, crosses } = stringLines(base, layoutOf(base));
  // Every main's top is in the bumper's piece; the six centre mains' bottoms are in the throat piece.
  expect(mains.every((l) => yellowNear(l.at, l.to, MAINS_Z))).toBe(true);
  expect(mains.map((l) => yellowNear(l.at, l.from, MAINS_Z))).toEqual(mains.map((_, i) => i >= 5 && i <= 10));
  // The crosses' holes down the sides are black; the top few are in the bumper's piece.
  const sides = crosses.map((l) => yellowNear(l.to, l.at, CROSSES_Z));
  // (The lowest crosses stop at the bridge, beside the throat piece's barrels: not theirs.)
  expect(sides.slice(3, 13).every((y) => !y)).toBe(true);
  expect(sides[sides.length - 1]).toBe(true);
  // A standard model takes no notice of the zones.
  expect(part(standardOf(base), 'grommets').geometry.getAttribute('color')).toBeUndefined();
});

test('trim and handle face outward, with no zero-area triangles in the handle', () => {
  const l = layoutOf(base);
  for (const name of ['grip', 'collar', 'butt_cap']) {
    const { tris, degenerate } = triangles(part(base, name).geometry);
    expect(degenerate).toBe(0);
    const sides = tris.filter((t) => Math.abs(t.n.y) < 0.9);
    const inward = sides.filter((t) => t.n.x * t.c.x + t.n.z * t.c.z < -1e-7);
    // Only the wall of the butt cap's trap door faces the axis.
    expect(inward.length).toBe(name === 'butt_cap' ? 48 : 0);
  }
  const bottom = triangles(part(base, 'butt_cap').geometry).tris.filter((t) => t.c.y < 0.001 && Math.abs(t.n.y) > 0.9);
  expect(bottom.length).toBeGreaterThan(40);
  expect(bottom.every((t) => t.n.y < 0)).toBe(true);
  const { tris } = triangles(part(base, 'bumper').geometry);
  const out = tris.filter((t) => t.n.x * t.c.x + t.n.y * (t.c.y - l.headCenterY) + t.n.z * t.c.z * 3 > 0);
  // Three quarters of it is rail; the rest is the channel's walls and the lips onto the faces, which face inward.
  expect(out.length / tris.length).toBeGreaterThan(0.74);
});

test('round strings face outward and still read back as straight lines', () => {
  const model = buildRacquet(base);
  const root = new THREE.Group();
  for (const name of ['strings_mains', 'strings_crosses'] as const) {
    const g = model.parts.find((p) => p.name === name)!.geometry;
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial());
    mesh.name = name;
    root.add(mesh);
    const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
    const z = name === 'strings_mains' ? MAINS_Z : CROSSES_Z;
    for (let i = 0; i < pos.count; i++) expect(nor.getZ(i) * (pos.getZ(i) - z)).toBeGreaterThanOrEqual(-1e-9);
  }
  const beds = bedLines(root)!;
  const lines = stringLines(base, layoutOf(base));
  expect(beds.mains.lines.length).toBe(16);
  expect(beds.crosses.lines.length).toBe(19);
  beds.mains.lines.forEach((b, i) => {
    expect(b.at).toBeCloseTo(lines.mains[i].at, 6);
    expect(b.to).toBeCloseTo(lines.mains[i].to, 6);
  });
  expect(beds.mains.z).toBeCloseTo(MAINS_Z, 6);
});

test('the grip is wound as a spiral: its surface steps out at every turn', () => {
  const pos = part(base, 'grip').geometry.getAttribute('position');
  // Along the middle of the +X flat, the radius jumps by the tape's step once per turn.
  const xs = Array.from({ length: pos.count }, (_, i) => ({ x: pos.getX(i), y: pos.getY(i), z: pos.getZ(i) })).filter((p) => p.x > 0.015);
  const span = Math.max(...xs.map((p) => p.x)) - Math.min(...xs.map((p) => p.x));
  expect(span).toBeGreaterThan(0.0005);
  expect(triangleCount({ spec: base, parts: [part(base, 'grip')] })).toBeGreaterThan(triangleCount({ spec: base, parts: [part(standardOf(base), 'grip')] }) * 10);
});

test('fine detail does not model o-ports yet, and says so', () => {
  const raw = JSON.parse(JSON.stringify({ ...base, variantOf: undefined, variantLabel: undefined, variants: undefined }));
  raw.geometry.features = ['o-ports'];
  expect(() => parseSpec(raw, 'x.json')).toThrow(/o-ports/);
  raw.geometry.features = ['aero-fins'];
  const finned = parseSpec(raw, 'x.json');
  const withFins = buildRacquet(finned).parts.find((p) => p.name === 'bumper')!.geometry;
  expect(withFins.index!.count).toBeGreaterThan(part(base, 'bumper').geometry.index!.count);
});

test('the Aero shoulder fades stay on both faces above the bands without extra parts', () => {
  const clean = { ...base, paint: { ...base.paint, shoulderFade: undefined, lettering: undefined } };
  const dotted = { ...base, paint: { ...base.paint, lettering: undefined } };
  const start = part(clean, 'frame').geometry.getAttribute('position').count;
  const frame = part(dotted, 'frame').geometry;
  const p = frame.getAttribute('position');
  const corners = new Set<string>();
  const { headCenterY } = layoutOf(base);
  for (let i = start; i < p.count; i++) {
    expect(p.getY(i)).toBeGreaterThan(headCenterY);
    corners.add([Math.sign(p.getX(i)), Math.sign(p.getZ(i))].join());
  }
  expect(corners.size).toBe(4);
  expect(buildRacquet(base).parts).toHaveLength(8);
});

test('the throat strip follows the underside of the bridge under the six centre mains', () => {
  const g = part(base, 'grommets').geometry;
  const p = g.getAttribute('position'), c = g.getAttribute('color');
  const floor = layoutOf(base).bridgeY - 0.003;
  const xs = new Set<number>();
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < floor && c.getY(i) > 0.5) xs.add(p.getX(i));
  }
  const { mains } = stringLines(base, layoutOf(base));
  expect(Math.min(...xs)).toBeLessThan(mains[5].at);
  expect(Math.max(...xs)).toBeGreaterThan(mains[10].at);
});
