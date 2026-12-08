import { test, expect } from 'bun:test';
import { PLACE_DAYS, STOCK_PREFS, addJob, ago, dropJob, placeKey, readJobs, readPlace, readPrefs, writePlace, writePrefs, type Job, type Store } from '../../site/src/guide-store';

function memory(seed: Record<string, string> = {}): Store & { all: Record<string, string> } {
  const all = { ...seed };
  return { all, getItem: (k) => all[k] ?? null, setItem: (k, v) => void (all[k] = v) };
}
const DAY = 86_400_000;
const job = (when: number, more: Partial<Job> = {}): Job => ({ racquet: 'a', name: 'A Racquet', query: 'v=1', mains: 'X 1.25 mm, 52 lb', crosses: '', how: 'Two-piece', when, minutes: 40, note: '', ...more });

test('preferences: the stock ones with no store, a broken one or nonsense in it', () => {
  expect(readPrefs(null)).toEqual(STOCK_PREFS);
  expect(readPrefs(memory({ 'stringbed.guide': '{not json' }))).toEqual(STOCK_PREFS);
  expect(readPrefs(memory({ 'stringbed.guide': JSON.stringify({ machine: { tensioner: 'steam', clamps: 'magnets' }, labels: 'yes', speed: 7 }) }))).toEqual(STOCK_PREFS);
  const throwing: Store = { getItem: () => { throw new Error('off'); }, setItem: () => { throw new Error('full'); } };
  expect(readPrefs(throwing)).toEqual(STOCK_PREFS);
  expect(writePrefs(throwing, STOCK_PREFS)).toBe(false);
  expect(writePrefs(null, STOCK_PREFS)).toBe(false);
});

test('preferences are kept', () => {
  const store = memory();
  const mine = { machine: { tensioner: 'drop-weight', clamps: 'flying' }, labels: false, speed: 0.5 } as const;
  expect(writePrefs(store, mine)).toBe(true);
  expect(readPrefs(store)).toEqual(mine);
});

test('a place is kept for its racquet, build and method, and forgotten when old or finished', () => {
  const store = memory();
  const key = placeKey('a', 'v=1&m=x', 'two-piece');
  expect(key).not.toBe(placeKey('a', 'v=1&m=x', 'atw'));
  expect(key).not.toBe(placeKey('a', '', 'two-piece'));
  expect(readPlace(store, key, 0)).toBeNull();
  writePlace(store, key, { step: 3, beat: 2, when: 1000, spent: 60_000 }, 1000);
  writePlace(store, 'other', { step: 1, beat: 0, when: 1000, spent: 0 }, 1000);
  expect(readPlace(store, key, 1000 + DAY)).toEqual({ step: 3, beat: 2, when: 1000, spent: 60_000 });
  expect(readPlace(store, key, 1000 + (PLACE_DAYS + 1) * DAY)).toBeNull();
  // Writing another place later drops the ones too old to offer.
  writePlace(store, 'new', { step: 0, beat: 1, when: 1000 + 20 * DAY, spent: 0 }, 1000 + 20 * DAY);
  expect(Object.keys(JSON.parse(store.all['stringbed.guide.at']))).toEqual(['new']);
  writePlace(store, 'new', null, 1000 + 20 * DAY);
  expect(readPlace(store, 'new', 1000 + 20 * DAY)).toBeNull();
  expect(readPlace(memory({ 'stringbed.guide.at': JSON.stringify({ k: { step: -1, beat: 'x', when: 5 } }) }), 'k', 5)).toBeNull();
});

test('jobs: newest first, one taken out by its time, junk left out', () => {
  const store = memory();
  expect(readJobs(store)).toEqual([]);
  addJob(store, job(1000));
  addJob(store, job(3000, { note: 'for Sam' }));
  addJob(store, job(2000, { racquet: 'b' }));
  expect(readJobs(store).map((j) => j.when)).toEqual([3000, 2000, 1000]);
  expect(readJobs(store)[0].note).toBe('for Sam');
  dropJob(store, 2000);
  expect(readJobs(store).map((j) => j.when)).toEqual([3000, 1000]);
  expect(readJobs(memory({ 'stringbed.jobs': JSON.stringify([null, { racquet: 1 }, { racquet: 'a', name: 'A', when: 5 }]) }))).toEqual([
    { racquet: 'a', name: 'A', query: '', mains: '', crosses: '', how: '', when: 5, minutes: null, note: '' }]);
  expect(readJobs(memory({ 'stringbed.jobs': '{"not":"a list"}' }))).toEqual([]);
});

test('how long ago, in days a person would say', () => {
  expect(ago(0, 1000)).toBe('today');
  expect(ago(0, DAY)).toBe('yesterday');
  expect(ago(0, 5 * DAY)).toBe('5 days ago');
  expect(ago(0, 21 * DAY)).toBe('3 weeks ago');
  expect(ago(0, 90 * DAY)).toBe('3 months ago');
});
