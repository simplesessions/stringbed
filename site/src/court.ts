// "Help me choose": a small court, seen from above, to drag a ball around. Right is power, left
// control; up is spin, down comfort. The rated racquets stand on it as faint marks, so you can see
// where the frames are. Pure DOM, with UI SDK's drag; the thumb is a slider for the keyboard.
import { bindDrag } from '@ui-sdk/core';
import { el } from './dom';
import { COURT_REACH, COURT_STEP, spotWords, type Spot } from './find';

export interface Court {
  node: HTMLElement;
  /** Show this spot (none: the ball waits at the net) and the racquets standing on the court. */
  set(spot: Spot | null, marks: readonly Spot[]): void;
}

const SVG = 'http://www.w3.org/2000/svg';
const R = COURT_REACH;
/** A spot as a share of the pad, from its top left. */
const toPad = (s: Spot) => ({ left: (s.x + R) / (2 * R), top: (R - s.y) / (2 * R) });
const snap = (v: number) => Math.max(-R, Math.min(R, Math.round(v / COURT_STEP) * COURT_STEP));
/** A point on the pad, as shares from its top left, as a spot. */
export const fromPad = (left: number, top: number): Spot => ({ x: snap(left * 2 * R - R), y: snap(R - top * 2 * R) });

function lines(): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 400 300');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'court-lines');
  svg.setAttribute('aria-hidden', 'true');
  // A court from above, the net across the middle: tramlines, service boxes, the centre line.
  const d = 'M2 2H398V298H2Z M2 36H398 M2 264H398 M100 36V264 M300 36V264 M100 150H300';
  const court = document.createElementNS(SVG, 'path');
  court.setAttribute('d', d);
  court.setAttribute('vector-effect', 'non-scaling-stroke');
  const net = document.createElementNS(SVG, 'path');
  net.setAttribute('d', 'M200 0V300');
  net.setAttribute('class', 'court-net');
  net.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.append(court, net);
  return svg;
}

export function court(change: (spot: Spot) => void): Court {
  const marks = el('div', { class: 'court-marks', 'aria-hidden': 'true' });
  const ball = el('button', { class: 'court-ball', type: 'button', role: 'slider', 'aria-label': 'How you want it to play: arrow keys move the ball' });
  const said = el('p', { class: 'court-said', 'aria-hidden': 'true' });
  const axis = (cls: string, text: string) => el('span', { class: `court-axis ${cls}`, 'aria-hidden': 'true' }, text);
  const pad = el('div', { class: 'court-pad' }, lines(), marks, axis('is-left', 'Control'), axis('is-right', 'Power'), axis('is-top', 'Spin'), axis('is-bottom', 'Comfort'), ball);
  const node = el('div', { class: 'court' }, pad, said);

  let spot: Spot = { x: 0, y: 0 };
  let picked = false;
  let markKey = '';

  function draw(s: Spot, live: boolean) {
    const p = toPad(s);
    ball.style.left = `${(p.left * 100).toFixed(2)}%`;
    ball.style.top = `${(p.top * 100).toFixed(2)}%`;
    const words = picked || live ? spotWords(s) : 'Drag the ball to where you want it to play';
    said.textContent = words;
    ball.setAttribute('aria-valuetext', picked || live ? words : 'Not picked yet');
    pad.classList.toggle('is-picked', picked || live);
  }

  const at = (x: number, y: number) => {
    const box = pad.getBoundingClientRect();
    return fromPad(Math.max(0, Math.min(1, (x - box.left) / box.width)), Math.max(0, Math.min(1, (y - box.top) / box.height)));
  };

  let stop: (() => void) | undefined;
  pad.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    stop?.();
    const was = spot;
    // The press itself moves the ball; the wall re-racks when it is let go.
    let now = at(e.clientX, e.clientY);
    draw(now, true);
    ball.focus({ preventScroll: true });
    stop = bindDrag(pad, e, {
      cancelOnEscape: true,
      onMove: ({ x, y }) => {
        now = at(x, y);
        draw(now, true);
      },
      onEnd: (_end, canceled) => {
        stop = undefined;
        if (canceled) return draw(was, false);
        spot = now;
        picked = true;
        change(now);
      },
    });
  });
  ball.addEventListener('keydown', (e) => {
    const by = e.shiftKey ? 2 : COURT_STEP;
    const d = ({ ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, by], ArrowDown: [0, -by], Home: [-R * 2, 0], End: [R * 2, 0] } as Record<string, [number, number]>)[e.key];
    if (!d) return;
    e.preventDefault();
    spot = { x: snap(spot.x + d[0]), y: snap(spot.y + d[1]) };
    picked = true;
    draw(spot, false);
    change(spot);
  });

  return {
    node,
    set(s, standing) {
      picked = s !== null;
      spot = s ?? { x: 0, y: 0 };
      if (!stop) draw(spot, false);
      // One mark per spot that has racquets, bigger where more of them stand.
      const key = standing.map((m) => `${m.x},${m.y}`).sort().join(';');
      if (key === markKey) return;
      markKey = key;
      const count = new Map<string, { s: Spot; n: number }>();
      for (const m of standing) {
        const k = `${m.x},${m.y}`;
        count.set(k, { s: m, n: (count.get(k)?.n ?? 0) + 1 });
      }
      marks.replaceChildren(...[...count.values()].map(({ s: m, n }) => {
        const p = toPad(m);
        return el('span', { class: 'court-mark', style: `left:${(p.left * 100).toFixed(2)}%;top:${(p.top * 100).toFixed(2)}%;--n:${Math.min(n, 6)}` });
      }));
    },
  };
}
