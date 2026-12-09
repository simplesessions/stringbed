import { expect, test } from 'bun:test';
import * as THREE from 'three';
import { buildRacquet } from '../../src/core/build';
import { hexToLinear } from '../../src/core/color';
import { computeLayout } from '../../src/core/layout';
import { DOT_PITCH, LETTER_LIFT, letteringDots } from '../../src/core/lettering';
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
  const ground = hexToLinear(base.paint.lettering!.fade!);
  const layout = computeLayout(base, HOOP_RADIAL[base.geometry.beam.profile]);
  let front = 0, back = 0;
  for (let i = n0; i < pos.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(pos, i);
    const n = new THREE.Vector3().fromBufferAttribute(nor, i);
    expect(p.y).toBeGreaterThan(layout.gripTopY);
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

test('the main word is dots: four letters, filling the arm, smaller towards the tops', () => {
  const layout = computeLayout(base, HOOP_RADIAL[base.geometry.beam.profile]);
  const dots = letteringDots(base, layout);
  expect(letteringDots(plain, layout)).toEqual([]);
  expect(dots.length).toBeGreaterThan(450);
  const from = Math.min(...dots.map((d) => d.s));
  const to = Math.max(...dots.map((d) => d.s));
  expect(to - from).toBeGreaterThan(0.11);
  // Dots never overlap: the nearest two are a pitch apart.
  for (const d of dots) expect(d.r * 2).toBeLessThan(DOT_PITCH * 1.05);
  // Feet (outer edge, w > 0) are full size, tops (inner, w < 0) smaller.
  const size = (pick: (d: { w: number }) => boolean) => { const p = dots.filter(pick); return p.reduce((a, d) => a + d.r, 0) / p.length; };
  expect(size((d) => d.w > 0.003)).toBeGreaterThan(size((d) => d.w < -0.003) * 1.3);
  // Along the row up the middle, the dots fall into runs with gaps between: letters.
  const row = dots.filter((d) => Math.abs(d.w) < 1e-9).map((d) => d.s).sort((a, b) => a - b);
  let gaps = 0;
  for (let i = 1; i < row.length; i++) if (row[i] - row[i - 1] > DOT_PITCH * 1.5) gaps++;
  expect(gaps).toBeGreaterThanOrEqual(3);
});

test('the small word and the fade go on the other arm, and can be left off', () => {
  const count = (s: RacquetSpec) => frameOf(s).getAttribute('position').count;
  const l = base.paint.lettering!;
  expect(l.small).toBe('PURE');
  const with_ = (lettering: typeof l): RacquetSpec => ({ ...base, paint: { ...base.paint, lettering } });
  const main = count(with_({ text: l.text, color: l.color }));
  const small = count(with_({ text: l.text, color: l.color, small: 'PURE' }));
  const all = count(base);
  expect(small).toBeGreaterThan(main);
  expect(all).toBeGreaterThan(small);
  // Everything beyond the main word is on the left arm in front and the right arm behind.
  const frame = frameOf(base);
  const pos = frame.getAttribute('position');
  const col = frame.getAttribute('color');
  const n0 = count(plain);
  const ground = hexToLinear(l.fade!);
  let fadeVerts = 0;
  for (let i = n0; i < pos.count; i++) {
    if (Math.abs(col.getX(i) - ground[0]) > 1e-4) continue;
    fadeVerts++;
    expect(Math.sign(pos.getX(i))).toBe(-Math.sign(pos.getZ(i)));
  }
  expect(fadeVerts).toBeGreaterThan(400);
});

test('only the letters that are drawn can be asked for, and standard models take it too', () => {
  const raw = rawOf(base);
  raw.paint.lettering = { text: 'SPEED', color: '#d2f53a' };
  expect(() => parseSpec(raw, 'x.json')).toThrow(/A, E, O, P, R and U/);
  raw.paint.lettering = { text: 'AERO', color: '#d2f53a' };
  delete raw.geometry.detail;
  const standard = parseSpec(raw, 'x.json');
  const bare = frameOf({ ...standard, paint: { ...standard.paint, lettering: undefined } });
  expect(frameOf(standard).getAttribute('position').count).toBeGreaterThan(bare.getAttribute('position').count);
});
