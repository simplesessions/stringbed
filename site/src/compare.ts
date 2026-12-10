// Hold one racquet up against another. With a mouse or pen, drag one onto another; on a touch screen,
// press and hold one, then tap another; from the keyboard, press C on one, then C on another. Both
// then stand side by side at one scale, their specs lined up. Pure DOM, with UI SDK's drag.
// While it is open the address is the comparison's own (#/compare/<a>/<b>), so it can be shared;
// closing it puts back the address of the page underneath.
import { bindDrag, bindDragPreview, dragThreshold, type DragPreview } from '@ui-sdk/core';
import { el, icon } from './dom';
import { compareRoute } from './routes';

/**
 * Anything that stands for one racquet carries `data-racquet` with its id, and `data-build` with its
 * build (a Build page's query) when it has one, as on the racquet stand.
 */
const PICKABLE = '[data-racquet]';
const HOLD_MS = 450;

/** One racquet picked up, built as it is. */
export interface Pick {
  id: string;
  /** A Build page's query; '' for the racquet as it comes. */
  build: string;
}
const samePick = (a: Pick, b: Pick) => a.id === b.id && a.build === b.build;

export interface Side {
  name: string;
  meta: string;
  href: string;
  swatch: string;
  /** Draw the racquet on its stage. Both stages are one size, so both stand at one scale. */
  draw(stage: HTMLElement): void;
}
export interface Row {
  label: string;
  left: string;
  right: string;
  /** Where it stands among late rows: lower first. */
  order?: number;
}

export interface CompareSpec {
  /** Both sides, or null when either is unknown. */
  sides(a: Pick, b: Pick): [Side, Side] | null;
  /** The rows to line up, given at once; `later` fills in rows that wait on a load (the ratings). */
  rows(a: Pick, b: Pick, later: (rows: Row[]) => void): Row[];
  /** Say something to a screen reader. */
  say(text: string): void;
  /** The racquet's name, for what is said. */
  nameOf(p: Pick): string;
  /** The address of the page underneath, put back when the comparison closes. */
  under(): string;
}

export interface Comparer {
  /** Open the comparison of `a` against `b`; false when either is unknown. */
  open(a: Pick, b: Pick): boolean;
  /** Pick one up from a button, as C does: the next racquet clicked or tapped is held up against it. */
  pickUp(p: Pick, from: HTMLElement): void;
  /** Close it, leaving the address alone: the page has already moved on. */
  dismiss(): void;
  dispose(): void;
}

/** Copy a drawn racquet onto a canvas of its own, pixel for pixel, so both keep one scale. */
function copyOf(c: HTMLCanvasElement | null): HTMLCanvasElement | null {
  if (!c || !c.clientWidth || !c.clientHeight) return null;
  // Sized from how the canvas is shown, not its backing store: a 'bitmaprenderer' canvas keeps its
  // default 300 × 150 while holding a frame of the bay's own size.
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const out = el('canvas', { class: 'compare-canvas', 'aria-hidden': 'true' });
  out.width = Math.round(c.clientWidth * dpr);
  out.height = Math.round(c.clientHeight * dpr);
  try {
    out.getContext('2d')?.drawImage(c, 0, 0, out.width, out.height);
  } catch {
    return null;
  }
  return out;
}

