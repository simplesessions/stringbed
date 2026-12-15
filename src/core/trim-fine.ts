import type * as THREE from 'three';
import { hexToLinear } from './color';
import { FINE, FINE_BUMPER_OUT } from './detail';
import { beamRadialAt, beamThicknessAt, bridgeRings, BRIDGE_U, paintSeams, U_JUNCTION } from './frame';
import type { Layout } from './layout';
import type { Vec2 } from './outline';
import { RawMesh } from './raw';
import type { RacquetSpec } from './spec';
import { CROSSES_Z, MAINS_Z, stringBed, stringLines } from './strings';
import { FIN_ANGLES, FIN_HALF_WIDTH, indexAtAngle, outerSection, PORT_DARKEN, rimAt, ringsBetween, trimContext, trimPaint, xAtZ, type PaintFn, type RimPoint, type TrimContext } from './trim';

// ---------------------------------------------------------------------------------------------
// Fine trim (`geometry.detail: "fine"`). Metres. The frame's tip sits FINE_BUMPER_OUT below the
// racquet's length (see `trimAllowance`), so nothing here may stand further than that off the
// frame in the string plane at the tip.
//
//   grommet strip: a raised band down the middle of the outer edge, the whole way round the hoop
//   bumper:        two rails either side of the strip over the top of the head; the strip runs in
//                  the channel between them, as the strings do on a real guard
//   collars:       a flared ring with a dark hole where each string comes out through the strip
//   barrels:       the tube each string leaves the frame through, on the inside of the hoop
// ---------------------------------------------------------------------------------------------
/** The strip stands this far off the frame's outer edge. */
const STRIP_OUT = 0.0005;
/** Half-width of the strip as a fraction of the beam's half-thickness, when the spec gives no `channel`. */
const DEFAULT_CHANNEL = 0.5;
/** The bumper's rails stand this far off the faces of the beam where they end. */
const BUMPER_FACE = 0.0006;
/** Each end of the bumper fades into the frame over this much rim. */
const BUMPER_TAPER = 0.016;
/** A rail never thins below this, so it does not lie in the frame's own surface. */
const BUMPER_MIN = 0.00004;
/** Walls start this far inside the surface they stand on, so no gap shows under them. */
const SINK = 0.0002;
/** The channel's walls stop this far below the top of the strip. */
const CHANNEL_TUCK = 0.0001;
/** Points across each rail of the bumper, and across the strip. */
const RAIL_POINTS = 7;
const STRIP_POINTS = 5;
/** Aero fins stand this much further off the faces than the rails. */
const FIN_FACE = 0.0008;

const SIDES = 10;
/** Barrel: outer radius, how far it shows past the frame, how far it runs into it, its chamfer. */
const BARREL_R = 0.0013;
const BARREL_SHOW = 0.0016;
const BARREL_SEAT = 0.001;
const BARREL_MAX = 0.006;
const BARREL_CHAMFER = 0.0003;
/** A string meeting the frame more obliquely than this (tangent of the angle off square) gets no barrel. */
const BARREL_MAX_SLOPE = 4;
/** Collar: foot and top radius, hole radius, height over the strip, depth of the hole's floor. */
const COLLAR_FOOT = 0.0019;
const COLLAR_TOP = 0.0015;
const COLLAR_HOLE = 0.0008;
const COLLAR_HEIGHT = 0.0003;
const COLLAR_FLOOR = 0.00003;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
type V3 = [number, number, number];

/** The part of a z-ascending polyline between z0 and z1, its ends cut exactly there. */
function between(points: Vec2[], z0: number, z1: number): Vec2[] {
  return [{ x: xAtZ(points, z0), y: z0 }, ...points.filter((p) => p.y > z0 + 1e-9 && p.y < z1 - 1e-9), { x: xAtZ(points, z1), y: z1 }];
}

