import { expect, test } from 'bun:test';
import * as THREE from 'three';
import { buildRacquet } from '../../src/core/build';
import { hexToLinear } from '../../src/core/color';
import { computeLayout } from '../../src/core/layout';
import { LETTER_LIFT, letteringStripes } from '../../src/core/lettering';
import { HOOP_RADIAL } from '../../src/core/section';
import { loadAllSpecs, parseSpec, type RacquetSpec } from '../../src/core/spec';

const specs = loadAllSpecs();
const base = specs.find((s) => s.id === 'babolat-pure-aero-100')!;
const plain: RacquetSpec = { ...base, paint: { ...base.paint, lettering: undefined } };
const frameOf = (s: RacquetSpec) => buildRacquet(s).parts.find((p) => p.name === 'frame')!.geometry;
const rawOf = (s: RacquetSpec) => JSON.parse(JSON.stringify({ ...s, variantOf: undefined, variantLabel: undefined, variants: undefined }));

test('only the racquets called Aero carry the AERO lettering', () => {
  const lettered = specs.filter((s) => s.paint.lettering);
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
  const layout = computeLayout(base, HOOP_RADIAL[base.geometry.beam.profile]);
  let front = 0, back = 0;
  for (let i = n0; i < pos.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(pos, i);
    const n = new THREE.Vector3().fromBufferAttribute(nor, i);
    expect(p.y).toBeGreaterThan(layout.gripTopY);
    expect(p.y).toBeLessThan(layout.bridgeY + 0.03);
    expect(Math.sign(p.x)).toBe(Math.sign(p.z)); // right arm in front, left arm behind
    expect(Math.sign(n.z)).toBe(Math.sign(p.z));
    if (p.z > 0) front++; else back++;
    for (let k = 0; k < 3; k++) expect(col.getComponent(i, k)).toBeCloseTo(want[k], 5);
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

test('four letters, spaced apart, inside the arm', () => {
  const layout = computeLayout(base, HOOP_RADIAL[base.geometry.beam.profile]);
  const stripes = letteringStripes(base, layout);
  expect(letteringStripes(plain, layout)).toEqual([]);
  const from = Math.min(...stripes.map((s) => s.from));
  const to = Math.max(...stripes.map((s) => s.to));
  // The letters lean, so a gap shows on one row: take the row through the middle of the letters.
  const mid = stripes.filter((s) => Math.abs(s.w) < 0.0004).sort((a, b) => a.from - b.from);
  let gaps = 0;
  for (let i = 1; i < mid.length; i++) if (mid[i].from - mid[i - 1].to > 0.003 && isBetweenLetters(mid[i - 1].to, mid[i].from)) gaps++;
  function isBetweenLetters(a: number, b: number) {
    const advance = (to - from) / 4;
    const k = Math.round(((a + b) / 2 - from) / advance);
    return Math.abs((a + b) / 2 - from - k * advance) < advance * 0.2;
  }
  expect(gaps).toBe(3);
  expect(to - from).toBeGreaterThan(0.09);
  for (const s of stripes) expect(Math.abs(s.w) + s.half).toBeLessThan(0.012);
});

test('only the letters that are drawn can be asked for, and standard models take it too', () => {
  const raw = rawOf(base);
  raw.paint.lettering = { text: 'PURE', color: '#d2f53a' };
  expect(() => parseSpec(raw, 'x.json')).toThrow(/A, E, R and O/);
  raw.paint.lettering = { text: 'AERO', color: '#d2f53a' };
  delete raw.geometry.detail;
  const standard = parseSpec(raw, 'x.json');
  const bare = frameOf({ ...standard, paint: { ...standard.paint, lettering: undefined } });
  expect(frameOf(standard).getAttribute('position').count).toBeGreaterThan(bare.getAttribute('position').count);
});
