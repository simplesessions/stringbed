// A racquet's stringing guide: every step of a two-piece job, in order, shown on the racquet. The
// camera moves in on the part each step is about; the string going in draws itself, with arrows
// running the way it is pulled. The steps come from the racquet's pattern (src/stringing.ts), so
// every modelled racquet has its guide. main.ts lends the stage and the places to go.
import { pitchHz } from '../../src/mass';
import type { Beds } from '../../src/restring';
import { PHASES, PHASE_LABEL, lengthsOf, phaseStarts, stringingSteps, type Step } from '../../src/stringing';
import { formatPattern, inColourway, type Racquet } from './catalog-view';
import { el, icon } from './dom';
import type { GuideScene } from './guide-scene';
import { knotFigure } from './knot-figure';
import { buildRoute, parseHash, routeFor, stringingRoute } from './routes';
import { play, pluck } from './sound';
import type { Exhibit, Stage } from './strings-page';

type GL = typeof import('./gl');

/** What main.ts lends the page. */
export interface GuideHost {
  gl(): GL | null;
  present(change: () => void, inPlace?: boolean): void;
  showDetail(base: Racquet, title: string, nodes: () => Node[]): void;
  note(text: string): void;
  announce(text: string): void;
  /** `ready` is called for each model that arrives on the stage. */
  stage(r: Racquet, ready: () => void): Stage;
  exhibit(r: Racquet): Exhibit;
}
interface To {
  colourway: string | null;
  step: number | null;
}
export interface GuidePage {
  route(r: Racquet, to: To): void;
  leave(): void;
}
interface Page {
  id: string;
  colourway: string | null;
  nodes: Node[];
  root: HTMLElement;
  read(to: To): void;
  leave(): void;
}

/** How long Play stays on a step, ms: long enough to read it and watch the string go in. */
const PLAY_MS = 5200;
/** The tension the plucks are tuned to, lb. */
const PLUCK_LB = 52;

export function stringingPage(host: GuideHost): GuidePage {
  let open: Page | null = null;
  return {
    route(r, to) {
      if (open?.id === r.id && open.colourway === to.colourway && open.root.isConnected) return open.read(to);
      open?.leave();
      host.present(() => host.showDetail(r, `String the ${r.brand} ${r.model}`, () => (open = onePage(host, r, to)).nodes));
    },
    leave() {
      open?.leave();
      open = null;
    },
  };
}