/** `n` points evenly spaced along a polyline, ends included: the same count whatever the section. */
function resample(poly: Vec2[], n: number): Vec2[] {
  const arc = [0];
  for (let i = 1; i < poly.length; i++) arc.push(arc[i - 1] + Math.hypot(poly[i].x - poly[i - 1].x, poly[i].y - poly[i - 1].y));
  const total = arc[arc.length - 1];
  const out: Vec2[] = [];
  let j = 1;
  for (let k = 0; k < n; k++) {
    const target = (total * k) / (n - 1);
    while (j < poly.length - 1 && arc[j] < target) j++;
    const span = arc[j] - arc[j - 1];
    const t = span > 0 ? Math.min(1, Math.max(0, (target - arc[j - 1]) / span)) : 0;
    out.push({ x: lerp(poly[j - 1].x, poly[j].x, t), y: lerp(poly[j - 1].y, poly[j].y, t) });
  }
  return out;
}

/** One ring of a sweep: where it sits on the rim and its section as runs, each (radial from the inner edge, z). */
interface RunRing { p: RimPoint; runs: Vec2[][]; colour?: readonly number[] }

/**
 * Sweep sections made of runs along the rim. A run is smooth along itself; two runs never share
 * vertices, so the edge between them is crisp. Every ring must have the same runs, point for point.
 * The rings run clockwise seen from the front, the sections outward-facing as `outerSection` gives them.
 */
function sweepRuns(m: RawMesh, rings: RunRing[]): void {
  let prev: number[][] | null = null;
  for (const { p, runs, colour } of rings) {
    const rows = runs.map((run) =>
      run.map((s) => {
        const v = m.vertex(p.x + p.nx * s.x, p.y + p.ny * s.x, s.y);
        if (colour) m.colour(colour[0], colour[1], colour[2]);
        return v;
      }),
    );
    if (prev) {
      rows.forEach((row, r) => {
        for (let j = 0; j + 1 < row.length; j++) {
          m.tri(prev![r][j], prev![r][j + 1], row[j]);
          m.tri(prev![r][j + 1], row[j + 1], row[j]);
        }
      });
    }
    prev = rows;
  }
}

/** Half-width of the strip (and of the bumper's channel) at frame coordinate u. */
const channelHalf = (spec: RacquetSpec, u: number) => ((spec.parts.grommets.channel ?? DEFAULT_CHANNEL) * beamThicknessAt(spec, u)) / 2;

/** The outer half of the hoop section at u as (radial from the inner edge, z), inflated by (ex, ez). */
function shell(spec: RacquetSpec, u: number, ex: number, ez: number): Vec2[] {
  const { points, centre } = outerSection(spec, u, ex, ez);
  return points.map((q) => ({ x: centre + q.x, y: q.y }));
}

/** The strip's section, `out` proud of the frame: a wall up from the frame, the band, a wall back down. */
function stripRuns(spec: RacquetSpec, u: number, out: number, cz = channelHalf(spec, u)): Vec2[][] {
  const frame = shell(spec, u, 0, 0);
  const top = shell(spec, u, out, 0);
  const band = resample(between(top, -cz, cz), STRIP_POINTS);
  return [
    [{ x: xAtZ(frame, -cz) - SINK, y: -cz }, band[0]],
    band,
    [band[band.length - 1], { x: xAtZ(frame, cz) - SINK, y: cz }],
  ];
}

/** The bumper's section at strength k (1 over the top, 0 where it has faded into the frame). */
function bumperRuns(spec: RacquetSpec, u: number, k: number, extraFace = 0): Vec2[][] {
  const t = beamThicknessAt(spec, u);
  const cz = channelHalf(spec, u);
  const ez = Math.max(BUMPER_MIN, BUMPER_FACE * k) + extraFace;
  const frame = shell(spec, u, 0, 0);
  // The rails are highest at the channel's edge: at full strength that edge stands FINE_BUMPER_OUT
  // over the frame's outer edge, which is what the racquet's length is measured to.
  const r = beamRadialAt(spec, u);
  // Inflating moves a point up the face as well as out, so the edge comes from a little lower down.
  const edge = xAtZ(frame, cz / (1 + ez / (t / 2))) - r / 2;
  const ex = (r / 2) * ((edge + BUMPER_MIN + k * (r / 2 + FINE_BUMPER_OUT - edge - BUMPER_MIN)) / edge - 1);
  const top = shell(spec, u, ex, ez);
  const lo = top[0];
  const hi = top[top.length - 1];
  const railLo = resample(between(top, lo.y, -cz), RAIL_POINTS);
  const railHi = resample(between(top, cz, hi.y), RAIL_POINTS);
  // The channel's walls drop to just under the top of the strip that runs between the rails.
  const floor = (z: number, rail: Vec2) => ({ x: Math.min(rail.x, xAtZ(frame, z) + STRIP_OUT - CHANNEL_TUCK), y: z });
  return [
    [{ x: lo.x, y: -t / 2 + SINK }, lo],
    railLo,
    [railLo[railLo.length - 1], floor(-cz, railLo[railLo.length - 1])],
    [floor(cz, railHi[0]), railHi[0]],
    railHi,
    [hi, { x: hi.x, y: t / 2 - SINK }],
  ];
}

