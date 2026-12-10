// The racquet stand: a rack along the foot of the window holding the racquets you put up, each with
// its build. Opened from the header; it does not cover the page, so a racquet on it can be dragged
// onto one on the wall (compare.ts reads `data-racquet` and `data-build`). What it holds is kept on
// this device (stand-store.ts).
import { el, icon } from './dom';
import type { Store } from './guide-store';
import { buildLine, buildWords, onStand, putUp, readStand, takeDown, type Slot } from './stand-store';
import { parseBuild } from './build-state';
import type { StringSpec } from '../../src/string-spec';
import type { Pick } from './compare';

/** What the stand needs to know of a racquet. */
export interface StandRacquet {
  /** "Pure Aero". */
  name: string;
  /** "Babolat · 2026". */
  meta: string;
  swatch: string;
  /** Where it opens: its Build page when it has a build, else its own page. */
  href(slot: Slot): string;
}

export interface StandSpec {
  store: Store | null;
  racquet(id: string, colourway: string | null): StandRacquet | null;
  /** Draw the racquet standing on `stage`, as on the wall. */
  draw(stage: HTMLElement, slot: Slot): void;
  /** The string list, for naming the strings of a build. */
  strings(): Promise<StringSpec[]>;
  say(text: string): void;
  /** Pick a racquet up to compare, as C does on the wall. */
  pickUp(p: Pick, from: HTMLElement): void;
}

export interface Stand {
  /** The header's button, with the count. */
  button: HTMLElement;
  /**
   * A button that puts a racquet up, or takes it down, or updates its build. `at` is read when it is
   * pressed, so a Build page's button saves the colourway and the build as they are then.
   */
  saver(racquet: string, at: () => { colourway: string | null; query: string }): HTMLElement;
  open(): void;
  close(): void;
}

