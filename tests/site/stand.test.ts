import { test, expect } from 'bun:test';
import { emptyBuild, parseBuild } from '../../site/src/build-state';
import type { Store } from '../../site/src/guide-store';
import { STAND_SIZE, buildLine, buildWords, onStand, putUp, readStand, takeDown } from '../../site/src/stand-store';
import type { StringSpec } from '../../src/string-spec';

function memory(): Store & { said: Map<string, string> } {
  const said = new Map<string, string>();
  return { said, getItem: (k) => said.get(k) ?? null, setItem: (k, v) => void said.set(k, v) };
}

test('the stand keeps one slot per racquet and colourway, newest first; putting one up again updates its build', () => {
  const store = memory();
  putUp(store, { racquet: 'babolat-pure-aero-100', colourway: null, query: '', when: 1 });
  putUp(store, { racquet: 'head-speed-mp', colourway: null, query: 'v=1&t=50', when: 2 });
  putUp(store, { racquet: 'head-speed-mp', colourway: 'black', query: '', when: 3 });
  const { slots } = putUp(store, { racquet: 'babolat-pure-aero-100', colourway: null, query: 'v=1&t=55', when: 4 });
  expect(slots.map((s) => [s.racquet, s.colourway, s.query])).toEqual([
    ['babolat-pure-aero-100', null, 'v=1&t=55'],
    ['head-speed-mp', 'black', ''],
    ['head-speed-mp', null, 'v=1&t=50'],
  ]);
  expect(readStand(store)).toEqual(slots);
  expect(onStand(slots, 'head-speed-mp', null)?.query).toBe('v=1&t=50');
  expect(onStand(slots, 'head-speed-mp', 'white')).toBeNull();
  expect(takeDown(store, 'head-speed-mp', 'black').map((s) => s.colourway)).toEqual([null, null]);
});

test('a full stand lets the one longest there go', () => {
  const store = memory();
  for (let i = 0; i <= STAND_SIZE; i++) putUp(store, { racquet: `r-${i}`, colourway: null, query: '', when: i });
  const slots = readStand(store);
  expect(slots).toHaveLength(STAND_SIZE);
  expect(slots.some((s) => s.racquet === 'r-0')).toBe(false);
});

test('a stand that is missing, full or holding something else reads as what can be read', () => {
  expect(readStand(null)).toEqual([]);
  const store = memory();
  store.said.set('stringbed.stand', 'not json');
  expect(readStand(store)).toEqual([]);
  store.said.set('stringbed.stand', JSON.stringify([{ racquet: 'ok-one', colourway: null, query: '', when: 1 }, { racquet: 'Bad Id', colourway: null, query: '', when: 2 }, 7, null]));
  expect(readStand(store).map((s) => s.racquet)).toEqual(['ok-one']);
  const full: Store = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
  expect(putUp(full, { racquet: 'ok-one', colourway: null, query: '', when: 1 }).kept).toBe(false);
  expect(putUp(null, { racquet: 'ok-one', colourway: null, query: '', when: 1 })).toEqual({ slots: [{ racquet: 'ok-one', colourway: null, query: '', when: 1 }], kept: false });
});

test('a build in words names its strings, tension, tape and finish, and says when it is as it comes', () => {
  const strings = [{ id: 'luxilon-alu-power', brand: 'Luxilon', name: 'ALU Power', gaugesMm: [1.25, 1.3], colours: [{ id: 'silver', name: 'Silver', hex: '#c0c0c0' }] }] as unknown as StringSpec[];
  expect(buildLine(buildWords(emptyBuild(), strings))).toBe('As it comes');
  const { build } = parseBuild('v=1&s=luxilon-alu-power.silver.125&t=55~53&l=h0m.100.2~l100.50.1&g=white&d=red', strings);
  const words = buildWords(build, strings);
  expect(words).toEqual({ strings: 'Luxilon ALU Power 1.25 mm', tension: '55 / 53 lb', tape: '3 pieces of lead tape', finish: 'White overgrip, red dampener' });
  expect(buildLine(words)).toBe('Luxilon ALU Power 1.25 mm at 55 / 53 lb · 3 pieces of lead tape · White overgrip, red dampener');
  expect(buildLine(buildWords(parseBuild('v=1&t=58', strings).build, strings))).toBe('Stock strings at 58 lb');
  // With no string list yet, the string goes by its id.
  expect(buildWords(parseBuild('v=1&s=luxilon-alu-power.silver.130', null).build, null).strings).toBe('luxilon-alu-power 1.30 mm');
});