/** Rim points up the left side, over the tip and down the right, f0 (near the tip) to f1 on each side. */
function overTheTop(tc: TrimContext, f1: number, gaps: number, seams: number[]): RimPoint[] {
  const right = ringsBetween(tc, 0, f1, gaps, 1, seams);
  const left = ringsBetween(tc, 0, f1, gaps, -1, seams).reverse();
  return [...left, ...right.slice(1)];
}

/** Arc length along the rim from the tip, at fractional index f. */
function arcAt(tc: TrimContext, f: number): number {
  const i = Math.min(tc.ctx.arc.length - 2, Math.floor(f));
  return lerp(tc.ctx.arc[i], tc.ctx.arc[i + 1], f - i);
}

/** Bumper guard: two rails over the top of the head (10 to 2 o'clock) with the string channel between them. */
export function buildFineBumper(spec: RacquetSpec, layout: Layout): THREE.BufferGeometry {
  const tc = trimContext(spec, layout);
  const paint = trimPaint(spec, 'bumper');
  const seams = paint ? paintSeams(spec) : [];
  const end = arcAt(tc, tc.fB);
  const m = new RawMesh();
  // Arc length from the tip, read back from u (the same on both sides).
  const arcOf = (p: RimPoint) => ((1 - p.u) * tc.sJ) / (1 - U_JUNCTION);
  const strength = (p: RimPoint) => {
    const k = Math.min(1, Math.max(0, (end - arcOf(p)) / BUMPER_TAPER));
    return k * k * (3 - 2 * k);
  };
  sweepRuns(m, overTheTop(tc, tc.fB, FINE.bumperGaps, seams).map((p) => ({ p, runs: bumperRuns(spec, p.u, strength(p)), colour: paint?.(p.u) })));
  if (spec.geometry.features.includes('aero-fins')) {
    const half = FIN_HALF_WIDTH / (tc.ctx.arc[1] - tc.ctx.arc[0]); // outline samples are evenly spaced
    for (const angle of FIN_ANGLES) {
      const f = indexAtAngle(tc.ctx, angle);
      for (const side of [1, -1] as const) {
        const pts = [f - half, f, f + half].map((q) => rimAt(tc.ctx, Math.max(0, q), side, tc.sJ));
        if (side === -1) pts.reverse(); // keep the sweep clockwise
        sweepRuns(m, pts.map((p, i) => ({ p, runs: bumperRuns(spec, p.u, strength(p), i === 1 ? FIN_FACE : 0), colour: paint?.(p.u) })));
      }
    }
  }
  return m.build();
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** A triangle wound to face away from `inside` (or toward it). */
function face(m: RawMesh, a: number, b: number, c: number, inside: V3, away = true): void {
  const at = (i: number): V3 => [m.positions[3 * i], m.positions[3 * i + 1], m.positions[3 * i + 2]];
  const [pa, pb, pc] = [at(a), at(b), at(c)];
  const [e1, e2] = [sub(pb, pa), sub(pc, pa)];
  const n: V3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const out = sub([(pa[0] + pb[0] + pc[0]) / 3, (pa[1] + pb[1] + pc[1]) / 3, (pa[2] + pb[2] + pc[2]) / 3], inside);
  const outward = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] > 0;
  if (outward === away) m.tri(a, b, c);
  else m.tri(a, c, b);
}

