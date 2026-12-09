import * as THREE from 'three';
import { hexToLinear } from './color';
import { tessellationOf } from './detail';
import { armRings, findJunction, frameContext, hoopRings, type Ring } from './frame';
import type { Layout } from './layout';
import type { Vec2 } from './outline';
import { beamSectionLoop } from './section';
import type { RacquetSpec } from './spec';

// ---------------------------------------------------------------------------------------------
// Model-name lettering on the throat arms (`paint.lettering`), the owner's one exception to the
// "no wordmarks" rule: the model name only, never a maker's logo or name.
//
// It is a line screen: thin stripes running up the arm, solid at the foot of the letters and
// thinning towards their tops, which is as near as a model without textures gets to the dotted
// print on the frames that carry it (dots fine enough to read cost five times the bytes). The
// stripes lie a hair above the front face of the right arm, reading from the shaft up to the head
// with the letter tops towards the throat opening, and again on the back face of the left arm (the
// same decal turned half round the handle), so each face shows it once. The word fills the arm
// and its letters are taller than the arm's face, as the print is. The letterforms are our
// own extended block capitals, drawn here as inside/outside tests; no font is used.
// ---------------------------------------------------------------------------------------------

/** Centre to centre of the stripes, across the arm. */
export const STRIPE_PITCH = 0.00065;
/** Narrowest stripe (at the letter tops), as a share of the pitch. Full width is the whole pitch. */
const STRIPE_MIN = 0.3;
/** How far the lettering stands off the paint: enough not to flicker against it, too little to see. */
export const LETTER_LIFT = 0.00016;
/** The lettering's share of the arm along it, from the shaft end: the word fills it. */
const ALONG: [number, number] = [0.02, 0.82];
/**
 * Across it, as shares of the beam's half width. The letters are taller than the arm's face, as
 * the print is: their feet run over the outer edge of the beam, their tops stop short of the inner.
 */
const OUTER = 0.92;
const INNER = 0.8;
/** Share of the arm's length, from the shaft end, above which the bridge crowds its inner side. */
const BRIDGE_FROM = 0.5;
/** Gap between letters, in letter heights. */
const GAP = 0.3;
/** Italic lean: how far the top of a letter runs ahead of its foot, in letter heights. */
const LEAN = 0.3;
/** Stroke weight, in letter heights. */
const STEM = 0.6;
const BAR = 0.26;

/** x runs along the line of text from 0 to `w`, y from foot (0) to top (1); both in letter heights. */
type Glyph = (x: number, y: number, w: number) => boolean;

/** Superellipse test: a rectangle with generously rounded corners. */
const rounded = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) =>
  Math.abs((x - cx) / rx) ** 3.4 + Math.abs((y - cy) / ry) ** 3.4 <= 1;

const GLYPHS: Record<string, Glyph> = {
  A: (x, y, w) => {
    const half = w / 2 - 0.33 * w * y; // the legs close in towards a flat top
    const d = Math.abs(x - w / 2);
    if (d > half) return false;
    return d > half - STEM * 1.1 || (y > 0.2 && y < 0.2 + BAR) || y > 1 - BAR;
  },
  E: (x, y, w) => x < STEM || y < BAR || y > 1 - BAR || (Math.abs(y - 0.5) < BAR / 2 && x < 0.86 * w),
  R: (x, y, w) => {
    if (x < STEM) return true;
    const mid = 0.4; // underside of the bowl
    const r = (1 - mid) / 2;
    const bowl = y >= mid && (x <= w - r || rounded(x, y, w - r, mid + r, r, r));
    const hole = r - BAR;
    const counter = Math.abs(y - (mid + r)) < hole && (x <= w - r || rounded(x, y, w - r, mid + r, hole * 1.4, hole));
    if (bowl && !counter) return true;
    const leg = w - STEM * 1.25 - (y / mid) * (w * 0.5 - STEM * 0.6); // out from under the bowl to the foot
    return y < mid && x > leg && x < leg + STEM * 1.25;
  },
  O: (x, y, w) => rounded(x, y, w / 2, 0.5, w / 2, 0.5) && !rounded(x, y, w / 2, 0.5, w / 2 - STEM, 0.5 - BAR),
};

/** The letters that can be set: a spec asking for any other is rejected. */
export const LETTERS = Object.keys(GLYPHS).join('');

