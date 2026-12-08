// The knots, drawn: a working end tied round the anchor string that runs along the outside of the
// frame. Each stage of a knot draws its new piece of string as you watch, with an arrowhead riding
// along it the way the end goes. Schematic, not to scale. No three.js.
import { KNOTS, type KnotId } from '../../src/stringing';
import { el } from './dom';

const NS = 'http://www.w3.org/2000/svg';
const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] => {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
};

/** A piece of the working end: under the anchor (drawn behind it) or over. */
interface Piece { d: string; under: boolean }
type Pt = readonly [number, number];

/** The anchor string runs along y = ANCHOR; the end comes out of the hole at HOLE. */
const ANCHOR = 62;
const HOLE: Pt = [52, 102];

/** One half hitch round the anchor at `x`, starting from `p`: behind it, over the front, and through its own loop. */
function hitch(p: Pt, x: number): { pieces: Piece[][]; end: Pt } {
  const [px, py] = p;
  const behind: Piece = { d: `M${px} ${py} C${px + 4} ${py + 10},${x - 10} 96,${x - 4} 40`, under: true };
  const round: Piece = { d: `M${x - 4} 40 C${x + 4} 30,${x + 18} 40,${x + 14} 66 C${x + 11} 84,${x - 6} 86,${x - 12} 76`, under: false };
  const through: Piece = { d: `M${x - 12} 76 C${x - 16} 66,${x + 4} 52,${x + 30} 50`, under: true };
  return { pieces: [[behind], [round, through]], end: [x + 30, 50] };
}

/** One more turn round the anchor at `x`, with no tuck. */
function wrap(p: Pt, x: number): { piece: Piece[]; end: Pt } {
  const [px, py] = p;
  return {
    piece: [
      { d: `M${px} ${py} C${px + 8} ${py + 14},${x - 6} 92,${x - 2} 40`, under: true },
      { d: `M${x - 2} 40 C${x + 6} 30,${x + 18} 42,${x + 14} 66 C${x + 11} 82,${x} 86,${x - 6} 80`, under: false },
    ],
    end: [x - 6, 80],
  };
}

/** The end back through every loop to `to`, then out. */
const tuck = (p: Pt, to: number): Piece => ({ d: `M${p[0]} ${p[1]} C${p[0] - 10} 66,${to - 20} 58,${to - 34} 50`, under: true });
const tail = (p: Pt, dx = 1): Piece => ({ d: `M${p[0]} ${p[1]} C${p[0] + 20 * dx} ${p[1] - 4},${p[0] + 40 * dx} ${p[1] - 10},${p[0] + 64 * dx} ${p[1] - 16}`, under: false });

/** Each stage: the pieces it adds. */
function stagesOf(id: KnotId): Piece[][] {
  if (id === 'double-half-hitch') {
    const a = hitch(HOLE, 84);
    const b = hitch(a.end, 138);
    return [a.pieces[0], a.pieces[1], [...b.pieces[0], ...b.pieces[1]], [tail(b.end)]];
  }
  if (id === 'parnell') {
    const a = hitch(HOLE, 84);
    const w = wrap(a.end, 138);
    const back = tuck(w.end, 84);
    return [[...a.pieces[0], ...a.pieces[1]], w.piece, [back], [tail([50, 50], -0.5)]];
  }
  const a = hitch(HOLE, 80);
  const b = hitch(a.end, 128);
  const w = wrap(b.end, 176);
  return [a.pieces[0], [...a.pieces[1], ...b.pieces[0], ...b.pieces[1]], [...w.piece, tuck(w.end, 80)], [tail([46, 50], -0.4)]];
}

const STAGE_MS = 2600;

/** A knot, drawn stage by stage, with its words. Plays on its own unless motion is reduced; the stage buttons step it. */
export function knotFigure(id: KnotId, { compact = false, tied = null as ((stage: number) => void) | null } = {}): { node: HTMLElement; stop(): void; mark(stage: number): void } {
  const knot = KNOTS[id];
  const stages = stagesOf(id);
  const picture = svg('svg', { viewBox: '0 0 240 130', class: 'knot-art', 'aria-hidden': 'true' });
  const under = svg('g', { class: 'knot-under' });
  const over = svg('g', { class: 'knot-over' });
  const frame = svg('rect', { x: 6, y: 96, width: 228, height: 28, rx: 7, class: 'knot-frame' });
  const hole = svg('ellipse', { cx: HOLE[0], cy: 98, rx: 7, ry: 3.2, class: 'knot-hole' });
  const anchor = svg('line', { x1: 6, y1: ANCHOR, x2: 234, y2: ANCHOR, class: 'knot-anchor' });
  const label = (x: number, y: number, text: string) => {
    const t = svg('text', { x, y, class: 'knot-label' });
    t.textContent = text;
    return t;
  };
  const head = svg('path', { d: 'M-5 -4 L4 0 L-5 4 Z', class: 'knot-head' });
  picture.append(frame, label(200, 115, 'frame'), under, anchor, label(196, ANCHOR - 6, 'anchor'), hole, over, head);

  const words = el('ol', { class: 'knot-steps' }, ...knot.steps.map((s) => el('li', {}, s)));
  const items = [...words.children] as HTMLElement[];
  // `tied`: the knot is also tied in three dimensions on the racquet itself, and this drawing keeps step with it; a stage picked here is shown there.
  const node = el('figure', { class: compact ? 'knot is-compact' : 'knot' },
    el('div', { class: 'knot-picture' }, picture),
    el('figcaption', {}, el('p', { class: 'knot-name' }, knot.name), el('p', { class: 'knot-use' }, knot.use), words));

  let at = -1;
  let timer = 0;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function show(stage: number) {
    at = stage;
    under.replaceChildren();
    over.replaceChildren();
    let newest: SVGPathElement | null = null;
    stages.slice(0, stage + 1).forEach((pieces, i) => {
      for (const p of pieces) {
        const path = svg('path', { d: p.d, class: i === stage ? 'knot-string is-new' : 'knot-string', pathLength: 1 });
        (p.under ? under : over).append(path);
        if (i === stage) newest = path;
      }
    });
    // The arrowhead rides the newest piece, the way the end goes.
    const last = newest as SVGPathElement | null;
    head.style.setProperty('offset-path', last ? `path('${last.getAttribute('d')}')` : 'none');
    head.classList.toggle('is-riding', !!last && !reduced());
    head.style.display = last ? '' : 'none';
    items.forEach((li, i) => li.classList.toggle('is-now', i === stage));
  }
  for (const [i, li] of items.entries()) {
    li.tabIndex = 0;
    li.addEventListener('click', () => {
      stop();
      show(i);
      tied?.(i);
    });
    li.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      stop();
      show(i);
      tied?.(i);
    });
  }
  function stop() {
    clearInterval(timer);
    timer = 0;
  }
  if (tied) show(0);
  else if (reduced()) show(stages.length - 1);
  else {
    show(0);
    timer = window.setInterval(() => {
      if (!node.isConnected) return stop();
      show((at + 1) % stages.length);
    }, STAGE_MS);
  }
  return { node, stop, mark: (stage) => stage !== at && stage >= 0 && show(Math.min(stage, stages.length - 1)) };
}