/** Circles about an axis through `o` along the unit vector `d`; `a` and `b` are unit vectors square to it. */
class Lathe {
  constructor(private m: RawMesh, private o: V3, private d: V3, private a: V3, private b: V3, private colour: readonly number[]) {}

  point(s: number): V3 {
    return [this.o[0] + this.d[0] * s, this.o[1] + this.d[1] * s, this.o[2] + this.d[2] * s];
  }

  /** A ring of vertices of radius r, s along the axis, tinted by `shade`. */
  ring(s: number, r: number, shade = 1): number[] {
    const c = this.point(s);
    return Array.from({ length: SIDES }, (_, k) => {
      const phi = (2 * Math.PI * k) / SIDES;
      const [ca, sa] = [r * Math.cos(phi), r * Math.sin(phi)];
      const v = this.m.vertex(c[0] + this.a[0] * ca + this.b[0] * sa, c[1] + this.a[1] * ca + this.b[1] * sa, c[2] + this.a[2] * ca + this.b[2] * sa);
      this.m.colour(this.colour[0] * shade, this.colour[1] * shade, this.colour[2] * shade);
      return v;
    });
  }

  /** The band between two rings, facing away from (or toward) the axis point `inside` along it. */
  band(r0: number[], r1: number[], inside: number, away = true): void {
    const ref = this.point(inside);
    for (let k = 0; k < SIDES; k++) {
      const k1 = (k + 1) % SIDES;
      face(this.m, r0[k], r0[k1], r1[k], ref, away);
      face(this.m, r0[k1], r1[k1], r1[k], ref, away);
    }
  }

  /** A disc closing a ring at s, facing away from the axis point `inside`. */
  disc(ring: number[], s: number, inside: number, shade = 1): void {
    const c = this.point(s);
    const centre = this.m.vertex(c[0], c[1], c[2]);
    this.m.colour(this.colour[0] * shade, this.colour[1] * shade, this.colour[2] * shade);
    const ref = this.point(inside);
    for (let k = 0; k < SIDES; k++) face(this.m, centre, ring[k], ring[(k + 1) % SIDES], ref);
  }
}

/**
 * Barrel: the grommet's tube where a string leaves the frame. `end` is the string's end on the
 * inside of the hoop, `into` the unit direction it runs on into the frame, `slope` the tangent of
 * the angle between the string and square-on, which sets how much tube it takes to clear the beam.
 */
function barrel(m: RawMesh, end: V3, into: V3, slope: number, hole: number, colour: readonly number[]): void {
  if (!(slope <= BARREL_MAX_SLOPE)) return;
  const a: V3 = [into[1], -into[0], 0];
  const lathe = new Lathe(m, end, into, a, [0, 0, 1], colour);
  const lip = -Math.min(BARREL_MAX, BARREL_SHOW + BARREL_R * slope);
  const seat = Math.min(BARREL_MAX, BARREL_SEAT + BARREL_R * slope);
  // Mouth (flat), chamfer and wall. The string fills the hole, so the mouth closes onto it.
  lathe.band(lathe.ring(lip, hole), lathe.ring(lip, BARREL_R - BARREL_CHAMFER), lip + 0.001);
  const rings = [lathe.ring(lip, BARREL_R - BARREL_CHAMFER), lathe.ring(lip + BARREL_CHAMFER, BARREL_R), lathe.ring(seat, BARREL_R)];
  lathe.band(rings[0], rings[1], 0);
  lathe.band(rings[1], rings[2], 0);
}

