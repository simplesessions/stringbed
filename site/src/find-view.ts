// The find bar over a room's home floor, and what stands under it: every brand's aisle until something
// is picked, then the matches from all of them in one list. Pure DOM.
import { court as courtView } from './court';
import { el, icon } from './dom';
import { isEmptyFind, spotWords, type RacquetFind, type Spot, type StringFind } from './find';

type Find = RacquetFind | StringFind;
type Choice = { id: string; label: string };

export interface FindSpec<F extends Find> {
  /** What the bar is called to a screen reader: "Find racquets". */
  name: string;
  traits: ReadonlyArray<Choice>;
  /** One drop-down each; its first row, `any`, picks nothing. */
  menus: ReadonlyArray<{ key: keyof F & string; label: string; any: string; choices: ReadonlyArray<Choice> }>;
  toggles?: ReadonlyArray<{ key: keyof F & string; label: string }>;
  /**
   * Racquets: the traits move into a "Help me choose" panel with the court, and the bar shows what
   * is picked as chips. Gives the spots the rated racquets stand on (none until they load).
   */
  court?: () => readonly Spot[];
  empty: F;
  format(f: F): string;
  /** The visitor changed the bar. */
  change(f: F): void;
  /** What stands under the bar for this filter. */
  results(f: F): Node[];
}

export interface Finder<F extends Find> {
  nodes: Node[];
  /** Show this filter; nothing moves when it is already on show. */
  set(f: F): void;
  /** Draw the court's marks again: the ratings have come. */
  refresh(): void;
}

export function finder<F extends Find>(spec: FindSpec<F>, first: F): Finder<F> {
  let on = first;
  const pick = (patch: Partial<Record<keyof F, unknown>>) => spec.change({ ...on, ...patch } as F);

  const traits = spec.traits.map((t) => {
    const b = el('button', { class: 'sign sign-size', type: 'button', 'data-trait': t.id }, t.label);
    b.addEventListener('click', () => {
      const play = on.play as string[];
      pick({ play: play.includes(t.id) ? play.filter((x) => x !== t.id) : [...play, t.id] } as Partial<Record<keyof F, unknown>>);
    });
    return b;
  });
  const menus = spec.menus.map((m) => {
    const select = el('select', { class: 'find-menu', 'aria-label': m.label, 'data-key': m.key },
      el('option', { value: '' }, m.any),
      ...m.choices.map((c) => el('option', { value: c.id }, c.label)));
    select.addEventListener('change', () => pick({ [m.key]: select.value || null } as Partial<Record<keyof F, unknown>>));
    return select;
  });
  const toggles = (spec.toggles ?? []).map((t) => {
    const b = el('button', { class: 'find-toggle', type: 'button', 'data-key': t.key }, t.label);
    b.addEventListener('click', () => pick({ [t.key]: !on[t.key] } as Partial<Record<keyof F, unknown>>));
    return b;
  });
  const clear = el('button', { class: 'find-clear', type: 'button' }, 'Clear');
  clear.addEventListener('click', () => {
    spec.change(spec.empty);
    (help ?? traits[0]).focus({ preventScroll: true }); // the button is gone
  });

  const traitRow = el('div', { class: 'find-traits', role: 'group', 'aria-label': 'Strong on' },
    el('span', { class: 'find-label', 'aria-hidden': 'true' }, spec.court ? 'Must be strong on' : 'Strong on'), ...traits);
  // Racquets: the court and the traits wait in a panel; the bar keeps what is picked.
  const pitch = spec.court ? courtView((spot) => pick({ court: spot } as Partial<Record<keyof F, unknown>>)) : null;
  const chips = el('div', { class: 'find-chips' });
  const help = pitch ? el('button', { class: 'find-help', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'find-panel' }, el('span', {}, 'Help me choose')) : null;
  const panel = pitch ? el('div', { class: 'find-panel', id: 'find-panel', hidden: true },
    el('div', { class: 'find-panel-court' },
      el('p', { class: 'find-panel-head' }, 'How do you want it to play?'),
      el('p', { class: 'find-panel-note' }, 'Drag the ball, or focus it and use the arrow keys. Each mark is a rated frame. The closest come first.'),
      pitch.node),
    traitRow) : null;
  const openPanel = (open: boolean) => {
    panel!.hidden = !open;
    help!.setAttribute('aria-expanded', String(open));
  };
  help?.addEventListener('click', () => {
    const open = panel!.hidden !== false;
    openPanel(open);
    if (open) panel!.querySelector<HTMLElement>('.court-ball')?.focus({ preventScroll: true });
  });
  // Arriving with a spot ("More that play like this"): the court is open to nudge it.
  if (panel && (first as RacquetFind).court) openPanel(true);

  const bar = el('div', { class: 'find', role: 'group', 'aria-label': spec.name },
    ...(pitch ? [el('div', { class: 'find-traits' }, help, chips)] : [traitRow]),
    el('div', { class: 'find-menus' }, ...menus, ...toggles, clear),
    ...(panel ? [panel] : []),
  );
  const under = el('div', { class: 'find-under' });

  /** A picked thing on the bar, with its way off. */
  const chip = (label: string, off: Partial<Record<keyof F, unknown>>) => {
    const b = el('button', { class: 'find-chip', type: 'button', 'aria-label': `${label}: remove` }, el('span', {}, label), icon('close'));
    b.addEventListener('click', () => {
      pick(off);
      help?.focus({ preventScroll: true }); // the chip is gone
    });
    return b;
  };

  const draw = () => {
    for (const b of traits) b.setAttribute('aria-pressed', String((on.play as string[]).includes(b.dataset.trait!)));
    for (const s of menus) {
      const v = (on[s.dataset.key as keyof F] as string | null) ?? '';
      s.value = v;
      s.classList.toggle('is-set', v !== '');
    }
    for (const b of toggles) b.setAttribute('aria-pressed', String(Boolean(on[b.dataset.key as keyof F])));
    clear.hidden = isEmptyFind(on);
    if (pitch) {
      const play = on.play as string[];
      const spot = (on as RacquetFind).court ?? null;
      chips.replaceChildren(
        ...(spot ? [chip(spotWords(spot), { court: null } as Partial<Record<keyof F, unknown>>)] : []),
        ...play.map((k) => chip(`Strong on ${spec.traits.find((t) => t.id === k)!.label.toLowerCase()}`, { play: play.filter((x) => x !== k) } as Partial<Record<keyof F, unknown>>)));
      pitch.set(spot, spec.court!());
    }
    under.replaceChildren(...spec.results(on));
  };
  draw();

  return {
    nodes: [bar, under],
    set(f) {
      if (spec.format(f) === spec.format(on)) return;
      on = f;
      draw();
    },
    refresh() {
      if (pitch) pitch.set((on as RacquetFind).court ?? null, spec.court!());
    },
  };
}

/** The line over the matches: how many, and the order they stand in. */
export function foundHead(count: string, order: string, notes: Array<string | null>): HTMLElement {
  return el('header', { class: 'found-head' },
    el('h2', { class: 'found-count' }, count),
    el('p', { class: 'found-note' }, [order, ...notes].filter(Boolean).join(' ')));
}

/** Nothing matches: say so, and offer the way out. */
export function foundNone(what: string, clear: () => void): HTMLElement {
  const b = el('button', { class: 'button', type: 'button' }, 'Clear filters');
  b.addEventListener('click', clear);
  return el('div', { class: 'floor-empty' }, el('p', {}, what), b);
}
