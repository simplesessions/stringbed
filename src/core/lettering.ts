import * as THREE from 'three';
import { hexToLinear } from './color';
import { isFine, tessellationOf } from './detail';
import { armRings, findJunction, forkSection, frameContext, hoopRings, shaftRings, SHAFT_CLEARANCE, type Ring } from './frame';
import { projectWord, solidWord } from './solid-lettering';
import type { Layout } from './layout';
import type { Vec2 } from './outline';
import { beamSectionLoop } from './section';
import type { RacquetSpec } from './spec';

// ---------------------------------------------------------------------------------------------
// Model-name lettering on the throat (`paint.lettering`), the owner's one exception to the
// "no wordmarks" rule: the model name only, never a maker's logo or name.
//
// Laid out as on the frames that carry it. The main word starts on the shaft just above the grip
// and runs up the right arm, reading towards the head with the letter tops towards the throat
// opening. Its letters are taller than the beam is wide, so the beam's edges crop them; they are
// solid at the foot (the outer edge) and break up into a halftone of shrinking dots towards the
// tops. Optionally a second, small word (`small`) stands on the shaft beside the first letter, and
// a fade of small squares (`fade`) runs up the other side from the shaft.
// Everything lies a hair above the paint, on the front of the racquet and again on the back (the
// same decal turned half round the handle), so each face shows it once. The letterforms are our
// own block capitals, drawn here as inside/outside tests; no font is used.
// ---------------------------------------------------------------------------------------------

/** How far the lettering stands off the paint: enough not to flicker against it, too little to see. */
export const LETTER_LIFT = 0.0002;
/** The collar hides this much of the shaft above the grip. */
const COLLAR_COVER = 0.0095;
/** The main word ends this share of the way up the arm. */
const MAIN_TO = 0.69;
/** Where its letters' feet and tops would lie, in beam half widths from the centre line: outside the beam. */
const FOOT = 1.12;
const TOP = 0.96;
/** What the beam shows of them, in half widths: out towards the outer edge, in towards the inner. */
const OUTER = 0.93;
const INNER = 0.86;
/** Share of the arm's length above which the bridge crowds its inner side. */
const BRIDGE_FROM = 0.5;
/** The letters are solid up to this share of their height, a halftone above it. */
const SOLID = 0.49;
/** The solid part is stripes this far apart, edge to edge; the halftone's dots, centre to centre. */
const STRIPE_PITCH = 0.0005;
export const DOT_PITCH = 0.00118;

/** The small word: its height, how far it stands from the shaft's centre line, its stripes' pitch. */
const SMALL_HEIGHT = 0.0034;
const SMALL_IN = 0.0008;
const SMALL_PITCH = 0.0003;
/** The fade: squares from the shaft up to this share of the arm, shrinking as they go. */
const FADE_TO = 0.31;
const FADE_PITCH = 0.0018;

/** A way of drawing letters: stroke weights and spacing, all in letter heights. */
interface Face {
  stem: number; // upright strokes
  bar: number; // level strokes
  gap: number; // between letters
  lean: number; // how far the top of a letter runs ahead of its foot
}
/** Wide and heavy, for a word stretched along an arm. */
const DISPLAY: Face = { stem: 0.5, bar: 0.27, gap: 0.23, lean: 0.46 };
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
  D: (x, y, w, f) => {
    const cap = (inset: number, bar: number) => x < w / 2
      ? y >= bar && y <= 1 - bar
      : rounded(x, y, w / 2, 0.5, w / 2 - inset, 0.5 - bar);
    return cap(0, 0) && (x < f.stem || !cap(f.stem, f.bar));
  },
  I: (x, _y, w, f) => Math.abs(x - w / 2) < f.stem * 0.64,
  N: (x, y, w, f) => x < f.stem || x > w - f.stem || Math.abs(x - (w - f.stem) * (1 - y) - f.stem / 2) < f.stem * 0.74,
  V: (x, y, w, f) => Math.abs(Math.abs(x - w / 2) - (w - f.stem) * y / 2) <= f.stem * 0.55,
  Z: (x, y, w, f) => y < f.bar || y > 1 - f.bar || Math.abs(x / w - y) < f.bar * 0.78,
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
  u: number;
  s: number; // metres up the arm's centreline from the fork; negative down the shaft
  c: Vec2;
  n: Vec2; // in-plane unit normal, away from the throat opening
  half: number; // half the beam's in-plane width
  top: Vec2[]; // the section's front half, (offset from c along n, z), by rising offset
}

