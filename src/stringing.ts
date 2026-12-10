// How to string a racquet, worked out from its pattern: the order every string goes in, which
// way it runs, where it starts and where it is tied off. Pure and browser-safe: the gallery's
// stringing guide draws these steps on the model, and nothing here knows about three.js.
//
// The method is the common two-piece one: the mains are one piece, started at the two centre
// mains from the throat and worked outwards; the crosses are another, started at the head and
// worked down to the throat, each woven the other way from the one before. A maker's own
// stringing instructions win wherever they differ (skipped holes, shared holes, tie-off holes).
import type { HoleLabel, StringingPattern } from './core/spec';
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
  | { kind: 'clamp'; at: EndRef }
  /** These crosses' weave, shown at every main: over or under, to check one against the next. */
  | { kind: 'weave'; lines: LineRef[] };

/** What the camera looks at. */
export type View =
  | { kind: 'whole' }
  | { kind: 'bed' }
  /** Close on where these ends meet the frame. */
  | { kind: 'ends'; at: EndRef[] }
  /** Along the whole of these strings. */
  | { kind: 'lines'; lines: LineRef[] }
  /** As close as the camera goes, on the knot tied at this hole. */
  | { kind: 'knot'; at: EndRef };

/** One moment of a step, played in turn on the model: these strings go in, these are pulled to tension. */
export interface Beat {
  /** What is happening, in a few words ("Mains 3, left and right"). */
  label: string;
  pulls: Pull[];
  tensioned: LineRef[];
  marks: Mark[];
  /** Where the camera goes for this beat; the step's view when absent. */
  view?: View;
  /** What your hands do on this beat, with the holes by name: for following along, one string at a time. */
  does?: string[];
  /** The knot tied on this beat. */
  knot?: KnotId;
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
  /** Things to look over before going on: the mistakes this step is where you catch. */
  checks: string[];
  /** Where the instructions this step follows are published (the first step only), and how the guide names them. */
  source: { brand: string; url: string; by: 'maker' | 'retailer' | 'chart'; name: string } | null;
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

/** A hole that takes two strings: its own string, and a tie-off or a start beside it. */
export interface SharedHole {
  /** The hole, named by its own string's end. */
  at: EndRef;
  /** What else goes through it. */
  what: 'mains tie-off' | 'crosses start' | 'crosses tie-off';
  /** How the guide names it: the maker's label ("6T on the left") or the string's own ("main 7’s throat hole on the left"). */
  name: string;
}

export type Side = 'left' | 'right';

/** A maker's stringing instructions, as the guide uses them. */
export interface Maker {
  brand: string;
  pattern: StringingPattern;
}

/** Where a string ends and the hole it is tied off in (null where the maker's hole cannot be placed on the model). */
export interface Tie {
  at: EndRef;
  into: EndRef | null;
  name: string;
}

/** How a frame is strung: the guide's method, with the maker's holes wherever it has them. */
export interface Plan {
  maker: Maker | null;
  /** The end the centre mains go in at. */
  mainsFrom: End;
  /** Holes the mains skip at each end, by number out from the centre. */
  skips: Record<End, number[]>;
  /** One for each side. */
  mainsTies: Tie[];
  /** Where the first cross goes in. */
  crossesIn: { at: EndRef; name: string };
  /** The crosses' starting end tied off in a hole, as the maker has it; null: held by a starting knot. */
  startTie: Tie | null;
  crossesTie: Tie | null;
  shared: SharedHole[];
}

/** Two pieces of string, one piece, or one piece taken round the outside so the crosses still run head to throat. */
export type Method = 'two-piece' | 'one-piece' | 'atw';
export const METHOD_LABEL: Record<Method, string> = { 'two-piece': 'Two-piece', 'one-piece': 'One-piece', atw: 'Around the world' };

/** How a machine pulls tension. */
export type Tensioner = 'drop-weight' | 'crank' | 'electronic';
/** Fixed clamps ride on the turntable; flying clamps hold one string against the next. */
export type Clamps = 'fixed' | 'flying';
/** The stringing machine the guide is worded for and drawn with. */
export interface Machine {
  tensioner: Tensioner;
  clamps: Clamps;
}
export const TENSIONERS: readonly Tensioner[] = ['drop-weight', 'crank', 'electronic'];
export const TENSIONER_LABEL: Record<Tensioner, string> = { 'drop-weight': 'Drop weight', crank: 'Crank (lockout)', electronic: 'Electronic' };
export const CLAMPS_LABEL: Record<Clamps, string> = { fixed: 'Fixed clamps', flying: 'Flying clamps' };
export const STOCK_MACHINE: Machine = { tensioner: 'crank', clamps: 'fixed' };

/** How each kind of tension head is worked: in a few words for every pull, and in full once. */
export const PULL_HOW: Record<Tensioner, { verb: string; says: string }> = {
  'drop-weight': {
    verb: 'lower the bar until it rests level',
    says: 'Drop weight: with the bar raised, take the string round the drum and into the gripper, then let the bar down; never push it down or hold it up. The string is at tension when the bar floats level. If it stops well above or below level, raise it, load the gripper again with a little more or less slack, and let it down again. Clamp while the bar is still pulling, then raise it.',
  },
  crank: {
    verb: 'turn the crank until it locks',
    says: 'Crank: lay the string in the gripper and turn the crank steadily until it locks out. A lockout stops pulling the moment it locks and the string goes on stretching, so clamp straight away, then wind the crank back to free the string.',
  },
  electronic: {
    verb: 'press pull and let it settle',
    says: 'Electronic: lay the string in the gripper and press pull. It keeps pulling to hold the tension as the string stretches, so give it a moment to settle, clamp, and only then release it.',
  },
};
export const CLAMP_HOW: Record<Clamps, string> = {
  fixed: 'Fixed clamps: bring the clamp up under the string just inside the frame, close it on the string, then lock its base. Release the tension head only once the clamp is locked.',
  flying: 'Flying clamps always ride over two strings: each holds the string you have just pulled against the tensioned string beside it, just inside the frame at the end you pulled. Release the tension head only once the clamp is closed.',
};

const other = (e: End): End => (e === 'from' ? 'to' : 'from');
const endName = (e: End) => (e === 'from' ? 'throat' : 'head');
const labelOf = (label: HoleLabel): { n: number; end: End } | null => {
  const m = /^(\d+)([HT])$/.exec(label);
  return m ? { n: Number(m[1]), end: m[2] === 'H' ? 'to' : 'from' } : null;
};

/**
 * The string whose hole a maker's label names, on one side. Holes are counted along the frame
 * from the centre of the head or throat: the mains' holes, except the ones they skip, which
 * belong to crosses (the outer mains go round them); past the last main, the crosses' holes go on
 * from the top (at the head) or the bottom (at the throat). Null where the count runs off the bed.
 */
export function holeOf(label: HoleLabel, side: Side, pattern: readonly [number, number], skips: Record<End, number[]>): EndRef | null {
  const l = labelOf(label);
  if (!l) return null;
  const { left, right } = mainOrder(pattern[0]);
  const own = side === 'left' ? left : right;
  let mains = 0;
  let crosses = 0;
  let isMain = false;
  for (let i = 1; i <= l.n; i++) {
    isMain = !skips[l.end].includes(i) && mains < own.length;
    if (isMain) mains++;
    else crosses++;
  }
  if (isMain) return { axis: 'mains', index: own[mains - 1], end: l.end };
  if (crosses > pattern[1]) return null;
  return { axis: 'crosses', index: l.end === 'to' ? pattern[1] - crosses : crosses - 1, end: side === 'left' ? 'from' : 'to' };
}

/** A hole of the frame, as stringers and makers' sheets name it. */
export interface Hole {
  /** "7H", "8T": counted out from the centre of the head or the throat, the same on each side. */
  label: HoleLabel;
  side: Side;
  /** The string end that goes through it. */
  at: EndRef;
  /** A hole the mains pass by: it takes a cross. */
  skipped: boolean;
}

const endKey = (e: EndRef) => `${e.axis}${e.index}${e.end}`;

/**
 * Every hole of the frame by name, each once: head holes (H) down each side to the middle cross,
 * throat holes (T) up to it. The count follows `holeOf`, so a maker's label lands on the same hole.
 */
export function holesOf(pattern: readonly [number, number], skips: Record<End, number[]> = { from: [], to: [] }): Hole[] {
  const half = Math.floor(pattern[1] / 2);
  const out: Hole[] = [];
  for (const side of ['left', 'right'] as const) for (const end of ['to', 'from'] as const) {
    for (let n = 1; n <= 60; n++) {
      const label = `${n}${end === 'to' ? 'H' : 'T'}`;
      const at = holeOf(label, side, pattern, skips);
      if (!at || (at.axis === 'crosses' && (end === 'to' ? at.index < half : at.index >= half))) break;
      out.push({ label, side, at, skipped: skips[end].includes(n) });
    }
  }
  return out;
}

/** The name of the hole a string end goes through ("7H"), for a frame with these skips. */
export function holeNamer(pattern: readonly [number, number], skips: Record<End, number[]> = { from: [], to: [] }): (e: EndRef) => Hole | null {
  const byEnd = new Map(holesOf(pattern, skips).map((h) => [endKey(h.at), h]));
  return (e) => byEnd.get(endKey(e)) ?? null;
}

/**
 * Whether a cross goes over a main, seen from the face that is up on the machine. The top cross
 * goes over the leftmost main, and the weave alternates along every string from there.
 */
export function isOver(pattern: readonly [number, number], main: number, cross: number): boolean {
  return (main + (pattern[1] - 1 - cross)) % 2 === 0;
}

/** The end of the string that goes to the tension head on a beat: the far end of the string it tensions. Null: nothing is pulled. */
export function tensionEnd(b: Beat): EndRef | null {
  const l = b.tensioned[0];
  if (!l) return null;
  const pull = b.pulls.find((p) => p.line.axis === l.axis && p.line.index === l.index);
  if (pull) return { ...l, end: other(pull.start) };
  const clamp = b.marks.find((m) => m.kind === 'clamp' && m.at.axis === l.axis && m.at.index === l.index);
  return { ...l, end: clamp?.kind === 'clamp' ? clamp.at.end : 'to' };
}

/** How the guide names a string: mains out from the centre, crosses down from the head, from 1. */
function stringName(l: LineRef, pattern: readonly [number, number]): string {
  if (l.axis === 'crosses') return `cross ${pattern[1] - l.index}`;
  const { left, right } = mainOrder(pattern[0]);
  return `main ${Math.max(left.indexOf(l.index), right.indexOf(l.index)) + 1}`;
}

/** The plan for a frame: the guide's two-piece method, with the maker's holes where `maker` gives them. */
export function planOf(pattern: readonly [number, number], maker: Maker | null = null, method: Method = 'two-piece'): Plan {
  const [mains, crosses] = pattern;
  const { left, right } = mainOrder(mains);
  const perSide = Math.max(left.length, right.length);
  const p = maker?.pattern;
  const skips: Record<End, number[]> = { from: [], to: [] };
  for (const s of p?.mainsSkip ?? []) {
    const l = labelOf(s);
    if (l) skips[l.end].push(l.n);
  }
  const at = (label: HoleLabel, side: Side) => holeOf(label, side, pattern, skips);
  const sideOf = (e: EndRef): Side => (e.axis === 'mains' ? (left.includes(e.index) ? 'left' : 'right') : e.end === 'from' ? 'left' : 'right');
  const generic = (e: EndRef) => `${stringName(e, pattern)}’s ${e.axis === 'mains' ? `${endName(e.end)} hole` : 'hole'} on the ${sideOf(e)}`;
  const named = (label: HoleLabel | undefined, e: EndRef) => (label ? `${label} on the ${sideOf(e)}` : generic(e));

  // The last main ends where the maker ties the mains off, so they start at the end that brings them there.
  const ties = p?.twoPiece?.mainsTieOff;
  const one = method !== 'two-piece';
  const tieEnds = new Set((ties ?? []).map((t) => labelOf(t)?.end));
  const tieEnd = tieEnds.size === 1 ? [...tieEnds][0] ?? null : null;
  const mainsFrom: End = p?.mainsStart ? (p.mainsStart === 'head' ? 'to' : 'from') : tieEnd ? (perSide % 2 === 0 ? tieEnd : other(tieEnd)) : 'from';
  const endOf = (k: number): End => (k % 2 === 1 ? other(mainsFrom) : mainsFrom);

  const mainsTies: Tie[] = [];
  [left, right].forEach((s, i) => {
    if (!s.length) return;
    const end: EndRef = { axis: 'mains', index: s[s.length - 1], end: endOf(s.length) };
    const side: Side = i === 0 ? 'left' : 'right';
    // One piece: only the short side (the right) is tied off after the mains; around the world, neither.
    if (method === 'atw' || (one && side !== SHORT)) return;
    const label = one ? p?.onePiece?.mainsTieOff?.[0] : ties ? ties[Math.min(i, ties.length - 1)] : undefined;
    const into = label ? at(label, side) : s.length > 1 ? { axis: 'mains' as const, index: s[s.length - 2], end: end.end } : null;
    if (label || into) mainsTies.push({ at: end, into, name: label ? `${label} on the ${side}` : generic(into!) });
  });

  const top = crosses - 1;
  const first: EndRef = { axis: 'crosses', index: top, end: 'from' };
  const startLabel = one ? undefined : p?.twoPiece?.crossesStart;
  const crossesIn = { at: (startLabel && at(startLabel, 'left')) || first, name: named(startLabel, first) };
  if (startLabel) crossesIn.name = `${startLabel} on the left`;

  const crossTies = (method === 'atw' ? undefined : one ? p?.onePiece?.crossesTieOff : p?.twoPiece?.crossesTieOff) ?? [];
  const headTie = crossTies.find((t) => labelOf(t)?.end === 'to');
  const throatTie = crossTies.find((t) => labelOf(t)?.end === 'from');
  // Around the world: the short side strings the top cross right to left and is tied off beside the long side's last main at the head.
  const beside: EndRef | null = left.length > 1 ? { axis: 'mains', index: left[left.length - 2], end: 'to' } : null;
  const startTie: Tie | null = method === 'atw'
    ? beside && { at: first, into: beside, name: generic(beside) }
    : headTie && !one ? { at: first, into: at(headTie, 'left'), name: `${headTie} on the left` } : null;
  // The last cross: the bottom one, or (around the world, where the bottom one went in early) the one above it,
  // which runs right to left when it is an even number from the head.
  const lastIndex = method === 'atw' ? 1 : 0;
  const finishSide: Side = method === 'atw' ? ((crosses - 1) % 2 === 0 ? 'left' : 'right') : crosses % 2 === 1 ? 'right' : 'left';
  const last: EndRef = { axis: 'crosses', index: lastIndex, end: finishSide === 'right' ? 'to' : 'from' };
  const outer = (finishSide === 'right' ? right : left).at(-1);
  const genericInto: EndRef | null = outer === undefined ? null : { axis: 'mains', index: outer, end: 'from' };
  const crossesTie: Tie | null = throatTie
    ? { at: last, into: at(throatTie, finishSide), name: `${throatTie} on the ${finishSide}` }
    : genericInto ? { at: last, into: genericInto, name: generic(genericInto) } : null;

  const shared: SharedHole[] = [];
  const add = (t: Tie | null, what: SharedHole['what']) => {
    if (!t?.into || (t.into.axis === t.at.axis && t.into.index === t.at.index)) return;
    shared.push({ at: t.into, what, name: t.name });
  };
  for (const t of mainsTies) add(t, 'mains tie-off');
  if (crossesIn.at.axis === 'mains') shared.push({ at: crossesIn.at, what: 'crosses start', name: crossesIn.name });
  add(startTie, 'crosses tie-off');
  add(crossesTie, 'crosses tie-off');
  return { maker, mainsFrom, skips, mainsTies, crossesIn, startTie, crossesTie, shared };
}

/** One piece: the short side strings the mains on this side and is tied off; the long side does the rest. */
const SHORT: Side = 'right';

/**
 * The ways this frame can be strung. Two pieces always. One piece where the mains finish at the
 * head, so the long side goes straight into the top cross; where they finish at the throat, one
 * piece would string the crosses from the throat up, which some makers do not allow, so the
 * around-the-world pattern stands in for it: one piece, crosses still from the head down.
 */
export function methodsOf(pattern: readonly [number, number], maker: Maker | null = null): Method[] {
  const { left, right } = mainOrder(pattern[0]);
  if (left.length !== right.length || left.length < 3 || pattern[1] < 6) return ['two-piece'];
  const from = planOf(pattern, maker).mainsFrom;
  const end = left.length % 2 === 1 ? other(from) : from;
  return end === 'to' ? ['two-piece', 'one-piece'] : ['two-piece', 'atw'];
}

/** The holes a frame's plan sends two strings through. */
export const sharedHoles = (pattern: readonly [number, number], maker: Maker | null = null): SharedHole[] => planOf(pattern, maker).shared;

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
  /** One piece: the whole length, and how much of it the short side takes (the plain way; round the world). */
  wholeM: number;
  shortM: number;
  shortAtwM: number;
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
  // The short side: the mains to the right of the centre, a tie-off, and enough to reach the tension head.
  const mains = beds.mains.lines.map((l) => l.to - l.from + WRAP_M);
  const half = mains.slice(Math.ceil(mains.length / 2)).reduce((a, b) => a + b, 0);
  const crosses = beds.crosses.lines.map((l) => l.to - l.from + WRAP_M);
  const outer = mains[mains.length - 1] ?? 0;
  return {
    mainsM: halfFoot(run('mains') + 2 * PULL_END_M),
    crossesM: halfFoot(run('crosses') + KNOT_END_M + PULL_END_M),
    wholeM: halfFoot(run('mains') + run('crosses') + 2 * PULL_END_M),
    shortM: halfFoot(half + PULL_END_M),
    shortAtwM: halfFoot(half - outer + (crosses[crosses.length - 1] ?? 0) + PULL_END_M),
  };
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
  /** The maker's stringing instructions for this frame, where researched. */
  maker?: Maker | null;
  /** One string to a beat, for following along with the racquet on the machine. */
  single?: boolean;
  /** The machine the pulls are worded for; null: any. */
  machine?: Machine | null;
  /** Two pieces unless the frame allows the way asked for (`methodsOf`). */
  method?: Method;
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The maker's two-piece instructions in a sentence, in their own hole labels. */
/** How the guide names a frame's instructions: the maker's own, or whoever else lists them. */
export function sourceName(m: Maker): string {
  const s = m.pattern.source;
  if (s.by === 'maker') return `${m.brand}’s stringing instructions for this frame`;
  return `${s.name ?? (s.by === 'retailer' ? 'A retailer' : 'A pattern chart')}${s.name ? '’s' : ''} stringing pattern for this frame`;
}
/** Who the guide says ties or skips a hole: the maker, or the chart it follows. */
const whoSays = (m: Maker): string => (m.pattern.source.by === 'maker' ? m.brand : m.pattern.source.name ?? 'The chart');

function makerSaid(m: Maker): string {
  const p = m.pattern;
  const parts = [
    p.mainsStart ? `start the mains at the ${p.mainsStart}` : '',
    p.mainsSkip.length ? `the mains skip ${list(p.mainsSkip)}` : 'the mains skip no holes',
    p.twoPiece?.mainsTieOff ? `tie off the mains at ${list(p.twoPiece.mainsTieOff)}` : '',
    p.twoPiece?.crossesStart ? `start the crosses at ${p.twoPiece.crossesStart}` : '',
    p.twoPiece?.crossesTieOff ? `tie off the crosses at ${list(p.twoPiece.crossesTieOff)}` : '',
  ].filter(Boolean);
  const own = p.source.by === 'maker' ? '' : ` (${p.source.by === 'chart' ? 'a stringing pattern chart' : 'a retailer’s listing'}, not ${m.brand}’s own sheet)`;
  return `${sourceName(m)}${own}, two-piece: ${parts.join('; ')}. Holes are counted out from the centre of the head (H) or the throat (T), the same on each side. The guide follows them.`;
}

/**
 * Every step of stringing a racquet with this pattern, grouped as a stringer would: cut and mount,
 * start the mains, work them out, tie off, start the crosses, weave, work down, tie off, finish.
 * `lengths` adds the cutting lengths when the model's strings are known; `setup` the strings and
 * tensions chosen on the Build page; `maker` the maker's own holes, where they are known;
 * `machine` words every pull for a kind of machine; `single` gives every string its own beat.
 */
export function stringingSteps(pattern: readonly [number, number], { lengths = null, setup = STOCK_SETUP, maker = null, single = false, machine = null, method: asked = 'two-piece' }: StepOptions = {}): Step[] {
  const [mains, crosses] = pattern;
  const { left, right } = mainOrder(mains);
  const perSide = Math.max(left.length, right.length);
  const method: Method = methodsOf(pattern, maker).includes(asked) ? asked : 'two-piece';
  const one = method !== 'two-piece';
  const atw = method === 'atw';
  const plan = planOf(pattern, maker, method);
  const from = plan.mainsFrom;
  const main = (index: number): LineRef => ({ axis: 'mains', index });
  const cross = (index: number): LineRef => ({ axis: 'crosses', index });
  /** The k-th main out from the centre (from 1) starts where the centre mains go in when k is odd. */
  const startOf = (k: number): End => (k % 2 === 1 ? from : other(from));
  const endOf = (k: number): End => other(startOf(k));
  const way = (start: End) => (start === 'from' ? 'up from the throat' : 'down from the head');
  /** One piece is one string: the mains' throughout. */
  const hybrid = !one && isHybrid(setup);
  const steps: Step[] = [];
  const strung: LineRef[] = [];
  const add = (s: Omit<Step, 'strung' | 'shared' | 'source' | 'checks'> & { shared?: string[]; source?: Step['source']; checks?: string[] }) => {
    steps.push({ shared: [], source: null, checks: [], ...s, strung: [...strung] });
    for (const b of s.beats) for (const p of b.pulls) strung.push(p.line);
  };
  const cl = left[0];
  const cr = right[0];
  const mp = setup.mains;
  const cp = one ? setup.mains : setup.crosses;
  const brand = maker ? `${maker.brand}’s` : 'The usual';
  const holeAt = holeNamer(pattern, plan.skips);
  /** A hole by its label; a string's own name where the count does not reach it. */
  const at = (e: EndRef) => holeAt(e)?.label ?? `${stringName(e, pattern)}’s hole`;
  const sideOfMain = (index: number): Side => (left.includes(index) ? 'left' : 'right');
  const flying = machine?.clamps === 'flying';
  /** Taking a string to the tension head, as this machine does it. */
  const pulled = (p: Piece, e: EndRef) => machine
    ? `Take it from ${at(e)} to the tension head and ${PULL_HOW[machine.tensioner].verb}${p.tensionLb === null ? '' : `, at ${lb(p.tensionLb)}`}.`
    : `Pull it ${tensionTo(p)}.`;
  const clamped = (e: EndRef, beside: string | null) => flying && beside
    ? `Clamp it to ${beside} with a flying clamp, close to the frame at the ${e.axis === 'mains' ? endName(e.end) : e.end === 'from' ? 'left' : 'right'}, then let the tension head go.`
    : flying
    ? `There is no string beside it to clamp to yet: put a short offcut of string in the flying clamp’s other slot so it closes squarely, clamp this string with it hard against the last main ${e.axis === 'mains' ? `at the ${endName(e.end)}` : `on the ${e.end === 'from' ? 'left' : 'right'}`}, then let the tension head go gently and see that it holds.`
    : `Clamp it just inside the frame ${e.axis === 'mains' ? `at the ${endName(e.end)}` : `on the ${e.end === 'from' ? 'left' : 'right'}`}, then let the tension head go.`;

  // ---------- prepare ----------

  const pieces = one ? [pieceSaid('String', mp)].filter(Boolean) : [pieceSaid('Mains', mp), pieceSaid('Crosses', hybrid || cp.tensionLb !== mp.tensionLb ? cp : { ...cp, name: cp.name && 'the same string', about: null })].filter(Boolean);
  const cut = one
    ? [lengths
      ? `Cut one length of about ${feet(lengths.wholeM)} (${metres(lengths.wholeM)}): our estimate from this model. Measure ${feet(atw ? lengths.shortAtwM : lengths.shortM)} (${metres(atw ? lengths.shortAtwM : lengths.shortM)}) from one end and mark it: that is the short side.`
      : 'Use one whole length. Measure the short side from one end and mark it: the maker’s pattern gives its length, and without one, allow the mains of one side and two feet over.',
      atw ? `The short side strings the mains to the right of the centre but the last, then the top cross; the long side strings the rest.` : `The short side strings the ${right.length} mains to the right of the centre and is tied off; the long side strings the mains to the left and every cross.`,
      ...(isHybrid(setup) ? ['A hybrid cannot be strung in one piece: this guide shows the mains’ string throughout. Choose two-piece to use both.'] : [])]
    : lengths
    ? [`Cut about ${feet(lengths.mainsM)} (${metres(lengths.mainsM)}) for the mains and ${feet(lengths.crossesM)} (${metres(lengths.crossesM)}) for the crosses: our estimate from this model, with room for the tension head and the knots.`,
       hybrid ? 'This is a hybrid, so the two pieces come from two strings: a half set (usually 20 ft) or a reel of each.'
       : lengths.mainsM + lengths.crossesM <= SET_M ? 'One 40 ft set covers both pieces.' : 'That is more than one 40 ft set: use a reel, or a longer set.']
    : [hybrid ? 'This is a hybrid: cut the mains from one string and the crosses from the other.' : 'Cut a 40 ft set roughly in two: a little under half for the mains, the rest for the crosses.'];
  const gut = mp.natural || cp.natural ? ['Natural gut is easily damaged: never let it kink, and pull it through slowly.'] : [];
  const pattern_ = maker
    ? makerSaid(maker)
    : 'Before you start, find the maker’s stringing pattern for this frame. It names any holes the mains skip and the tie-off holes, and they differ from model to model. We have not checked this frame’s yet, so the guide shows a common method with the tie-offs in the usual places.';
  const holes = plan.shared;
  /** The shared holes one each, with everything that goes through them besides their own string. */
  const byHole: Array<{ at: EndRef; name: string; whats: SharedHole['what'][] }> = [];
  for (const h of holes) {
    const g = byHole.find((x) => x.at.axis === h.at.axis && x.at.index === h.at.index && x.at.end === h.at.end);
    if (g) g.whats.push(h.what);
    else byHole.push({ at: h.at, name: h.name, whats: [h.what] });
  }
  const holeNames = new Map(holesOf(pattern, plan.skips).map((h) => [endKey(h.at), h]));
  const shortName = (g: { at: EndRef; name: string }, long = false) => {
    const h = holeNames.get(endKey(g.at));
    return h ? (long ? `${h.label} on the ${h.side}` : `${h.label} ${h.side}`) : g.name;
  };
  const tieName = (t: Tie) => (t.into ? shortName({ at: t.into, name: t.name }, true) : t.name);
  /** The name the plan gives a tie-off hole, with the hole's label beside it when the plan's name is not already that. */
  const tieBoth = (t: Tie) => (tieName(t) === t.name || t.name.startsWith(tieName(t).split(' ')[0] + ' ') ? t.name : `${tieName(t)} (${t.name})`);
  // Stringers look for these as the tie-offs: call them that wherever they are no more than that.
  const allTies = byHole.every((g) => g.whats.every((w) => w !== 'crosses start'));
  const sharedLabel = allTies
    ? `Tie-off ${byHole.length === 1 ? 'hole' : 'holes'}: ${list(byHole.map((g) => `${shortName(g)} (${g.whats.map((w) => w.replace(' tie-off', '')).join(', ')})`))}`
    : `${byHole.length} ${byHole.length === 1 ? 'hole' : 'holes'} for two strings: the tie-offs and the crosses’ start`;
  const machineSaid = machine ? [PULL_HOW[machine.tensioner].says, CLAMP_HOW[machine.clamps]] : [];
  const tensionSet = mp.tensionLb === null ? 'The tension is set on the machine.'
    : cp.tensionLb !== null && cp.tensionLb !== mp.tensionLb ? `The machine is set to ${lb(mp.tensionLb)} for the mains (${lb(cp.tensionLb)} comes later, for the crosses).`
    : `The machine is set to ${lb(mp.tensionLb)}.`;
  add({
    phase: 'prepare',
    title: 'Cut the string and mount the frame',
    says: [atw
      ? `This frame is ${mains} × ${crosses}, strung here with one piece, around the world: its mains finish at the throat, and this pattern takes the string round the outside so the crosses still go in from the head down.`
      : one ? `This frame is ${mains} × ${crosses}, strung here with one piece: its mains finish at the head, so the long side goes straight on into the top cross.`
      : `This frame is ${mains} × ${crosses}, strung with two pieces: one for the ${mains} mains, one for the ${crosses} crosses.`,
      ...(atw ? ['There are several around-the-world patterns. This is a common one, and we have not checked it against a published source: if your maker gives its own one-piece instructions, follow those.'] : []),
      pattern_, ...pieces, ...cut, ...gut,
      'Mount the frame face up, held at the head and throat (and at 3 and 9 o’clock on a six-point mount). Tighten the supports evenly, just enough to hold it.',
      ...machineSaid],
    view: { kind: 'bed' },
    beats: [{ label: 'Supports at the head, throat and sides', pulls: [], tensioned: [],
      marks: [{ kind: 'mount', where: 'head' }, { kind: 'mount', where: 'throat' }, { kind: 'mount', where: 'left' }, { kind: 'mount', where: 'right' }],
      does: ['Mount the frame face up and snug the supports evenly: firm enough that it cannot rock, never forced.'] },
      ...(byHole.length ? [{ label: sharedLabel, pulls: [], tensioned: [], marks: byHole.map((g) => ({ kind: 'shared' as const, at: g.at })), view: { kind: 'ends' as const, at: byHole.map((g) => g.at) },
        does: [`Find the ${allTies ? 'tie-off holes' : 'holes that will take two strings'}, ringed on the frame: ${list(byHole.map((g) => `${shortName(g, true)} (${list(g.whats.map((w) => `the ${w}`))})`))}. Each takes two strings; cut a pull loop for each.`] }] : [])],
    knot: null,
    detail: byHole.map((g) => `${cap(g.name)}: ${list([stringName(g.at, pattern), ...g.whats.map((w) => `the ${w}`)])}.`),
    shared: holes.length ? [
      `${allTies ? `The tie-off ${byHole.length === 1 ? 'hole takes' : 'holes take'} two strings each` : `${byHole.length} ${byHole.length === 1 ? 'hole takes' : 'holes take'} more than one string`}, marked on the frame: ${list(byHole.map((g) => `${g.name} (${list([stringName(g.at, pattern), ...g.whats.map((w) => `the ${w}`)])})`))}.`,
      `Get ready now: cut ${holes.length} pull loops of thin, slick string, and have sharp cutters and smooth-jawed pliers to hand. The guide says when each loop goes in.${maker ? '' : ' Your maker’s pattern may name other tie-off holes; the ways below work for any of them.'}`,
    ] : [],
    checks: ['No cracks in the frame, and no split or flattened grommets.', tensionSet, 'The frame cannot rock in the supports.'],
    source: maker ? { brand: maker.brand, url: maker.pattern.source.url, by: maker.pattern.source.by, name: sourceName(maker) } : null,
  });

  // ---------- mains ----------

  const centre = [main(cl), ...(cr === undefined ? [] : [main(cr)])];
  const far = other(from);
  const feed: Beat = { label: `In at the ${endName(from)}, out at the ${endName(far)}`, pulls: centre.map((l) => ({ line: l, start: from, after: null })), tensioned: [],
    marks: centre.map((l) => ({ kind: 'hole' as const, at: { ...l, end: from } })), view: { kind: 'ends', at: centre.map((l) => ({ ...l, end: from })) },
    does: [`Feed the two ends in at ${list(centre.map((l) => `${at({ ...l, end: from })} on the ${sideOfMain(l.index)}`))}, along the bed and out at the ${endName(far)}.`,
      one ? 'The short side goes on the right. Pull through until your mark sits at the middle of the loop.' : 'Pull through until the two ends are the same length.'] };
  // One at a time, the first held by a clamp on the other so the loop at the start cannot slip.
  const [first, second] = centre.length === 2 ? [centre[1], centre[0]] : [centre[0], undefined];
  const centreBeats: Beat[] = !single || !second
    ? [{ label: `Pull each ${tensionTo(mp)} and clamp`, pulls: [], tensioned: centre, marks: centre.map((l) => ({ kind: 'clamp' as const, at: { ...l, end: far } })),
        does: [`Clamp one centre main to hold it, pull the other ${tensionTo(mp)} at the ${endName(far)} and clamp it; then pull and clamp the first.`] }]
    : [
      { label: `Centre main, ${sideOfMain(first.index)}: pull and clamp`, pulls: [], tensioned: [first],
        marks: [{ kind: 'clamp', at: { ...second, end: far } }, { kind: 'clamp', at: { ...first, end: far } }],
        view: { kind: 'lines', lines: centre },
        does: [flying
          ? `Pull the loop at the ${endName(from)} snug by hand and put a flying clamp over both centre mains: there is no tensioned string to clamp to yet, so this clamp is the anchor. Your machine’s manual says how it holds the very first pull (often a start pin in the next hole); follow it.`
          : `Clamp the ${sideOfMain(second.index)} centre main just inside the frame at the ${endName(far)}: it holds the loop while you pull the other.`,
          pulled(mp, { ...first, end: far }), clamped({ ...first, end: far }, flying ? 'the other centre main' : null)] },
      { label: `Centre main, ${sideOfMain(second.index)}: pull and clamp`, pulls: [], tensioned: [second], marks: [{ kind: 'clamp', at: { ...second, end: far } }],
        view: { kind: 'lines', lines: centre },
        does: [`Now the ${sideOfMain(second.index)} centre main. ${pulled(mp, { ...second, end: far })}`,
          flying ? `While it is pulling, move the clamp to hold the two tensioned centre mains together, just inside the frame at the ${endName(far)}, then let the tension head go.`
            : 'Once it is pulling, open its clamp; clamp it again just inside the frame, then let the tension head go.'] },
    ];
  add({
    phase: 'mains',
    title: 'Start at the two centre mains',
    says: [one
      ? `Feed the two ends in at the two centre holes of the ${endName(from)}, along the bed and out through the ${endName(far)}: the short side on the right. Pull through until your mark is at the middle of the loop.`
      : `Feed both ends of the mains piece in at the two centre holes of the ${endName(from)}, along the bed and out through the ${endName(far)}. Pull through until the ends are even.`,
      `Pull one centre main ${tensionTo(mp)} at the ${endName(far)} and clamp it just inside the frame, then the other. Every string from here on is the same: pull, clamp, move on.`,
      ...(plan.mainsTies.length ? [`${one ? 'The short side ties' : 'The mains tie'} off at ${list(plan.mainsTies.map(tieName))}, ringed from the first step.`] : [])],
    view: { kind: 'lines', lines: centre },
    beats: [feed, ...centreBeats],
    knot: null,
    detail: [`Centre mains: in at the ${endName(from)}, out at the ${endName(far)}, then tensioned one at a time.`],
    checks: ['The two centre mains run straight up the bed, side by side, not crossed.', 'Both are clamped before you go on.'],
  });
  /** The hole number, out from the centre at this end, of the k-th main. */
  const holeNo = (k: number, end: End) => {
    let n = 0;
    for (let seen = 0; seen < k; ) if (!plan.skips[end].includes(++n)) seen++;
    return n;
  };
  const outward: Beat[] = [];
  const outwardDetail: string[] = [];
  /** Around the world leaves the outermost main of each side for later. */
  const outTo = atw ? perSide - 1 : perSide;
  for (let k = 2; k <= outTo; k++) {
    const sides = [left, right].filter((s) => s[k - 1] !== undefined);
    const pulls: Pull[] = sides.map((s) => ({ line: main(s[k - 1]), start: startOf(k), after: { ...main(s[k - 2]), end: endOf(k - 1) } }));
    // Round the outside from the main before: past any holes the mains skip at that end.
    const turn = startOf(k);
    const passed = plan.skips[turn].filter((n) => n > holeNo(k - 1, turn) && n < holeNo(k, turn)).map((n) => `${n}${turn === 'to' ? 'H' : 'T'}`);
    const pass = passed.length ? `, past ${list(passed)}` : '';
    const label = (sides.length === 2 ? `Mains ${k}, left and right: ${way(startOf(k))}` : `Main ${k}, ${sides[0] === left ? 'left' : 'right'}: ${way(startOf(k))}`) + pass;
    const does = (p: Pull) => [
      `Round the outside of the ${endName(turn)} from ${at(p.after!)} to ${at({ ...p.line, end: turn })}${passed.length ? `, past ${list(passed)} (${passed.length === 1 ? 'it is' : 'they are'} for crosses)` : ''}. Feed it ${way(turn)} and out at ${at({ ...p.line, end: endOf(k) })}.`,
      pulled(mp, { ...p.line, end: endOf(k) }),
      clamped({ ...p.line, end: endOf(k) }, `main ${k - 1} beside it`),
    ];
    if (single) {
      for (const p of pulls) {
        const side = sideOfMain(p.line.index);
        outward.push({ label: `Main ${k}, ${side}: ${way(startOf(k))}${pass}`, pulls: [p], tensioned: [p.line], marks: [{ kind: 'clamp', at: { ...p.line, end: endOf(k) } }],
          view: { kind: 'lines', lines: [{ axis: 'mains', index: p.after!.index }, p.line] }, does: does(p) });
      }
    } else {
      outward.push({ label, pulls, tensioned: pulls.map((p) => p.line), marks: pulls.map((p) => ({ kind: 'clamp' as const, at: { ...p.line, end: endOf(k) } })), does: does(pulls[0]) });
    }
    outwardDetail.push(label + (passed.length ? ` (skipped: go round the outside past ${passed.length === 1 ? 'it' : 'them'})` : '') + '.');
  }
  const skipped = [...plan.skips.to.map((n) => `${n}H`), ...plan.skips.from.map((n) => `${n}T`)];
  add({
    phase: 'mains',
    title: 'Work the mains outwards',
    says: [`Take each end round the outside of the frame into the next main hole out, and pull it through. The mains go alternately ${way(other(from))} and ${way(from)}, ${outTo - 1} more on each side.`,
      ...(atw ? ['Stop one main short on each side: the two outermost mains go in later, as the sides of the box.'] : []),
      ...(skipped.length ? [`${brand} pattern has the mains skip ${list(skipped)}: those holes are for crosses, so going round the outside to the next main, pass them by.`] : []),
      `One side at a time: pull ${tensionTo(mp)}, clamp, then the other side. Keep the clamps close to the frame and move them out with you.`,
      'Never get more than a main or two ahead on one side: the frame is pulled evenly only when the two sides keep step.'],
    view: { kind: 'bed' },
    beats: outward,
    knot: null,
    detail: outwardDetail,
    checks: [`${outTo} mains on each side${left.length === right.length ? '' : ` (${left.length} left, ${right.length} right)`}, every one in its own hole.`,
      ...(skipped.length ? [`${list(skipped)} on each side ${skipped.length === 1 ? 'is' : 'are'} still empty.`] : []),
      'No string crosses over another on the outside of the frame.'],
  });
  const mainsEnds = new Set(plan.mainsTies.map((t) => t.at.end));
  const mainsEnd = mainsEnds.size === 1 ? endName([...mainsEnds][0]) : 'throat and head';
  let mainsTiesStep = steps.length;
  const tieDoes = (t: Tie, p: Piece, knot: KnotId) => [
    `Take the end round the outside from ${at(t.at)} into the tie-off hole, ${tieBoth(t)}.`,
    `${tieTension(p)}.`,
    `Tie a ${KNOTS[knot].name.toLowerCase()} round the anchor string, pull it down tight against the frame, then release the clamp.`,
  ];
  const tieMark = (t: Tie): Mark[] => (t.into ? [{ kind: 'tie', at: t.at, into: t.into }] : []);
  const tieBeats = (ties: Tie[], p: Piece): Beat[] => (single
    ? ties.map((t) => ({ label: `Tie off at ${tieName(t)}`, pulls: [], tensioned: [], marks: tieMark(t), knot: 'double-half-hitch' as const,
        view: t.into ? { kind: 'knot' as const, at: t.into } : { kind: 'ends' as const, at: [t.at] }, does: tieDoes(t, p, 'double-half-hitch') }))
    : [{ label: ties.length > 1 ? 'Into the tie-off holes, then the knot' : 'Into the tie-off hole, then the knot', pulls: [], tensioned: [], marks: ties.flatMap(tieMark), knot: 'double-half-hitch',
        does: ties[0] ? tieDoes(ties[0], p, 'double-half-hitch') : [] }]);
  if (!one) {
    add({
      phase: 'mains',
      title: 'Tie off the mains',
      says: [`The last mains finish at the ${mainsEnd}. Take each end round into its tie-off hole: ${list(plan.mainsTies.map(tieBoth))}${maker ? `, as ${maker.brand} has it` : ', the hole of the main next in, which that main already goes through'}.`,
        `${tieTension(mp)}, then tie a double half hitch round the anchor string. Release the clamps only once both knots are tight.`],
      view: { kind: 'ends', at: plan.mainsTies.flatMap((t) => [t.at, ...(t.into ? [t.into] : [])]) },
      beats: tieBeats(plan.mainsTies, mp),
      knot: 'double-half-hitch',
      detail: [],
      checks: ['Each knot sits tight against the frame, with nothing slack behind it.', 'The clamps are off the mains and out of the way of the crosses.'],
    });
  } else if (!atw) {
    add({
      phase: 'mains',
      title: 'Tie off the short side',
      says: [`Both sides finish at the ${mainsEnd}. Only the short side, on the right, is tied off now: take its end round into ${list(plan.mainsTies.map((t) => t.name))}${maker?.pattern.onePiece?.mainsTieOff ? `, as ${whoSays(maker)} has it` : ', the hole of the main next in'}.`,
        `${tieTension(mp)}, then tie a double half hitch round the anchor string. Leave the long side clamped: it goes on into the crosses.`],
      view: { kind: 'ends', at: plan.mainsTies.flatMap((t) => [t.at, ...(t.into ? [t.into] : [])]) },
      beats: tieBeats(plan.mainsTies, mp),
      knot: 'double-half-hitch',
      detail: [],
      checks: ['The short side’s knot sits tight against the frame.', 'The long side is still clamped.'],
    });
  }

  // ---------- crosses ----------

  /**
   * Where the j-th cross from the head (from 1) goes in. Two pieces and plain one piece: the first from
   * the left, then turn about. Around the world: the top cross from the right (the short side), the
   * bottom one from the left, and those between turn about from the right.
   */
  const crossStart = (j: number): End => (!atw ? (j % 2 === 1 ? 'from' : 'to') : j === 1 ? 'to' : j === crosses ? 'from' : j % 2 === 0 ? 'to' : 'from');
  const rightward = (j: number) => crossStart(j) === 'from';
  const crossEnd = (j: number): End => other(crossStart(j));
  const dirOf = (j: number) => (rightward(j) ? 'left to right' : 'right to left');
  const sideAt = (e: End) => (e === 'from' ? 'left' : 'right');
  /** Over or under the first main a cross meets, the way it runs. */
  const firstWeave = (j: number) => (isOver(pattern, rightward(j) ? 0 : mains - 1, crosses - j) ? 'over' : 'under');
  const weaveSaid = (j: number, above: boolean) => `Weave ${dirOf(j)}: ${firstWeave(j)} the first main, ${firstWeave(j) === 'over' ? 'under' : 'over'} the next, and so on${above ? ', the opposite of the cross above at every main' : ''}.`;
  /** A cross going in: after the string end it comes round from (null: it starts free), which the one above it by default. */
  const crossBeat = (j: number, after: EndRef | null = j === 1 ? null : { ...cross(crosses - j + 1), end: crossEnd(j - 1) }): Beat => {
    const index = crosses - j;
    const out: EndRef = { ...cross(index), end: crossEnd(j) };
    const above = j > 1 && j < crosses ? true : j === crosses && !atw;
    return {
      label: `Cross ${j} of ${crosses}: ${dirOf(j)}`,
      pulls: [{ line: cross(index), start: crossStart(j), after, over: isOver(pattern, 0, index) }],
      tensioned: [cross(index)],
      marks: [{ kind: 'clamp', at: out }, { kind: 'weave', lines: [cross(index)] }],
      ...(single ? { view: { kind: 'lines' as const, lines: above ? [cross(index + 1), cross(index)] : [cross(index)] } } : {}),
      does: [
        ...(after ? [`Round the outside on the ${sideAt(crossStart(j))} from ${at(after)} to ${at({ ...cross(index), end: crossStart(j) })}.`] : []),
        weaveSaid(j, above),
        `Draw it through steadily, out at ${at(out)} on the ${sideAt(out.end)}, and straighten it. ${pulled(cp, out)}`,
        clamped(out, above ? `cross ${j - 1} above it` : null),
      ],
    };
  };
  const top = crosses - 1;
  const crossesDiffer = cp.tensionLb !== null && mp.tensionLb !== null && cp.tensionLb !== mp.tensionLb;
  const st = plan.startTie;
  let crossesStartStep = steps.length;
  /** The crosses still to weave once the first is in: from this one (from the head) to that. */
  let nextCross = 2;
  const lastCross = atw ? crosses - 1 : crosses;
  /** The end the second cross comes round from, where it is not the first cross's. */
  let secondAfter: EndRef | undefined;
  if (!one) {
    const firstCross = crossBeat(1);
    add({
      phase: 'crosses',
      title: 'Start the crosses at the head',
      says: [`Crosses start at the top, under the head, and work down to the throat: starting at the head keeps the frame from being pulled long.${hybrid && cp.name ? ` Change to the crosses piece, ${cp.name}.` : ''}`,
        st
          ? `Feed it in at ${plan.crossesIn.name}, leaving a tail long enough to pull to tension, and clamp the tail.`
          : `Feed it in at ${plan.crossesIn.name} and tie a starting knot round the anchor string outside the frame.`,
        ...(plan.crossesTie ? [`The crosses tie off at ${tieName(plan.crossesTie)}, at the throat.`] : []),
        `Weave the first cross over one main and under the next, all the way across, then pull it ${tensionTo(cp)}${crossesDiffer ? ', the crosses’ own tension' : ''} and clamp.`,
        ...(st ? [`${whoSays(maker!)} ties the tail off at ${st.name} rather than with a starting knot: take it round into ${st.name}, pull it to tension and tie a double half hitch. (A starting knot at the first hole is the common alternative.)`] : [])],
      view: { kind: 'lines', lines: [cross(top)] },
      beats: [
        { label: `In at ${plan.crossesIn.name}${st ? '' : ', starting knot'}`, pulls: [], tensioned: [], marks: [{ kind: 'hole', at: plan.crossesIn.at }], view: single && !st ? { kind: 'knot', at: plan.crossesIn.at } : { kind: 'ends', at: [plan.crossesIn.at] },
          ...(st ? {} : { knot: 'starting' as const }),
          does: [st ? `Feed the crosses piece in at ${plan.crossesIn.name}, leaving a tail long enough to reach the tension head, and clamp the tail.`
            : `Feed the crosses piece in at ${plan.crossesIn.name} and tie a starting knot round the anchor string on the outside of the frame. Pull it snug.`,
            ...(crossesDiffer ? [`Set the machine to ${lb(cp.tensionLb!)} for the crosses.`] : [])] },
        { ...firstCross, label: 'Weave across, pull and clamp' },
        ...(st?.into ? [{ label: `The tail into ${st.name}, then the knot`, pulls: [], tensioned: [], marks: [{ kind: 'tie' as const, at: st.at, into: st.into }], view: single ? { kind: 'knot' as const, at: st.into } : { kind: 'ends' as const, at: [st.at, st.into] },
          knot: 'double-half-hitch' as const, does: tieDoes(st, cp, 'double-half-hitch') }] : []),
      ],
      knot: st ? 'double-half-hitch' : 'starting',
      detail: [`Cross 1 of ${crosses}: ${dirOf(1)}, ${st ? `its tail tied off at ${st.name}` : 'tied with a starting knot'}.`],
      checks: [st ? 'The tail’s knot is tight against the frame.' : 'The starting knot is too fat to pull into the grommet, and snug against the frame.',
        `The first cross goes ${firstWeave(1)} the first main and alternates all the way across.`],
    });
  } else if (!atw) {
    // The long side, on the left, comes round from its last main straight into the top cross: no knot.
    const longEnd: EndRef = { ...main(left[perSide - 1]), end: endOf(perSide) };
    add({
      phase: 'crosses',
      title: 'Start the crosses with the long side',
      says: ['The long side goes straight on: round the outside of the head from its last main into the top cross’s hole. There is no knot to tie, which is the point of one piece.',
        `Weave the first cross over one main and under the next, all the way across, then pull it ${tensionTo(cp)} and clamp. Crosses work down from the head to the throat.`],
      view: { kind: 'lines', lines: [cross(top)] },
      beats: [{ ...crossBeat(1, longEnd), label: 'Round into the top cross, weave, pull and clamp' }],
      knot: null,
      detail: [`Cross 1 of ${crosses}: ${dirOf(1)}, straight on from the long side’s last main.`],
      checks: [`The first cross goes ${firstWeave(1)} the first main and alternates all the way across.`, 'The long side has not crossed over another string on the outside of the head.'],
    });
  } else {
    // Around the world. The short side: the top cross, right to left, then tied off.
    const shortEnd: EndRef = { ...main(right[perSide - 2]), end: endOf(perSide - 1) };
    add({
      phase: 'crosses',
      title: 'The short side strings the top cross',
      says: ['The short side, on the right, has one job left: round the outside of the head into the top cross’s hole, and across from right to left.',
        `Weave it over one main and under the next, pull it ${tensionTo(cp)} and clamp. Then take the end round into ${st?.name ?? 'the next hole'}, pull it to tension and tie a double half hitch.`],
      view: { kind: 'lines', lines: [cross(top)] },
      beats: [{ ...crossBeat(1, shortEnd), label: 'The top cross, right to left' },
        ...(st ? tieBeats([st], cp) : [])],
      knot: 'double-half-hitch',
      detail: [`Cross 1 of ${crosses}: ${dirOf(1)}, by the short side, then tied off.`],
      checks: [`The top cross goes ${firstWeave(1)} the first main and alternates all the way across.`, 'The short side’s knot is tight against the frame.'],
    });
    // The long side: down its own outermost main, across the bottom, up the other outermost main.
    const n = perSide;
    const ownOuter = main(left[n - 1]);
    const farOuter = main(right[n - 1]);
    const down: Pull = { line: ownOuter, start: startOf(n), after: { ...main(left[n - 2]), end: endOf(n - 1) } };
    const bottom = crossBeat(crosses, { ...ownOuter, end: endOf(n) });
    const up: Pull = { line: farOuter, start: endOf(n), after: { ...cross(0), end: crossEnd(crosses) } };
    const outerDoes = (p: Pull, wovenThrough: string) => [
      `Round the outside from ${at(p.after!)} to ${at({ ...p.line, end: p.start })}. Feed it ${way(p.start)}, ${wovenThrough}, and out at ${at({ ...p.line, end: other(p.start) })}.`,
      pulled(mp, { ...p.line, end: other(p.start) }),
      clamped({ ...p.line, end: other(p.start) }, `main ${n - 1} beside it`),
    ];
    const outerBeat = (p: Pull, label: string, wovenThrough: string): Beat => ({ label, pulls: [p], tensioned: [p.line], marks: [{ kind: 'clamp', at: { ...p.line, end: other(p.start) } }],
      ...(single ? { view: { kind: 'lines' as const, lines: [p.line] } } : {}), does: outerDoes(p, wovenThrough) });
    add({
      phase: 'crosses',
      title: 'The long side goes round the outside',
      says: ['The long side, on the left, now makes three sides of a box: down its own outermost main, across the bottom cross, and up the outermost main on the other side.',
        'That brings it out at the head on the right, ready to string the rest of the crosses from the top down.',
        'The outermost mains go in after the top cross, and the second after the bottom one too: weave each through the crosses it meets, the opposite way to the main beside it.'],
      view: { kind: 'bed' },
      beats: [
        outerBeat(down, `Main ${n}, left: ${way(down.start)}`, 'weaving through the top cross'),
        { ...bottom, label: `Cross ${crosses} of ${crosses}, the bottom one: ${dirOf(crosses)}` },
        outerBeat(up, `Main ${n}, right: ${way(up.start)}`, 'weaving through the bottom cross and the top one'),
      ],
      knot: null,
      detail: [`Main ${n}, left: ${way(down.start)}.`, `Cross ${crosses} of ${crosses}: ${dirOf(crosses)}.`, `Main ${n}, right: ${way(up.start)}.`],
      checks: [`${perSide} mains on each side now.`, 'Each outermost main goes the opposite way to the main beside it at the top cross and the bottom one.'],
    });
    secondAfter = { ...farOuter, end: other(up.start) };
  }
  const shown = Math.max(0, Math.min(WEAVE_SHOWN, lastCross - 1));
  const weave = Array.from({ length: shown }, (_, i) => (i === 0 && secondAfter ? crossBeat(nextCross, secondAfter) : crossBeat(i + nextCross)));
  nextCross += shown;
  const woven = Array.from({ length: shown + 1 }, (_, i) => cross(crosses - 1 - i));
  add({
    phase: 'crosses',
    title: 'Weave the next crosses',
    says: [atw ? 'From the head on the right, go round the outside into the second cross’s hole and weave across; then the next hole down, back the other way.' : 'Go round the outside of the frame to the next hole down and weave back the other way.',
      'Each cross takes the opposite path to the one above it: under where that one went over. Pull it through steadily so the strings do not burn each other, then tension and clamp.',
      'On the model, a bright dot is a cross going over a main and a dark one going under: down any main, they must alternate.'],
    view: { kind: 'lines', lines: weave.map((b) => b.pulls[0].line) },
    beats: [...weave, { label: 'Check: each cross the opposite of the one above', pulls: [], tensioned: [], marks: [{ kind: 'weave', lines: woven }], view: { kind: 'lines', lines: woven },
      does: ['Look down any main: the crosses must go over, under, over, under. Two the same in a row is a misweave: pull that cross out and weave it again before you go on.'] }],
    knot: null,
    detail: weave.map((b) => b.label + '.'),
    checks: ['Down every main the crosses alternate over and under.', 'Each cross is in the next hole down from the last: none skipped.'],
  });
  if (lastCross >= nextCross) {
    const rest = Array.from({ length: lastCross - nextCross + 1 }, (_, i) => crossBeat(i + nextCross));
    add({
      phase: 'crosses',
      title: 'Work down to the throat',
      says: [`The same again for the other ${rest.length} crosses, alternating sides and weave, down to the throat${atw ? ', where the bottom cross is already in' : ''}.`,
        'Check every few crosses that the mains are still straight; push any that have bowed back into line.'],
      view: { kind: 'bed' },
      beats: rest,
      knot: null,
      detail: rest.map((b) => b.label + '.'),
      checks: [`${crosses} crosses in all, none skipped.`, 'The mains are still straight.'],
    });
  }
  const ct = plan.crossesTie;
  const crossesTieStep = steps.length;
  const allCrosses = Array.from({ length: crosses }, (_, i) => cross(i));
  add({
    phase: 'crosses',
    title: one ? 'Tie off the long side' : 'Tie off the crosses',
    says: [`The last cross ends on the ${ct?.at.end === 'from' ? 'left' : 'right'}, ${atw ? 'one up from the bottom' : 'by the throat'}. Take the end round into its tie-off hole: ${ct ? tieBoth(ct) : 'the next hole down'}${maker && ct && !atw && (!one || maker.pattern.onePiece?.crossesTieOff) ? `, as ${one ? whoSays(maker) : maker.brand} has it` : ''}.`,
      `${tieTension(cp)}, then tie a Parnell knot round the anchor string and pull it down tight against the frame.`,
      'Look the whole bed over first: a misweave is easy to put right now and impossible once the knot is tied.'],
    view: { kind: 'ends', at: ct ? [ct.at, ...(ct.into ? [ct.into] : [])] : [{ ...cross(0), end: crossEnd(crosses) }] },
    beats: [
      { label: 'Before the knot: check every cross', pulls: [], tensioned: [], marks: [{ kind: 'weave', lines: allCrosses }], view: { kind: 'bed' },
        does: [`Count ${crosses} crosses, and look down each main: over, under, over, under, with no two the same in a row.`] },
      { label: 'Into the tie-off hole, then the knot', pulls: [], tensioned: [], marks: ct?.into ? [{ kind: 'tie', at: ct.at, into: ct.into }] : [], knot: 'parnell',
        ...(single && ct?.into ? { view: { kind: 'knot' as const, at: ct.into } } : {}),
        does: ct ? tieDoes(ct, cp, 'parnell') : ['Take the end into the next hole down, pull it to tension and tie a Parnell knot round the anchor string.'] }],
    knot: 'parnell',
    detail: [],
    checks: [`${crosses} crosses, the weave alternating down every main.`, 'The knot is tight against the frame.'],
  });

  // ---------- finish ----------

  add({
    phase: 'finish',
    title: 'Check the bed and trim',
    says: ['Release the frame from the mounts slowly and evenly, and straighten any main that has been pushed out of line.',
      'Trim the knot tails to a few millimetres. Note the strings and tensions, so the next restring can match or change them.',
      maker ? maker.pattern.source.by === 'maker' ? `This guide follows ${maker.brand}’s instructions for the holes; check the sheet itself if anything on your frame looks different.` : `This guide follows ${whoSays(maker)}’s listing for the holes, not ${maker.brand}’s own sheet; if ${maker.brand}’s instructions for your frame differ, theirs win.` : 'The maker’s stringing instructions win wherever they differ from this guide: they name the tie-off holes and any skipped holes.'],
    view: { kind: 'whole' },
    beats: [{ label: 'Done', pulls: [], tensioned: [], marks: [], does: ['Release the supports evenly, straighten the strings, and trim the knot tails to a few millimetres.'] }],
    knot: null,
    detail: [],
    checks: ['Mains and crosses straight and evenly spaced.', 'Every knot tight, every tail trimmed.', 'The frame is the same shape it went in: no longer, no wider.'],
  });

  // ---------- the holes that take two strings, where each pair meets ----------

  const eventAt: Record<SharedHole['what'], number> = { 'mains tie-off': mainsTiesStep, 'crosses start': crossesStartStep, 'crosses tie-off': crossesTieStep };
  for (const h of holes) {
    // The crosses' starting end is tied off in the step that starts them.
    const ev = h.what === 'crosses tie-off' && st?.into && h.at.axis === st.into.axis && h.at.index === st.into.index && h.at.end === st.into.end ? crossesStartStep : eventAt[h.what];
    const own = stringName(h.at, pattern);
    let si = -1;
    let bi = -1;
    steps.forEach((s, i) => s.beats.forEach((b, j) => {
      if (si < 0 && b.pulls.some((p) => p.line.axis === h.at.axis && p.line.index === h.at.index)) [si, bi] = [i, j];
    }));
    const same = (e: EndRef) => e.axis === h.at.axis && e.index === h.at.index && e.end === h.at.end;
    const tieBeat = steps[ev].beats.find((b) => b.marks.some((m) => (m.kind === 'tie' && same(m.into)) || (m.kind === 'hole' && same(m.at))))
      ?? steps[ev].beats.find((b) => b.marks.some((m) => m.kind === 'tie' || m.kind === 'hole')) ?? steps[ev].beats[0];
    tieBeat.marks.push({ kind: 'shared', at: h.at });
    if (si < 0) continue;
    const pull = steps[si].beats[bi];
    pull.marks.push({ kind: 'shared', at: h.at });
    if (si < ev) {
      if (!pull.label.endsWith(' · pull loop in')) pull.label += ' · pull loop in';
      const loop = `${cap(h.name)} takes ${own} and later the ${h.what}: once ${own} is through, before you tension it, slip a pull loop in beside it.`;
      steps[si].shared.push(loop);
      const through = `${cap(h.name)} already holds ${own}${h.at.axis === 'mains' && h.what === 'crosses tie-off' ? ' at full tension, so it is tight' : ''}. Put the end through the pull loop’s eye and draw the loop out; without one, cut a point on the end and see the ways below.`;
      steps[ev].shared.push(through);
      if (single) {
        pull.does = [...(pull.does ?? []), loop];
        tieBeat.does = [...(tieBeat.does ?? []), through];
      }
    } else {
      if (!pull.label.endsWith(' · through the pull loop')) pull.label += ' · through the pull loop';
      steps[ev].shared.push(`${cap(h.name)} will take ${own} later as well: before you pull the knot tight, slip a pull loop into the hole beside it.`);
      steps[si].shared.push(`${cap(h.name)} already holds the ${h.what}: feed ${own} through the pull loop’s eye and draw the loop out.`);
    }
  }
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

/** What is on the machine at a moment: the clamps that are holding, and the end last turned to the tension head. */
export interface Bench {
  clamps: EndRef[];
  facing: EndRef | null;
}
export const EMPTY_BENCH: Bench = { clamps: [], facing: null };

/** A machine has two clamps: one works each side of the mains, and each side of the frame for the crosses. */
const slotOf = (e: EndRef, mains: number): string => (e.axis === 'mains' ? `m${mainOrder(mains).left.includes(e.index) ? 'L' : 'R'}` : `c${e.end}`);

/** The bench once a beat has played: its clamps on, the ones they replace and the ones its knots free taken off. */
export function benchAfter(bench: Bench, beat: Beat, mains: number): Bench {
  let clamps = bench.clamps;
  for (const m of beat.marks) {
    if (m.kind === 'clamp') clamps = [...clamps.filter((c) => slotOf(c, mains) !== slotOf(m.at, mains)), m.at];
    // A knot holds its string: the clamp behind it comes off.
    if (m.kind === 'tie') clamps = clamps.filter((c) => !(c.axis === m.at.axis && c.index === m.at.index));
  }
  // The mains' clamps are long gone by the time a cross is clamped.
  if (clamps.some((c) => c.axis === 'crosses')) clamps = clamps.filter((c) => c.axis === 'crosses');
  return { clamps, facing: tensionEnd(beat) ?? bench.facing };
}

/** The bench as a step's beat begins: everything before it has played. */
export function benchBefore(steps: Step[], step: number, beat: number, mains: number): Bench {
  let bench = EMPTY_BENCH;
  for (let i = 0; i <= step && i < steps.length; i++) {
    const beats = i < step ? steps[i].beats : steps[i].beats.slice(0, beat);
    for (const b of beats) bench = benchAfter(bench, b, mains);
  }
  return bench;
}

/** A place in a job when every beat is its own move: how many moves there are, and which this is (from 1). */
export function moveOf(steps: Step[], step: number, beat: number): { move: number; of: number } {
  const before = steps.slice(0, step).reduce((n, s) => n + s.beats.length, 0);
  return { move: before + Math.min(beat, steps[step].beats.length - 1) + 1, of: steps.reduce((n, s) => n + s.beats.length, 0) };
}

/** The move after (or, `by` -1, before) a place; null at either end of the job. */
export function moveBy(steps: Step[], step: number, beat: number, by: 1 | -1): { step: number; beat: number } | null {
  const to = beat + by;
  if (to >= 0 && to < steps[step].beats.length) return { step, beat: to };
  const next = step + by;
  if (next < 0 || next >= steps.length) return null;
  return { step: next, beat: by === 1 ? 0 : steps[next].beats.length - 1 };
}
