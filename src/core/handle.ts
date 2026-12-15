import * as THREE from 'three';
import { isFine } from './detail';
import type { Layout } from './layout';
import { RawMesh } from './raw';
import type { RacquetSpec } from './spec';

// Handle dimensions in metres. All octagons have flats facing +-X and +-Z (so the bounding box
// half-width equals the apothem). `geometry.handle.elongationMm` makes them wider in the string
// plane (X) and shallower along the face normal (Z) by the same amount, keeping the girth. A real 4 3/8" grip is about 0.111 m round, ~0.035 m across flats.
const BUTT_CAP_HEIGHT = 0.02;
/** Butt cap rings (y, apothem): flares out above the bottom face, then settles under the grip. */
const BUTT_CAP_RINGS: [number, number][] = [[0, 0.017], [0.004, 0.0198], [BUTT_CAP_HEIGHT, 0.0186]];
const GRIP_APOTHEM_BOTTOM = 0.0178;
const GRIP_APOTHEM_TOP = 0.0170;
/** Collar: a band straddling gripTopY, then a shoulder that narrows to just wider than the shaft. */
const COLLAR_BELOW = 0.004;
const COLLAR_ABOVE = 0.008;
const COLLAR_SHOULDER_Y = 0.002;
const COLLAR_APOTHEM = 0.0184;
const COLLAR_APOTHEM_TOP = 0.0155;
const SIDES = 8;

/**
 * Octagonal prism through `rings` (y, apothem), hard edges (every face has its own vertices).
 * Caps are optional and flat. Triangle count: 16 per ring gap plus 6 per cap.
 * `stretch` moves the +-X flats out and the +-Z flats in by that much; sliding the corners rather
 * than scaling them keeps the diagonal bevels at 45 degrees.
 */
function octagon(rings: [number, number][], capBottom: boolean, capTop: boolean, stretch: number): THREE.BufferGeometry {
  const m = new RawMesh();
  const corner = (k: number, y: number, a: number): [number, number, number] => {
    const phi = ((k - 0.5) * 2 * Math.PI) / SIDES;
    const R = a / Math.cos(Math.PI / SIDES);
    const x = R * Math.cos(phi), z = R * Math.sin(phi);
    return [x + Math.sign(x) * stretch, y, z - Math.sign(z) * stretch];
  };
  for (let r = 0; r + 1 < rings.length; r++) {
    for (let k = 0; k < SIDES; k++) {
      const b0 = m.vertex(...corner(k, rings[r][0], rings[r][1]));
      const b1 = m.vertex(...corner(k + 1, rings[r][0], rings[r][1]));
      const t0 = m.vertex(...corner(k, rings[r + 1][0], rings[r + 1][1]));
      const t1 = m.vertex(...corner(k + 1, rings[r + 1][0], rings[r + 1][1]));
      m.tri(b0, t0, t1);
      m.tri(b0, t1, b1);
    }
  }
  const cap = (ring: [number, number], up: boolean) => {
    const c = m.vertex(0, ring[0], 0);
    const vs = Array.from({ length: SIDES }, (_, k) => m.vertex(...corner(k, ring[0], ring[1])));
    for (let k = 0; k < SIDES; k++) {
      if (up) m.tri(c, vs[(k + 1) % SIDES], vs[k]);
      else m.tri(c, vs[k], vs[(k + 1) % SIDES]);
    }
  };
  // Corner order runs from +X toward +Z, which is clockwise seen from +Y; so up-facing caps reverse it.
  if (capBottom) cap(rings[0], false);
  if (capTop) cap(rings[rings.length - 1], true);
  return m.build();
}

// ---------------------------------------------------------------------------------------------
// Fine handle (`geometry.detail: "fine"`): the same octagon with its eight edges rounded, a grip
// wound on as a spiral whose overlaps show, a rubber collar and a shaped butt cap with its trap door.
// ---------------------------------------------------------------------------------------------
/** Radius of the rounding on each of the eight edges, and segments across it. */
const EDGE_RADIUS = 0.0016;
const EDGE_SEGMENTS = 2;
/** Grip tape: how far each turn climbs, and how much its leading edge stands over the turn below. */
const WRAP_PITCH = 0.021;
const WRAP_STEP = 0.0006;
/** Across one turn, seam to seam (fraction of the pitch, fraction of the step): the lap, then the slope off it. */
const WRAP_PROFILE: [number, number][] = [[0, 1], [0.16, 1], [0.38, 0], [1, 0]];
/** Trap door: a round inset in the bottom of the butt cap. */
const DOOR_RADIUS = 0.0105;
const DOOR_DEPTH = 0.0007;
const DOOR_SEGMENTS = 24;
/** Butt cap profile (y, apothem): a rounded heel, the flare, then down to the grip. */
const FINE_BUTT_CAP_RINGS: [number, number][] = [[0, 0.0158], [0.0005, 0.0172], [0.0017, 0.0188], [0.004, 0.0198], [0.0065, 0.0197], [0.0125, 0.019], [BUTT_CAP_HEIGHT, 0.0186]];
/** Collar profile: a rounded rubber band over the top of the grip, then the shoulder up to the shaft. */
const FINE_COLLAR_RINGS: [number, number][] = [[-0.0085, 0.0181], [-0.0075, 0.0189], [-0.0055, 0.0192], [-0.001, 0.0192], [0.001, 0.0189], [0.002, 0.0181], [0.005, 0.0166], [COLLAR_ABOVE, COLLAR_APOTHEM_TOP]];