/** The right arm, fork to head, and under it the right half of the shaft, both as the frame builds them. */
interface Throat {
  arm: Station[];
  shaft: Station[];
  length: number; // of the arm
  floor: number; // lowest s the collar leaves showing
}

function stations(spec: RacquetSpec, rings: Ring[], ctx?: ReturnType<typeof frameContext>): Station[] {
  const detail = tessellationOf(spec);
  const profile = spec.geometry.beam.profile;
  let s = 0;
  return rings.map((r, i) => {
    if (i > 0) s += Math.hypot(r.c.x - rings[i - 1].c.x, r.c.y - rings[i - 1].c.y);
    const loop = ctx ? forkSection(ctx, r) : beamSectionLoop(profile, r.thickness, r.radial, detail);
    const top = loop.points.filter(p => p.y >= 0).sort((a, b) => a.x - b.x || b.y - a.y)
      .filter((p, i, all) => !i || p.x - all[i - 1].x > 1e-9);
    return { u: r.u, s, c: r.c, n: { x: -r.t.y, y: r.t.x }, half: r.radial / 2, top };
  });
}

function throatOf(spec: RacquetSpec, layout: Layout, ctx = frameContext(spec, layout), hoop = hoopRings(ctx, findJunction(ctx))): Throat {
  const junction = hoop[hoop.length - 1];
  const rings: Ring[] = [junction, ...armRings(ctx, junction)].reverse();
  const detail = tessellationOf(spec);
  const profile = spec.geometry.beam.profile;
  const arm = stations(spec, rings, ctx);
  const s = arm[arm.length - 1].s;
  // The shaft is one section stretched to hold both arms: flat across the middle, then the
  // section's own outer half. Seen from the right arm's centre line, the flat runs in to the
  // racquet's centre line.
  const half = ctx.armR / 2;
  const shaft = shaftRings(ctx).map((r) => {
    const outer = beamSectionLoop(profile, r.thickness, ctx.armR, detail).points.filter((p) => p.y >= 0 && p.x > 0).sort((a, b) => a.x - b.x);
    const clearance = isFine(spec) ? 0 : SHAFT_CLEARANCE;
    const top = [{ x: -half, y: r.thickness / 2 }, { x: clearance, y: r.thickness / 2 }, ...outer.map((p) => ({ x: p.x + clearance, y: p.y }))];
    return { u: r.u, s: r.c.y - ctx.apex.y, c: { x: half, y: r.c.y }, n: { x: 1, y: 0 }, half, top };
  });
  return { arm, shaft, length: s, floor: layout.gripTopY + COLLAR_COVER - ctx.apex.y };
}

/** Height and slope of a section's front face at an offset. */
function faceAt(top: Vec2[], x: number): { z: number; slope: number } {
  let i = 1;
  while (i < top.length - 1 && top[i].x < x) i++;
  const a = top[i - 1], b = top[i];
  const slope = (b.y - a.y) / (b.x - a.x);
  return { z: a.y + slope * (x - a.x), slope };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * The frame's front surface, as the mesh has it (straight between rings and between section
 * points), `lift` above it. Measure s along the selected path and w across the beam,
 * positive towards the outside edge.
 */
function surface(st: Station[], s: number, w: number, lift: number): { p: THREE.Vector3; n: THREE.Vector3 } {
  let k = 1;
  while (k < st.length - 1 && st[k].s < s) k++;
  const a = st[k - 1], b = st[k];
  const f = (s - a.s) / (b.s - a.s);
  const xi = w / mix(a.half, b.half, f); // the same share of the width on both rings: one mesh strip
  const fa = faceAt(a.top, xi * a.half);
  const fb = faceAt(b.top, xi * b.half);
  const nx = mix(a.n.x, b.n.x, f), ny = mix(a.n.y, b.n.y, f);
  const slope = mix(fa.slope, fb.slope, f);
  const n = new THREE.Vector3(-slope * nx, -slope * ny, 1).normalize();
  const p = new THREE.Vector3(
    mix(a.c.x + a.n.x * xi * a.half, b.c.x + b.n.x * xi * b.half, f),
    mix(a.c.y + a.n.y * xi * a.half, b.c.y + b.n.y * xi * b.half, f),
    mix(fa.z, fb.z, f),
  ).addScaledVector(n, lift);
  return { p, n };
}

