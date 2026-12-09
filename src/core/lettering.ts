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
// The main word is a halftone, as on the frames that carry it: rows of small dots that shrink
// towards the letter tops. It fills the right arm, reading from the shaft up to the head with the
// letter tops towards the throat opening, and its letters are taller than the arm's face: their
// feet run over the outer edge of the beam. Optionally the other arm carries a second, small word
// in solid letters (`small`) and a dotted fade of the panel colour up from the shaft (`fade`).
// Everything lies a hair above the paint, on the front of the racquet and again on the back (the
// same decal turned half round the handle), so each face shows it once. The letterforms are our
// own block capitals, drawn here as inside/outside tests; no font is used.
// ---------------------------------------------------------------------------------------------

/** Centre to centre, along a row of dots. Rows are packed like a honeycomb. */
export const DOT_PITCH = 0.0014;
/** Largest dot, centre to corner: just short of touching its neighbours. */
const DOT_RADIUS = 0.00071;
/** Smallest dot (at the letter tops), as a share of the largest. */
const DOT_MIN = 0.45;
/** How far the lettering stands off the paint: enough not to flicker against it, too little to see. */
export const LETTER_LIFT = 0.0002;
/** The main word's share of the arm along it, from the shaft end: the word fills it. */
const ALONG: [number, number] = [0.02, 0.82];
/** Across it, as shares of the beam's half width: feet towards the outer edge, tops inwards. */
const OUTER = 0.92;
const INNER = 0.8;
/** Share of the arm's length, from the shaft end, above which the bridge crowds its inner side. */
const BRIDGE_FROM = 0.5;

/** The small word: where it starts up the other arm, its height, and its stripes' pitch. */
const SMALL_FROM = 0.1;
const SMALL_HEIGHT = 0.0052;
const SMALL_PITCH = 0.0004;
/** The fade: square dots from the shaft end up to this share of the arm, shrinking as they go. */
const FADE_TO = 0.4;
const FADE_PITCH = 0.0017;

/** A way of drawing letters: stroke weights and spacing, all in letter heights. */
interface Face {
  stem: number; // upright strokes
  bar: number; // level strokes
  gap: number; // between letters
  lean: number; // how far the top of a letter runs ahead of its foot
}
/** Wide and heavy, for a word stretched along an arm. */
const DISPLAY: Face = { stem: 0.6, bar: 0.26, gap: 0.3, lean: 0.3 };
const SMALL: Face = { stem: 0.24, bar: 0.2, gap: 0.2, lean: 0.25 };
/** The small word's letters are this wide, in letter heights. */
const SMALL_WIDTH = 0.78;

/** x runs along the line of text from 0 to `w`, y from foot (0) to top (1); both in letter heights. */
type Glyph = (x: number, y: number, w: number, f: Face) => boolean;

/** Superellipse test: a rectangle with generously rounded corners. */
const rounded = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) =>
  rx > 0 && ry > 0 && Math.abs((x - cx) / rx) ** 3.4 + Math.abs((y - cy) / ry) ** 3.4 <= 1;

/** A bowl on a stem, from `mid` up to the top: the upper half of P and R. */
const bowl = (x: number, y: number, w: number, f: Face, mid: number) => {
  const r = (1 - mid) / 2;
  const reach = Math.min(r, w / 2);
  const out = y >= mid && (x <= w - reach || rounded(x, y, w - reach, mid + r, reach, r));
  const hole = r - f.bar;
  const counter = Math.abs(y - (mid + r)) < hole && x > f.stem && (x <= w - reach || rounded(x, y, w - reach, mid + r, reach - f.stem * 0.8, hole));
  return out && !counter;
};

