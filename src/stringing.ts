// How to string a racquet, worked out from its pattern: the order every string goes in, which
// way it runs, where it starts and where it is tied off. Pure and browser-safe: the gallery's
// stringing guide draws these steps on the model, and nothing here knows about three.js.
//
// The method is the common two-piece one: the mains are one piece, started at the two centre
// mains from the throat and worked outwards; the crosses are another, started at the head and
// worked down to the throat, each woven the other way from the one before. A maker's own
// stringing instructions win wherever they differ (skipped holes, shared holes, tie-off holes).
import type { Beds } from './restring';
import { WRAP_M } from './mass';

export type Phase = 'prepare' | 'mains' | 'crosses' | 'finish';
export const PHASES: readonly Phase[] = ['prepare', 'mains', 'crosses', 'finish'];
export const PHASE_LABEL: Record<Phase, string> = { prepare: 'Prepare', mains: 'Mains', crosses: 'Crosses', finish: 'Finish' };

/** The three knots the guide uses: the most common ones in tennis stringing. */
export type KnotId = 'starting' | 'double-half-hitch' | 'parnell';

export type Axis = 'mains' | 'crosses';
/** One string of the bed. Mains count from the left (-x) as the face is seen; crosses from the throat. */
export interface LineRef { axis: Axis; index: number }
/** `from` is a main's throat end or a cross's left end; `to` its head or right end. */
export type End = 'from' | 'to';
export interface EndRef extends LineRef { end: End }

/** One string pulled through in a step: in at `start`, out at the other end. */
export interface Pull {
  line: LineRef;
  start: End;
  /** Where it comes from on the outside of the frame: the end of the string before it. Null where it starts free. */
  after: EndRef | null;
  /** Crosses: whether this one goes over the leftmost main it meets. Mains: unused. */
  over?: boolean;
}

/** Something to point at on the frame. */
export type Mark =
  | { kind: 'hole'; at: EndRef }
  /** The hole next to `at` along the frame, away from the bed's middle: where a string is tied off. */
  | { kind: 'tie'; at: EndRef }
  | { kind: 'mount'; where: 'head' | 'throat' | 'left' | 'right' }
  /** A clamp holding the string just inside the frame at this end. */
  | { kind: 'clamp'; at: EndRef };

/** What the camera looks at. */
export type View =
  | { kind: 'whole' }
  | { kind: 'bed' }
  /** Close on where these ends meet the frame. */
  | { kind: 'ends'; at: EndRef[] }
  /** Along the whole of these strings. */
  | { kind: 'lines'; lines: LineRef[] };

export interface Step {
  phase: Phase;
  title: string;
  says: string[];
  view: View;
  /** Strings already in before this step. */
  strung: LineRef[];
  /** Strings that go in during this step, in order. */
  pulls: Pull[];
  /** Strings pulled to tension in this step (for the pluck). */
  tensioned: LineRef[];
  marks: Mark[];
  knot: KnotId | null;
}

export interface Lengths {
  /** Metres to cut for each piece. */
  mainsM: number;
  crossesM: number;
}

export interface Knot {
  id: KnotId;
  name: string;
  use: string;
  /** One sentence per stage of tying it. */
  steps: string[];
}

export const KNOTS: Record<KnotId, Knot> = {
  'double-half-hitch': {
    id: 'double-half-hitch',
    name: 'Double half hitch',
    use: 'The standard tie-off knot. Used here to finish the mains.',
    steps: [
      'Bring the end out of the tie-off hole and pass it under the anchor: the string already running along the outside of the frame.',
      'Come back over the anchor and through the loop you just made. That is one half hitch.',
      'Go under the anchor again, a little further along, and back through the new loop: the second half hitch.',
      'Pull the end hard so both hitches slide down tight against the frame, then trim, leaving a short tail.',
    ],
  },
  parnell: {
    id: 'parnell',
    name: 'Parnell knot',
    use: 'A tighter tie-off that sits flat against the frame. Used here to finish the crosses.',
    steps: [
      'Bring the end out of the tie-off hole and tie one half hitch round the anchor, as for a double half hitch.',
      'Wrap the end round the anchor a second time, beside the first hitch.',
      'Pass the end back through both loops together.',
      'Pull it tight so the loops lock on each other against the frame, then trim, leaving a short tail.',
    ],
  },
  starting: {
    id: 'starting',
    name: 'Starting knot',
    use: 'A bulky knot that holds the start of a piece before it is pulled to tension. Used here to start the crosses.',
    steps: [
      'Pass the short end out through the starting hole and under the anchor string on the outside of the frame.',
      'Tie a half hitch round the anchor, then a second one beside it.',
      'Wrap the end round once more and back through all the loops, so the knot is too fat to pull into the grommet.',
      'Pull it snug against the frame before you tension the first cross.',
    ],
  },
};