interface Station {
  s: number; // metres along the arm's centreline from the shaft end
  c: Vec2;
  n: Vec2; // in-plane unit normal, away from the throat opening
  half: number; // half the section's in-plane width
  top: Vec2[]; // the section's front half, (radial, z), by rising radial
}

function stations(spec: RacquetSpec, layout: Layout): Station[] {
  const ctx = frameContext(spec, layout);
  const hoop = hoopRings(ctx, findJunction(ctx));
  const junction = hoop[hoop.length - 1];
  const rings: Ring[] = [junction, ...armRings(ctx, junction)].reverse();
  const { roundPoints, boxCornerSegments } = tessellationOf(spec);
  let s = 0;
  return rings.map((r, i) => {
    if (i > 0) s += Math.hypot(r.c.x - rings[i - 1].c.x, r.c.y - rings[i - 1].c.y);
    const top = beamSectionLoop(spec.geometry.beam.profile, r.thickness, r.radial, { roundPoints, boxCornerSegments })
      .points.filter((p) => p.y >= 0)
      .sort((a, b) => a.x - b.x);
    return { s, c: r.c, n: { x: -r.t.y, y: r.t.x }, half: r.radial / 2, top };
  });
}

/** Height and slope of a section's front face at a radial offset. */
function faceAt(top: Vec2[], x: number): { z: number; slope: number } {
  let i = 1;
  while (i < top.length - 1 && top[i].x < x) i++;
  const a = top[i - 1], b = top[i];
  const slope = (b.y - a.y) / (b.x - a.x);
  return { z: a.y + slope * (x - a.x), slope };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * The frame's front surface over the right arm, as the mesh has it (straight between rings and
 * between section points), `lift` above it: position and normal for a point `s` metres up the arm
 * and `w` metres across it (positive away from the throat opening).
 */
function surface(st: Station[], s: number, w: number, lift: number): { p: THREE.Vector3; n: THREE.Vector3 } {
  let k = 1;
  while (k < st.length - 1 && st[k].s < s) k++;
  const a = st[k - 1], b = st[k];
  const t = (s - a.s) / (b.s - a.s);
  const xi = w / mix(a.half, b.half, t); // the same share of the width on both rings: one mesh strip
  const fa = faceAt(a.top, xi * a.half);
  const fb = faceAt(b.top, xi * b.half);
  const nx = mix(a.n.x, b.n.x, t), ny = mix(a.n.y, b.n.y, t);
  const slope = mix(fa.slope, fb.slope, t);
  const n = new THREE.Vector3(-slope * nx, -slope * ny, 1).normalize();
  const p = new THREE.Vector3(
    mix(a.c.x + a.n.x * xi * a.half, b.c.x + b.n.x * xi * b.half, t),
    mix(a.c.y + a.n.y * xi * a.half, b.c.y + b.n.y * xi * b.half, t),
    mix(fa.z, fb.z, t),
  ).addScaledVector(n, lift);
  return { p, n };
}

export interface Stripe {
  w: number; // metres across the arm, positive away from the throat opening
  half: number; // half the stripe's width
  from: number; // metres up the arm from the shaft end
  to: number;
}

function halfAt(st: Station[], s: number): number {
  let k = 1;
  while (k < st.length - 1 && st[k].s < s) k++;
  return mix(st[k - 1].half, st[k].half, (s - st[k - 1].s) / (st[k].s - st[k - 1].s));
}

