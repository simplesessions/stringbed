// The stringing guide on one page: what a stringer pins above the machine. The pattern, the
// method, what to cut, where the mains skip, and every tie-off, with the bed drawn and its
// holes named. `cardRows` is the facts; `cardNode` lays them out to read and to print.
import { formatPattern } from './catalog-view';
import { KNOTS, METHOD_LABEL, feet, isHybrid, metres, sourceName, type Hole, type Lengths, type Method, type Plan, type Setup } from '../../src/stringing';
import type { Beds } from '../../src/restring';
import { el } from './dom';

export interface CardOf {
  /** "Babolat Pure Aero 100". */
  name: string;
  pattern: readonly [number, number];
  method: Method;
  plan: Plan;
  holes: Hole[];
  lengths: Lengths | null;
  setup: Setup;
  beds: Beds | null;
}

const list = (xs: string[]): string => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const lb = (n: number | null): string => (n === null ? '' : `${n} lb`);

/** The card's facts, in the order a job meets them: a heading and what it says. */
export function cardRows({ pattern, method, plan, lengths, setup }: CardOf): Array<[string, string]> {
  const one = method !== 'two-piece';
  const { mains: m, crosses: c } = setup;
  const piece = (p: Setup['mains']) => [p.name, p.about].filter(Boolean).join(', ');
  const rows: Array<[string, string]> = [['Pattern', `${formatPattern(pattern)}, ${METHOD_LABEL[method].toLowerCase()}`]];
  if (m.name) rows.push(...(one || !isHybrid(setup) ? [['String', piece(m)] as [string, string]] : [['Mains', piece(m)] as [string, string], ['Crosses', piece(c)] as [string, string]]));
  if (m.tensionLb !== null) rows.push(['Tension', one || c.tensionLb === m.tensionLb ? lb(m.tensionLb) : `mains ${lb(m.tensionLb)}, crosses ${lb(c.tensionLb)}`]);
  if (lengths) {
    const both = (x: number) => `${feet(x)} (${metres(x)})`;
    rows.push(['Cut', one
      ? `${both(lengths.wholeM)}; short side ${both(method === 'atw' ? lengths.shortAtwM : lengths.shortM)}`
      : `mains ${both(lengths.mainsM)}, crosses ${both(lengths.crossesM)}`]);
  }
  rows.push(['Mains start', `the two centre mains, in at the ${plan.mainsFrom === 'from' ? 'throat' : 'head'}`]);
  const skips = [...plan.skips.from.map((n) => `${n}T`), ...plan.skips.to.map((n) => `${n}H`)];
  rows.push(['Mains skip', skips.length ? list(skips) : 'no holes']);
  if (plan.mainsTies.length) rows.push([one ? 'Short side ties off' : 'Mains tie off', `${list(plan.mainsTies.map((t) => t.name))}, ${KNOTS['double-half-hitch'].name.toLowerCase()}`]);
  rows.push(['Crosses go in', `head to throat, the first in at ${plan.crossesIn.name}${method === 'atw' ? '; the bottom cross and the outermost mains go in before the rest' : ''}`]);
  if (!one) rows.push(['Crosses start', plan.startTie ? `tail tied off at ${plan.startTie.name}` : KNOTS.starting.name.toLowerCase()]);
  else if (plan.startTie) rows.push(['Short side ties off', `${plan.startTie.name}, ${KNOTS['double-half-hitch'].name.toLowerCase()}`]);
  if (plan.crossesTie) rows.push([one ? 'Long side ties off' : 'Crosses tie off', `${plan.crossesTie.name}, ${KNOTS.parnell.name.toLowerCase()}`]);
  if (plan.shared.length) rows.push(['Two strings, one hole', list(plan.shared.map((s) => s.name))]);
  rows.push(['From', plan.maker && method === 'two-piece' ? sourceName(plan.maker)
    : method === 'atw' ? 'one common around-the-world pattern, not checked against a published source'
    : 'a common method worked out from the string pattern; the maker’s instructions win']);
  return rows;
}

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag: string, attrs: Record<string, string | number>, ...kids: Array<Node | string>) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  n.append(...kids);
  return n;
};