export function compareOn(root: HTMLElement, spec: CompareSpec): Comparer {
  const gone = new AbortController();
  const { signal } = gone;
  let held: Pick | null = null;
  let heldEl: HTMLElement | null = null;
  let stop: (() => void) | undefined;

  // ---------- the sheet ----------
  const dialog = el('dialog', { class: 'compare', 'aria-labelledby': 'compare-title' });
  document.body.append(dialog);
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close(); // the backdrop
  }, { signal });
  // Where the page underneath was, while the address names the comparison; null once it has moved on.
  let back: string | null = null;
  /** The comparison on screen, by its link: a late row for an earlier one is dropped. */
  let shown = '';
  dialog.addEventListener('close', () => {
    if (back !== null && location.hash.startsWith('#/compare/')) history.replaceState(history.state, '', back);
    back = null;
  }, { signal });

  function open(a: Pick, b: Pick): boolean {
    const sides = spec.sides(a, b);
    if (!sides) return false;
    const side = (s: Side) => {
      const stage = el('div', { class: 'compare-stage' });
      const figure = el('figure', { class: 'compare-side', style: `--swatch: ${s.swatch}` },
        stage,
        el('figcaption', {}, el('a', { class: 'compare-name', href: s.href }, s.name), el('span', { class: 'compare-meta' }, s.meta)));
      return { figure, stage, draw: () => s.draw(stage) };
    };
    const [left, right] = [side(sides[0]), side(sides[1])];
    const table = el('table', { class: 'compare-rows' });
    const fill = (rows: Row[]) => table.replaceChildren(
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, el('span', { class: 'sr-only' }, 'Spec')), el('th', { scope: 'col' }, sides[0].name), el('th', { scope: 'col' }, sides[1].name))),
      el('tbody', {}, ...rows.map((r) => el('tr', { class: r.left === r.right ? 'is-same' : '' },
        el('th', { scope: 'row' }, r.label), el('td', {}, r.left), el('td', {}, r.right)))));
    let rows = spec.rows(a, b, (more) => {
      // The ratings come after the build's rows, which wait on the string list.
      rows = [...rows, ...more].sort((x, y) => (x.order ?? 0) - (y.order ?? 0));
      if (dialog.open && shown === link) fill(rows);
    });
    fill(rows);
    const close = el('button', { class: 'compare-close', type: 'button', 'aria-label': 'Close the comparison' }, icon('close'));
    close.addEventListener('click', () => dialog.close());
    const link = compareRoute(a.id, b.id, [a.build, b.build]);
    shown = link;
    const share = el('button', { class: 'compare-share', type: 'button' }, icon('link'), el('span', {}, 'Copy link'));
    share.addEventListener('click', () => {
      const url = new URL(link, location.href).href;
      const said = (text: string) => {
        share.lastElementChild!.textContent = text;
        spec.say(text);
        window.setTimeout(() => (share.lastElementChild!.textContent = 'Copy link'), 2400);
      };
      navigator.clipboard?.writeText(url).then(() => said('Link copied'), () => said('Copy the address bar'))
        ?? said('Copy the address bar');
    });
    dialog.replaceChildren(
      el('header', { class: 'compare-head' }, el('h2', { id: 'compare-title' }, `${sides[0].name} against ${sides[1].name}`), close),
      el('div', { class: 'compare-pair' }, left.figure, right.figure),
      table,
      el('footer', { class: 'compare-foot' },
        el('p', { class: 'compare-note' }, 'Drawn at one scale. Rows that differ are in bold.'),
        share));
    if (!location.hash.startsWith('#/compare/')) {
      back = location.hash || '#/';
      history.replaceState(history.state, '', link);
    } else if (location.hash !== link) {
      history.replaceState(history.state, '', link);
    }
    if (back === null) back = spec.under();
    if (!dialog.open) dialog.showModal();
    // Drawn once the stages are on screen and have their size.
    left.draw();
    right.draw();
    close.focus();
    return true;
  }

  // ---------- holding one, for touch and keys ----------
  const hint = el('div', { class: 'compare-hint', role: 'status', hidden: true });
  const drop = el('button', { class: 'compare-hint-drop', type: 'button' }, 'Put it back');
  drop.addEventListener('click', () => letGo(true));
  document.body.append(hint);

  function hold(p: Pick, from: HTMLElement, how: 'touch' | 'keys' | 'button') {
    letGo(false);
    held = p;
    heldEl = from;
    from.classList.add('is-held');
    const next = how === 'touch' ? 'Tap another racquet to compare.'
      : how === 'button' ? 'Click or tap another racquet, on the stand or the wall, to compare.'
      : 'Move to another racquet and press C.';
    hint.replaceChildren(el('span', {}, el('b', {}, spec.nameOf(p)), ` picked up. ${next}`), drop);
    hint.hidden = false;
    spec.say(`${spec.nameOf(p)} picked up. ${next}`);
  }
  function letGo(said: boolean) {
    if (held && said) spec.say('Put back.');
    held = null;
    heldEl?.classList.remove('is-held');
    heldEl = null;
    hint.hidden = true;
  }
  const pickable = (t: EventTarget | null) => ((t as Element | null)?.closest?.(PICKABLE) as HTMLElement | null) ?? null;
  const pickOf = (x: HTMLElement): Pick => ({ id: x.dataset.racquet!, build: x.dataset.build ?? '' });

  // ---------- dragging, with a mouse or a pen ----------
  root.addEventListener('dragstart', (e) => {
    if (pickable(e.target)) e.preventDefault(); // the browser's own link drag would fight ours
  }, { signal });
  root.addEventListener('pointerdown', (e) => {
    const from = pickable(e.target);
    if (!from || e.button !== 0) return;
    if (e.pointerType === 'touch') return pressAndHold(e, from);
    stop?.();
    let preview: DragPreview | undefined;
    let over: HTMLElement | null = null;
    const art = from.querySelector<HTMLElement>('.bay-stage, .shelf-slots, .stand-stage') ?? from;
    const release = bindDrag(from, e, {
      threshold: dragThreshold,
      cancelOnEscape: true,
      onStart: () => {
        preview = bindDragPreview(art, { x: e.clientX, y: e.clientY });
        // A cloned canvas comes out blank: paint the racquet into the preview's own.
        const shown = art.querySelector<HTMLCanvasElement>('.slot:not(.is-out) .bay-canvas, .bay-canvas');
        const blank = shown && preview.el.querySelectorAll<HTMLCanvasElement>('canvas')[[...art.querySelectorAll('canvas')].indexOf(shown)];
        if (shown && blank) {
          const copy = copyOf(shown);
          if (copy) {
            copy.className = shown.className;
            copy.style.opacity = '1'; // the wall shows it only inside a ready bay
            blank.replaceWith(copy);
            for (const flat of preview.el.querySelectorAll<SVGElement>('.silhouette')) flat.style.visibility = 'hidden';
          }
        }
        root.classList.add('is-comparing');
        from.classList.add('is-held');
      },
      onMove: ({ x, y }) => {
        preview?.move(x, y);
        const under = pickable(document.elementFromPoint(x, y));
        const target = under && !samePick(pickOf(under), pickOf(from)) ? under : null;
        if (target !== over) {
          over?.classList.remove('is-drop');
          target?.classList.add('is-drop');
          over = target;
        }
      },
      onEnd: (_end, canceled) => {
        const to = over;
        finish();
        if (preview && to && !canceled) open(pickOf(from), pickOf(to));
      },
    });
    const finish = () => {
      release();
      preview?.remove();
      over?.classList.remove('is-drop');
      from.classList.remove('is-held');
      root.classList.remove('is-comparing');
      stop = undefined;
    };
    stop = finish;
  }, { signal });

  // ---------- press and hold, on a touch screen ----------
  let swallow = false;
  function pressAndHold(e: PointerEvent, from: HTMLElement) {
    const x0 = e.clientX;
    const y0 = e.clientY;
    const timer = window.setTimeout(() => {
      swallow = true; // the lift that ends the hold is not a tap on the link
      navigator.vibrate?.(12);
      hold(pickOf(from), from, 'touch');
    }, HOLD_MS);
    const cancel = () => {
      clearTimeout(timer);
      from.removeEventListener('pointermove', moved);
    };
    const moved = (m: PointerEvent) => {
      if (Math.hypot(m.clientX - x0, m.clientY - y0) > 10) cancel(); // a scroll, not a hold
    };
    from.addEventListener('pointermove', moved, { signal });
    from.addEventListener('pointerup', cancel, { once: true, signal });
    from.addEventListener('pointercancel', cancel, { once: true, signal });
  }
  // A held racquet's long press opens the browser's link menu otherwise.
  root.addEventListener('contextmenu', (e) => {
    if (held && pickable(e.target)) e.preventDefault();
  }, { signal });

  // While one is held, a tap on another compares instead of opening it.
  root.addEventListener('click', (e) => {
    const on = pickable(e.target);
    if (swallow) {
      swallow = false;
      if (on) e.preventDefault();
      return;
    }
    if (!held || !on) return;
    e.preventDefault();
    e.stopPropagation();
    if (samePick(pickOf(on), held)) return letGo(true);
    const a = held;
    letGo(false);
    open(a, pickOf(on));
  }, { capture: true, signal });

  // ---------- the keyboard ----------
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'c' && e.key !== 'C') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const on = pickable(e.target);
    if (!on) return;
    e.preventDefault();
    if (!held) return hold(pickOf(on), on, 'keys');
    if (samePick(pickOf(on), held)) return letGo(true);
    const a = held;
    letGo(false);
    open(a, pickOf(on));
  }, { signal });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && held && !dialog.open) letGo(true);
  }, { signal });

  return {
    open,
    pickUp(p, from) {
      if (held && !samePick(held, p)) {
        const a = held;
        letGo(false);
        open(a, p);
      } else if (held) letGo(true);
      else hold(p, from, 'button');
    },
    dismiss() {
      back = null;
      if (dialog.open) dialog.close();
    },
    dispose() {
      stop?.();
      letGo(false);
      gone.abort();
      dialog.remove();
      hint.remove();
    },
  };
}