/** The lettering on the right arm's front face, as stripes running up the arm. */
function stripesOn(st: Station[], text: string): Stripe[] {
  const length = st[st.length - 1].s;
  const height = halfAt(st, length / 2) * (OUTER + INNER);
  const from = ALONG[0] * length;
  const to = ALONG[1] * length;
  const advance = (to - from) / text.length;
  /** Is the point `s` up the arm and `w` across it inside a letter? Also returns its height there. */
  const at = (s: number, w: number): { ink: boolean; y: number } => {
    const half = halfAt(st, s);
    const y = (OUTER * half - w) / ((OUTER + INNER) * half); // foot at the outer edge, top towards the throat opening
    if (y < 0 || y > 1 || s < from || s >= to) return { ink: false, y };
    // Towards the head the bridge grows out of the arm's inner side: the letters stop short of it.
    const clear = Math.min(1, Math.max(0, (s / length - BRIDGE_FROM) / (1 - BRIDGE_FROM)));
    if (w < -half * mix(INNER, 0.3, clear)) return { ink: false, y };
    const along = s - from - LEAN * (y - 0.5) * height;
    const i = Math.floor(along / advance);
    if (i < 0 || i >= text.length) return { ink: false, y };
    const width = advance / height - GAP;
    const x = (along - i * advance) / height - GAP / 2;
    return { ink: x >= 0 && x <= width && GLYPHS[text[i]](x, y, width), y };
  };
  const edge = (w: number, out: number, ink: number): number => {
    for (let i = 0; i < 12; i++) {
      const m = (out + ink) / 2;
      if (at(m, w).ink) ink = m; else out = m;
    }
    return ink;
  };
  const widest = Math.max(...st.map((x) => x.half));
  const rows = Math.ceil(widest / STRIPE_PITCH);
  const STEP = 0.0003;
  const stripes: Stripe[] = [];
  // Rows sit half a pitch either side of the arm's centre line, so none lies across the beam's ridge.
  for (let row = -rows; row < rows; row++) {
    const w = (row + 0.5) * STRIPE_PITCH;
    let start: number | null = null;
    for (let s = from - STEP; s <= to + STEP; s += STEP) {
      const { ink } = at(s, w);
      if (ink && start === null) start = edge(w, s - STEP, s);
      else if (!ink && start !== null) {
        const end = edge(w, s, s - STEP);
        const fade = Math.min(1, Math.max(0, (1 - at((start + end) / 2, w).y) / 0.6));
        const half = (STRIPE_PITCH / 2) * mix(STRIPE_MIN, 1, fade * fade * (3 - 2 * fade));
        if (end - start > 0.0004) stripes.push({ w, half, from: start, to: end });
        start = null;
      }
    }
  }
  return stripes;
}

/** Where the lettering lies on the right arm's front face (see `Stripe`); none without `paint.lettering`. */
export function letteringStripes(spec: RacquetSpec, layout: Layout): Stripe[] {
  const text = spec.paint.lettering?.text;
  return text ? stripesOn(stations(spec, layout), text) : [];
}

/**
 * Adds the lettering to a painted frame (after `applyPaint`): flat stripes in the lettering colour,
 * on the front of the right arm and the back of the left. Nothing else in the frame moves.
 */
export function applyLettering(frame: THREE.BufferGeometry, spec: RacquetSpec, layout: Layout): void {
  const lettering = spec.paint.lettering;
  if (!lettering) return;
  const st = stations(spec, layout);
  const stripes = stripesOn(st, lettering.text);
  const [r, g, b] = hexToLinear(lettering.color);
  const position: number[] = [], normal: number[] = [], color: number[] = [], index: number[] = [];
  const base = frame.getAttribute('position').count;
  for (const turn of [1, -1]) { // -1: half a turn about the handle's axis, onto the back of the left arm
    for (const stripe of stripes) {
      // The frame's surface is straight between its rings, so a stripe only bends where it crosses one.
      const stops = [stripe.from, ...st.map((x) => x.s).filter((s) => s > stripe.from + 1e-4 && s < stripe.to - 1e-4), stripe.to];
      const first = base + position.length / 3;
      for (const s of stops) {
        for (const side of [-1, 1]) {
          const { p, n } = surface(st, s, stripe.w + side * stripe.half, LETTER_LIFT);
          position.push(turn * p.x, p.y, turn * p.z);
          normal.push(turn * n.x, n.y, turn * n.z);
          color.push(r, g, b);
        }
      }
      // (w, s) runs like (x, y) seen from the front, so this winding faces the way the normals do.
      for (let i = 0; i < stops.length - 1; i++) {
        const a = first + 2 * i;
        index.push(a, a + 1, a + 3, a, a + 3, a + 2);
      }
    }
  }
  const grow = (name: string, add: number[], size: number) => {
    const old = frame.getAttribute(name);
    const out = new Float32Array(old.array.length + add.length);
    out.set(old.array as Float32Array);
    out.set(add, old.array.length);
    frame.setAttribute(name, new THREE.BufferAttribute(out, size));
  };
  const count = position.length / 3;
  grow('position', position, 3);
  grow('normal', normal, 3);
  grow('color', color, 3);
  // Paint has been applied; these only keep the attributes the same length.
  if (frame.getAttribute('u')) grow('u', new Array(count).fill(0.2), 1);
  if (frame.getAttribute('side')) grow('side', new Array(count * 2).fill(0), 2);
  frame.setIndex([...Array.from(frame.getIndex()!.array), ...index]);
}