const FT_PER_M = 1 / 0.3048;
/** String held by the tension head and the clamps at an end that is pulled, metres. An estimate. */
const PULL_END_M = 0.6;
/** String needed for a starting knot, metres. An estimate. */
const KNOT_END_M = 0.3;
/** A set of string is usually sold as 40 ft. */
export const SET_M = 40 * 0.3048;

/** Half a foot over what each piece needs, as a stringer would cut it. */
export function lengthsOf(beds: Beds): Lengths {
  const run = (axis: Axis) => beds[axis].lines.reduce((s, l) => s + (l.to - l.from) + WRAP_M, 0);
  const halfFoot = (m: number) => (Math.ceil(m * FT_PER_M * 2) / 2) / FT_PER_M;
  return { mainsM: halfFoot(run('mains') + 2 * PULL_END_M), crossesM: halfFoot(run('crosses') + KNOT_END_M + PULL_END_M) };
}

export const feet = (m: number): string => `${(Math.round(m * FT_PER_M * 2) / 2).toLocaleString('en')} ft`;
export const metres = (m: number): string => `${m.toFixed(1)} m`;

const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh'];
const nth = (k: number) => ORDINAL[k - 1] ?? `${k}th`;

/** Which of the mains each side takes, from the centre out. An odd count gives the left the centre main. */
export function mainOrder(mains: number): { left: number[]; right: number[] } {
  const l0 = mains % 2 === 0 ? mains / 2 - 1 : (mains - 1) / 2;
  const left = Array.from({ length: l0 + 1 }, (_, k) => l0 - k);
  const right = Array.from({ length: mains - l0 - 1 }, (_, k) => l0 + 1 + k);
  return { left, right };
}

/**
 * Every step of stringing a racquet with this pattern, mains then crosses. `lengths` adds the
 * cutting lengths to the first step when the model's strings are known.
 */
