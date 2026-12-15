import { expect, test } from 'bun:test';
import * as THREE from 'three';
import { buildRacquet } from '../../src/core/build';
import { hexToLinear } from '../../src/core/color';
import { computeLayout } from '../../src/core/layout';
import { DOT_PITCH, LETTER_LIFT, letteringOf } from '../../src/core/lettering';
import { HOOP_RADIAL } from '../../src/core/section';
import { loadAllSpecs, parseSpec, type RacquetSpec } from '../../src/core/spec';

const specs = loadAllSpecs();
const base = specs.find((s) => s.id === 'babolat-pure-aero-100')!;
const plain: RacquetSpec = { ...base, paint: { ...base.paint, lettering: undefined } };
const frameOf = (s: RacquetSpec) => buildRacquet(s).parts.find((p) => p.name === 'frame')!.geometry;
const rawOf = (s: RacquetSpec) => JSON.parse(JSON.stringify({ ...s, variantOf: undefined, variantLabel: undefined, variants: undefined }));

test('only the racquets called Aero carry the AERO lettering', () => {
  const lettered = specs.filter((s) => s.paint.lettering?.text === 'AERO');
  expect(lettered.length).toBe(10);
  for (const s of lettered) {
    expect(s.model).toContain('Aero');
    expect(s.paint.lettering!.text).toBe('AERO');
  }
  const family = specs.filter((s) => s.id === base.id || s.variantOf === base.id);
  expect(family.filter((s) => !s.paint.lettering).map((s) => s.model).every((m) => m.startsWith('Carlitos'))).toBe(true);
});

test('the lettering is added to the frame and changes nothing else', () => {
  const withIt = buildRacquet(base);
  const without = buildRacquet(plain);
  expect(withIt.parts.map((p) => p.name)).toEqual(without.parts.map((p) => p.name));
  for (const p of without.parts) {
    const q = withIt.parts.find((x) => x.name === p.name)!;
    const a = p.geometry.getAttribute('position').array;
    const b = q.geometry.getAttribute('position').array;
    if (p.name !== 'frame') expect(b.length).toBe(a.length);
    else expect(b.length).toBeGreaterThan(a.length);
    expect(Array.from(b.slice(0, a.length))).toEqual(Array.from(a));
  }
});

