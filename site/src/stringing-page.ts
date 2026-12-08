// A racquet's stringing guide. It takes the whole window: the racquet on one side, the step on the
// other, and nothing else. Nine steps a stringer would name, each played on the model in beats (one
// main pair, one cross at a time); the camera moves in on what each is about, and the string going in
// draws itself with arrows running the way it is pulled. Opened from a build, it strings the racquet
// with the build's strings and tensions. The steps come from src/stringing.ts; main.ts lends the stage.
import { pitchHz, type Strung } from '../../src/mass';
import type { Beds } from '../../src/restring';
import type { StringSpec } from '../../src/string-spec';
import { PHASES, PHASE_LABEL, SHARED_WAYS, STOCK_SETUP, isHybrid, lengthsOf, phaseStarts, stepMs, stringingSteps, type Lengths, type Setup, type Step, type View } from '../../src/stringing';
import { parseBuild, type Build } from './build-state';
import { chosenStrings, type Chosen } from './build-view';
import { formatPattern, inColourway, type Racquet } from './catalog-view';
import { el, icon } from './dom';
import type { GuideScene, Strands } from './guide-scene';
import { knotFigure } from './knot-figure';
import { buildRoute, parseHash, routeFor, stringingRoute } from './routes';
import { play, pluck } from './sound';
import { loadStrings } from './strings-data';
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
  /** The build the guide is for: a build page's query, '' for the racquet's stock strings. */
  query: string;
}
export interface GuidePage {
  route(r: Racquet, to: To): void;
  leave(): void;
}
interface Page {
  id: string;
  colourway: string | null;
  query: string;
  nodes: Node[];
  root: HTMLElement;
  read(to: To): void;
  leave(): void;
}

/** The stock bed's pluck: a plain synthetic gut at a usual tension. */
const STOCK_PLUCK: Strung = { material: 'synthetic-gut', gaugeMm: 1.3 };
const STOCK_LB = 52;
/** A swipe across the step panel: at least this far sideways, px. */
const SWIPE = 48;

export function stringingPage(host: GuideHost): GuidePage {
  let open: Page | null = null;
  return {
    route(r, to) {
      if (open?.id === r.id && open.colourway === to.colourway && open.query === to.query && open.root.isConnected) return open.read(to);
      open?.leave();
      host.present(() => host.showDetail(r, `String the ${r.brand} ${r.model}`, () => (open = onePage(host, r, to)).nodes));
    },
    leave() {
      open?.leave();
      open = null;
    },
  };
}

/** What the guide says about a chosen string. */
function pieceOf(c: Chosen, tensionLb: number): Setup['mains'] {
  return {
    name: `${c.spec.brand} ${c.spec.name}`,
    about: `${c.choice.gaugeMm.toFixed(2)} mm, ${c.colour.name.toLowerCase()}`,
    tensionLb,
    natural: c.spec.material === 'natural-gut',
  };
}
const strandOf = (c: Chosen) => ({ color: c.colour.hex, finish: c.spec.finish, gaugeMm: c.choice.gaugeMm, sides: c.spec.shape?.sides ?? 0 });

