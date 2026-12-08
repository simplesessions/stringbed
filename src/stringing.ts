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
  /** The string ending at `at` goes round into the tie-off hole `into` and is knotted there. */
  | { kind: 'tie'; at: EndRef; into: EndRef }
  /** A hole that takes two strings, named by the string that goes through it first. */
  | { kind: 'shared'; at: EndRef }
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

/** One moment of a step, played in turn on the model: these strings go in, these are pulled to tension. */
export interface Beat {
  /** What is happening, in a few words ("Mains 3, left and right"). */
  label: string;
  pulls: Pull[];
  tensioned: LineRef[];
  marks: Mark[];
  /** Where the camera goes for this beat; the step's view when absent. */
  view?: View;
}

/** One step of the guide: a stage of the job a stringer would name, played as one or more beats. */
export interface Step {
  phase: Phase;
  title: string;
  says: string[];
  view: View;
  /** Strings already in before this step. */
  strung: LineRef[];
  beats: Beat[];
  knot: KnotId | null;
  /** String by string, for whoever wants every one. */
  detail: string[];
  /** What to do in this step about the holes that take two strings; empty where there is nothing to do. */
  shared: string[];
}

/** A hole that takes two strings: one string through it first, then a tie-off end beside it. */
export interface SharedHole {
  /** The hole, named by the string that goes through it first. */
  at: EndRef;
  /** What goes through it second. */
  second: 'mains tie-off' | 'crosses tie-off';
}

/** A way to get a second string through a hole that already holds one. */
export interface SharedWay {
  title: string;
  says: string;
}

/** Ways through a hole that already holds a string without forcing an awl through the grommet, gentlest first. */
export const SHARED_WAYS: readonly SharedWay[] = [
  { title: 'Leave a pull loop in it',
    says: 'Fold about 30 cm of thin, slick string (an offcut of old polyester or monofilament, or strong fishing line) into a loop. When the first string is through the hole but not yet tensioned, slip the loop through beside it, eye on the side the second string will come from, and leave it there. When the time comes, put the end through the eye and pull the loop’s tails: it draws the string through with nothing sharp near the grommet.' },
  { title: 'Get there while the hole is loose',
    says: 'A hole is easiest while the string in it is slack. Where your maker’s diagram has the first cross going into a hole the last main also uses, weave that cross in before you tension the last main.' },
  { title: 'Cut a point on the end',
    says: 'Cut the end at a steep angle with sharp cutters so it ends in a point, and straighten the last few centimetres between your fingers so no kink catches. A multifilament or gut end that frays can be stiffened with a twist of tape, or a drop of glue left to dry.' },
  { title: 'Pull it through, do not push',
    says: 'Once a few millimetres show, take the point in smooth-jawed pliers and pull straight along the line of the hole. Never lever against the frame or the grommet.' },
  { title: 'If you use an awl, open beside the string',
    says: 'Use a stringing awl with a rounded tip, never a sharp one. Go in from the side the second string will enter, along the string already there, and ease that string aside with a gentle twist: the awl opens the gap between the strings, not the grommet wall. Feed the end in along the awl and draw the awl out. A pointed offcut of string makes a softer awl.' },
  { title: 'Check the grommets first',
    says: 'A split or flattened grommet makes every shared hole harder and can cut the string. Grommet strips are a cheap wear part: replace a damaged one before you string.' },
];

/** The holes this guide's method sends two strings through, in the order their first string goes in. */
export function sharedHoles(pattern: readonly [number, number]): SharedHole[] {
  const [mains, crosses] = pattern;
  const { left, right } = mainOrder(mains);
  const end = (k: number): End => (k % 2 === 1 ? 'to' : 'from');
  const out: SharedHole[] = [];
  for (const s of [left, right]) if (s.length > 1) out.push({ at: { axis: 'mains', index: s[s.length - 2], end: end(s.length) }, second: 'mains tie-off' });
  // The last cross ends on the right when the crosses count is odd (the first goes left to right).
  const side = crosses % 2 === 1 ? right : left;
  if (side.length) out.push({ at: { axis: 'mains', index: side[side.length - 1], end: 'from' }, second: 'crosses tie-off' });
  return out;
}

/** One piece of string as the guide talks about it. Empty when the racquet keeps its stock strings. */
export interface Piece {
  /** "Luxilon ALU Power". */
  name: string | null;
  /** "1.25 mm, silver". */
  about: string | null;
  tensionLb: number | null;
  natural?: boolean;
}
export interface Setup {
  mains: Piece;
  crosses: Piece;
}
export const STOCK_SETUP: Setup = { mains: { name: null, about: null, tensionLb: null }, crosses: { name: null, about: null, tensionLb: null } };

