import * as THREE from 'three';
import type { Stripe } from './lettering';

// Each pair of edges defines one straight-sided stroke between two heights.
// Coordinates are fractions of the glyph's width and height, before the slant.
type Edge = [height: number, start: number, end: number];
type Stroke = [Edge, Edge];
const bar = (y: number, top: number, left = 0, right = 1): Stroke =>
  [[y, left, right], [top, left, right]];

/** Piecewise-linear outlines. The counters of the D, R and O stay open. */
function strokes(ch: string): Stroke[] {
  switch (ch) {
    case 'D': return [
      [[0, 0, .76], [.045, 0, .89]], [[.045, 0, .89], [.13, 0, .97]],
      [[.13, 0, .97], [.24, 0, 1]], bar(.24, .76, 0, .24),
      [[.24, .65, 1], [.3, .73, 1]], bar(.3, .7, .73),
      [[.7, .73, 1], [.76, .65, 1]], [[.76, 0, 1], [.87, 0, .97]],
      [[.87, 0, .97], [.955, 0, .89]], [[.955, 0, .89], [1, 0, .76]],
    ];
    case 'R': return [
      bar(0, .39, 0, .24), [[0, .7, 1], [.39, .4, .7]],
      [[.39, 0, .79], [.46, 0, .94]], [[.46, 0, .94], [.59, 0, 1]],
      bar(.59, .78, 0, .24), bar(.59, .78, .73),
      [[.78, 0, 1], [.925, 0, .94]], [[.925, 0, .94], [1, 0, .78]],
    ];
    case 'I': return [bar(0, 1, .08, .92)];
    case 'V': return [
      [[0, .35, .65], [.38, .217, .783]],
      [[.38, .217, .50], [1, 0, .28]], [[.38, .50, .783], [1, .72, 1]],
    ];
    case 'E': return [bar(0, .19), bar(.19, .41, 0, .21), bar(.41, .59, 0, .86), bar(.59, .81, 0, .21), bar(.81, 1)];
    case 'Z': return [bar(0, .19), [[.19, 0, .3], [.81, .7, 1]], bar(.81, 1)];
    case 'O': return [
      [[0, .21, .79], [.055, .06, .94]], [[.055, .06, .94], [.19, 0, 1]],
      bar(.19, .81, 0, .21), bar(.19, .81, .79),
      [[.81, 0, 1], [.945, .06, .94]], [[.945, .06, .94], [1, .21, .79]],
    ];
    case 'N': return [bar(0, 1, 0, .21), bar(0, 1, .79), [[0, .79, .79], [.24, .59, .79]],
      [[.24, .59, .79], [.76, .21, .41]], [[.76, .21, .41], [1, .21, .21]]];
    default: throw new Error(`No solid outline for ${ch}`);
  }
}

export function solidWord(text: string, from: number, to: number, half: number): Stripe[] {
  const drive = text === 'DRIVE';
  const advance = (to - from) / (text.length - (drive ? .55 : 0));
  const gap = 2 * half * (drive ? .34 : .28);
  const lean = 2 * half * (drive ? .55 : .12);
  const out: Stripe[] = [];
  for (const ch of text) {
    const step = advance * (ch === 'I' ? .45 : 1);
    const along = (x: number, y: number) => from + gap / 2 + x * (step - gap) + lean * (y - .5);
    for (const [[y, left, right], [top, l, r]] of strokes(ch)) {
      const a = along(left, y), b = along(right, y), c = along(l, top), d = along(r, top);
      out.push({ w: half * (1 - y - top), half: half * (top - y), from: (a + c) / 2, to: (b + d) / 2, skew: [a - c, b - d] });
    }
    from += step;
  }
  return out;
}

interface Vertex { s: number; w: number; p: THREE.Vector3; n: THREE.Vector3 }

/** Clip a frame triangle to a half-plane, interpolating in the actual triangle. */
function clip(poly: Vertex[], distance: (v: Vertex) => number): Vertex[] {
  const out: Vertex[] = [];
  let a = poly[poly.length - 1];
  for (const b of poly) {
    const da = distance(a), db = distance(b);
    if (da * db < 0) {
      const t = da / (da - db);
      out.push({ s: a.s + (b.s - a.s) * t, w: a.w + (b.w - a.w) * t,
        p: a.p.clone().lerp(b.p, t), n: a.n.clone().lerp(b.n, t) });
    }
    if (db >= 0) out.push(b);
    a = b;
  }
  return out;
}

type RGB = [number, number, number];
interface Output { position: number[]; normal: number[]; color: number[]; index: number[] }

/** Project the outline onto the front right and rear left. Both sides keep the
 * original frame's triangulation and interpolated lighting, including at the fork. */
export function projectWord(frame: THREE.BufferGeometry, output: Output, strokes: Stripe[],
  coords: (p: THREE.Vector3, u: number) => { s: number; w: number }, ink: RGB, accent: RGB,
  drive: boolean, split: number, lift: number): void {
  const { position, normal, u } = frame.attributes;
  const ids = frame.index!.array;
  const paint = (poly: Vertex[], rgb: RGB, turn: number) => {
    if (poly.length < 3) return;
    const first = position.count + output.position.length / 3;
    for (const { p, n } of poly) {
      output.position.push(p.x, p.y, p.z + turn * lift);
      output.normal.push(...n.clone().normalize().toArray());
      output.color.push(...rgb);
    }
    for (let i = 2; i < poly.length; i++) output.index.push(first, first + i - 1, first + i);
  };
  const trim = drive ? .00078 : 0;
  const vertices = new Map<number, Vertex>();
  const vertex = (i: number) => {
    let v = vertices.get(i);
    if (!v) {
      const p = new THREE.Vector3().fromBufferAttribute(position, i);
      v = { p, n: new THREE.Vector3().fromBufferAttribute(normal, i), ...coords(p, u.getX(i)) };
      vertices.set(i, v);
    }
    return v;
  };
  for (let i = 0; i < ids.length; i += 3) {
    if (u.getX(ids[i]) > .31) continue;
    const tri = [vertex(ids[i]), vertex(ids[i + 1]), vertex(ids[i + 2])];
    const turn = Math.sign(tri[0].p.z + tri[1].p.z + tri[2].p.z);
    if (turn * (tri[0].p.x + tri[1].p.x + tri[2].p.x) <= 0) continue;
    const min = Math.min(...tri.map(v => v.s)), max = Math.max(...tri.map(v => v.s));
    for (const x of strokes) {
      if (max < x.from - Math.abs(x.skew[0]) / 2 || min > x.to + Math.abs(x.skew[1]) / 2 + trim) continue;
      const row = clip(clip(tri, v => v.w - x.w + x.half), v => x.w + x.half - v.w);
      if (row.length < 3) continue;
      const left = (v: Vertex) => v.s - x.from - (v.w - x.w) * x.skew[0] / (2 * x.half);
      const right = (v: Vertex) => x.to + (v.w - x.w) * x.skew[1] / (2 * x.half) - v.s;
      paint(clip(clip(row, left), right), drive || x.from < split ? ink : accent, turn);
      if (drive) paint(clip(clip(row, v => -right(v)), v => right(v) + trim), accent, turn);
    }
  }
}