const GLYPHS: Record<string, Glyph> = {
  A: (x, y, w, f) => {
    const half = w / 2 - 0.33 * w * y; // the legs close in towards a flat top
    const d = Math.abs(x - w / 2);
    if (d > half) return false;
    return d > half - f.stem * 1.1 || (y > 0.2 && y < 0.2 + f.bar) || y > 1 - f.bar;
  },
  E: (x, y, w, f) => x < f.stem || y < f.bar || y > 1 - f.bar || (Math.abs(y - 0.5) < f.bar / 2 && x < 0.86 * w),
  O: (x, y, w, f) => rounded(x, y, w / 2, 0.5, w / 2, 0.5) && !rounded(x, y, w / 2, 0.5, w / 2 - f.stem, 0.5 - f.bar),
  P: (x, y, w, f) => x < f.stem || bowl(x, y, w, f, 0.4),
  R: (x, y, w, f) => {
    if (x < f.stem || bowl(x, y, w, f, 0.4)) return true;
    const leg = w - f.stem * 1.25 - (y / 0.4) * (w * 0.5 - f.stem * 0.6); // out from under the bowl to the foot
    return y < 0.4 && x > leg && x < leg + f.stem * 1.25;
  },
  U: (x, y, w, f) => {
    const turn = 0.4; // below this the uprights curve into each other
    const out = y >= turn ? x >= 0 && x <= w : rounded(x, y, w / 2, turn, w / 2, turn);
    const inside = x > f.stem && x < w - f.stem && (y >= turn || rounded(x, y, w / 2, turn, w / 2 - f.stem, turn - f.bar));
    return out && !inside;
  },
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

function halfAt(st: Station[], s: number): number {
  let k = 1;
  while (k < st.length - 1 && st[k].s < s) k++;
  return mix(st[k - 1].half, st[k].half, (s - st[k - 1].s) / (st[k].s - st[k - 1].s));
}

/** A word laid along an arm: is a point inside a letter, and how high up the letters is it? */
type Ink = (s: number, w: number) => { ink: boolean; y: number };

/**
 * A word from `from` to `to` metres up the arm. `foot` and `top` give where the letters' feet and
 * tops lie across the arm (metres, for the beam's half width there); `height` is their nominal height.
 */
function word(text: string, face: Face, from: number, to: number, height: number, foot: (half: number) => number, top: (half: number) => number, st: Station[]): Ink {
  const advance = (to - from) / text.length;
  const width = advance / height - face.gap;
  return (s, w) => {
    const half = halfAt(st, s);
    const y = (w - foot(half)) / (top(half) - foot(half));
    if (y < 0 || y > 1 || s < from - height || s > to + height) return { ink: false, y };
    const along = s - from - face.lean * (y - 0.5) * height;
    const i = Math.floor(along / advance);
    if (i < 0 || i >= text.length) return { ink: false, y };
    const x = (along - i * advance) / height - face.gap / 2;
    return { ink: x >= 0 && x <= width && GLYPHS[text[i]](x, y, width, face), y };
  };
}

export interface Dot {
  s: number; // metres up the arm from the shaft end
  w: number; // metres across the arm, positive away from the throat opening
  r: number; // centre to corner
}

/** The main word on the right arm's front face, as dots. */
function mainDots(st: Station[], text: string): Dot[] {
  const length = st[st.length - 1].s;
  const from = ALONG[0] * length;
  const to = ALONG[1] * length;
  const height = halfAt(st, length / 2) * (OUTER + INNER);
  const inked = word(text, DISPLAY, from, to, height, (half) => OUTER * half, (half) => -INNER * half, st);
  const rowGap = (DOT_PITCH * Math.sqrt(3)) / 2;
  const rows = Math.ceil(Math.max(...st.map((x) => x.half)) / rowGap);
  const dots: Dot[] = [];
  // Row 0 runs up the beam's ridge; a dot there folds over it (see HEXAGON).
  for (let row = -rows; row <= rows; row++) {
    const w = row * rowGap;
    for (let s = from - height + (row & 1 ? DOT_PITCH / 2 : 0); s < to + height; s += DOT_PITCH) {
      if (s < 0.001 || s > length - 0.001) continue;
      const { ink, y } = inked(s, w);
      if (!ink) continue;
      // Towards the head the bridge grows out of the arm's inner side: the letters stop short of it.
      const clear = Math.min(1, Math.max(0, (s / length - BRIDGE_FROM) / (1 - BRIDGE_FROM)));
      if (w - DOT_RADIUS < -halfAt(st, s) * mix(INNER, 0.22, clear)) continue;
      const fade = Math.min(1, Math.max(0, (1 - y) / 0.55));
      dots.push({ s, w, r: DOT_RADIUS * mix(DOT_MIN, 1, fade * fade * (3 - 2 * fade)) });
    }
  }
  return dots;
}

export interface Stripe {
  w: number;
  half: number; // half the stripe's width
  from: number; // metres up the arm from the shaft end
  to: number;
}

/** Where the small word lies on the other arm: along it, and across it (positive: outwards). */
function smallBox(st: Station[], text: string): { from: number; to: number; foot: number; top: number } {
  const length = st[st.length - 1].s;
  const from = SMALL_FROM * length;
  const to = from + text.length * (SMALL_WIDTH + SMALL.gap) * SMALL_HEIGHT;
  const foot = -0.3 * halfAt(st, (from + to) / 2);
  return { from, to, foot, top: foot + SMALL_HEIGHT };
}

/** The small word, as solid stripes running up the other arm; its letter tops face outwards. */
function smallStripes(st: Station[], text: string): Stripe[] {
  const box = smallBox(st, text);
  const inked = word(text, SMALL, box.from, box.to, SMALL_HEIGHT, () => box.foot, () => box.top, st);
  const edge = (w: number, out: number, ink: number): number => {
    for (let i = 0; i < 12; i++) {
      const m = (out + ink) / 2;
      if (inked(m, w).ink) ink = m; else out = m;
    }
    return ink;
  };
  const STEP = 0.00015;
  const stripes: Stripe[] = [];
  for (let w = box.foot + SMALL_PITCH / 2; w < box.top; w += SMALL_PITCH) {
    let start: number | null = null;
    for (let s = box.from - SMALL_HEIGHT; s <= box.to + SMALL_HEIGHT; s += STEP) {
      const { ink } = inked(s, w);
      if (ink && start === null) start = edge(w, s - STEP, s);
      else if (!ink && start !== null) {
        const end = edge(w, s, s - STEP);
        if (end - start > 0.0002) stripes.push({ w, half: SMALL_PITCH / 2, from: start, to: end });
        start = null;
      }
    }
  }
  return stripes;
}

/** The fade on the other arm: square dots, largest at the shaft, gone by `FADE_TO`; none under the small word. */
function fadeDots(st: Station[], small: string | undefined): Dot[] {
  const length = st[st.length - 1].s;
  const box = small ? smallBox(st, small) : null;
  const dots: Dot[] = [];
  const rows = Math.ceil(Math.max(...st.map((x) => x.half)) / FADE_PITCH);
  for (let row = -rows; row < rows; row++) {
    const w = (row + 0.5) * FADE_PITCH; // no row on the beam's ridge
    for (let s = 0.004; s < FADE_TO * length; s += FADE_PITCH) {
      if (Math.abs(w) > halfAt(st, s) * 0.86) continue;
      const m = 0.0012;
      if (box && s > box.from - m - SMALL_HEIGHT * 0.2 && s < box.to + m + SMALL_HEIGHT * 0.2 && w > box.foot - m && w < box.top + m) continue;
      const size = 1 - s / (FADE_TO * length);
      dots.push({ s, w, r: (FADE_PITCH / 2) * mix(0.18, 0.92, size) });
    }
  }
  return dots;
}

/** Where the main word's dots lie on the right arm's front face; none without `paint.lettering`. */
export function letteringDots(spec: RacquetSpec, layout: Layout): Dot[] {
  const text = spec.paint.lettering?.text;
  return text ? mainDots(stations(spec, layout), text) : [];
}

// Corners of a dot as (across, along). Two of a hexagon's lie on the dot's own line up the arm and
// the triangles fan out from one of those, so a dot sitting on the beam's ridge folds over it.
const HEXAGON = [0, 1, 2, 3, 4, 5].map((i) => [Math.cos(Math.PI / 2 + (i * Math.PI) / 3), Math.sin(Math.PI / 2 + (i * Math.PI) / 3)]);
const SQUARE = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

/**
 * Adds the lettering to a painted frame (after `applyPaint`): the main word's dots on the right
 * arm, the small word and the fade on the left, and all of it again on the back, turned half round
 * the handle. Nothing else in the frame moves.
 */
export function applyLettering(frame: THREE.BufferGeometry, spec: RacquetSpec, layout: Layout): void {
  const lettering = spec.paint.lettering;
  if (!lettering) return;
  const st = stations(spec, layout);
  const position: number[] = [], normal: number[] = [], color: number[] = [], index: number[] = [];
  const base = frame.getAttribute('position').count;
  /** One flat piece: corners as (s, w), in order round it. `arm` is 1 for the right arm, -1 for the left. */
  const piece = (corners: Array<[number, number]>, arm: number, turn: number, rgb: [number, number, number]) => {
    const first = base + position.length / 3;
    for (const [s, w] of corners) {
      const { p, n } = surface(st, s, w, LETTER_LIFT);
      position.push(arm * turn * p.x, p.y, turn * p.z);
      normal.push(arm * turn * n.x, n.y, turn * n.z);
      color.push(...rgb);
    }
    // (w, s) runs like (x, y) seen from the front of the right arm; the left arm is its mirror image.
    for (let i = 1; i < corners.length - 1; i++) {
      if (arm === 1) index.push(first, first + i, first + i + 1);
      else index.push(first, first + i + 1, first + i);
    }
  };
  const dot = (d: Dot, shape: number[][], arm: number, turn: number, rgb: [number, number, number]) =>
    piece(shape.map(([across, along]) => [d.s + d.r * along, d.w + d.r * across]), arm, turn, rgb);

  const ink = hexToLinear(lettering.color);
  const main = mainDots(st, lettering.text);
  const small = lettering.small ? smallStripes(st, lettering.small) : [];
  const fade = lettering.fade ? fadeDots(st, lettering.small) : [];
  const ground = lettering.fade ? hexToLinear(lettering.fade) : ink;
  for (const turn of [1, -1]) { // -1: half a turn about the handle's axis, onto the back
    for (const d of main) dot(d, HEXAGON, 1, turn, ink);
    for (const d of fade) dot(d, SQUARE, -1, turn, ground);
    for (const stripe of small) {
      // The frame's surface is straight between its rings, so a stripe only bends where it crosses one.
      const stops = [stripe.from, ...st.map((x) => x.s).filter((s) => s > stripe.from + 1e-4 && s < stripe.to - 1e-4), stripe.to];
      for (let i = 0; i < stops.length - 1; i++) {
        piece([[stops[i], stripe.w - stripe.half], [stops[i], stripe.w + stripe.half], [stops[i + 1], stripe.w + stripe.half], [stops[i + 1], stripe.w - stripe.half]], -1, turn, ink);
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