function halfAt(t: Throat, s: number): number {
  const st = t.arm;
  if (s <= 0) return st[0].half;
  let k = 1;
  while (k < st.length - 1 && st[k].s < s) k++;
  return mix(st[k - 1].half, st[k].half, (s - st[k - 1].s) / (st[k].s - st[k - 1].s));
}

/** A word laid along the throat: is a point inside a letter, and how high up the letters is it? */
type Ink = (s: number, w: number) => { ink: boolean; y: number };

/**
 * A word from `from` to `to` metres up from the fork. `foot` and `top` give where the letters' feet
 * and tops lie across the beam (metres, for its half width there); `height` is their nominal height.
 */
function word(text: string, face: Face, from: number, to: number, height: number, foot: (half: number) => number, top: (half: number) => number, t: Throat): Ink {
  // Give the narrow I its own advance so DRIVE reads as a continuous word.
  const narrow = text.indexOf('I');
  const advance = (to - from) / (text.length - (narrow < 0 ? 0 : 0.55));
  const width = advance / height - face.gap;
  return (s, w) => {
    const half = halfAt(t, s);
    const y = (w - foot(half)) / (top(half) - foot(half));
    if (y < 0 || y > 1) return { ink: false, y };
    const along = s - from - face.lean * (y - 0.5) * height;
    const after = narrow >= 0 && along >= (narrow + 0.45) * advance;
    const i = Math.floor(along / advance + (after ? 0.55 : 0));
    if (i < 0 || i >= text.length) return { ink: false, y };
    const x = (along - (i - (after ? 0.55 : 0)) * advance) / height - face.gap / 2;
    const wGlyph = i === narrow ? width - 0.55 * advance / height : width;
    return { ink: x >= 0 && x <= wGlyph && GLYPHS[text[i]](x, y, wGlyph, face), y };
  };
}

export interface Dot {
  s: number; // metres up from the fork (negative: on the shaft)
  w: number; // metres across from the arm's centre line, positive away from the throat opening
  r: number; // centre to corner
}
export interface Stripe {
  w: number;
  half: number; // half the stripe's width
  from: number;
  to: number;
  /** How much further up the throat each end is on the stripe's +w edge than on its -w edge: the ends follow the letter's outline. */
  skew: [number, number];
}
/** The lettering on the front of the racquet. `main`, `dots` and `small` are on the right side, `fade` on the left. */
export interface Lettering {
  main: Stripe[]; // the solid part of the main word
  dots: Dot[]; // its halftone
  small: Stripe[];
  fade: Dot[];
}

/** Stripes covering where `inked` holds, on rows `pitch` apart between `lo` and `hi`. */
function stripes(inked: (s: number, w: number) => boolean, pitch: number, lo: number, hi: number, from: number, to: number): Stripe[] {
  const edge = (w: number, out: number, ink: number): number => {
    for (let i = 0; i < 12; i++) {
      const m = (out + ink) / 2;
      if (inked(m, w)) ink = m; else out = m;
    }
    return ink;
  };
  const STEP = 0.00015;
  const found: Stripe[] = [];
  // Rows lie either side of multiples of the pitch, so none lies across the beam's ridge (w = 0).
  for (let row = Math.floor(lo / pitch); row * pitch < hi; row++) {
    const w = (row + 0.5) * pitch;
    let start: number | null = null;
    for (let s = from - STEP; s <= to + 2 * STEP; s += STEP) {
      const ink = s >= from && s <= to && inked(s, w);
      if (ink && start === null) start = edge(w, s - STEP, s);
      else if (!ink && start !== null) {
        const end = edge(w, s, s - STEP);
        if (end - start > 0.0002) {
          // Slant each end to where the outline crosses the stripe's two edges, if it crosses them nearby.
          const slant = (at: number, dir: number): number => {
            const e = [-1, 1].map((k) => {
              const wk = w + k * pitch * 0.49;
              const [out, ink] = [at - dir * pitch, at + dir * pitch];
              return inked(ink, wk) && !inked(out, wk) ? edge(wk, out, ink) : at;
            });
            return e[1] - e[0];
          };
          found.push({ w, half: pitch / 2, from: start, to: end, skew: [slant(start, 1), slant(end, -1)] });
        }
        start = null;
      }
    }
  }
  return found;
}