export function stand(spec: StandSpec): Stand {
  let slots = readStand(spec.store);
  let strings: StringSpec[] | null = null;
  const savers = new Set<() => void>();

  const count = el('span', { class: 'stand-count' });
  const button = el('button', { class: 'stand-open', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'stand' },
    standIcon(), el('span', { class: 'stand-word' }, 'Stand'), count);
  const list = el('ul', { class: 'stand-rack', role: 'list' });
  const empty = el('p', { class: 'stand-empty' }, 'Nothing on your stand yet. Put a racquet up from its page or its Build page, and it waits here, build and all.');
  const close = el('button', { class: 'stand-close', type: 'button', 'aria-label': 'Close the stand' }, icon('close'));
  const tip = el('p', { class: 'stand-tip' });
  const panel = el('aside', { class: 'stand', id: 'stand', 'aria-labelledby': 'stand-title', hidden: true },
    el('header', { class: 'stand-head' },
      el('h2', { class: 'stand-title', id: 'stand-title' }, 'Your stand'),
      tip,
      close),
    empty, list);
  document.body.append(panel);

  button.addEventListener('click', () => (panel.hidden ? open() : shut(true)));
  close.addEventListener('click', () => shut(true));
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.querySelector('.compare-hint:not([hidden])')) shut(true);
  });

  function open() {
    if (!panel.hidden) return;
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    document.body.classList.add('has-stand');
    paint();
    (list.querySelector<HTMLElement>('.stand-link') ?? close).focus({ preventScroll: true });
  }
  function shut(refocus: boolean) {
    if (panel.hidden) return;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('has-stand');
    if (refocus) button.focus({ preventScroll: true });
  }

  /** A racquet no longer in the catalog stays stored but is neither shown nor counted. */
  const shown = () => slots.filter((s) => spec.racquet(s.racquet, s.colourway));
  function paintCount() {
    const n = shown().length;
    count.textContent = n ? String(n) : '';
    count.hidden = !n;
    button.setAttribute('aria-label', `Your stand: ${n} ${n === 1 ? 'racquet' : 'racquets'}`);
    for (const s of savers) s();
  }

  function paint() {
    paintCount();
    const here = shown();
    empty.hidden = here.length > 0;
    const coarse = matchMedia('(pointer: coarse)').matches;
    tip.textContent = here.length < 1 ? ''
      : coarse ? 'Press and hold one, then tap another here or on the wall, to compare.'
      : 'Drag one onto another, here or on the wall, to compare.';
    if (panel.hidden) return;
    list.replaceChildren(...here.map((slot) => slotView(slot, spec.racquet(slot.racquet, slot.colourway)!)));
    if (!strings) {
      void spec.strings().then((s) => {
        strings = s;
        if (!panel.hidden) paint();
      }, () => {});
    }
  }

  function slotView(slot: Slot, r: StandRacquet): HTMLElement {
    const stage = el('span', { class: 'stand-stage' });
    const words = buildLine(buildWords(parseBuild(slot.query, strings).build, strings));
    const link = el('a', { class: 'stand-link', href: r.href(slot), draggable: 'false' },
      stage,
      el('span', { class: 'stand-name' }, r.name),
      el('span', { class: 'stand-meta' }, r.meta),
      el('span', { class: 'stand-build' }, words));
    const compare = el('button', { class: 'stand-act', type: 'button' }, 'Compare');
    compare.setAttribute('aria-label', `Compare the ${r.name}`);
    const down = el('button', { class: 'stand-act stand-down', type: 'button', 'aria-label': `Take the ${r.name} off the stand` }, icon('close'));
    const item = el('li', { class: 'stand-slot', style: `--swatch: ${r.swatch}`, 'data-racquet': slot.racquet, 'data-build': slot.query },
      link, el('span', { class: 'stand-acts' }, compare, down));
    compare.addEventListener('click', () => spec.pickUp({ id: slot.racquet, build: slot.query }, item));
    down.addEventListener('click', () => {
      const at = shown().indexOf(slot);
      slots = takeDown(spec.store, slot.racquet, slot.colourway);
      spec.say(`${r.name} taken off the stand.`);
      paint();
      const next = list.querySelectorAll<HTMLElement>('.stand-link')[Math.min(at, shown().length - 1)];
      (next ?? close).focus({ preventScroll: true });
    });
    queueMicrotask(() => spec.draw(stage, slot));
    return item;
  }

  function saver(racquet: string, at: () => { colourway: string | null; query: string }): HTMLElement {
    const label = el('span', {}, '');
    const b = el('button', { class: 'build-open stand-save', type: 'button' }, standIcon(), label);
    let shown = false;
    const paintSaver = () => {
      if (b.isConnected) shown = true;
      else if (shown) return void savers.delete(paintSaver); // its page has gone
      const { colourway, query } = at();
      const on = onStand(slots, racquet, colourway);
      const said = on && on.query !== query ? 'Update on the stand' : on ? 'On your stand' : 'Put on the stand';
      label.textContent = said;
      b.setAttribute('aria-pressed', String(!!on && on.query === query));
      b.classList.toggle('is-on', !!on);
    };
    savers.add(paintSaver);
    for (const look of ['pointerenter', 'focus']) b.addEventListener(look, paintSaver);
    b.addEventListener('click', () => {
      slots = readStand(spec.store); // another tab may have changed it
      const { colourway, query: q } = at();
      const r = spec.racquet(racquet, colourway);
      const name = r?.name ?? 'The racquet';
      const on = onStand(slots, racquet, colourway);
      if (on && on.query === q) {
        slots = takeDown(spec.store, racquet, colourway);
        spec.say(`${name} taken off the stand.`);
      } else {
        const put = putUp(spec.store, { racquet, colourway, query: q, when: Date.now() });
        slots = put.slots;
        spec.say(!put.kept ? 'This browser keeps nothing, so the stand lasts only for this visit.'
          : on ? `${name} updated on the stand.` : `${name} is on your stand.`);
        button.classList.remove('is-new');
        void button.offsetWidth; // start the nod again
        button.classList.add('is-new');
      }
      paint();
    });
    queueMicrotask(paintSaver);
    return b;
  }

  // Another tab put something up or took it down.
  window.addEventListener('storage', (e) => {
    if (e.key !== null && e.key !== 'stringbed.stand') return;
    slots = readStand(spec.store);
    paint();
  });

  paintCount();
  return { button, saver, open, close: () => shut(false) };
}

/** Two uprights and a rail, with a racquet standing in it. */
function standIcon(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', 'M12 3.5a3.3 4.5 0 1 0 0 9a3.3 4.5 0 1 0 0-9M12 12.5V20M4 20v-6M20 20v-6M3 14h18');
  for (const [k, v] of Object.entries({ fill: 'none', stroke: 'currentColor', 'stroke-width': '1.75', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) path.setAttribute(k, v);
  svg.append(path);
  return svg;
}