/** The bed from the front, head up, each hole named at its string's end; tie-offs filled, skips ringed. */
function bedDrawing(of: CardOf): SVGElement | null {
  const { beds, holes, plan } = of;
  if (!beds || !beds.mains.lines.length || !beds.crosses.lines.length) return null;
  const xs = beds.mains.lines.flatMap((l) => [l.at]).concat(beds.crosses.lines.flatMap((l) => [l.from, l.to]));
  const ys = beds.crosses.lines.flatMap((l) => [l.at]).concat(beds.mains.lines.flatMap((l) => [l.from, l.to]));
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const S = 1000 / (y1 - y0); // a 1000-unit tall bed
  const PAD = 70;
  const X = (x: number) => PAD + (x - x0) * S;
  const Y = (y: number) => PAD + (y1 - y) * S; // head up
  const w = (x1 - x0) * S + 2 * PAD;
  const h = 1000 + 2 * PAD;
  const root = svg('svg', { viewBox: `0 0 ${w.toFixed(0)} ${h}`, class: 'card-bed', role: 'img', 'aria-label': 'The string bed from the front, head up, with each hole named' });
  const point = (e: { axis: 'mains' | 'crosses'; index: number; end: 'from' | 'to' }): [number, number] => {
    const l = beds[e.axis].lines[e.index];
    return e.axis === 'mains' ? [X(l.at), Y(l[e.end])] : [X(l[e.end]), Y(l.at)];
  };
  for (const l of beds.mains.lines) root.append(svg('line', { x1: X(l.at), x2: X(l.at), y1: Y(l.from), y2: Y(l.to), class: 'card-main' }));
  for (const l of beds.crosses.lines) root.append(svg('line', { x1: X(l.from), x2: X(l.to), y1: Y(l.at), y2: Y(l.at), class: 'card-cross' }));
  const same = (a: { axis: string; index: number; end: string }, b: { axis: string; index: number; end: string }) => a.axis === b.axis && a.index === b.index && a.end === b.end;
  const ties = [...plan.mainsTies, ...(plan.startTie ? [plan.startTie] : []), ...(plan.crossesTie ? [plan.crossesTie] : [])].flatMap((t) => (t.into ? [t.into] : []));
  const cx = (X(x0) + X(x1)) / 2;
  const cy = (Y(y0) + Y(y1)) / 2;
  for (const hole of holes) {
    if (!beds[hole.at.axis].lines[hole.at.index]) continue;
    const [x, y] = point(hole.at);
    // A main's hole is named above or below its end, a cross's beside it: the two rows of names keep apart.
    const main = hole.at.axis === 'mains';
    const [ox, oy] = main ? [0, y < cy ? -1 : 1] : [x < cx ? -1 : 1, 0];
    const tied = ties.some((t) => same(t, hole.at));
    if (tied) root.append(svg('circle', { cx: x, cy: y, r: 9, class: 'card-tie' }));
    else if (hole.skipped) root.append(svg('circle', { cx: x, cy: y, r: 8, class: 'card-skip' }));
    root.append(svg('text', { x: x + ox * 16, y: y + oy * 24 + 6, class: tied || hole.skipped ? 'card-hole is-marked' : 'card-hole', 'text-anchor': main ? 'middle' : ox < 0 ? 'end' : 'start' }, hole.label));
  }
  return root;
}

/** The card, to read on the page and to print. */
export function cardNode(of: CardOf): HTMLElement {
  const drawing = bedDrawing(of);
  return el('article', { class: 'card' },
    el('header', { class: 'card-head' }, el('h3', { class: 'card-name' }, of.name), el('p', { class: 'card-kind' }, 'Stringing card')),
    el('div', { class: 'card-cols' },
      el('dl', { class: 'card-rows' }, ...cardRows(of).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])),
      ...(drawing ? [el('figure', { class: 'card-figure' }, drawing, el('figcaption', {}, 'Front of the bed, head up. Filled: a tie-off hole. Ringed: a hole the mains skip.'))] : [])),
    el('p', { class: 'card-foot' }, 'Lengths are estimates from the model. Check them, and the holes, against the maker’s own sheet before cutting.'));
}

/** Print the card alone: it is put on a sheet of its own for the print and taken away after. */
export function printCard(of: CardOf): void {
  const sheet = el('div', { class: 'print-sheet' }, cardNode(of));
  const done = () => {
    sheet.remove();
    document.documentElement.classList.remove('is-printing-card');
    removeEventListener('afterprint', done);
  };
  document.body.append(sheet);
  document.documentElement.classList.add('is-printing-card');
  addEventListener('afterprint', done);
  print();
}