/** Where the small word stands on the shaft: beside the main word's first letter, on the centre-line side. */
function smallBox(t: Throat, text: string) {
  const half = t.shaft[0].half;
  const from = t.floor + 0.002;
  const to = Math.min(-0.002, from + text.length * (SMALL_WIDTH + SMALL.gap) * SMALL_HEIGHT);
  const top = -half + SMALL_IN;
  return { from, to, top, foot: top + SMALL_HEIGHT };
}

function layOut(t: Throat, l: NonNullable<RacquetSpec['paint']['lettering']>): Lettering {
  if (l.text === 'DRIVE' || l.text === 'EZONE') {
    const main = l.text === 'DRIVE'
      ? solidWord(l.text, t.floor + .005, t.length * .64, .00495)
      : solidWord(l.text, t.length * .075, t.length * .48, .0034);
    return { main, dots: [], small: [], fade: [] };
  }
  const from = t.floor + 0.001;
  const to = MAIN_TO * t.length;
  const height = t.shaft[0].half * (FOOT + TOP);
  const letters = word(l.text, DISPLAY, from, to, height, (half) => FOOT * half, (half) => -TOP * half, t);
  const box = l.small ? smallBox(t, l.small) : null;
  /** The main word, cropped to what the beam shows: `r` keeps a dot of that radius whole. */
  const shown = (s: number, w: number, r = 0): { ink: boolean; y: number } => {
    const hit = letters(s, w);
    if (!hit.ink) return hit;
    const half = halfAt(t, s);
    // Towards the head the bridge grows out of the arm's inner side: the letters stop short of it.
    const inner = half * mix(INNER, 0.22, clamp01((s / t.length - BRIDGE_FROM) / (1 - BRIDGE_FROM)));
    if (w + r > OUTER * half || w - r < -inner) return { ink: false, y: hit.y };
    if (box && s - r < box.to + 0.0015 && w - r < box.foot + 0.0012) return { ink: false, y: hit.y };
    return hit;
  };
  const widest = t.shaft[0].half;
  const main = stripes((s, w) => { const h = shown(s, w); return h.ink && h.y < SOLID; }, STRIPE_PITCH, -widest, widest, from, to);

  const dots: Dot[] = [];
  const rowGap = (DOT_PITCH * Math.sqrt(3)) / 2;
  for (let row = -Math.ceil(widest / rowGap); row * rowGap < widest; row++) {
    const w = (row + 0.5) * rowGap;
    for (let s = from + (row & 1 ? DOT_PITCH / 2 : 0); s < to; s += DOT_PITCH) {
      const y = letters(s, w).y;
      if (y < SOLID) continue;
      const r = DOT_PITCH * 0.55 * mix(1, 0.28, clamp01((y - SOLID) / (0.97 - SOLID)));
      if (Math.abs(s) < r + 1e-4 || !shown(s, w, r).ink) continue; // keep each dot on one sweep
      dots.push({ s, w, r });
    }
  }

  let small: Stripe[] = [];
  if (l.small && box) {
    const inked = word(l.small, SMALL, box.from, box.to, SMALL_HEIGHT, () => box.foot, () => box.top, t);
    small = stripes((s, w) => inked(s, w).ink, SMALL_PITCH, box.top, box.foot, box.from - SMALL_HEIGHT, box.to + SMALL_HEIGHT)
      .filter((x) => x.to < -0.0005);
  }

  const fade: Dot[] = [];
  if (l.fade) {
    const end = FADE_TO * t.length;
    for (let row = -Math.ceil(widest / FADE_PITCH); row * FADE_PITCH < widest; row++) {
      const w = (row + 0.5) * FADE_PITCH;
      for (let s = t.floor + 0.0015; s < end; s += FADE_PITCH) {
        const r = (FADE_PITCH / 2) * mix(0.78, 0.14, clamp01((s - t.floor) / (end - t.floor)));
        if (Math.abs(s) < r + 1e-4 || Math.abs(w) + r > halfAt(t, s) * 0.88) continue;
        fade.push({ s, w, r });
      }
    }
  }
  return { main, dots, small, fade };
}