function onePage(host: GuideHost, base: Racquet, first: To): Page {
  const gone = new AbortController();
  const { signal } = gone;
  const { colourway, shown } = inColourway(base, first.colourway);
  const pattern = base.specs.stringPattern;
  let steps: Step[] = stringingSteps(pattern);
  let at = 0;
  let beds: Beds | null = null;
  let scene: GuideScene | null = null;
  let timer = 0;
  let left = false;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- the stage ----------

  const stage = host.stage(shown, () => attach());
  const { viewer } = stage;
  stage.node.classList.add('guide-stage');

  /** Hang the guide on the model now on the stage. */
  function attach() {
    const gl = host.gl();
    const model = viewer?.model3d;
    if (left || !viewer || !gl || !model) return;
    scene?.dispose();
    beds = model.beds;
    scene = new gl.GuideScene(model.root, model.beds);
    viewer.overlay(scene);
    const before = steps[at]?.title;
    steps = stringingSteps(pattern, lengthsOf(model.beds));
    if (steps[at]?.title !== before) at = Math.min(at, steps.length - 1);
    render(true);
  }

  // ---------- the bench ----------

  const counter = el('p', { class: 'guide-count', 'aria-live': 'off' });
  const title = el('h2', { class: 'guide-step-title', tabindex: '-1' });
  const says = el('div', { class: 'guide-says' });
  const knotSlot = el('div', { class: 'guide-knot' });
  let knot: ReturnType<typeof knotFigure> | null = null;

  const chapters = el('ol', { class: 'guide-phases', 'aria-label': 'Stages' });
  const chapterButtons = PHASES.map((p) => {
    const b = el('button', { class: 'guide-phase', type: 'button' }, el('span', { class: 'guide-phase-name' }, PHASE_LABEL[p]), el('span', { class: 'guide-phase-bar' }, el('span', { class: 'guide-phase-fill' })));
    b.addEventListener('click', () => go(phaseStarts(steps)[p], true));
    chapters.append(el('li', {}, b));
    return b;
  });

  const prev = el('button', { class: 'button', type: 'button' }, icon('back'), el('span', {}, 'Back'));
  const next = el('button', { class: 'button is-main', type: 'button' }, el('span', {}, 'Next'));
  const playButton = el('button', { class: 'button button-quiet guide-play', type: 'button', 'aria-pressed': 'false' }, 'Play');
  const scrub = el('input', { class: 'guide-scrub', type: 'range', min: '1', max: String(steps.length), step: '1', 'aria-label': 'Step' });
  prev.addEventListener('click', () => go(at - 1, true));
  next.addEventListener('click', () => go(at + 1, true));
  playButton.addEventListener('click', () => (timer ? pause() : start()));
  scrub.addEventListener('input', () => go(Number(scrub.value) - 1, true));

  const list = el('ol', { class: 'guide-list' });
  const all = el('details', { class: 'guide-all' }, el('summary', {}, 'All steps'), list);

  const knots = el('section', { class: 'guide-knots', 'aria-labelledby': 'guide-knots-head' },
    el('h2', { class: 'sheet-head', id: 'guide-knots-head' }, 'The knots'),
    el('p', { class: 'sheet-note' }, 'The three most used in tennis stringing. Each diagram ties itself; pick a line to see that stage.'),
    el('div', { class: 'guide-knot-row' }, ...(['starting', 'double-half-hitch', 'parnell'] as const).map((k) => knotFigure(k, { compact: true }).node)));

  const back = el('a', { class: 'back', href: routeFor(base.id, colourway) }, icon('back'), el('span', {}, base.model));
  const build = el('a', { class: 'text-button', href: buildRoute(base.id, colourway) }, 'Plan strings and tension');
  const nav = el('nav', { class: 'detail-nav build-nav', 'aria-label': 'Stringing guide' }, back, build);

  const head = el('div', { class: 'build-title' },
    el('h1', { class: 'sheet-title', tabindex: '-1' }, `String the ${base.model}`),
    el('p', { class: 'sheet-sub' }, `${base.brand} · ${formatPattern(pattern)} · two-piece`));
  const card = el('section', { class: 'guide-card', 'aria-live': 'polite' }, counter, title, says, knotSlot);
  const controls = el('div', { class: 'guide-controls' }, prev, playButton, next);
  const fine = el('p', { class: 'guide-fine' },
    'A common two-piece method, worked out from this racquet’s pattern. The maker’s stringing instructions win wherever they differ: they name the tie-off holes and any skipped or shared holes.');
  const rig = el('div', { class: 'build-rig' }, stage.node);
  const root = el('div', { class: 'build guide' }, rig,
    el('div', { class: 'build-bench' }, head, chapters, controls, scrub, card, all, fine),
    knots);
  root.style.setProperty('--swatch', shown.swatch);

  // Left and right step the guide from anywhere on the bench (the stage keeps its arrows to turn the view).
  root.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('.stage') || t instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      go(at + (e.key === 'ArrowRight' ? 1 : -1), true);
    }
  }, { signal });

  // ---------- moving through ----------

  function go(i: number, byHand: boolean) {
    const to = Math.max(0, Math.min(steps.length - 1, i));
    if (byHand) pause();
    if (to === at && byHand) return;
    at = to;
    render(false);
    if (byHand) play('pick');
    const mine = parseHash(location.hash);
    if (mine.kind === 'stringing' && mine.id === base.id) history.replaceState(history.state, '', stringingRoute(base.id, colourway, at + 1));
  }

  function start() {
    if (at >= steps.length - 1) go(0, false);
    playButton.textContent = 'Pause';
    playButton.setAttribute('aria-pressed', 'true');
    timer = window.setInterval(() => {
      if (at >= steps.length - 1) return pause();
      go(at + 1, false);
    }, PLAY_MS);
  }
  function pause() {
    clearInterval(timer);
    timer = 0;
    playButton.textContent = 'Play';
    playButton.setAttribute('aria-pressed', 'false');
  }

  /** The bench and the stage for the step at `at`. `quiet`: the model has only just arrived. */
  function render(quiet: boolean) {
    const step = steps[at];
    counter.textContent = `Step ${at + 1} of ${steps.length} · ${PHASE_LABEL[step.phase]}`;
    title.textContent = step.title;
    says.replaceChildren(...step.says.map((s) => el('p', {}, s)));
    knot?.stop();
    knot = step.knot ? knotFigure(step.knot) : null;
    knotSlot.replaceChildren(...(knot ? [knot.node] : []));
    knotSlot.hidden = !knot;
    prev.disabled = at === 0;
    next.disabled = at === steps.length - 1;
    scrub.max = String(steps.length);
    scrub.value = String(at + 1);
    scrub.setAttribute('aria-valuetext', `Step ${at + 1} of ${steps.length}: ${step.title}`);
    const starts = phaseStarts(steps);
    PHASES.forEach((p, i) => {
      const from = starts[p];
      const to = i + 1 < PHASES.length ? starts[PHASES[i + 1]] : steps.length;
      const done = Math.max(0, Math.min(1, (at + 1 - from) / (to - from)));
      chapterButtons[i].style.setProperty('--done', String(done));
      chapterButtons[i].classList.toggle('is-now', step.phase === p);
      if (step.phase === p) chapterButtons[i].setAttribute('aria-current', 'step');
      else chapterButtons[i].removeAttribute('aria-current');
    });
    list.replaceChildren(...steps.map((s, i) => {
      const a = el('a', { href: stringingRoute(base.id, colourway, i + 1), class: i === at ? 'is-now' : '' }, s.title);
      if (i === at) a.setAttribute('aria-current', 'step');
      a.addEventListener('click', (e) => {
        e.preventDefault();
        go(i, true);
      });
      return el('li', {}, a);
    }));
    if (scene && viewer) {
      scene.show(step, reduced());
      const shot = scene.shot(step.view);
      if (shot.kind === 'whole') viewer.hold();
      else viewer.frameOn(shot.box, shot.from);
    }
    if (!quiet) {
      host.announce(`Step ${at + 1}: ${step.title}.`);
      // Each string pulled to tension rings at its own pitch: shorter strings sing higher.
      const line = step.tensioned[0];
      if (beds && line) {
        const l = beds[line.axis].lines[line.index];
        const run = l.to - l.from;
        const centre = beds.mains.lines.reduce((a, b) => (Math.abs(b.at) < Math.abs(a.at) ? b : a));
        const hz = pitchHz(beds, { material: 'synthetic-gut', gaugeMm: 1.3 }, PLUCK_LB) * ((centre.to - centre.from) / run);
        window.setTimeout(() => !left && pluck(Math.min(hz, 1400), { muted: false }), 900);
      }
    }
  }

  function read(to: To) {
    if (to.step !== null) go(to.step - 1, false);
  }

  if (first.step !== null) at = Math.max(0, Math.min(steps.length - 1, first.step - 1));
  render(true);
  host.note('');

  return {
    id: base.id,
    colourway,
    root,
    nodes: [nav, root],
    read,
    leave() {
      left = true;
      pause();
      knot?.stop();
      gone.abort();
      viewer?.overlay(null);
      scene?.dispose();
      scene = null;
    },
  };
}