/** Mains and crosses of different strings (or gauges). */
export const isHybrid = (s: Setup): boolean => s.mains.name !== s.crosses.name || s.mains.about !== s.crosses.about;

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

/** Which of the mains each side takes, from the centre out. An odd count gives the left the centre main. */
export function mainOrder(mains: number): { left: number[]; right: number[] } {
  const l0 = mains % 2 === 0 ? mains / 2 - 1 : (mains - 1) / 2;
  const left = Array.from({ length: l0 + 1 }, (_, k) => l0 - k);
  const right = Array.from({ length: mains - l0 - 1 }, (_, k) => l0 + 1 + k);
  return { left, right };
}

/** How long one beat plays on the model, ms: quicker when a step has many, so none drags. */
export const beatMs = (beats: number): number => Math.round(Math.min(1700, Math.max(650, 9000 / beats)));
/** How long a step takes to play through once, ms, with a pause at its end. */
export const stepMs = (s: Step): number => s.beats.length * beatMs(s.beats.length) + 1600;

/** How many crosses get their own step for the weave, after the first. */
const WEAVE_SHOWN = 3;

const lb = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} lb`;
const tensionTo = (p: Piece) => (p.tensionLb === null ? 'to your tension' : `to ${lb(p.tensionLb)}`);
const tieTension = (p: Piece) => p.tensionLb === null
  ? 'Pull the tie-off string to tension (many stringers add about 10% here to make up for the knot)'
  : `Pull the tie-off string to tension (many stringers add about 10% here, about ${lb(Math.round(p.tensionLb * 1.1))}, to make up for the knot)`;
const pieceSaid = (what: string, p: Piece) => p.name ? `${what}: ${p.name}${p.about ? `, ${p.about}` : ''}${p.tensionLb !== null ? `, at ${lb(p.tensionLb)}` : ''}.` : '';

export interface StepOptions {
  lengths?: Lengths | null;
  setup?: Setup;
}

/**
 * Every step of stringing a racquet with this pattern, grouped as a stringer would: cut and mount,
 * start the mains, work them out, tie off, start the crosses, weave, work down, tie off, finish.
 * `lengths` adds the cutting lengths when the model's strings are known; `setup` the strings and
 * tensions chosen on the Build page.
 */
export function stringingSteps(pattern: readonly [number, number], { lengths = null, setup = STOCK_SETUP }: StepOptions = {}): Step[] {
  const [mains, crosses] = pattern;
  const { left, right } = mainOrder(mains);
  const perSide = Math.max(left.length, right.length);
  const main = (index: number): LineRef => ({ axis: 'mains', index });
  const cross = (index: number): LineRef => ({ axis: 'crosses', index });
  /** The k-th main out from the centre (from 1) runs up from the throat when k is odd. */
  const upward = (k: number) => k % 2 === 1;
  const startOf = (k: number): End => (upward(k) ? 'from' : 'to');
  const endOf = (k: number): End => (upward(k) ? 'to' : 'from');
  const hybrid = isHybrid(setup);
  const steps: Step[] = [];
  const strung: LineRef[] = [];
  const add = (s: Omit<Step, 'strung' | 'shared'> & { shared?: string[] }) => {
    steps.push({ shared: [], ...s, strung: [...strung] });
    for (const b of s.beats) for (const p of b.pulls) strung.push(p.line);
  };
  const cl = left[0];
  const cr = right[0];
  const holes = sharedHoles(pattern);
  const endName = (e: End) => (e === 'from' ? 'throat' : 'head');
  const mainsShared = holes.filter((h) => h.second === 'mains tie-off');
  const crossesShared = holes.find((h) => h.second === 'crosses tie-off');
  /** Mains out from the centre, counted from 1, as the guide numbers them. */
  const nth = (index: number) => Math.max(left.indexOf(index), right.indexOf(index)) + 1;
  const holeName = (h: SharedHole) => `main ${nth(h.at.index)}’s ${endName(h.at.end)} hole on the ${left.includes(h.at.index) ? 'left' : 'right'}`;
  const { mains: mp, crosses: cp } = setup;

  // ---------- prepare ----------

  const pieces = [pieceSaid('Mains', mp), pieceSaid('Crosses', hybrid || cp.tensionLb !== mp.tensionLb ? cp : { ...cp, name: cp.name && 'the same string', about: null })].filter(Boolean);
  const cut = lengths
    ? [`Cut about ${feet(lengths.mainsM)} (${metres(lengths.mainsM)}) for the mains and ${feet(lengths.crossesM)} (${metres(lengths.crossesM)}) for the crosses: our estimate from this model, with room for the tension head and the knots.`,
       hybrid ? 'This is a hybrid, so the two pieces come from two strings: a half set (usually 20 ft) or a reel of each.'
       : lengths.mainsM + lengths.crossesM <= SET_M ? 'One 40 ft set covers both pieces.' : 'That is more than one 40 ft set: use a reel, or a longer set.']
    : [hybrid ? 'This is a hybrid: cut the mains from one string and the crosses from the other.' : 'Cut a 40 ft set roughly in two: a little under half for the mains, the rest for the crosses.'];
  const gut = mp.natural || cp.natural ? ['Natural gut is easily damaged: never let it kink, and pull it through slowly.'] : [];
  add({
    phase: 'prepare',
    title: 'Cut the string and mount the frame',
    says: [`This frame is ${mains} × ${crosses}, strung with two pieces: one for the ${mains} mains, one for the ${crosses} crosses.`,
      ...pieces, ...cut, ...gut,
      'Mount the frame face up, held at the head and throat (and at 3 and 9 o’clock on a six-point mount). Tighten the supports evenly, just enough to hold it.'],
    view: { kind: 'bed' },
    beats: [{ label: 'Supports at the head, throat and sides', pulls: [], tensioned: [],
      marks: [{ kind: 'mount', where: 'head' }, { kind: 'mount', where: 'throat' }, { kind: 'mount', where: 'left' }, { kind: 'mount', where: 'right' }] },
      ...(holes.length ? [{ label: `${holes.length} holes that will take two strings`, pulls: [], tensioned: [], marks: holes.map((h) => ({ kind: 'shared' as const, at: h.at })), view: { kind: 'ends' as const, at: holes.map((h) => h.at) } }] : [])],
    knot: null,
    detail: holes.map((h) => `${holeName(h)[0].toUpperCase()}${holeName(h).slice(1)}: the main, then the ${h.second}.`),
    shared: holes.length ? [
      `${holes.length} holes will take two strings: ${mainsShared.length ? `the mains tie off into ${mainsShared.length === 2 && nth(mainsShared[0].at.index) === nth(mainsShared[1].at.index) ? `main ${nth(mainsShared[0].at.index)}’s ${endName(mainsShared[0].at.end)} holes, left and right` : mainsShared.map(holeName).join(' and ')}` : ''}${mainsShared.length && crossesShared ? ', and ' : ''}${crossesShared ? `the crosses tie off into ${holeName(crossesShared)}` : ''}. They are marked on the frame.`,
      `Get ready now: cut ${holes.length} pull loops of thin, slick string, and have sharp cutters and smooth-jawed pliers to hand. The guide says when each loop goes in. Your maker’s diagram may name other tie-off holes; the ways below work for any of them.`,
    ] : [],
  });

  // ---------- mains ----------

  const centre = [main(cl), ...(cr === undefined ? [] : [main(cr)])];
  add({
    phase: 'mains',
    title: 'Start at the two centre mains',
    says: ['Feed both ends of the mains piece in at the two centre holes of the throat, up the bed and out through the head. Pull through until the ends are even.',
      `Pull one centre main ${tensionTo(mp)} at the head and clamp it just inside the frame, then the other. Every string from here on is the same: pull, clamp, move on.`],
    view: { kind: 'lines', lines: centre },
    beats: [
      { label: 'In at the throat, out at the head', pulls: centre.map((l) => ({ line: l, start: 'from' as End, after: null })), tensioned: [],
        marks: centre.map((l) => ({ kind: 'hole' as const, at: { ...l, end: 'from' as End } })), view: { kind: 'ends', at: centre.map((l) => ({ ...l, end: 'from' as End })) } },
      { label: `Pull each ${tensionTo(mp)} and clamp`, pulls: [], tensioned: centre, marks: centre.map((l) => ({ kind: 'clamp' as const, at: { ...l, end: 'to' as End } })) },
    ],
    knot: null,
    detail: ['Centre mains: in at the throat, out at the head, then tensioned one at a time.'],
  });
  const outward: Beat[] = [];
  const outwardDetail: string[] = [];
  for (let k = 2; k <= perSide; k++) {
    const sides = [left, right].filter((s) => s[k - 1] !== undefined);
    const pulls: Pull[] = sides.map((s) => ({ line: main(s[k - 1]), start: startOf(k), after: { ...main(s[k - 2]), end: endOf(k - 1) } }));
    const way = upward(k) ? 'up from the throat' : 'down from the head';
    const label = sides.length === 2 ? `Mains ${k}, left and right: ${way}` : `Main ${k}, ${sides[0] === left ? 'left' : 'right'}: ${way}`;
    const loops = holes.filter((h) => pulls.some((p) => p.line.index === h.at.index));
    outward.push({ label: loops.length ? `${label} · slip in a pull loop` : label, pulls, tensioned: pulls.map((p) => p.line),
      marks: [...pulls.map((p) => ({ kind: 'clamp' as const, at: { ...p.line, end: p.start === 'from' ? 'to' as End : 'from' as End } })), ...loops.map((h) => ({ kind: 'shared' as const, at: h.at }))] });
    outwardDetail.push(label + (loops.length ? `: before tensioning, slip a pull loop into ${loops.map(holeName).join(' and ')} (for the ${loops[0].second}).` : '.'));
  }
  add({
    phase: 'mains',
    title: 'Work the mains outwards',
    says: [`Take each end round the outside of the frame into the next main hole out, and pull it through. The mains go alternately down from the head and up from the throat, ${perSide - 1} more on each side.`,
      `One side at a time: pull ${tensionTo(mp)}, clamp, then the other side. Keep the clamps close to the frame and move them out with you.`],
    view: { kind: 'bed' },
    beats: outward,
    knot: null,
    detail: outwardDetail,
    shared: holes.length ? [`Near the end of the mains, ${holes.length} holes get a pull loop: ${holes.map((h) => `${holeName(h)} (for the ${h.second})`).join(', ')}. Slip each in once its main is through and before you tension it.`] : [],
  });
  const sides = [left, right].filter((s) => s.length);
  const lastMains = sides.map((s) => ({ ...main(s[s.length - 1]), end: endOf(s.length) }));
  const mainsTies = sides.filter((s) => s.length > 1).map((s) => ({ at: { ...main(s[s.length - 1]), end: endOf(s.length) }, into: { ...main(s[s.length - 2]), end: endOf(s.length) } }));
  const mainsEnd = lastMains.every((e) => e.end === 'from') ? 'throat' : lastMains.every((e) => e.end === 'to') ? 'head' : 'throat and head';
  add({
    phase: 'mains',
    title: 'Tie off the mains',
    says: [`The last mains finish at the ${mainsEnd}. Take each end into the tie-off hole: here the ${mainsEnd} hole of the main next in, which that main already goes through.`,
      `${tieTension(mp)}, then tie a double half hitch round the anchor string. Release the clamps only once both knots are tight.`],
    view: { kind: 'ends', at: lastMains },
    beats: [{ label: 'Into the tie-off holes, then the knot', pulls: [], tensioned: [], marks: mainsTies.flatMap((t) => [{ kind: 'tie' as const, ...t }, { kind: 'shared' as const, at: t.into }]) }],
    knot: 'double-half-hitch',
    detail: [],
    shared: mainsShared.length ? ['Each tie-off hole already holds a main. Put the end through the eye of the pull loop and draw the loop out; without one, cut a point on the end and see the ways below.'] : [],
  });

  // ---------- crosses ----------

  /** The j-th cross from the head (from 1) runs left to right when j is odd. */
  const rightward = (j: number) => j % 2 === 1;
  const crossStart = (j: number): End => (rightward(j) ? 'from' : 'to');
  const crossEnd = (j: number): End => (rightward(j) ? 'to' : 'from');
  const dirOf = (j: number) => (rightward(j) ? 'left to right' : 'right to left');
  const crossBeat = (j: number): Beat => {
    const index = crosses - j;
    return {
      label: `Cross ${j} of ${crosses}: ${dirOf(j)}`,
      pulls: [{ line: cross(index), start: crossStart(j), after: j === 1 ? null : { ...cross(index + 1), end: crossEnd(j - 1) }, over: j % 2 === 1 }],
      tensioned: [cross(index)],
      marks: [{ kind: 'clamp', at: { ...cross(index), end: crossEnd(j) } }],
    };
  };
  const top = crosses - 1;
  const crossesDiffer = cp.tensionLb !== null && mp.tensionLb !== null && cp.tensionLb !== mp.tensionLb;
  add({
    phase: 'crosses',
    title: 'Start the crosses at the head',
    says: [`Crosses start at the top, under the head, and work down to the throat: starting at the head keeps the frame from being pulled long.${hybrid && cp.name ? ` Change to the crosses piece, ${cp.name}.` : ''}`,
      'Feed it in at the top cross hole on the left and tie a starting knot round the anchor string outside the frame.',
      `Weave the first cross over one main and under the next, all the way across, then pull it ${tensionTo(cp)}${crossesDiffer ? ', the crosses’ own tension' : ''} and clamp.`],
    view: { kind: 'lines', lines: [cross(top)] },
    beats: [
      { label: 'In at the top left, starting knot', pulls: [], tensioned: [], marks: [{ kind: 'hole', at: { ...cross(top), end: 'from' } }], view: { kind: 'ends', at: [{ ...cross(top), end: 'from' }] } },
      { ...crossBeat(1), label: 'Weave across, pull and clamp' },
    ],
    knot: 'starting',
    detail: [`Cross 1 of ${crosses}: ${dirOf(1)}, tied with a starting knot.`],
  });
  const shown = Math.min(WEAVE_SHOWN, crosses - 1);
  const weave = Array.from({ length: shown }, (_, i) => crossBeat(i + 2));
  add({
    phase: 'crosses',
    title: 'Weave the next crosses',
    says: ['Go round the outside of the frame to the next hole down and weave back the other way.',
      'Each cross takes the opposite path to the one above it: under where that one went over. Pull it through steadily so the strings do not burn each other, then tension and clamp.'],
    view: { kind: 'lines', lines: weave.map((b) => b.pulls[0].line) },
    beats: weave,
    knot: null,
    detail: weave.map((b) => b.label + '.'),
  });
  if (crosses - 1 > shown) {
    const rest = Array.from({ length: crosses - 1 - shown }, (_, i) => crossBeat(i + 2 + shown));
    add({
      phase: 'crosses',
      title: 'Work down to the throat',
      says: [`The same again for the other ${rest.length} crosses, alternating sides and weave, down to the throat.`,
        'Check every few crosses that the mains are still straight; push any that have bowed back into line.'],
      view: { kind: 'bed' },
      beats: rest,
      knot: null,
      detail: rest.map((b) => b.label + '.'),
    });
  }
  const lastCross: EndRef = { ...cross(0), end: crossEnd(crosses) };
  const crossesInto = crossesShared?.at ?? null;
  add({
    phase: 'crosses',
    title: 'Tie off the crosses',
    says: [`The last cross ends on the ${lastCross.end === 'to' ? 'right' : 'left'}, by the throat. Take the end into the tie-off hole just below it: the throat hole of the outermost main.`,
      `${tieTension(cp)}, then tie a Parnell knot round the anchor string and pull it down tight against the frame.`],
    view: { kind: 'ends', at: [lastCross] },
    beats: [{ label: 'Into the tie-off hole, then the knot', pulls: [], tensioned: [], marks: crossesInto ? [{ kind: 'tie', at: lastCross, into: crossesInto }, { kind: 'shared', at: crossesInto }] : [] }],
    knot: 'parnell',
    detail: [],
    shared: crossesInto ? ['This hole holds the outermost main at full tension, so it is the tightest of them. Use the pull loop; without one, cut a point on the end, pull it through with pliers, and see the ways below.'] : [],
  });

  // ---------- finish ----------

  add({
    phase: 'finish',
    title: 'Check the bed and trim',
    says: ['Release the frame from the mounts slowly and evenly, and straighten any main that has been pushed out of line.',
      'Trim the knot tails to a few millimetres. Note the strings and tensions, so the next restring can match or change them.',
      'The maker’s stringing instructions win wherever they differ from this guide: they name the tie-off holes and any skipped holes.'],
    view: { kind: 'whole' },
    beats: [{ label: 'Done', pulls: [], tensioned: [], marks: [] }],
    knot: null,
    detail: [],
  });
  return steps;
}

/** Every string pulled in these steps, in order. */
export const pullsOf = (steps: Step[]): Pull[] => steps.flatMap((s) => s.beats.flatMap((b) => b.pulls));

/** The first step of each phase, for the guide's chapter marks. */
export function phaseStarts(steps: Step[]): Record<Phase, number> {
  const out = {} as Record<Phase, number>;
  for (const p of PHASES) out[p] = steps.findIndex((s) => s.phase === p);
  return out;
}