/** One ring of the rounded octagon at apothem `a`, counter-clockwise from +X toward +Z: (x, z) pairs. */
function roundedOctagon(a: number, stretch: number, segments = EDGE_SEGMENTS, radius = EDGE_RADIUS): [number, number][] {
  const out: [number, number][] = [];
  const half = Math.PI / SIDES;
  // The rounding's centre sits on the corner's bisector, so that its arc is tangent to both flats.
  const R = (a - radius) / Math.cos(half);
  for (let k = 0; k < SIDES; k++) {
    const phi = (k + 0.5) * 2 * half;
    const cx = R * Math.cos(phi), cz = R * Math.sin(phi);
    for (let j = 0; j <= segments; j++) {
      const th = phi - half + (2 * half * j) / segments;
      const x = cx + radius * Math.cos(th), z = cz + radius * Math.sin(th);
      out.push([x + Math.sign(Math.round(x * 1e9)) * stretch, z - Math.sign(Math.round(z * 1e9)) * stretch]);
    }
  }
  return out;
}

/** Rounded octagonal prism through `rings` (y, apothem), smooth along its length; an optional flat top. */
function roundedPrism(m: RawMesh, rings: [number, number][], stretch: number, capTop: boolean, collar = false): void {
  // Softer rubber corners. Keep the grip and heel at their original density.
  const contour = (a: number) => collar ? roundedOctagon(a, stretch, 4, 0.0036) : roundedOctagon(a, stretch);
  let prev: number[] | null = null;
  for (const [y, a] of rings) {
    const row = contour(a).map(([x, z]) => m.vertex(x, y, z));
    if (prev) {
      for (let k = 0; k < row.length; k++) {
        const k1 = (k + 1) % row.length;
        m.tri(prev[k], row[k], row[k1]);
        m.tri(prev[k], row[k1], prev[k1]);
      }
    }
    prev = row;
  }
  if (capTop) {
    const [y, a] = rings[rings.length - 1];
    const c = m.vertex(0, y, 0);
    const vs = contour(a).map(([x, z]) => m.vertex(x, y, z));
    for (let k = 0; k < vs.length; k++) m.tri(c, vs[(k + 1) % vs.length], vs[k]);
  }
}

/**
 * Fine grip: tape wound up the handle. Each turn's lower edge laps over the turn below and stands
 * WRAP_STEP proud of it, thinning to nothing at its upper edge, so the spiral shows as a step.
 * The mesh follows the spiral: every column of vertices sits on the seam, so the step is crisp.
 */
function buildFineGrip(spec: RacquetSpec, layout: Layout): THREE.BufferGeometry {
  const m = new RawMesh();
  const y0 = BUTT_CAP_HEIGHT, y1 = layout.gripTopY;
  const stretch = stretchOf(spec);
  const apothemAt = (y: number) => GRIP_APOTHEM_BOTTOM + ((GRIP_APOTHEM_TOP - GRIP_APOTHEM_BOTTOM) * (y - y0)) / (y1 - y0);
  const n = SIDES * (EDGE_SEGMENTS + 1);
  // How far round each column is, as a fraction of a turn: the seam climbs one pitch per turn.
  const turn = roundedOctagon(GRIP_APOTHEM_BOTTOM, stretch).map(([x, z]) => {
    const t = Math.atan2(z, x) / (2 * Math.PI);
    return t < 0 ? t + 1 : t;
  });
  /** Seam height of turn j in column k (k may be n: the first column again, a full turn on). */
  const seamY = (k: number, j: number) => y0 + WRAP_PITCH * (j + (k === n ? 1 + turn[0] : turn[k]));
  /** A point in column k at height y (clamped to the grip), `lift` of a step above the handle. */
  const vertex = (k: number, y: number, lift: number) => {
    const yc = Math.min(y1, Math.max(y0, y));
    const [x, z] = roundedOctagon(apothemAt(yc), stretch)[k % n];
    const s = 1 + (WRAP_STEP * lift) / Math.hypot(x, z);
    return m.vertex(x * s, yc, z * s);
  };
  // Tape clamped to the ends of the grip can close up to nothing: leave those triangles out.
  const same = (a: number, b: number) => [0, 1, 2].every((i) => Math.abs(m.positions[3 * a + i] - m.positions[3 * b + i]) < 1e-9);
  const tri = (a: number, b: number, c: number) => {
    if (!same(a, b) && !same(b, c) && !same(a, c)) m.tri(a, b, c);
  };
  const quad = (a: number, b: number, c: number, d: number) => {
    tri(a, d, c);
    tri(a, c, b);
  };
  const turns = Math.ceil((y1 - y0) / WRAP_PITCH);
  for (let j = -1; j <= turns; j++) {
    for (let k = 0; k < n; k++) {
      const [a0, a1] = [seamY(k, j), seamY(k + 1, j)];
      if (Math.max(a0, a1) + WRAP_PITCH <= y0 || Math.min(a0, a1) >= y1) continue;
      // The tape of this turn, from its seam up to the next: the lap, the slope off it, the flat.
      const rows = WRAP_PROFILE.map(([at, lift]) => [vertex(k, a0 + at * WRAP_PITCH, lift), vertex(k + 1, a1 + at * WRAP_PITCH, lift)]);
      for (let r = 0; r + 1 < rows.length; r++) quad(rows[r][0], rows[r][1], rows[r + 1][1], rows[r + 1][0]);
      // The step down onto the turn below, along this turn's seam.
      if (Math.max(a0, a1) > y0 && Math.min(a0, a1) < y1) quad(vertex(k, a0, 0), vertex(k + 1, a1, 0), vertex(k + 1, a1, 1), vertex(k, a0, 1));
    }
  }
  return m.build();
}