test('it lies just above the front of the right arm and the back of the left, in its colour', () => {
  const bare = frameOf(plain);
  const frame = frameOf(base);
  const n0 = bare.getAttribute('position').count;
  const pos = frame.getAttribute('position');
  const col = frame.getAttribute('color');
  const nor = frame.getAttribute('normal');
  const mesh = new THREE.Mesh(bare, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const ray = new THREE.Raycaster();
  const want = hexToLinear(base.paint.lettering!.color);
  const ground = hexToLinear(base.paint.lettering!.fade!);
  const layout = computeLayout(base, HOOP_RADIAL[base.geometry.beam.profile]);
  let front = 0, back = 0;
  for (let i = n0; i < pos.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(pos, i);
    const n = new THREE.Vector3().fromBufferAttribute(nor, i);
    expect(p.y).toBeGreaterThan(layout.gripTopY + 0.009); // above the collar
    expect(p.y).toBeLessThan(layout.bridgeY + 0.03);
    expect(Math.sign(n.z)).toBe(Math.sign(p.z));
    if (p.z > 0) front++; else back++;
    const yellow = Math.abs(col.getX(i) - want[0]) < 1e-4;
    if (!yellow) for (let k = 0; k < 3; k++) expect(col.getComponent(i, k)).toBeCloseTo(ground[k], 5);
    if ((i - n0) % 7 === 0) {
      ray.set(p.clone().addScaledVector(n, 0.002), n.clone().negate());
      const hit = ray.intersectObject(mesh)[0];
      const gap = hit.distance - 0.002;
      expect(gap).toBeGreaterThan(LETTER_LIFT * 0.4);
      expect(gap).toBeLessThan(LETTER_LIFT * 2.5);
    }
  }
  expect(front).toBeGreaterThan(400);
  expect(back).toBe(front);
});

test('the main word: solid at the foot, a halftone towards the tops, from the shaft up the arm', () => {
  const layout = computeLayout(base, HOOP_RADIAL[base.geometry.beam.profile]);
  expect(letteringOf(plain, layout)).toBeNull();
  const l = letteringOf(base, layout)!;
  expect(l.main.length).toBeGreaterThan(60);
  expect(l.dots.length).toBeGreaterThan(150);
  // It starts on the shaft (below the fork, s < 0) and ends well short of the bridge.
  const from = Math.min(...l.main.map((x) => x.from));
  const to = Math.max(...l.main.map((x) => x.to));
  expect(from).toBeLessThan(-0.03);
  expect(to - from).toBeGreaterThan(0.11);
  // Solid towards the outer edge (w > 0), dots towards the inner, shrinking as they go in.
  const mean = (v: number[]) => v.reduce((a, x) => a + x, 0) / v.length;
  expect(mean(l.main.map((x) => x.w))).toBeGreaterThan(mean(l.dots.map((d) => d.w)) + 0.002);
  const inner = l.dots.filter((d) => d.s < 0 && d.w < -0.004).map((d) => d.r);
  const outer = l.dots.filter((d) => d.s < 0 && d.w > -0.003).map((d) => d.r);
  expect(mean(outer)).toBeGreaterThan(mean(inner) * 1.2);
  for (const d of l.dots) expect(d.r * 2).toBeLessThan(DOT_PITCH * 1.2);
  // No piece lies across the step where the arm stands on the shaft.
  for (const d of [...l.dots, ...l.fade]) expect(Math.abs(d.s)).toBeGreaterThan(d.r);
});

test('the small word stands on the shaft beside the first letter; the fade is on the other side', () => {
  const layout = computeLayout(base, HOOP_RADIAL[base.geometry.beam.profile]);
  const count = (s: RacquetSpec) => frameOf(s).getAttribute('position').count;
  const spec = base.paint.lettering!;
  expect(spec.small).toBe('PURE');
  const l = letteringOf(base, layout)!;
  expect(l.small.length).toBeGreaterThan(20);
  for (const x of l.small) {
    expect(x.to).toBeLessThan(0); // on the shaft
    // Clear of the main word: no solid stripe or dot of it within a millimetre.
    for (const m of l.main) if (Math.abs(m.w - x.w) < 0.001) expect(m.from > x.to + 0.001 || m.to < x.from - 0.001).toBe(true);
  }
  const with_ = (lettering: typeof spec): RacquetSpec => ({ ...base, paint: { ...base.paint, lettering } });
  const main = count(with_({ text: spec.text, color: spec.color }));
  const small = count(with_({ text: spec.text, color: spec.color, small: 'PURE' }));
  expect(small).toBeGreaterThan(main);
  expect(count(base)).toBeGreaterThan(small);
  // The fade's squares are on the left in front and the right behind.
  const frame = frameOf(base);
  const pos = frame.getAttribute('position');
  const col = frame.getAttribute('color');
  const ground = hexToLinear(spec.fade!);
  let fadeVerts = 0;
  for (let i = count(plain); i < pos.count; i++) {
    if (Math.abs(col.getX(i) - ground[0]) > 1e-4) continue;
    fadeVerts++;
    expect(Math.sign(pos.getX(i))).toBe(-Math.sign(pos.getZ(i)));
  }
  expect(fadeVerts).toBeGreaterThan(400);
});

test('only the letters that are drawn can be asked for, and standard models take it too', () => {
  const raw = rawOf(base);
  raw.paint.lettering = { text: 'SPEED', color: '#d2f53a' };
  expect(() => parseSpec(raw, 'x.json')).toThrow(/AERO/);
  raw.paint.lettering = { text: 'AERO', color: '#d2f53a' };
  delete raw.geometry.detail;
  const standard = parseSpec(raw, 'x.json');
  const bare = frameOf({ ...standard, paint: { ...standard.paint, lettering: undefined } });
  expect(frameOf(standard).getAttribute('position').count).toBeGreaterThan(bare.getAttribute('position').count);
});

test('Drive and EZONE names and accent ink are confined to their families', () => {
  for (const s of specs) {
    const family = s.variantOf ?? s.id;
    const word = family === 'yonex-ezone-100' || family === 'yonex-ezone-100-2022' ? 'EZONE' : family === 'babolat-pure-drive-100' ? 'DRIVE' : undefined;
    if (!word) {
      expect(['DRIVE', 'EZONE']).not.toContain(s.paint.lettering?.text);
      continue;
    }
    expect(s.paint.lettering?.text).toBe(word);
    const g = frameOf(s);
    const start = frameOf({ ...s, paint: { ...s.paint, lettering: undefined } }).getAttribute('position').count;
    const pos = g.getAttribute('position'), col = g.getAttribute('color');
    const sides = new Set<string>();
    for (let i = start; i < pos.count; i++) {
      sides.add([Math.sign(pos.getZ(i)), col.getX(i)].join());
    }
    expect(sides.size, s.id).toBe(4);
  }
});

test('Drive ink and trim follow the actual triangles across the fork on both faces', () => {
  const spec = specs.find(s => s.id === 'babolat-pure-drive-team-2025')!;
  const bare = frameOf({ ...spec, paint: { ...spec.paint, lettering: undefined } });
  const frame = frameOf(spec), ids = frame.index!.array, pos = frame.attributes.position;
  const mesh = new THREE.Mesh(bare, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const ray = new THREE.Raycaster();
  const faces = new Set<number>();
  for (let i = bare.index!.count; i < ids.length; i += 3 * 37) {
    const p = new THREE.Vector3();
    for (let k = 0; k < 3; k++) p.add(new THREE.Vector3().fromBufferAttribute(pos, ids[i + k]));
    p.divideScalar(3);
    const face = Math.sign(p.z);
    faces.add(face);
    ray.set(p, new THREE.Vector3(0, 0, -face));
    expect(ray.intersectObject(mesh)[0].distance).toBeCloseTo(LETTER_LIFT, 5);
  }
  expect(faces.size).toBe(2);
});