/** Collar: the grommet's flared head on the outside of the frame, with the hole the string comes out of. */
function collar(m: RawMesh, at: V3, out: V3, scale: number, colour: readonly number[]): void {
  const a: V3 = [out[1], -out[0], 0];
  const lathe = new Lathe(m, at, out, a, [0, 0, 1], colour);
  const h = COLLAR_HEIGHT;
  lathe.band(lathe.ring(-SINK, COLLAR_FOOT * scale), lathe.ring(h, COLLAR_TOP * scale), -0.001);
  lathe.band(lathe.ring(h, COLLAR_TOP * scale), lathe.ring(h, COLLAR_HOLE * scale), -0.001);
  lathe.band(lathe.ring(h, COLLAR_HOLE * scale, PORT_DARKEN * 2), lathe.ring(COLLAR_FLOOR, COLLAR_HOLE * scale, PORT_DARKEN), h / 2, false);
  lathe.disc(lathe.ring(COLLAR_FLOOR, COLLAR_HOLE * scale, PORT_DARKEN), COLLAR_FLOOR, -0.001, PORT_DARKEN);
}

/** Fractional index of the right-half inner outline where x (upper or lower branch) or y equals the value. */
function indexWhere(tc: TrimContext, of: (p: Vec2) => number, value: number, from: number, to: number): number | null {
  const { inner } = tc.ctx;
  for (let i = from; i < to; i++) {
    const a = of(inner[i]);
    const b = of(inner[i + 1]);
    if ((a - value) * (b - value) <= 0 && a !== b) return i + (value - a) / (b - a);
  }
  return null;
}

/**
 * Grommets: the strip round the whole hoop, a collar on it at every hole and a barrel inside the
 * hoop at every string end. Always carries a `color` attribute (linear RGB): the grommet colour
 * (or the frame's paint on the strip, with `paint: "frame"`), darkened inside the holes.
 */
