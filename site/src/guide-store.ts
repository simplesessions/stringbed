// What the stringing guide remembers on this device: the machine it is worded for, where a job was
// left, and the jobs that were finished. Nothing leaves the browser. Every read survives a store
// that is missing, full or holding something else.
import { STOCK_MACHINE, TENSIONERS, type Machine } from '../../src/stringing';

/** The part of Storage the guide uses, so a test can stand in for it. */
export type Store = Pick<Storage, 'getItem' | 'setItem'>;

const PREFS = 'stringbed.guide';
const PLACES = 'stringbed.guide.at';
const JOBS = 'stringbed.jobs';
/** A place older than this is not offered: the racquet has surely been finished or cut out. */
export const PLACE_DAYS = 14;
const MAX_JOBS = 200;
export const SPEEDS = [0.5, 1, 2] as const;

export interface Prefs {
  machine: Machine;
  /** Every hole's name on the frame, not only the ones in use. */
  labels: boolean;
  speed: number;
}
export const STOCK_PREFS: Prefs = { machine: STOCK_MACHINE, labels: false, speed: 1 };

/** Where a job was left: a step and a beat of it, both from 0, and when. */
export interface Place {
  step: number;
  beat: number;
  /** Ms since 1970. */
  when: number;
  /** Ms spent following along so far. */
  spent: number;
}

/** One finished restring. */
export interface Job {
  racquet: string;
  /** "Babolat Pure Aero 100". */
  name: string;
  /** The build it was strung to: a build page's query, '' for stock strings. */
  query: string;
  /** "Luxilon ALU Power 1.25 mm at 52 lb" for each piece; empty when the strings were not chosen. */
  mains: string;
  crosses: string;
  how: string;
  when: number;
  /** Minutes it took, when the guide timed it. */
  minutes: number | null;
  note: string;
}

function read<T>(store: Store | null, key: string): T | null {
  try {
    const said = store?.getItem(key);
    return said ? (JSON.parse(said) as T) : null;
  } catch {
    return null;
  }
}
function write(store: Store | null, key: string, value: unknown): boolean {
  try {
    store?.setItem(key, JSON.stringify(value));
    return !!store;
  } catch {
    return false;
  }
}

/** The browser's own store, or none where it is turned off. */
export function deviceStore(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readPrefs(store: Store | null): Prefs {
  const p = read<Partial<Prefs>>(store, PREFS);
  const m = p?.machine;
  return {
    machine: {
      tensioner: m && TENSIONERS.includes(m.tensioner) ? m.tensioner : STOCK_MACHINE.tensioner,
      clamps: m?.clamps === 'flying' ? 'flying' : 'fixed',
    },
    labels: typeof p?.labels === 'boolean' ? p.labels : STOCK_PREFS.labels,
    speed: (SPEEDS as readonly number[]).includes(p?.speed as number) ? (p!.speed as number) : 1,
  };
}
export const writePrefs = (store: Store | null, p: Prefs): boolean => write(store, PREFS, p);

/** What a place is filed under: the racquet, its build and the way it is strung. */
export const placeKey = (racquet: string, query: string, how: string): string => `${racquet}?${query}#${how}`;

const whole = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

/** Where this job was left, if it was and not too long ago. */
export function readPlace(store: Store | null, key: string, now: number): Place | null {
  const p = read<Record<string, Place>>(store, PLACES)?.[key];
  if (!p || !whole(p.step) || !whole(p.beat) || typeof p.when !== 'number') return null;
  if (now - p.when > PLACE_DAYS * 86_400_000) return null;
  return { step: p.step, beat: p.beat, when: p.when, spent: typeof p.spent === 'number' && p.spent > 0 ? p.spent : 0 };
}

/** Remember where a job is; null forgets it. Places too old to offer are dropped on the way. */
export function writePlace(store: Store | null, key: string, place: Place | null, now: number): boolean {
  const all = read<Record<string, Place>>(store, PLACES) ?? {};
  const kept: Record<string, Place> = {};
  for (const [k, p] of Object.entries(all)) if (k !== key && p && now - p.when <= PLACE_DAYS * 86_400_000) kept[k] = p;
  if (place) kept[key] = place;
  return write(store, PLACES, kept);
}

/** Every job logged, newest first. */
export function readJobs(store: Store | null): Job[] {
  const all = read<Job[]>(store, JOBS);
  if (!Array.isArray(all)) return [];
  return all
    .filter((j) => j && typeof j.racquet === 'string' && typeof j.when === 'number' && typeof j.name === 'string')
    .map((j) => ({ racquet: j.racquet, name: j.name, query: String(j.query ?? ''), mains: String(j.mains ?? ''), crosses: String(j.crosses ?? ''), how: String(j.how ?? ''), when: j.when, minutes: typeof j.minutes === 'number' ? j.minutes : null, note: String(j.note ?? '') }))
    .sort((a, b) => b.when - a.when);
}

export function addJob(store: Store | null, job: Job): boolean {
  return write(store, JOBS, [job, ...readJobs(store)].slice(0, MAX_JOBS));
}

/** Take out the job logged at `when`. */
export function dropJob(store: Store | null, when: number): boolean {
  return write(store, JOBS, readJobs(store).filter((j) => j.when !== when));
}

/** "3 days ago", "today": how long since, in whole days. */
export function ago(when: number, now: number): string {
  const days = Math.floor((now - when) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  return `${Math.round(days / 30)} months ago`;
}