/** Fine butt cap: the rounded flare, and a bottom face with the trap door set into it. */
function buildFineButtCap(spec: RacquetSpec): THREE.BufferGeometry {
  const m = new RawMesh();
  const stretch = stretchOf(spec);
  roundedPrism(m, FINE_BUTT_CAP_RINGS, stretch, true);
  // Bottom face: from the heel in to the door's rim, the rim's wall, then the door.
  const heel = roundedOctagon(FINE_BUTT_CAP_RINGS[0][1], stretch);
  const circle = (r: number, y: number) =>
    Array.from({ length: DOOR_SEGMENTS }, (_, k) => {
      const phi = (2 * Math.PI * k) / DOOR_SEGMENTS;
      return m.vertex(r * Math.cos(phi), y, r * Math.sin(phi));
    });
  const outer = heel.map(([x, z]) => m.vertex(x, 0, z));
  const rim = circle(DOOR_RADIUS, 0);
  // Both loops run the same way round, and DOOR_SEGMENTS equals the heel's point count.
  const ring = (a: number[], b: number[]) => {
    for (let k = 0; k < a.length; k++) {
      const k1 = (k + 1) % a.length;
      m.tri(a[k], a[k1], b[k1]);
      m.tri(a[k], b[k1], b[k]);
    }
  };
  ring(outer, rim);
  const wallTop = circle(DOOR_RADIUS, 0);
  const wallBottom = circle(DOOR_RADIUS - DOOR_DEPTH * 0.5, DOOR_DEPTH);
  ring(wallTop, wallBottom);
  const door = circle(DOOR_RADIUS - DOOR_DEPTH * 0.5, DOOR_DEPTH);
  const c = m.vertex(0, DOOR_DEPTH, 0);
  for (let k = 0; k < door.length; k++) m.tri(c, door[k], door[(k + 1) % door.length]);
  return m.build();
}

/** How far each in-plane flat moves out (and each face-normal flat in), in metres. */
const stretchOf = (spec: RacquetSpec): number => (spec.geometry.handle?.elongationMm ?? 0) / 4000;

/** Grip: from the butt cap top to gripTopY, slight taper (wider toward the butt). */
export function buildGrip(spec: RacquetSpec, layout: Layout): THREE.BufferGeometry {
  if (isFine(spec)) return buildFineGrip(spec, layout);
  return octagon([[BUTT_CAP_HEIGHT, GRIP_APOTHEM_BOTTOM], [layout.gripTopY, GRIP_APOTHEM_TOP]], false, false, stretchOf(spec));
}

/** Collar: closed octagonal band that hides the seam between grip and shaft. */
export function buildCollar(spec: RacquetSpec, layout: Layout): THREE.BufferGeometry {
  const y = layout.gripTopY;
  if (isFine(spec)) {
    const m = new RawMesh();
    roundedPrism(m, FINE_COLLAR_RINGS.map(([dy, a]) => [y + dy, a]), stretchOf(spec), true, true);
    return m.build();
  }
  return octagon(
    [[y - COLLAR_BELOW, COLLAR_APOTHEM], [y + COLLAR_SHOULDER_Y, COLLAR_APOTHEM], [y + COLLAR_ABOVE, COLLAR_APOTHEM_TOP]],
    false,
    true,
    stretchOf(spec),
  );
}

/** Butt cap: flared octagon from y = 0 to 0.02, closed top and bottom. */
export function buildButtCap(spec: RacquetSpec, _layout: Layout): THREE.BufferGeometry {
  if (isFine(spec)) return buildFineButtCap(spec);
  return octagon(BUTT_CAP_RINGS, true, true, stretchOf(spec));
}