export function buildFineGrommets(spec: RacquetSpec, layout: Layout): THREE.BufferGeometry {
  const tc = trimContext(spec, layout);
  const paint: PaintFn | undefined = trimPaint(spec, 'grommets');
  const base = hexToLinear(spec.parts.grommets.color);
  const zones = (spec.parts.grommets.zones ?? []).map((z) => ({ ...z, rgb: hexToLinear(z.color) }));
  /** The grommets' own colour at u: the part's, or that of the last zone that covers it. */
  const tint = (u: number): readonly number[] => zones.reduce<readonly number[]>((c, z) => (u >= z.from && u <= z.to ? z.rgb : c), base);
  const seams = [...(paint ? paintSeams(spec) : []), ...zones.flatMap((z) => [z.from, z.to]).filter((u) => u > 0.001 && u < 0.999)].sort((a, b) => a - b);
  const m = new RawMesh();
  const fEnd = Math.floor(tc.fJ);
  const colourAt = (u: number) => paint?.(u) ?? tint(u);
  const path = overTheTop(tc, fEnd, FINE.grommetGaps, seams);
  sweepRuns(m, path.map((p) => ({ p, runs: stripRuns(spec, p.u, STRIP_OUT), colour: colourAt(p.u) })));
  // Each end, at the throat, is cut square: a wall from the top of the strip down into the frame.
  const cut = (p: RimPoint, out: number): RunRing => ({ p, runs: stripRuns(spec, p.u, out), colour: colourAt(p.u) });
  sweepRuns(m, [cut(path[0], -SINK), cut(path[0], STRIP_OUT)]);
  sweepRuns(m, [cut(path[path.length - 1], STRIP_OUT), cut(path[path.length - 1], -SINK)]);

  const bed = stringBed(spec, layout);
  const { mains, crosses } = stringLines(spec, layout, bed);
  const g = spec.parts.strings.gaugeMm / 1000;
  const hole = (g / 2) * 0.9;
  const D = 0.0005;
  let widest = 0;
  for (let i = 1; i < tc.ctx.inner.length; i++) if (tc.ctx.inner[i].x > tc.ctx.inner[widest].x) widest = i;
  const last = tc.ctx.inner.length - 1;

  /** Frame coordinate at rim index f; a string that ends on the bridge (no index, or past the junction) has the bridge's. */
  const uAt = (f: number | null) => (f === null || f > tc.fJ ? BRIDGE_U : rimAt(tc.ctx, f, 1, tc.sJ).u);
  /** A collar on the strip over rim index f, unless the string leaves below the strip's end. */
  const collarAt = (f: number | null, side: 1 | -1) => {
    if (f === null || f > fEnd) return;
    const p = rimAt(tc.ctx, f, side, tc.sJ);
    const r = beamRadialAt(spec, p.u) + STRIP_OUT;
    const scale = Math.min(1, channelHalf(spec, p.u) / (COLLAR_FOOT * 1.1));
    collar(m, [p.x + p.nx * r, p.y + p.ny * r, 0], [p.nx, p.ny, 0], scale, tint(p.u));
  };

  const throat = spec.parts.grommets.bridge;
  const throatTint = throat && hexToLinear(throat.color);
  // The centre mains share a short throat strip. Follow the inset bridge itself,
  // including its bevel, so the strip stays seated on narrower beams too.
  if (throat && throatTint) {
    const centre = mains.filter((_, i) => Math.abs(i - (mains.length - 1) / 2) < throat.mains / 2);
    const halfWidth = Math.max(0, ...centre.map((l) => Math.abs(l.at))) + 0.01;
    const bridge = bridgeRings(tc.ctx, tc.fJ);
    const run = (r: typeof bridge[number], out: number): RunRing => {
      const nx = -r.t.y, ny = r.t.x;
      const p = { x: r.c.x - nx * r.radial / 2, y: r.c.y - ny * r.radial / 2, nx, ny, u: BRIDGE_U };
      const runs = stripRuns(spec, BRIDGE_U, out, r.thickness * 0.28);
      const scale = r.radial / beamRadialAt(spec, BRIDGE_U);
      for (const q of new Set(runs.flat())) q.x *= scale;
      return { p, runs, colour: throatTint };
    };
    const strip = bridge.filter((r) => Math.abs(r.c.x) <= halfWidth);
    const path = strip.map((r) => run(r, STRIP_OUT));
    sweepRuns(m, [run(strip[0], -SINK), ...path, run(strip[strip.length - 1], -SINK)]);
    for (const l of centre) {
      const i = path.findIndex(({ p }) => p.x <= l.at);
      if (i <= 0) continue;
      const a = path[i - 1].p, b = path[i].p;
      const f = (l.at - a.x) / (b.x - a.x);
      const nx = a.nx + f * (b.nx - a.nx), ny = a.ny + f * (b.ny - a.ny);
      const d = strip[i].radial + STRIP_OUT;
      collar(m, [l.at + nx * d, a.y + f * (b.y - a.y) + ny * d, 0], [nx, ny, 0], 1, throatTint);
    }
  }
  mains.forEach((l, i) => {
    const side = l.at < 0 ? -1 : 1;
    const ax = Math.abs(l.at);
    const top = indexWhere(tc, (q) => q.x, ax, 0, widest);
    const bottom = indexWhere(tc, (q) => q.x, ax, widest, last);
    barrel(m, [l.at, l.to, MAINS_Z], [0, 1, 0], Math.abs(bed.upperY(l.at + D) - bed.upperY(l.at - D)) / (2 * D), hole, tint(uAt(top)));
    const onBridge = bottom === null || bottom > tc.fJ;
    const inThroatPiece = throatTint && onBridge && Math.abs(i - (mains.length - 1) / 2) < throat.mains / 2;
    barrel(m, [l.at, l.from, MAINS_Z], [0, -1, 0], Math.abs(bed.lowerY(l.at + D) - bed.lowerY(l.at - D)) / (2 * D), hole, inThroatPiece ? throatTint : tint(uAt(bottom)));
    collarAt(top, side);
    collarAt(bottom, side);
  });
  for (const l of crosses) {
    // A cross stopped short by the bridge does not reach the hoop: it has no grommet of its own.
    const reachable = Math.min(bed.halfWidthAt(l.at - g / 2), bed.halfWidthAt(l.at + g / 2));
    if (l.to < reachable - 1e-5) continue;
    const slope = Math.abs(bed.halfWidthAt(l.at + D) - bed.halfWidthAt(l.at - D)) / (2 * D);
    const f = indexWhere(tc, (q) => q.y, l.at, 0, last);
    for (const side of [1, -1] as const) {
      barrel(m, [side * l.to, l.at, CROSSES_Z], [side, 0, 0], slope, hole, tint(uAt(f)));
      collarAt(f, side);
    }
  }
  return m.build();
}