function onePage(host: GuideHost, base: Racquet, first: To): Page {
  const gone = new AbortController();
  const { signal } = gone;
  const { colourway, shown } = inColourway(base, first.colourway);
  const pattern = base.specs.stringPattern;
  const query = first.query;
  /** The build as the address has it; strings are checked once the string list is here. */
  let build: Build | null = query ? parseBuild(query, null).build : null;
  let chosen: { mains: Chosen; crosses: Chosen } | null = null;
  let lengths: Lengths | null = null;
  // The maker's own holes (skips, tie-offs), where we have their instructions for this frame.
  const maker = base.stringing ? { brand: base.brand, pattern: base.stringing } : null;
  let steps: Step[] = stringingSteps(pattern, { maker });
  let at = 0;
  let beds: Beds | null = null;
  let scene: GuideScene | null = null;
  let timer = 0;
  let left = false;
  let framed = '';
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const back = routeFor(base.id, colourway);

  const mainsLb = () => build?.tensionLb ?? null;
  const crossesLb = () => (build ? build.crossTensionLb ?? build.tensionLb : null);
  function setup(): Setup {
    if (!build) return STOCK_SETUP;
    const blank = { name: null, about: null };
    if (!chosen) return { mains: { ...blank, tensionLb: mainsLb() }, crosses: { ...blank, tensionLb: crossesLb() } };
    return { mains: pieceOf(chosen.mains, mainsLb()!), crosses: pieceOf(chosen.crosses, crossesLb()!) };
  }
  const strands = (): Strands | null => (chosen ? { mains: strandOf(chosen.mains), crosses: strandOf(chosen.crosses) } : null);
  function restep() {
    steps = stringingSteps(pattern, { lengths, setup: setup(), maker });
    at = Math.min(at, steps.length - 1);
  }

  // ---------- the stage ----------

  const stage = host.stage(shown, () => attach());
  const { viewer } = stage;

  /** Hang the guide on the model now on the stage. */
  function attach() {
    const gl = host.gl();
    const model = viewer?.model3d;
    if (left || !viewer || !gl || !model) return;
    scene?.dispose();
    beds = model.beds;
    lengths = lengthsOf(model.beds);
    scene = new gl.GuideScene(model.root, model.beds);
    scene.onBeat = beatChanged;
    viewer.overlay(scene);
    restep();
    framed = '';
    render(true);
  }

  // ---------- the panel ----------

  const close = el('a', { class: 'guide-close', href: back, 'aria-label': `Leave the guide, back to the ${base.model}`, title: 'Leave the guide (Esc)' }, icon('close'));
  const top = el('div', { class: 'guide-top' },
    el('div', { class: 'guide-who' },
      el('h1', { class: 'guide-name', tabindex: '-1' }, `String the ${base.model}`),
      el('p', { class: 'guide-sub' }, `${base.brand} · ${formatPattern(pattern)} · two-piece`)),
    close);

  const phases = el('ol', { class: 'guide-phases', 'aria-label': 'Stages' });
  const phaseButtons = PHASES.map((p) => {
    const b = el('button', { class: 'guide-phase', type: 'button' }, el('span', { class: 'guide-phase-name' }, PHASE_LABEL[p]), el('span', { class: 'guide-phase-bar' }, el('span', { class: 'guide-phase-fill' })));
    b.addEventListener('click', () => go(phaseStarts(steps)[p], true));
    phases.append(el('li', {}, b));
    return b;
  });

  const counter = el('p', { class: 'guide-count' });
  const title = el('h2', { class: 'guide-step-title' });
  const beatLine = el('p', { class: 'guide-beat', 'aria-hidden': 'true' });
  const says = el('div', { class: 'guide-says' });
  const knotSlot = el('div', { class: 'guide-knot' });
  const detailList = el('ol', { class: 'guide-detail-list' });
  const detail = el('details', { class: 'guide-detail' }, el('summary', {}, 'String by string'), detailList);
  let knot: ReturnType<typeof knotFigure> | null = null;
  // Two strings through one hole: what to do about it in this step, and the ways through.
  const sharedSays = el('div', { class: 'guide-shared-says' });
  const ways = el('details', { class: 'guide-ways' },
    el('summary', {}, 'Ways through without forcing an awl'),
    el('ol', { class: 'guide-ways-list' }, ...SHARED_WAYS.map((w) => el('li', {}, el('strong', {}, w.title), ' ', w.says))));
  const shared = el('aside', { class: 'guide-shared', 'aria-label': 'Two strings, one hole' },
    el('p', { class: 'guide-shared-head' }, el('span', { class: 'guide-shared-mark', 'aria-hidden': 'true' }), 'Two strings, one hole'), sharedSays, ways);
  const card = el('section', { class: 'guide-card', 'aria-live': 'polite', 'aria-atomic': 'true' }, counter, title, beatLine, says, shared, knotSlot, detail);

  const stringsNote = el('p', { class: 'guide-strings' });
  const fine = el('p', { class: 'guide-fine' }, 'A common two-piece method worked out from this racquet’s pattern. The maker’s instructions win where they differ.');
  const body = el('div', { class: 'guide-body' }, card, stringsNote, fine);

  const prev = el('button', { class: 'button guide-prev', type: 'button' }, icon('back'), el('span', {}, 'Back'));
  const next = el('button', { class: 'button is-main guide-next', type: 'button' }, el('span', {}, 'Next'), icon('next'));
  const playButton = el('button', { class: 'button button-quiet guide-play', type: 'button', 'aria-pressed': 'false' }, 'Play');
  const dots = el('ol', { class: 'guide-dots', 'aria-label': 'Steps' });
  prev.addEventListener('click', () => go(at - 1, true));
  next.addEventListener('click', () => go(at + 1, true));
  playButton.addEventListener('click', () => (timer ? pause() : start()));
  const nav = el('div', { class: 'guide-nav' }, dots, el('div', { class: 'guide-buttons' }, prev, playButton, next));

  const panel = el('aside', { class: 'guide-panel', 'aria-label': 'Steps' }, top, phases, body, nav);
  const view = el('div', { class: 'guide-view' }, stage.node);
  const root = el('div', { class: 'guide-focus' }, view, panel);
  root.style.setProperty('--swatch', shown.swatch);

  // ---------- getting about ----------

  // Left and right step from anywhere but the 3D view (its arrows turn the racquet); Escape leaves.
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || !root.isConnected) return;
    if (document.querySelector('dialog[open]')) return;
    const t = e.target as HTMLElement;
    if (e.key === 'Escape') {
      e.preventDefault();
      location.hash = back;
      return;
    }
    if (t.closest?.('.stage') || t instanceof HTMLInputElement || t instanceof HTMLSelectElement) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'PageDown' || e.key === 'PageUp') {
      e.preventDefault();
      go(at + (e.key === 'ArrowRight' || e.key === 'PageDown' ? 1 : -1), true);
    }
  }, { signal });
  // A sideways swipe on the panel steps too; the racquet keeps its own swipes for turning.
  let touch: { x: number; y: number } | null = null;
  body.addEventListener('touchstart', (e) => (touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null), { passive: true, signal });
  body.addEventListener('touchend', (e) => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x;
    const dy = e.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy) * 1.5) go(at + (dx < 0 ? 1 : -1), true);
  }, { signal });
  document.documentElement.classList.add('is-guided');
  signal.addEventListener('abort', () => document.documentElement.classList.remove('is-guided'));

  function go(i: number, byHand: boolean) {
    const to = Math.max(0, Math.min(steps.length - 1, i));
    if (byHand) pause();
    if (to === at) return;
    at = to;
    render(false);
    if (byHand) play('pick');
    const mine = parseHash(location.hash);
    if (mine.kind === 'stringing' && mine.id === base.id) history.replaceState(history.state, '', stringingRoute(base.id, colourway, at + 1, query));
  }

  /** Play: each step stays until its beats have all played once. */
  function start() {
    if (at >= steps.length - 1) go(0, false);
    playButton.textContent = 'Pause';
    playButton.setAttribute('aria-pressed', 'true');
    const wait = () => {
      timer = window.setTimeout(() => {
        if (at >= steps.length - 1) return pause();
        go(at + 1, false);
        wait();
      }, Math.max(4500, stepMs(steps[at])));
    };
    wait();
  }
  function pause() {
    clearTimeout(timer);
    timer = 0;
    playButton.textContent = 'Play';
    playButton.setAttribute('aria-pressed', 'false');
  }

  // ---------- drawing ----------

  function frame(v: View) {
    if (!scene || !viewer) return;
    const said = JSON.stringify(v);
    if (said === framed) return;
    framed = said;
    const shot = scene.shot(v);
    if (shot.kind === 'whole') viewer.hold();
    else viewer.frameOn(shot.box, shot.from);
  }

  /** A beat began on the model: say what it is, move to where it happens, and pluck what it tensions. */
  function beatChanged(i: number) {
    const step = steps[at];
    const beat = step?.beats[i];
    if (!beat) return;
    beatLine.textContent = step.beats.length > 1 ? `${i + 1}/${step.beats.length} · ${beat.label}` : beat.label;
    frame(beat.view ?? step.view);
    const line = beat.tensioned[0];
    if (!beds || !line || reduced()) return;
    const l = beds[line.axis].lines[line.index];
    const centre = beds.mains.lines.reduce((a, b) => (Math.abs(b.at) < Math.abs(a.at) ? b : a));
    const c = chosen?.[line.axis];
    const strung: Strung = c ? { material: c.spec.material, gaugeMm: c.choice.gaugeMm } : STOCK_PLUCK;
    const lbs = (line.axis === 'mains' ? mainsLb() : crossesLb()) ?? STOCK_LB;
    // Each string rings at its own pitch: the shorter, the higher.
    const hz = pitchHz(beds, strung, lbs) * ((centre.to - centre.from) / (l.to - l.from));
    pluck(Math.min(hz, 1400), { muted: false });
  }

  /** The panel and the stage for the step at `at`. `quiet`: nothing new was asked for. */
  function render(quiet: boolean) {
    const step = steps[at];
    counter.textContent = `Step ${at + 1} of ${steps.length} · ${PHASE_LABEL[step.phase]}`;
    title.textContent = step.title;
    beatLine.textContent = step.beats[0]?.label ?? '';
    says.replaceChildren(...step.says.map((s) => el('p', {}, s)),
      ...(step.source ? [el('p', { class: 'guide-source' }, el('a', { href: step.source.url, target: '_blank', rel: 'noopener' },
        step.source.by === 'maker' ? `${step.source.brand}’s stringing instructions for this frame` : `This frame’s stringing pattern, as a retailer lists it`), step.source.url.endsWith('.pdf') ? ' (PDF)' : '')] : []));
    knot?.stop();
    knot = step.knot ? knotFigure(step.knot) : null;
    knotSlot.replaceChildren(...(knot ? [knot.node] : []));
    knotSlot.hidden = !knot;
    sharedSays.replaceChildren(...step.shared.map((s) => el('p', {}, s)));
    shared.hidden = !step.shared.length;
    // Open where you get ready for them; a tap away where you meet one.
    ways.open = step.phase === 'prepare';
    detailList.replaceChildren(...step.detail.map((d) => el('li', {}, d)));
    detail.hidden = step.detail.length < 2;
    prev.disabled = at === 0;
    next.disabled = at === steps.length - 1;
    const starts = phaseStarts(steps);
    PHASES.forEach((p, i) => {
      const from = starts[p];
      const to = i + 1 < PHASES.length ? starts[PHASES[i + 1]] : steps.length;
      phaseButtons[i].style.setProperty('--done', String(Math.max(0, Math.min(1, (at + 1 - from) / (to - from)))));
      phaseButtons[i].classList.toggle('is-now', step.phase === p);
      if (step.phase === p) phaseButtons[i].setAttribute('aria-current', 'step');
      else phaseButtons[i].removeAttribute('aria-current');
    });
    dots.replaceChildren(...steps.map((s, i) => {
      const b = el('button', { class: i === at ? 'guide-dot is-now' : i < at ? 'guide-dot is-done' : 'guide-dot', type: 'button', 'aria-label': `Step ${i + 1}: ${s.title}`, title: s.title });
      if (i === at) b.setAttribute('aria-current', 'step');
      b.addEventListener('click', () => go(i, true));
      return el('li', {}, b);
    }));
    stringsNote.replaceChildren(...stringsSaid());
    body.scrollTop = 0;
    if (scene) scene.show(step, { reduced: reduced(), strands: strands() });
    if (!quiet) host.announce(`Step ${at + 1} of ${steps.length}: ${step.title}.`);
  }

  /** Which strings the guide is using, and the way to change them. */
  function stringsSaid(): Array<Node | string> {
    const plan = el('a', { href: buildRoute(base.id, colourway, query) }, chosen ? 'Change them' : 'Choose strings and tension');
    if (!chosen) return [build ? 'Strings as stock, ' : 'Shown with the racquet’s stock strings. ', build ? `at ${mainsLb()} lb${crossesLb() !== mainsLb() ? ` / ${crossesLb()} lb` : ''}. ` : '', plan, build ? '' : ' to be guided with yours.'];
    const s = setup();
    const line = (what: string, p: Setup['mains']) => el('span', { class: 'guide-piece' }, el('b', {}, what), ` ${p.name}, ${p.about}, ${p.tensionLb} lb`);
    return [
      el('span', { class: 'guide-strings-head' }, isHybrid(s) ? 'Your hybrid' : 'Your strings'),
      line('Mains', s.mains),
      line('Crosses', s.crosses),
      plan,
    ];
  }

  function read(to: To) {
    if (to.step !== null) go(to.step - 1, false);
  }

  if (first.step !== null) at = Math.max(0, Math.min(steps.length - 1, first.step - 1));
  host.note('');
  render(true);
  if (build) {
    loadStrings().then((c) => {
      if (left) return;
      const parsed = parseBuild(query, c.strings as StringSpec[]);
      build = parsed.build;
      chosen = chosenStrings(build, c.strings);
      if (parsed.dropped.length) host.note(`Some of the build could not be read (${parsed.dropped.join(', ')}); the guide shows the rest.`);
      restep();
      render(true);
    }, () => {
      if (!left) host.note('The string list did not load, so the guide shows the racquet’s stock strings.');
    });
  }

  return {
    id: base.id,
    colourway,
    query,
    root,
    nodes: [root],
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
