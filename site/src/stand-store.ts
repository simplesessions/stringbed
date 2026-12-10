// The racquet stand: the racquets you put aside on this device, each with the build it was set up
// with on the Build page. Nothing leaves the browser. Every read survives a store that is missing,
// full or holding something else. Pure: no DOM.
import type { StringSpec } from '../../src/string-spec';
import { COLOURS, DEFAULT_TENSION, type Build, type StringChoice } from './build-state';
import type { Store } from './guide-store';

const KEY = 'stringbed.stand';
/** A stand holds this many; putting up one more lets the one longest there go. */
export const STAND_SIZE = 12;

/** One racquet on the stand. One per racquet and colourway: putting it up again updates its build. */
export interface Slot {
  racquet: string;
  colourway: string | null;
  /** The build, as a Build page's query: '' for the racquet as it comes. */
  query: string;
  /** Ms since 1970, when it was put up or last updated. */
  when: number;
}

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const isSlot = (x: unknown): x is Slot => {
  const s = x as Partial<Slot> | null;
  return !!s && typeof s.racquet === 'string' && KEBAB.test(s.racquet)
    && (s.colourway === null || (typeof s.colourway === 'string' && KEBAB.test(s.colourway)))
    && typeof s.query === 'string' && s.query.length < 2000
    && typeof s.when === 'number' && Number.isFinite(s.when);
};

const same = (a: Pick<Slot, 'racquet' | 'colourway'>, b: Pick<Slot, 'racquet' | 'colourway'>) => a.racquet === b.racquet && a.colourway === b.colourway;

/** What is on the stand, the newest first. Anything unreadable is left off. */
export function readStand(store: Store | null): Slot[] {
  try {
    const said = store?.getItem(KEY);
    const list: unknown = said ? JSON.parse(said) : [];
    if (!Array.isArray(list)) return [];
    const out: Slot[] = [];
    for (const x of list) if (isSlot(x) && !out.some((y) => same(x, y))) out.push({ racquet: x.racquet, colourway: x.colourway, query: x.query, when: x.when });
    return out.sort((a, b) => b.when - a.when).slice(0, STAND_SIZE);
  } catch {
    return [];
  }
}

function writeStand(store: Store | null, slots: Slot[]): boolean {
  try {
    store?.setItem(KEY, JSON.stringify(slots));
    return !!store;
  } catch {
    return false;
  }
}

/** The slot for this racquet and colourway, if it is on the stand. */
export function onStand(slots: readonly Slot[], racquet: string, colourway: string | null): Slot | null {
  return slots.find((s) => same(s, { racquet, colourway })) ?? null;
}

/**
 * Put a racquet up, or update the build of one already there; it moves to the front. Returns the
 * stand as it now is, and whether it could be kept (false where the browser keeps nothing).
 */
export function putUp(store: Store | null, slot: Slot): { slots: Slot[]; kept: boolean } {
  const slots = [slot, ...readStand(store).filter((s) => !same(s, slot))].slice(0, STAND_SIZE);
  return { slots, kept: writeStand(store, slots) };
}

export function takeDown(store: Store | null, racquet: string, colourway: string | null): Slot[] {
  const slots = readStand(store).filter((s) => !same(s, { racquet, colourway }));
  writeStand(store, slots);
  return slots;
}

/** A build in words, a line for each part that is not as the racquet comes; empty for none. */
export interface BuildWords {
  strings: string | null;
  tension: string | null;
  tape: string | null;
  finish: string | null;
}

const gauge = (c: StringChoice) => `${c.gaugeMm.toFixed(2)} mm`;
function stringName(c: StringChoice, strings: readonly StringSpec[] | null): string {
  const s = strings?.find((x) => x.id === c.id);
  return s ? `${s.brand} ${s.name} ${gauge(c)}` : `${c.id} ${gauge(c)}`;
}

export function buildWords(b: Build, strings: readonly StringSpec[] | null): BuildWords {
  const m = b.mains;
  const c = b.crosses;
  const pieces = b.tape.reduce((n, p) => n + (p.mirrored ? 2 : 1), 0);
  const colour = (id: string | null) => COLOURS.find((x) => x.id === id)?.name.toLowerCase() ?? '';
  const finish = [b.overgrip && `${colour(b.overgrip)} overgrip`, b.dampener && `${colour(b.dampener)} dampener`].filter(Boolean).join(', ');
  const stock = !m && b.tensionLb === DEFAULT_TENSION && b.crossTensionLb === null;
  return {
    strings: m ? (c ? `${stringName(m, strings)} mains, ${stringName(c, strings)} crosses` : stringName(m, strings)) : null,
    tension: stock ? null : b.crossTensionLb !== null ? `${b.tensionLb} / ${b.crossTensionLb} lb` : `${b.tensionLb} lb`,
    tape: pieces ? `${pieces} ${pieces === 1 ? 'piece' : 'pieces'} of lead tape` : null,
    finish: finish ? finish[0].toUpperCase() + finish.slice(1) : null,
  };
}

/** The build in one line, for the stand's label; "As it comes" for none. */
export function buildLine(w: BuildWords): string {
  const said = [w.strings && w.tension ? `${w.strings} at ${w.tension}` : w.strings ?? (w.tension && `Stock strings at ${w.tension}`), w.tape, w.finish].filter(Boolean);
  return said.length ? said.join(' · ') : 'As it comes';
}