export function stringingSteps(pattern: readonly [number, number], lengths: Lengths | null = null): Step[] {
  const [mains, crosses] = pattern;
  const { left, right } = mainOrder(mains);
  const perSide = Math.max(left.length, right.length);
  const main = (index: number): LineRef => ({ axis: 'mains', index });
  const cross = (index: number): LineRef => ({ axis: 'crosses', index });
  /** The k-th main out from the centre (from 1) runs up from the throat when k is odd. */
  const upward = (k: number) => k % 2 === 1;
  const startOf = (k: number): End => (upward(k) ? 'from' : 'to');
  const endOf = (k: number): End => (upward(k) ? 'to' : 'from');
  const steps: Step[] = [];
  const strung: LineRef[] = [];
  const add = (s: Omit<Step, 'strung'>) => {
    steps.push({ ...s, strung: [...strung] });
    for (const p of s.pulls) strung.push(p.line);
  };
  const cl = left[0];
  const cr = right[0];

  // ---------- prepare ----------

  const cut = lengths
    ? [`Cut about ${feet(lengths.mainsM)} (${metres(lengths.mainsM)}) for the mains and ${feet(lengths.crossesM)} (${metres(lengths.crossesM)}) for the crosses.`,
       lengths.mainsM + lengths.crossesM <= SET_M ? 'One 40 ft set covers both pieces.' : 'That is more than one 40 ft set: use a reel, or a longer set.',
       'Lengths are our estimate from this model, with room for the tension head and the knots.']
    : ['Cut a 40 ft set roughly in two: a little under half for the mains, the rest for the crosses.'];
  add({
    phase: 'prepare',
    title: 'Two pieces: mains, then crosses',
    says: [`This frame is ${mains} × ${crosses}: ${mains} mains run head to throat, ${crosses} crosses run side to side.`,
      'The common way to string it is with two pieces of string: one for the mains, one for the crosses.', ...cut],
    view: { kind: 'whole' },
    pulls: [], tensioned: [], marks: [], knot: null,
  });
  add({
    phase: 'prepare',
    title: 'Mount the frame',
    says: ['Set the frame face up on the machine, with the supports at the head and the throat; a six-point mount also holds it at 3 and 9 o’clock.',
      'Tighten the supports evenly, just enough to hold it. Too tight and the frame is squeezed out of shape.',
      'Check the maker’s stringing instructions for skipped holes and named tie-off holes: they win wherever they differ from this guide.'],
    view: { kind: 'bed' },
    pulls: [], tensioned: [],
    marks: [{ kind: 'mount', where: 'head' }, { kind: 'mount', where: 'throat' }, { kind: 'mount', where: 'left' }, { kind: 'mount', where: 'right' }],
    knot: null,
  });

  // ---------- mains ----------

  const centre = [main(cl), ...(cr === undefined ? [] : [main(cr)])];
  add({
    phase: 'mains',
    title: 'Start here: the two centre mains',
    says: ['Find the two centre main holes in the throat, either side of the middle.',
      'Feed both ends of the mains piece in from the throat, up the two centre mains and out through the head.',
      'Pull through until the two ends are even, so each side has the same length to work with.'],
    view: { kind: 'ends', at: centre.map((l) => ({ ...l, end: 'from' as End })) },
    pulls: centre.map((l) => ({ line: l, start: 'from' as End, after: null })),
    tensioned: [], marks: centre.map((l) => ({ kind: 'hole' as const, at: { ...l, end: 'from' as End } })), knot: null,
  });
  add({
    phase: 'mains',
    title: 'Tension the centre mains',
    says: ['Put one centre main in the tension head at the head end and pull it to tension.',
      'Clamp it just inside the frame, then do the same with the other centre main.',
      'Every string from here on: pull, clamp, then move on.'],
    view: { kind: 'lines', lines: centre },
    pulls: [], tensioned: centre,
    marks: centre.map((l) => ({ kind: 'clamp' as const, at: { ...l, end: 'to' as End } })), knot: null,
  });
  for (let k = 2; k <= perSide; k++) {
    const sides = [left, right].filter((s) => s[k - 1] !== undefined);
    const pulls: Pull[] = sides.map((s) => ({ line: main(s[k - 1]), start: startOf(k), after: { ...main(s[k - 2]), end: endOf(k - 1) } }));
    const where = upward(k) ? 'up from the throat' : 'down from the head';
    const turn = upward(k) ? 'round the outside of the throat' : 'over the outside of the head';
    const says = k === 2
      ? [`Take each end ${turn} into the next main hole out, and pull it ${where}.`,
         'One side at a time: pull it to tension, clamp, then the other side. Keep the clamps close to the frame.']
      : [`Main ${k} on each side runs ${where}. Pull, clamp, and move the clamp out with you.`];
    if (k === perSide) says.push('This is the last main on this side.');
    add({
      phase: 'mains',
      title: sides.length === 2 ? `Mains ${k}, left and right` : `Main ${k}, ${sides[0] === left ? 'left' : 'right'} side`,
      says,
      view: { kind: 'lines', lines: pulls.map((p) => p.line) },
      pulls, tensioned: pulls.map((p) => p.line),
      marks: pulls.map((p) => ({ kind: 'clamp' as const, at: { ...p.line, end: p.start === 'from' ? 'to' as End : 'from' as End } })),
      knot: null,
    });
  }
  const lastMains = [left, right].filter((s) => s.length).map((s) => ({ ...main(s[s.length - 1]), end: endOf(s.length) }));
  const mainsEnd = lastMains.every((e) => e.end === 'from') ? 'throat' : lastMains.every((e) => e.end === 'to') ? 'head' : 'throat and head';
  add({
    phase: 'mains',
    title: 'Tie off the mains',
    says: [`The last mains finish at the ${mainsEnd}. Take each end into the tie-off hole next to it, usually the next hole along the frame.`,
      'Pull the tie-off string to tension (many stringers add about 10% here to make up for the knot), then tie a double half hitch round the anchor string.',
      'Release the clamps only once both knots are tight.'],
    view: { kind: 'ends', at: lastMains },
    pulls: [], tensioned: [],
    marks: lastMains.map((at) => ({ kind: 'tie' as const, at })),
    knot: 'double-half-hitch',
  });

  // ---------- crosses ----------

  /** The j-th cross from the head (from 1) runs left to right when j is odd. */
  const rightward = (j: number) => j % 2 === 1;
  const crossStart = (j: number): End => (rightward(j) ? 'from' : 'to');
  const crossEnd = (j: number): End => (rightward(j) ? 'to' : 'from');
  const top = crosses - 1;
  add({
    phase: 'crosses',
    title: 'Start the crosses at the head',
    says: ['The crosses start at the top, under the head, and work down to the throat. Starting at the head keeps the frame from being pulled long.',
      'Feed the crosses piece in at the top cross hole on the left, and tie a starting knot round the anchor string outside the frame.',
      'Weave the first cross over one main and under the next, all the way across, then pull it to tension and clamp.'],
    view: { kind: 'ends', at: [{ ...cross(top), end: 'from' }] },
    pulls: [{ line: cross(top), start: 'from', after: null, over: true }],
    tensioned: [cross(top)],
    marks: [{ kind: 'hole', at: { ...cross(top), end: 'from' } }, { kind: 'clamp', at: { ...cross(top), end: 'to' } }],
    knot: 'starting',
  });
  for (let j = 2; j <= crosses; j++) {
    const index = crosses - j;
    const dir = rightward(j) ? 'left to right' : 'right to left';
    const says = j === 2
      ? [`Go round the outside of the frame to the next hole down and weave back ${dir}.`,
         'Each cross takes the opposite path to the one above it: under where that one went over.',
         'Pull it through steadily so the strings do not burn each other, then tension and clamp.']
      : j === 3 ? [`Back ${dir}, opposite to the cross above. Tension, clamp, and keep working down.`]
      : [`Cross ${j} runs ${dir}.`];
    if (j === crosses) says.push('This is the last cross, the nearest the throat.');
    add({
      phase: 'crosses',
      title: `Cross ${j} of ${crosses}`,
      says,
      view: { kind: 'lines', lines: [cross(index)] },
      pulls: [{ line: cross(index), start: crossStart(j), after: { ...cross(index + 1), end: crossEnd(j - 1) }, over: j % 2 === 1 }],
      tensioned: [cross(index)],
      marks: [{ kind: 'clamp', at: { ...cross(index), end: crossEnd(j) } }],
      knot: null,
    });
  }
  const lastCross: EndRef = { ...cross(0), end: crossEnd(crosses) };
  add({
    phase: 'crosses',
    title: 'Tie off the crosses',
    says: [`The last cross ends on the ${lastCross.end === 'to' ? 'right' : 'left'}, by the throat. Take the end into the tie-off hole just below it.`,
      'Pull it to tension, then tie a Parnell knot round the anchor string and pull it down tight against the frame.'],
    view: { kind: 'ends', at: [lastCross] },
    pulls: [], tensioned: [],
    marks: [{ kind: 'tie', at: lastCross }],
    knot: 'parnell',
  });

  // ---------- finish ----------

  add({
    phase: 'finish',
    title: 'Check the bed and trim',
    says: ['Release the frame from the mounts slowly and evenly.',
      'Run your fingers across the bed to straighten any main that has been pushed out of line.',
      'Trim the knot tails to a few millimetres. Note the string and tension, so the next restring can match or change it.'],
    view: { kind: 'whole' },
    pulls: [], tensioned: [], marks: [], knot: null,
  });
  return steps;
}

/** The first step of each phase, for the guide's chapter marks. */
export function phaseStarts(steps: Step[]): Record<Phase, number> {
  const out = {} as Record<Phase, number>;
  for (const p of PHASES) out[p] = steps.findIndex((s) => s.phase === p);
  return out;
}
