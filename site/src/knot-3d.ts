// The knots in three dimensions: where the working end goes round the anchor string, stage by
// stage, as points in racquet space. Drawn larger than life at the hole they are tied in, so the
// turns can be told apart. Over and under are real here: turn the racquet to see behind.
import { Vector3 } from 'three';
import type { KnotId } from '../../src/stringing';

/** Where a knot is tied. */
export interface KnotFrame {
  /** Where the end comes out of the hole, just outside the frame. */
  at: Vector3;
  /** Along the anchor string, away from where the end came from. */
  along: Vector3;
  /** Out of the frame. */
  out: Vector3;
}

/** The anchor stands this far off the hole, and the turns are this big, metres. */
export const KNOT_LIFT = 0.005;
const TURN = 0.004;
/** One hitch to the next, along the anchor. */
const SPACING = 0.012;
const FIRST = 0.007;

/** The anchor string the knot is tied round: a straight piece past the hole. */
export function anchorLine(f: KnotFrame): [Vector3, Vector3] {
  const up = f.at.clone().addScaledVector(f.out, KNOT_LIFT);
  return [up.clone().addScaledVector(f.along, -0.006), up.clone().addScaledVector(f.along, FIRST + SPACING * 3.4)];
}

/**
 * The stages of a knot, each the points its piece of string runs through, end to end. They match
 * the four sentences `KNOTS` has for each knot.
 */
export function knotStages(id: KnotId, f: KnotFrame): Vector3[][] {
  const side = new Vector3().crossVectors(f.along, f.out).normalize();
  /** A point `s` along the anchor, at angle `phi` round it (-90° is underneath, by the frame), `r` out from it. */
  const round = (s: number, phi: number, r = TURN) =>
    f.at.clone().addScaledVector(f.along, s).addScaledVector(f.out, KNOT_LIFT + r * Math.sin(phi)).addScaledVector(side, r * Math.cos(phi));
  /** Round the anchor at `s` from underneath; `tuck` brings the end back across its own start, through the loop. */
  const turn = (s: number, tuck: boolean, from = 0, to = 1): Vector3[] => {
    const sweep = Math.PI * 2 + (tuck ? 1.0 : 0.2);
    const pts: Vector3[] = [];
    const n = 22;
    for (let i = Math.round(from * n); i <= Math.round(to * n); i++) {
      const t = i / n;
      // Forwards along the anchor as it goes round, then (a hitch) back under where it started.
      const drift = tuck ? (t < 0.7 ? (t / 0.7) * 0.0055 : 0.0055 - ((t - 0.7) / 0.3) * 0.0085) : t * 0.004;
      pts.push(round(s + drift, -Math.PI / 2 + sweep * t));
    }
    return pts;
  };
  /** Back along the anchor through the loops, close in beside it. */
  const through = (from: number, to: number): Vector3[] => Array.from({ length: 7 }, (_, i) => round(from + ((to - from) * i) / 6, Math.PI * 0.3, TURN * 0.55));
  const tail = (from: Vector3, dir: 1 | -1): Vector3[] => [1, 2, 3].map((k) => from.clone().addScaledVector(f.along, dir * 0.004 * k).addScaledVector(f.out, 0.0018 * k));
  const start = [f.at.clone().addScaledVector(f.out, -0.004), f.at.clone()];
  const [s1, s2, s3] = [FIRST, FIRST + SPACING, FIRST + SPACING * 2];
  if (id === 'double-half-hitch') {
    const second = turn(s2, true);
    return [[...start, ...turn(s1, true, 0, 0.45)], turn(s1, true, 0.5, 1), second, tail(second[second.length - 1], 1)];
  }
  if (id === 'parnell') {
    const back = through(s2 + 0.004, s1 - 0.006);
    return [[...start, ...turn(s1, true)], turn(s2, false), back, tail(back[back.length - 1], -1)];
  }
  const back = through(s3 + 0.004, s1 - 0.006);
  return [[...start, ...turn(s1, true, 0, 0.45)], [...turn(s1, true, 0.5, 1), ...turn(s2, true)], [...turn(s3, false), ...back], tail(back[back.length - 1], -1)];
}

/** How far along the whole knot each stage ends, 0 to 1, by length. */
export function stageStops(stages: Vector3[][]): number[] {
  const all = stages.flat();
  let total = 0;
  const ends: number[] = [];
  let i = 0;
  for (const s of stages) {
    for (let k = 0; k < s.length; k++, i++) if (i > 0) total += all[i].distanceTo(all[i - 1]);
    ends.push(total);
  }
  return ends.map((e) => e / total);
}
