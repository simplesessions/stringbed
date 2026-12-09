// The stringing guide's rope: the steps are knots on one length of string. Pull the handle to
// scrub, tap a knot to jump, and the string fills in behind you. A slider for the keyboard (the
// page's arrow keys step; Home and End jump to the ends). Pure DOM, with UI SDK's drag and spring.
import { bindDrag, dragThreshold } from '@ui-sdk/core';
import { solveSpring } from '@ui-sdk/core/gesture';
import { el } from './dom';

export interface RopeStop {
  title: string;
  /** Written under the first knot of each stage, as "Mains". */
  stage: string;
}

export interface Rope {
  node: HTMLElement;
  /** Draw the stops, the one in use, and how far into it the job is (0 to 1). */
  set(stops: readonly RopeStop[], at: number, within: number): void;
  dispose(): void;
}

const SVG = 'http://www.w3.org/2000/svg';
/** How far the middle of the rope hangs below its ends, in px. */
const SAG = 9;
const TOP = 16;

/** The rope's height at a point along it, 0 to 1: it hangs a little in the middle. */
export const sagAt = (f: number) => TOP + SAG * (1 - (2 * f - 1) ** 2);
/** The stop nearest a point along the rope. */
export const stopAt = (f: number, count: number) => (count < 2 ? 0 : Math.max(0, Math.min(count - 1, Math.round(f * (count - 1)))));
/** Where a stop sits along the rope, 0 to 1. */
export const placeOf = (i: number, count: number) => (count < 2 ? 0 : i / (count - 1));

function curve(): string {
  let d = '';
  for (let i = 0; i <= 40; i++) d += `${i ? 'L' : 'M'}${(i / 40) * 1000} ${sagAt(i / 40).toFixed(2)} `;
  return d;
}

export function rope(pick: (stop: number) => void): Rope {
  const path = (cls: string) => {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', curve());
    p.setAttribute('class', cls);
    p.setAttribute('vector-effect', 'non-scaling-stroke');
    return p;
  };
  const line = document.createElementNS(SVG, 'svg');
  line.setAttribute('class', 'rope-line');
  line.setAttribute('viewBox', '0 0 1000 40');
  line.setAttribute('preserveAspectRatio', 'none');
  line.setAttribute('aria-hidden', 'true');
  const ahead = path('rope-ahead');
  const done = path('rope-done');
  done.setAttribute('pathLength', '1000');
  line.append(ahead, done);
  const knots = el('div', { class: 'rope-knots', 'aria-hidden': 'true' });
  const stages = el('div', { class: 'rope-stages', 'aria-hidden': 'true' });
  const handle = el('span', { class: 'rope-handle', 'aria-hidden': 'true' });
  const tip = el('span', { class: 'rope-tip', 'aria-hidden': 'true', hidden: true });
  const node = el('div', { class: 'rope', role: 'slider', tabindex: '0', 'aria-label': 'Steps: drag along the string, or use the arrow keys', 'aria-valuemin': '1' }, line, knots, stages, handle, tip);

  let stops: readonly RopeStop[] = [];
  let at = 0;
  let shown = 0; // where the handle is drawn, 0 to 1
  let frame = 0;
  let stop: (() => void) | undefined;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function draw(f: number, preview: number | null) {
    shown = f;
    const x = `${(f * 100).toFixed(3)}%`;
    handle.style.left = x;
    handle.style.top = `${sagAt(f).toFixed(2)}px`;
    done.setAttribute('stroke-dasharray', `${(f * 1000).toFixed(1)} 1000`);
    const near = preview ?? at;
    [...knots.children].forEach((k, i) => {
      k.classList.toggle('is-done', placeOf(i, stops.length) <= f + 1e-6);
      k.classList.toggle('is-near', preview !== null && i === near);
    });
    tip.hidden = preview === null;
    if (preview !== null) {
      tip.textContent = `${preview + 1} · ${stops[preview]?.title ?? ''}`;
      tip.style.left = x;
    }
  }

  /** Glide the handle to a point, on a spring; at once under reduced motion. */
  function settle(to: number) {
    cancelAnimationFrame(frame);
    if (reduced() || Math.abs(shown - to) < 1e-4) return draw(to, null);
    const spring = solveSpring(0.32, 0.72, shown - to, 0);
    const start = performance.now();
    const tick = () => {
      const t = performance.now() - start;
      const p = spring.position(t);
      if (Math.abs(p) < 0.0008 && Math.abs(spring.velocity(t)) < 0.00002) return draw(to, null);
      draw(Math.max(0, Math.min(1, to + p)), null);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  const along = (x: number) => {
    const box = node.getBoundingClientRect();
    return box.width ? Math.max(0, Math.min(1, (x - box.left) / box.width)) : 0;
  };

  node.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || stops.length < 2) return;
    cancelAnimationFrame(frame);
    stop?.();
    let moved = false;
    const from = along(e.clientX);
    stop = bindDrag(node, e, {
      threshold: dragThreshold,
      cancelOnEscape: true,
      onMove: ({ x }) => {
        moved = true;
        const f = along(x);
        draw(f, stopAt(f, stops.length));
      },
      onEnd: (end, canceled) => {
        stop = undefined;
        if (canceled) return settle(placeOf(at, stops.length));
        const i = stopAt(moved ? along(end.clientX) : from, stops.length);
        // Glide from where it was let go to the knot it chose; the page then sets the stop.
        settle(placeOf(i, stops.length));
        if (i !== at) pick(i);
      },
    });
  });
  node.addEventListener('keydown', (e) => {
    if (e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    pick(e.key === 'Home' ? 0 : stops.length - 1);
  });

  return {
    node,
    set(next, now, within) {
      const fresh = next.length !== stops.length || next.some((s, i) => s.title !== stops[i]?.title);
      stops = next;
      at = Math.max(0, Math.min(stops.length - 1, now));
      if (fresh) {
        knots.replaceChildren(...stops.map((_, i) => {
          const f = placeOf(i, stops.length);
          const k = el('span', { class: 'rope-knot' });
          k.style.left = `${(f * 100).toFixed(3)}%`;
          k.style.top = `${sagAt(f).toFixed(2)}px`;
          return k;
        }));
        // Each stage's name sits under the middle of its knots; the first and last keep to the ends.
        const runs: Array<{ stage: string; from: number; to: number }> = [];
        stops.forEach((s, i) => {
          const last = runs[runs.length - 1];
          if (last && last.stage === s.stage) last.to = i;
          else runs.push({ stage: s.stage, from: i, to: i });
        });
        stages.replaceChildren(...runs.map((r) => el('span', { class: 'rope-stage', style: `left:${((placeOf(r.from, stops.length) + placeOf(r.to, stops.length)) * 50).toFixed(3)}%` }, r.stage)));
      }
      node.setAttribute('aria-valuemax', String(stops.length));
      node.setAttribute('aria-valuenow', String(at + 1));
      node.setAttribute('aria-valuetext', `Step ${at + 1} of ${stops.length}: ${stops[at]?.title ?? ''}`);
      const span = stops.length > 1 ? 1 / (stops.length - 1) : 0;
      if (!stop) settle(Math.min(1, placeOf(at, stops.length) + Math.max(0, Math.min(1, within)) * span));
    },
    dispose() {
      cancelAnimationFrame(frame);
      stop?.();
    },
  };
}