/** Where the lettering lies (see `Lettering`); null without `paint.lettering`. */
export function letteringOf(spec: RacquetSpec, layout: Layout): Lettering | null {
  const l = spec.paint.lettering;
  return l ? layOut(throatOf(spec, layout), l) : null;
}

// A four-corner dot costs two triangles. Scale it to match the area of the
// old inscribed hexagon so the halftone holds its brightness at a distance.
const SQUARE = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

const DOT = SQUARE.map(([x, y]) => [x * 0.806, y * 0.806]);

/**
 * Adds the lettering to a painted frame (after `applyPaint`): the words on the right side, the
 * fade on the left, and all of it again on the back, turned half round the handle. Nothing else in
 * the frame moves.
 */
export function applyLettering(frame: THREE.BufferGeometry, spec: RacquetSpec, layout: Layout): void {
  const lettering = spec.paint.lettering;
  const shoulders = spec.paint.shoulderFade;
  if (!lettering && !shoulders) return;
  const ctx = frameContext(spec, layout);
  const hoop = hoopRings(ctx, findJunction(ctx));
  const t = throatOf(spec, layout, ctx, hoop);

  const position: number[] = [], normal: number[] = [], color: number[] = [], index: number[] = [];
  const base = frame.getAttribute('position').count;
  // The inside of the fork changes shape between rings. Interpolating the
  // section heights there can bury dots in the diagonal of a mesh quad.
  // Only gather nearby triangles once, while generating the halftone.
  const fork: THREE.Triangle[] = [];
  if (lettering?.text === 'AERO' && isFine(spec)) {
    const pos = frame.attributes.position, ids = frame.index!.array;
    const point = (i: number) => new THREE.Vector3().fromBufferAttribute(pos, ids[i]);
    for (let i = 0; i < ids.length; i += 3) {
      const a = point(i);
      if (a.z < 0 || Math.abs(a.y - ctx.apex.y) > .045) continue;
      fork.push(new THREE.Triangle(a, point(i + 1), point(i + 2)));
    }
  }
  const ray = new THREE.Ray(), hit = new THREE.Vector3();
  /** One flat piece: corners as (s, w), in order round it. `side` is 1 for the right of the racquet, -1 for the left. */
  const piece = (corners: number[][], path: Station[], side: number, turn: number, rgb: [number, number, number]) => {
    const first = base + position.length / 3;
    for (const [s, w] of corners) {
      const { p, n } = surface(path, s, w, LETTER_LIFT);
      if (fork.length && path === t.arm && s < .032 && w <= 0) {
        p.x *= side;
        n.x *= side;
        ray.origin.copy(p).addScaledVector(n, .002);
        ray.direction.copy(n).negate();
        for (const { a, b, c } of fork) {
          if (ray.intersectTriangle(a, b, c, true, hit)) {
            p.copy(hit).addScaledVector(n, LETTER_LIFT);
            break;
          }
        }
        p.x *= side;
        n.x *= side;
      }
      position.push(side * turn * p.x, p.y, turn * p.z);
      normal.push(side * turn * n.x, n.y, turn * n.z);
      color.push(...rgb);
    }
    // (w, s) runs like (x, y) seen from the front on the right side; the left is its mirror image.
    for (let i = 1; i < corners.length - 1; i++) {
      if (side === 1) index.push(first, first + i, first + i + 1);
      else index.push(first, first + i + 1, first + i);
    }
  };
  const dot = (d: Dot, shape: number[][], side: number, turn: number, rgb: [number, number, number]) =>
    piece(shape.map(([across, along]) => [d.s + d.r * along, d.w + d.r * across]), d.s < 0 ? t.shaft : t.arm, side, turn, rgb);
  const stripe = (x: Stripe, side: number, turn: number, rgb: [number, number, number]) => {
    // The frame's surface is straight between its rings, so a stripe only bends where it crosses one.
    const rings = [...t.shaft, ...t.arm].map((r) => r.s).filter((s) => s > x.from + 1e-4 && s < x.to - 1e-4);
    const stops = [x.from, ...new Set(rings), x.to].sort((a, b) => a - b);
    for (let i = 0; i < stops.length - 1; i++) {
      const [a, b] = [stops[i], stops[i + 1]];
      // Only the stripe's own two ends slant; where it is cut at a ring it is cut square.
      const da = i === 0 ? x.skew[0] / 2 : 0;
      const db = i === stops.length - 2 ? x.skew[1] / 2 : 0;
      const below = (a + b) / 2 < 0;
      // Keep each piece on its own sweep, including on capped standard frames.
      const keep = (s: number) => (below ? Math.min(s, -1e-6) : Math.max(s, 0.00002));
      piece([[keep(a - da), x.w - x.half], [keep(a + da), x.w + x.half], [keep(b + db), x.w + x.half], [keep(b - db), x.w - x.half]], below ? t.shaft : t.arm, side, turn, rgb);
    }
  };

  // Tapered rows of silver squares on both shoulders. Follow the actual polygonal
  // surface and leave the ridge clear. Keep this independent of the model name.
  if (shoulders) {
    const path = stations(spec, hoop.reverse());
    const length = path[path.length - 1].s;
    const silver = hexToLinear(shoulders);
    const pitch = 0.0024;
    for (const turn of [1, -1]) {
      for (const side of [1, -1]) {
        for (const row of [-2, -1, 1, 2]) {
          const w = (row - Math.sign(row) / 2) * pitch;
          for (let i = 0; i < 25; i++) {
            const s = length * 0.48 + (i - 12 + row * 0.55) * pitch;
            const r = 0.00084 * (1 - Math.abs(i - 12) / 15);
            piece(SQUARE.map(([x, y]) => [s + r * y, w + r * x]), path, side, turn, silver);
          }
        }
      }
    }
  }
  if (lettering) {
    const laid = layOut(t, lettering);
    const ink = hexToLinear(lettering.color);
    const accent = lettering.accent ? hexToLinear(lettering.accent) : ink;
    const ground = lettering.fade ? hexToLinear(lettering.fade) : ink;
    if (lettering.text === 'DRIVE' || lettering.text === 'EZONE') {
      const coords = (p: THREE.Vector3, u: number) => {
        const x = Math.abs(p.x);
        if (u <= t.arm[0].u) return { s: p.y - ctx.apex.y, w: x - ctx.apex.x };
        let k = 1;
        while (k < t.arm.length - 1 && t.arm[k].u < u) k++;
        const a = t.arm[k - 1], b = t.arm[k];
        const f = clamp01((u - a.u) / (b.u - a.u));
        const w = (x - mix(a.c.x, b.c.x, f)) * mix(a.n.x, b.n.x, f)
          + (p.y - mix(a.c.y, b.c.y, f)) * mix(a.n.y, b.n.y, f);
        return { s: mix(a.s, b.s, f), w };
      };
      projectWord(frame, { position, normal, color, index }, laid.main, coords, ink, accent,
        lettering.text === 'DRIVE', t.length * .315, LETTER_LIFT);
    } else for (const turn of [1, -1]) {
      // Short slivers at the roots of the bridge, tapering towards the hoop.
      for (const side of [-1, 1]) {
        const a = t.length * 0.745, b = t.length * 0.855;
        const w = -0.002;
        piece([[a, w - 0.00055], [a, w + 0.00055], [b, w + 0.0001], [b, w - 0.0001]], t.arm, side, turn, ink);
      }
      for (const x of laid.main) stripe(x, 1, turn, ink);
      for (const d of laid.dots) dot(d, DOT, 1, turn, ink);
      for (const x of laid.small) stripe(x, 1, turn, ink);
      for (const d of laid.fade) dot(d, SQUARE, -1, turn, ground);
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
