// A racquet's stringing guide. It takes the whole window: the racquet on one side, the step on the
// other, and nothing else. Nine steps a stringer would name, each played on the model in beats (one
// main pair, one cross at a time); the camera moves in on what each is about, and the string going in
// draws itself with arrows running the way it is pulled. Opened from a build, it strings the racquet
// with the build's strings and tensions. The steps come from src/stringing.ts; main.ts lends the stage.
import { pitchHz, type Strung } from '../../src/mass';
import type { Beds } from '../../src/restring';
import type { StringSpec } from '../../src/string-spec';
import { cardNode, printCard, type CardOf } from './guide-card';
import { CLAMPS_LABEL, PHASE_LABEL, SHARED_WAYS, STOCK_SETUP, TENSIONERS, TENSIONER_LABEL, benchBefore, holesOf, methodsOf, METHOD_LABEL, type Method, isHybrid, lengthsOf, moveBy, moveOf, planOf, stepMs, stringingSteps, type Beat, type Clamps, type EndRef, type Hole, type Lengths, type Setup, type Step, type Tensioner, type View } from '../../src/stringing';
import { parseBuild, type Build } from './build-state';
import { chosenStrings, type Chosen } from './build-view';
import { formatPattern, inColourway, type Racquet } from './catalog-view';
import { el, icon } from './dom';
import type { Eye, GuideScene, Strands } from './guide-scene';
import { SPEEDS, addJob, ago, deviceStore, dropJob, readJobs, placeKey, readPlace, readPrefs, writePlace, writePrefs } from './guide-store';
import { placeLabels } from './hole-labels';
import { knotFigure } from './knot-figure';
import { buildRoute, parseHash, routeFor, stringingRoute, type GuideHow, type GuideView } from './routes';
import { play, pluck } from './sound';
import { loadStrings } from './strings-data';
import { rope } from './rope';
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
  /** Following along: the string of the step it is at, from 1. */
  beat: number | null;
  view: GuideView | null;
  how: GuideHow | null;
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
/** Hole names stand at least this far apart, px. */
const LABEL_GAP = 38;
/** A break longer than this is not counted in the time a job took, ms. */
const LONGEST_MOVE = 10 * 60_000;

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
  const store = deviceStore();
  const prefs = readPrefs(store);
  /** The build as the address has it; strings are checked once the string list is here. */
  let build: Build | null = query ? parseBuild(query, null).build : null;
  let chosen: { mains: Chosen; crosses: Chosen } | null = null;
  let lengths: Lengths | null = null;
  // The maker's own holes (skips, tie-offs), where we have their instructions for this frame.
  const maker = base.stringing ? { brand: base.brand, pattern: base.stringing } : null;

  /** Following along: one string at a time, by hand. Otherwise the steps play. */
  let follow = first.step !== null && first.beat !== null;
  /** The racquet on a stringing machine, not on the wall. */
  let onMachine = first.view === 'machine';
  /** The ways this frame can be strung, and the one in use: two pieces unless the address asks otherwise. */
  const methods = methodsOf(pattern, maker);
  let how: GuideHow | null = first.how && methods.includes(first.how) ? first.how : null;
  const method = (): Method => how ?? 'two-piece';
  const holes: Hole[] = holesOf(pattern, planOf(pattern, maker, method()).skips);
  let steps: Step[] = [];
  let at = 0;
  /** Following along: the beat of the step. */
  let beat = 0;
  let beds: Beds | null = null;
  let scene: GuideScene | null = null;
  let timer = 0;
  let left = false;
  let framed = '';
  /**
   * The visitor has moved the camera themselves: the guide keeps playing but leaves the camera
   * where they put it, until they hand it back with the button that shows meanwhile.
   */
  let free = false;
  let eye: Eye = 'stringer';
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const back = routeFor(base.id, colourway);
  let key = placeKey(base.id, query, method());
  /** Where this job was left on this device, offered once. */
  let place = first.step === null ? readPlace(store, key, Date.now()) : null;
  if (place && place.step === 0 && place.beat === 0) place = null;
  /** Ms spent following along, and when the move on show began. */
  let spent = place?.spent ?? 0;
  let since = 0;

  const mainsLb = () => build?.tensionLb ?? null;
  const crossesLb = () => (build ? build.crossTensionLb ?? build.tensionLb : null);
  function setup(): Setup {
    if (!build) return STOCK_SETUP;
    const blank = { name: null, about: null };
    if (!chosen) return { mains: { ...blank, tensionLb: mainsLb() }, crosses: { ...blank, tensionLb: crossesLb() } };
    return { mains: pieceOf(chosen.mains, mainsLb()!), crosses: pieceOf(chosen.crosses, crossesLb()!) };
  }
  const strands = (): Strands | null => (chosen ? { mains: strandOf(chosen.mains), crosses: strandOf(chosen.crosses) } : null);
  /** The steps for how the guide is being used: worded for the machine once it is in the picture. */
  function restep() {
    steps = stringingSteps(pattern, { lengths, setup: setup(), maker, single: follow || onMachine, machine: follow || onMachine ? prefs.machine : null, method: method() });
    at = Math.max(0, Math.min(at, steps.length - 1));
    beat = Math.max(0, Math.min(beat, steps[at].beats.length - 1));
  }
  restep();

  // ---------- the stage ----------

  const stage = host.stage(shown, () => attach());
  const { viewer } = stage;
  const labels = el('div', { class: 'guide-labels', 'aria-hidden': 'true' });
  const tags = holes.map((h) => el('span', { class: h.skipped ? 'guide-hole is-skipped' : 'guide-hole', hidden: true }, h.label));
  const leaders = holes.map(() => el('span', { class: 'guide-leader', hidden: true }));
  labels.append(...leaders, ...tags);
  let spots: Array<{ hole: Hole; at: import('three').Vector3 }> = [];
  let labelled = '';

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
    scene.onFrame = frameDrawn;
    scene.speed = prefs.speed;
    scene.eye = eye;
    spots = scene.place(holes);
    viewer.overlay(scene);
    if (labels.parentElement !== stage.node) stage.node.append(labels);
    restep();
    framed = '';
    stand();
    render(true);
    extrasChanged();
  }

  /** On the machine or back on the wall, as `onMachine` says. */
  function stand() {
    if (!scene || !viewer) return;
    scene.stand(onMachine ? prefs.machine : null);
    viewer.bench(scene.rig ? { rig: scene.rig, room: scene.room, from: scene.from } : null);
    framed = '';
  }

  // ---------- the panel ----------

  const subSaid = () => `${base.brand} · ${formatPattern(pattern)} · ${METHOD_LABEL[method()].toLowerCase()}`;
  const sub = el('p', { class: 'guide-sub' }, subSaid());
  const close = el('a', { class: 'guide-close', href: back, 'aria-label': `Leave the guide, back to the ${base.model}`, title: 'Leave the guide (Esc)' }, icon('close'));
  const top = el('div', { class: 'guide-top' },
    el('div', { class: 'guide-who' },
      el('h1', { class: 'guide-name', tabindex: '-1' }, base.model),
      sub),
    close);

  // Watch the steps play, or follow along one string at a time.
  const modeButton = (label: string, on: boolean) => el('button', { class: 'guide-seg', type: 'button', 'aria-pressed': String(on) }, label);
  const watchButton = modeButton('Watch', !follow);
  const followButton = modeButton('Follow along', follow);
  watchButton.addEventListener('click', () => setFollow(false));
  followButton.addEventListener('click', () => setFollow(true));
  const select = <T extends string>(label: string, options: ReadonlyArray<readonly [T, string]>, value: T, change: (v: T) => void) => {
    const s = el('select', { class: 'guide-select' }, ...options.map(([v, text]) => el('option', { value: v, selected: v === value }, text)));
    s.addEventListener('change', () => change(s.value as T));
    return el('label', { class: 'guide-field' }, el('span', {}, label), s);
  };
  const labelsBox = el('input', { type: 'checkbox', checked: prefs.labels });
  const allHoles = el('label', { class: 'guide-check guide-all' }, labelsBox, el('span', {}, 'All holes'));
  labelsBox.addEventListener('change', () => {
    prefs.labels = labelsBox.checked;
    writePrefs(store, prefs);
    labelled = '';
    frameDrawn();
  });
  const machineChanged = () => {
    writePrefs(store, prefs);
    restep();
    stand();
    render(true);
  };
  const setupPanel = el('details', { class: 'guide-setup' },
    el('summary', {}, icon('gear'), el('span', {}, 'Setup')),
    el('div', { class: 'guide-setup-body' },
      ...(methods.length > 1 ? [select<Method>('Method', methods.map((m) => [m, METHOD_LABEL[m]] as const), method(), setHow)] : []),
      select<Tensioner>('Tension head', TENSIONERS.map((t) => [t, TENSIONER_LABEL[t]] as const), prefs.machine.tensioner, (v) => {
        prefs.machine = { ...prefs.machine, tensioner: v };
        machineChanged();
      }),
      select<Clamps>('Clamps', (['fixed', 'flying'] as const).map((c) => [c, CLAMPS_LABEL[c]] as const), prefs.machine.clamps, (v) => {
        prefs.machine = { ...prefs.machine, clamps: v };
        machineChanged();
      }),
      el('p', { class: 'guide-setup-note' }, 'Remembered on this device. The pulls and clamps are worded for this machine when you follow along or put the racquet on the machine.')));
  const modes = el('div', { class: 'guide-modes' }, el('div', { class: 'guide-segs', role: 'group', 'aria-label': 'How to use the guide' }, watchButton, followButton), setupPanel);

  const counter = el('p', { class: 'guide-count' });
  const title = el('h2', { class: 'guide-step-title' });
  const beatLine = el('p', { class: 'guide-beat', 'aria-hidden': 'true' });
  const says = el('div', { class: 'guide-says' });
  const knotSlot = el('div', { class: 'guide-knot' });
  const detailList = el('ol', { class: 'guide-detail-list' });
  const detail = el('details', { class: 'guide-detail' }, el('summary', {}, 'String by string'), detailList);
  const checkList = el('ul', { class: 'guide-checks-list' });
  const checks = el('div', { class: 'guide-checks' }, el('p', { class: 'guide-checks-head' }, 'Before you go on'), checkList);
  let knot: ReturnType<typeof knotFigure> | null = null;
  let knotShown = '';
  // Two strings through one hole: what to do about it in this step, and the ways through.
  const sharedSays = el('div', { class: 'guide-shared-says' });
  const ways = el('details', { class: 'guide-ways' },
    el('summary', {}, 'Ways through without forcing an awl'),
    el('ol', { class: 'guide-ways-list' }, ...SHARED_WAYS.map((w) => el('li', {}, el('strong', {}, w.title), ' ', w.says))));
  const shared = el('aside', { class: 'guide-shared', 'aria-label': 'Tie-off holes: two strings, one hole' },
    el('p', { class: 'guide-shared-head' }, el('span', { class: 'guide-shared-mark', 'aria-hidden': 'true' }), 'Tie-off holes · two strings, one hole'), sharedSays, ways);
  // A job left part done on this device: pick it up, or start again.
  const resume = el('div', { class: 'guide-resume', hidden: true });
  const card = el('section', { class: 'guide-card', 'aria-live': 'polite', 'aria-atomic': 'true' }, counter, title, beatLine, says, shared, knotSlot, checks, detail);

  const stringsNote = el('p', { class: 'guide-strings' });
  const extras = el('div', { class: 'guide-extras' });
  const fineSaid = () => (method() === 'atw'
    ? 'One common around-the-world pattern, worked out from this racquet’s pattern and not checked against a published source: there are several. The maker’s instructions win where they differ.'
    : `A common ${METHOD_LABEL[method()].toLowerCase()} method worked out from this racquet’s pattern. The maker’s instructions win where they differ.`);
  const fine = el('p', { class: 'guide-fine' }, fineSaid());
  const body = el('div', { class: 'guide-body' }, resume, card, stringsNote, extras, fine);

  // The scrubber: where the step's little film is, to drag, stop and slow.
  const motion = el('button', { class: 'guide-motion', type: 'button', 'aria-label': 'Pause the animation' }, icon('pause'));
  const scrub = el('input', { class: 'guide-scrub', type: 'range', min: '0', max: '1000', step: '1', value: '0', 'aria-label': 'Where the animation is' });
  const speed = el('button', { class: 'guide-speed', type: 'button', title: 'How fast the animation plays' });
  const speedSaid = () => {
    speed.textContent = `${prefs.speed}×`;
    speed.setAttribute('aria-label', `Animation speed: ${prefs.speed} times. Change it.`);
  };
  speedSaid();
  let dragging = false;
  const setPaused = (p: boolean) => {
    if (p && timer) pause();
    if (scene) scene.paused = p;
    motion.replaceChildren(icon(p ? 'play' : 'pause'));
    motion.setAttribute('aria-label', p ? 'Play the animation' : 'Pause the animation');
  };
  motion.addEventListener('click', () => setPaused(!scene?.paused));
  scrub.addEventListener('input', () => {
    dragging = true;
    setPaused(true);
    scene?.seek(Number(scrub.value) / 1000);
  });
  for (const done of ['change', 'pointerup', 'blur']) scrub.addEventListener(done, () => (dragging = false));
  speed.addEventListener('click', () => {
    prefs.speed = SPEEDS[(SPEEDS.indexOf(prefs.speed as (typeof SPEEDS)[number]) + 1) % SPEEDS.length];
    if (scene) scene.speed = prefs.speed;
    writePrefs(store, prefs);
    speedSaid();
  });
  const film = el('div', { class: 'guide-film' }, motion, scrub, speed);

  const prev = el('button', { class: 'button guide-prev', type: 'button' }, icon('back'), el('span', {}, 'Back'));
  const nextWord = el('span', {}, 'Next');
  const next = el('button', { class: 'button is-main guide-next', type: 'button' }, nextWord, icon('next'));
  const playButton = el('button', { class: 'button button-quiet guide-play', type: 'button', 'aria-pressed': 'false' }, 'Play all');
  prev.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  playButton.addEventListener('click', () => (timer ? pause() : start()));
  // The steps are knots on one string: pull it to scrub, tap a knot to jump.
  const line = rope((i) => go(i, 0, true));
  // Step navigation stays under the rope. The animation controls belong to the picture.
  const buttons = el('div', { class: 'guide-buttons' }, prev, playButton, next);
  const nav = el('div', { class: 'guide-nav' }, line.node, buttons);

  // Over the picture: the racquet alone, or on the machine; and from where it is seen there.
  const wallButton = modeButton('Racquet', !onMachine);
  const machineButton = modeButton('Machine', onMachine);
  const eyeButton = el('button', { class: 'guide-seg guide-eye', type: 'button' });
  const eyeSaid = () => {
    eyeButton.textContent = eye === 'stringer' ? 'Overhead' : 'Angled';
    eyeButton.title = eye === 'stringer' ? 'View from above' : 'View from the stringer’s position';
    eyeButton.hidden = !onMachine;
  };
  eyeSaid();
  wallButton.addEventListener('click', () => setMachine(false));
  machineButton.addEventListener('click', () => setMachine(true));
  eyeButton.addEventListener('click', () => {
    eye = eye === 'stringer' ? 'above' : 'stringer';
    if (scene) scene.eye = eye;
    eyeSaid();
    handBack();
    reframe();
  });
  const cameraButton = el('button', { class: 'guide-seg guide-eye guide-handback', type: 'button', hidden: true }, 'Recenter');
  cameraButton.title = 'You moved the camera, so the guide has stopped moving it. Press to let it follow the steps again.';
  cameraButton.addEventListener('click', () => {
    handBack();
    reframe();
  });
  /** The guide moves the camera again (from the next time it frames a step). */
  function handBack() {
    free = false;
    cameraButton.hidden = true;
    framed = '';
  }
  if (viewer) {
    viewer.onTakeOver = () => {
      free = true;
      cameraButton.hidden = false;
    };
  }
  const sights = el('div', { class: 'guide-sights' }, el('div', { class: 'guide-segs', role: 'group', 'aria-label': 'What the picture shows' }, wallButton, machineButton), eyeButton, cameraButton, allHoles);

  const panel = el('aside', { class: 'guide-panel', 'aria-label': 'Steps' }, top, modes, body, nav);
  const view = el('div', { class: 'guide-view' }, viewer ? sights : null, stage.node, film);
  const root = el('div', { class: 'guide-focus' }, view, panel);
  root.style.setProperty('--swatch', shown.swatch);

  // ---------- getting about ----------

  // Left and right step from anywhere but the 3D view (its arrows turn the racquet); Escape leaves.
  document.addEventListener('pointerdown', (e) => {
    if (setupPanel.open && !setupPanel.contains(e.target as Node)) setupPanel.open = false;
  }, { signal });

  // Following along, space and Enter are "done, next": hands are busy.
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || !root.isConnected) return;
    if (document.querySelector('dialog[open]')) return;
    const t = e.target as HTMLElement;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (setupPanel.open) { setupPanel.open = false; setupPanel.querySelector('summary')?.focus(); return; }
      location.hash = back;
      return;
    }
    if (t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement) return;
    if (follow && (e.key === ' ' || e.key === 'Enter') && !t.closest?.('button, a, summary, .knot-steps')) {
      e.preventDefault();
      move(1);
      return;
    }
    if (t.closest?.('.stage')) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'PageDown' || e.key === 'PageUp') {
      e.preventDefault();
      move(e.key === 'ArrowRight' || e.key === 'PageDown' ? 1 : -1);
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
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
  }, { signal });
  document.documentElement.classList.add('is-guided');
  signal.addEventListener('abort', () => document.documentElement.classList.remove('is-guided'));

  // Following along, the screen stays awake: nobody can tap it with a string in each hand.
  let lock: { release(): Promise<void> } | null = null;
  async function wake() {
    const nav = navigator as Navigator & { wakeLock?: { request(kind: 'screen'): Promise<{ release(): Promise<void> }> } };
    if (!follow || left || lock || document.visibilityState !== 'visible' || !nav.wakeLock) return;
    try {
      const held = await nav.wakeLock.request('screen');
      if (!follow || left) return void held.release().catch(() => {});
      lock = held;
    } catch {
      // Refused (low battery, no permission): the guide works without it.
    }
  }
  function sleep() {
    void lock?.release().catch(() => {});
    lock = null;
  }
  document.addEventListener('visibilitychange', () => {
    lock = null; // the browser lets go of it when the page is hidden
    void wake();
  }, { signal });

  const address = () => stringingRoute(base.id, colourway, at + 1, query, { beat: follow ? beat + 1 : null, view: onMachine ? 'machine' : null, how });
  function readdress() {
    const mine = parseHash(location.hash);
    if (mine.kind === 'stringing' && mine.id === base.id) history.replaceState(history.state, '', address());
  }

  /** One on: the next step, or following along the next string. */
  function move(by: 1 | -1) {
    if (!follow) return go(at + by, 0, true);
    const to = moveBy(steps, at, beat, by);
    if (to) go(to.step, to.beat, true);
  }

  function go(step: number, toBeat: number, byHand: boolean) {
    const to = Math.max(0, Math.min(steps.length - 1, step));
    const b = follow ? Math.max(0, Math.min(steps[to].beats.length - 1, toBeat)) : 0;
    if (byHand) pause();
    if (to === at && b === beat) return;
    const stepChanged = to !== at;
    const lastTouched = stepChanged && (to === steps.length - 1 || at === steps.length - 1);
    at = to;
    beat = b;
    if (place) dismiss();
    render(false, stepChanged);
    if (lastTouched) extrasChanged();
    if (byHand) play('pick');
    readdress();
    remember();
  }

  /** Keep the place, so a job left half done can be picked up; the end of the job forgets it. */
  function remember() {
    if (!follow) return;
    const now = Date.now();
    if (since) spent += Math.min(LONGEST_MOVE, now - since);
    since = now;
    const last = at === steps.length - 1;
    writePlace(store, key, last ? null : { step: at, beat, when: now, spent }, now);
  }

  function setFollow(on: boolean) {
    if (follow === on) return;
    pause();
    follow = on;
    watchButton.setAttribute('aria-pressed', String(!on));
    followButton.setAttribute('aria-pressed', String(on));
    beat = 0;
    restep();
    if (on) {
      since = Date.now();
      void wake();
    } else {
      sleep();
      since = 0;
    }
    render(false);
    readdress();
    remember();
  }

  /** Two pieces, one piece or round the world: a different job, so it starts again from the top. */
  function setHow(m: Method) {
    const to: GuideHow | null = m === 'two-piece' || !methods.includes(m) ? null : m;
    if (to === how) return;
    pause();
    how = to;
    key = placeKey(base.id, query, method());
    place = null;
    resume.hidden = true;
    spent = 0;
    at = 0;
    beat = 0;
    restep();
    sub.textContent = subSaid();
    fine.textContent = fineSaid();
    const pick = setupPanel.querySelector<HTMLSelectElement>('select');
    if (pick && methods.length > 1) pick.value = method();
    render(true);
    readdress();
    extrasChanged();
  }

  function setMachine(on: boolean) {
    if (onMachine === on) return;
    onMachine = on;
    wallButton.setAttribute('aria-pressed', String(!on));
    machineButton.setAttribute('aria-pressed', String(on));
    eyeSaid();
    restep();
    handBack(); // the racquet moves to or from the machine: the camera goes with it
    stand();
    render(false);
    readdress();
  }

  /** Play: each step stays until its beats have all played once. */
  function start() {
    if (follow) return;
    if (at >= steps.length - 1) go(0, 0, false);
    setPaused(false);
    playButton.textContent = 'Stop all';
    playButton.setAttribute('aria-pressed', 'true');
    const wait = () => {
      timer = window.setTimeout(() => {
        if (at >= steps.length - 1) return pause();
        go(at + 1, 0, false);
        wait();
      }, Math.max(4500, (scene?.loop ?? stepMs(steps[at])) / prefs.speed));
    };
    wait();
  }
  function pause() {
    clearTimeout(timer);
    timer = 0;
    playButton.textContent = 'Play all';
    playButton.setAttribute('aria-pressed', 'false');
  }

  function dismiss() {
    place = null;
    resume.hidden = true;
    resume.replaceChildren();
  }

  // ---------- drawing ----------

  function frame(v: View, index: number) {
    if (!scene || !viewer || free) return;
    const said = JSON.stringify([v, onMachine ? index : 0, onMachine, eye]);
    if (said === framed) return;
    framed = said;
    const shot = scene.shot(v, index);
    if (shot.kind === 'whole') viewer.hold();
    else viewer.frameOn(shot.box, shot.from, shot.space === 'room');
  }
  function reframe() {
    const step = steps[at];
    const i = follow ? beat : 0;
    frame(step.beats[i]?.view ?? step.view, i);
  }

  /** The ends of strings a beat is about: their holes are named whatever else is. */
  function inUse(b: Beat | undefined): Set<string> {
    const out = new Set<string>();
    const add = (e: EndRef) => out.add(`${e.axis}${e.index}${e.end}`);
    if (!b) return out;
    for (const p of b.pulls) {
      add({ ...p.line, end: 'from' });
      add({ ...p.line, end: 'to' });
      if (p.after) add(p.after);
    }
    for (const m of b.marks) {
      if (m.kind === 'hole' || m.kind === 'shared' || m.kind === 'clamp') add(m.at);
      if (m.kind === 'tie') {
        add(m.at);
        add(m.into);
      }
    }
    return out;
  }
  let using = new Set<string>();
  /** The tie-off holes of the method in use: their names on the frame say so. */
  const tieHoles = (): Set<string> => new Set(planOf(pattern, maker, method()).shared
    .filter((s) => s.what !== 'crosses start').map((s) => `${s.at.axis}${s.at.index}${s.at.end}`));

  /** A frame was drawn: the hole names follow the frame, and the scrubber the film. */
  function frameDrawn() {
    if (!scene || !viewer) return;
    if (!dragging) scrub.value = String(Math.round(scene.progress * 1000));
    knot?.mark(scene.knotStage);
    const w = viewer.canvas.clientWidth;
    const h = viewer.canvas.clientHeight;
    const at2 = spots.map((s) => viewer.project(s.at));
    const said = `${prefs.labels}|${method()}|${[...using].join()}|${w}x${h}|${at2.map((p) => (p ? `${Math.round(p[0])},${Math.round(p[1])}` : '')).join(';')}`;
    if (said === labelled) return;
    labelled = said;
    const now = spots.map((s) => using.has(`${s.hole.at.axis}${s.hole.at.index}${s.hole.at.end}`));
    const ties = tieHoles();
    const slots = spots.map(({ hole: { at } }, i) => ({
      x: now[i] || prefs.labels ? at2[i]?.[0] ?? NaN : NaN,
      y: at2[i]?.[1] ?? NaN,
      now: now[i],
      tie: ties.has(`${at.axis}${at.index}${at.end}`),
    }));
    const layout = placeLabels(slots, LABEL_GAP, { width: w, height: h });
    tags.forEach((tag, i) => {
      const box = layout[i], lead = leaders[i];
      tag.hidden = !box;
      lead.hidden = true;
      if (!box) return;
      tag.classList.toggle('is-now', now[i]);
      tag.classList.toggle('is-tie', slots[i].tie);
      tag.style.transform = `translate(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px) translate(-50%, -50%)`;
      const { x, y } = slots[i];
      const dx = box.x - x, dy = box.y - y;
      if (now[i] && (Math.abs(dx) > box.width / 2 || Math.abs(dy) > box.height / 2)) {
        lead.hidden = false;
        lead.style.transform = `translate(${x}px, ${y}px) rotate(${Math.atan2(dy, dx)}rad) scaleX(${Math.hypot(dx, dy)})`;
      }
    });
  }

  /** A beat began on the model: say what it is, move to where it happens, and pluck what it tensions. */
  function beatChanged(i: number) {
    const step = steps[at];
    const b = step?.beats[i];
    if (!b) return;
    using = inUse(b);
    if (!follow) beatLine.textContent = step.beats.length > 1 ? `${i + 1}/${step.beats.length} · ${b.label}` : b.label;
    frame(b.view ?? step.view, i);
    const line = b.tensioned[0];
    if (!beds || !line || reduced()) return;
    const l = beds[line.axis].lines[line.index];
    const centre = beds.mains.lines.reduce((a, b2) => (Math.abs(b2.at) < Math.abs(a.at) ? b2 : a));
    const c = chosen?.[line.axis];
    const strung: Strung = c ? { material: c.spec.material, gaugeMm: c.choice.gaugeMm } : STOCK_PLUCK;
    const lbs = (line.axis === 'mains' ? mainsLb() : crossesLb()) ?? STOCK_LB;
    // Each string rings at its own pitch: the shorter, the higher.
    const hz = pitchHz(beds, strung, lbs) * ((centre.to - centre.from) / (l.to - l.from));
    pluck(Math.min(hz, 1400), { muted: false });
  }

  const minutes = () => Math.max(1, Math.round((spent + (since ? Math.min(LONGEST_MOVE, Date.now() - since) : 0)) / 60_000));

  /** The panel and the stage for where the guide is. `quiet`: nothing new was asked for. */
  function render(quiet: boolean, fresh = true) {
    const step = steps[at];
    const b = follow ? step.beats[beat] : null;
    root.classList.toggle('is-following', follow);
    root.classList.toggle('is-on-machine', onMachine);
    if (b) {
      const { move: n, of } = moveOf(steps, at, beat);
      counter.textContent = `Move ${n} of ${of} · ${PHASE_LABEL[step.phase]}${spent || since ? ` · ${minutes()} min` : ''}`;
      title.textContent = b.label.replace(/ · .*$/, '');
      beatLine.textContent = step.title;
      says.replaceChildren(...(b.does ?? step.says).map((s) => el('p', {}, s)));
    } else {
      counter.textContent = `Step ${at + 1} of ${steps.length} · ${PHASE_LABEL[step.phase]}`;
      title.textContent = step.title;
      beatLine.textContent = step.beats[0]?.label ?? '';
      says.replaceChildren(...step.says.map((s) => el('p', {}, s)),
        ...(step.source ? [el('p', { class: 'guide-source' }, el('a', { href: step.source.url, target: '_blank', rel: 'noopener' },
          step.source.name), step.source.url.endsWith('.pdf') ? ' (PDF)' : '')] : []));
    }
    // The knot: the step's when watching; following along, on the move that ties it.
    const tied = b ? b.knot ?? null : step.knot;
    if ((tied ?? '') !== knotShown || fresh) {
      knot?.stop();
      // With the 3D view the knot is tied on the racquet, at its hole; the panel keeps the words.
      knot = tied ? knotFigure(tied, { tied: scene ? (stage) => {
        scene?.seekKnot(stage);
        setPaused(true);
      } : null }) : null;
      knotShown = tied ?? '';
      knotSlot.replaceChildren(...(knot ? [knot.node] : []));
    }
    knotSlot.hidden = !knot;
    const meets = b ? b.marks.some((m) => m.kind === 'shared') : step.shared.length > 0;
    sharedSays.replaceChildren(...(b ? [] : step.shared.map((s) => el('p', {}, s))));
    shared.hidden = !meets;
    // Open where you get ready for them; a tap away where you meet one.
    ways.open = step.phase === 'prepare' && !b;
    detailList.replaceChildren(...step.detail.map((d) => el('li', {}, d)));
    detail.hidden = !!b || step.detail.length < 2;
    // What to look over before leaving a step: following along, at its last move.
    const lastOfStep = !b || beat === step.beats.length - 1;
    checkList.replaceChildren(...step.checks.map((c) => el('li', {}, el('label', {}, el('input', { type: 'checkbox' }), el('span', {}, c)))));
    checks.hidden = !lastOfStep || !step.checks.length;
    const atStart = at === 0 && (!follow || beat === 0);
    const atEnd = at === steps.length - 1 && (!follow || beat === step.beats.length - 1);
    prev.disabled = atStart;
    next.disabled = atEnd;
    nextWord.textContent = follow ? (atEnd ? 'Finished' : 'Done, next') : 'Next';
    playButton.hidden = follow;
    line.set(steps.map((s) => ({ title: s.title, stage: PHASE_LABEL[s.phase] })), at, follow ? beat / step.beats.length : 0);
    stringsNote.replaceChildren(...stringsSaid());
    if (place) {
      const p = place;
      const there = stringingSteps(pattern, { lengths, setup: setup(), maker, single: true, machine: prefs.machine, method: method() });
      const s = there[Math.min(p.step, there.length - 1)];
      const { move: n, of } = moveOf(there, Math.min(p.step, there.length - 1), p.beat);
      const pick = el('button', { class: 'button is-main', type: 'button' }, 'Pick up there');
      const fresh2 = el('button', { class: 'button button-quiet', type: 'button' }, 'Start again');
      pick.addEventListener('click', () => {
        dismiss();
        spent = p.spent;
        setFollow(true);
        go(p.step, p.beat, true);
      });
      fresh2.addEventListener('click', () => {
        writePlace(store, key, null, Date.now());
        spent = 0;
        dismiss();
      });
      resume.replaceChildren(el('p', {}, el('strong', {}, 'You left this job part done'), ` ${ago(p.when, Date.now())}, at move ${n} of ${of}: ${s.beats[Math.min(p.beat, s.beats.length - 1)].label.replace(/ · .*$/, '').toLowerCase()}.`), el('div', { class: 'guide-resume-buttons' }, pick, fresh2));
      resume.hidden = false;
    }
    if (fresh) {
      body.scrollTop = 0;
      // On a phone the whole panel scrolls: bring the new step's top back into view, if it was scrolled past.
      const panel = body.parentElement;
      if (panel && panel.scrollTop > body.offsetTop - panel.offsetTop) panel.scrollTop = body.offsetTop - panel.offsetTop;
    }
    using = inUse(step.beats[follow ? beat : 0]);
    labelled = '';
    if (scene) {
      setPaused(false);
      scene.show(step, { reduced: reduced(), strands: strands(), only: follow ? beat : null, bench: benchBefore(steps, at, 0, pattern[0]) });
    }
    film.hidden = !scene || reduced();
    if (!quiet) host.announce(b ? `${title.textContent}. ${(b.does ?? []).join(' ')}` : `Step ${at + 1} of ${steps.length}: ${step.title}.`);
  }

  // ---------- the card and the job log ----------

  const cardOf = (): CardOf => ({ name: `${base.brand} ${base.model}`, pattern, method: method(), plan: planOf(pattern, maker, method()), holes, lengths, setup: setup(), beds });
  const pieceSaid = (p: Setup['mains']) => (p.name ? `${p.name}${p.about ? `, ${p.about}` : ''}${p.tensionLb !== null ? `, ${p.tensionLb} lb` : ''}` : p.tensionLb !== null ? `Stock string, ${p.tensionLb} lb` : '');
  let cardOpen = false;
  let logOpen = false;
  /** The one-page card and this racquet's jobs, under the step. */
  function extrasChanged() {
    const print = el('button', { class: 'button button-quiet guide-print', type: 'button' }, icon('print'), el('span', {}, 'Print the card'));
    print.addEventListener('click', () => printCard(cardOf()));
    const sheet = el('details', { class: 'guide-sheet', open: cardOpen }, el('summary', {}, 'Stringing card'), cardNode(cardOf()), print);
    sheet.addEventListener('toggle', () => (cardOpen = sheet.open));

    const jobs = readJobs(store).filter((j) => j.racquet === base.id);
    const note = el('input', { class: 'guide-note', type: 'text', maxlength: '120', placeholder: 'A note: who it is for, how it felt', 'aria-label': 'A note for this job' });
    const log = el('button', { class: 'button is-main', type: 'button' }, icon('check'), el('span', {}, 'Log this job'));
    const said = el('p', { class: 'guide-log-said', role: 'status' });
    log.addEventListener('click', () => {
      const s = setup();
      const now = Date.now();
      const took = spent + (since ? Math.min(LONGEST_MOVE, now - since) : 0);
      const ok = addJob(store, { racquet: base.id, name: `${base.brand} ${base.model}`, query, mains: pieceSaid(s.mains), crosses: how ? '' : pieceSaid(s.crosses), how: METHOD_LABEL[method()],
        when: now, minutes: took >= 60_000 ? Math.round(took / 60_000) : null, note: note.value.trim() });
      logOpen = true;
      extrasChanged();
      host.announce(ok ? 'Job logged on this device.' : 'This browser would not keep the job.');
      if (!ok) extras.querySelector('.guide-log-said')!.textContent = 'This browser would not keep the job: its storage is off or full.';
    });
    const day = (when: number) => new Date(when).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    const rows = jobs.map((j) => {
      const drop = el('button', { class: 'guide-job-drop', type: 'button', 'aria-label': `Remove the job of ${day(j.when)}`, title: 'Remove' }, icon('close'));
      drop.addEventListener('click', () => {
        dropJob(store, j.when);
        extrasChanged();
      });
      const strings = [j.mains, j.crosses && j.crosses !== j.mains ? j.crosses : ''].filter(Boolean).join(' / ') || 'Stock strings';
      return el('li', { class: 'guide-job' },
        el('p', { class: 'guide-job-when' }, el('b', {}, day(j.when)), ` · ${ago(j.when, Date.now())}${j.how ? ` · ${j.how.toLowerCase()}` : ''}${j.minutes ? ` · ${j.minutes} min` : ''}`),
        el('p', { class: 'guide-job-strings' }, strings),
        ...(j.note ? [el('p', { class: 'guide-job-note' }, j.note)] : []),
        el('p', { class: 'guide-job-links' }, el('a', { href: buildRoute(base.id, colourway, j.query) }, 'Open this build'), el('a', { href: stringingRoute(base.id, colourway, 1, j.query, {}) }, 'String it again')),
        drop);
    });
    const book = el('details', { class: 'guide-log', open: logOpen || at === steps.length - 1 },
      el('summary', {}, jobs.length ? `Job log · ${jobs.length}` : 'Job log'),
      el('div', { class: 'guide-log-new' }, note, log),
      said,
      jobs.length ? el('ol', { class: 'guide-jobs' }, ...rows) : el('p', { class: 'guide-log-none' }, 'No jobs logged for this racquet yet. Log one when you finish, and it is kept on this device with its strings and tension.'));
    book.addEventListener('toggle', () => (logOpen = book.open));
    extras.replaceChildren(sheet, book);
  }

  /** Which strings the guide is using, and the way to change them. */
  function stringsSaid(): Array<Node | string> {
    const plan = el('a', { href: buildRoute(base.id, colourway, query) }, chosen ? 'Change them' : 'Choose strings and tension');
    if (!chosen) return [build ? 'Strings as stock, ' : 'Shown with the racquet’s stock strings. ', build ? `at ${mainsLb()} lb${crossesLb() !== mainsLb() ? ` / ${crossesLb()} lb` : ''}. ` : '', plan, build ? '' : ' to be guided with yours.'];
    const s = setup();
    const line = (what: string, p: Setup['mains']) => el('span', { class: 'guide-piece' }, el('b', {}, what), ` ${p.name}, ${p.about}, ${p.tensionLb} lb`);
    return [
      el('span', { class: 'guide-strings-head' }, how ? 'Your string' : isHybrid(s) ? 'Your hybrid' : 'Your strings'),
      ...(how ? [line('String', s.mains)] : [line('Mains', s.mains), line('Crosses', s.crosses)]),
      plan,
    ];
  }

  /** The address changed under the page: go where it says. */
  function read(to: To) {
    const wantFollow = to.step !== null && to.beat !== null;
    setHow(to.how ?? 'two-piece');
    if (wantFollow !== follow) setFollow(wantFollow);
    if ((to.view === 'machine') !== onMachine) setMachine(to.view === 'machine');
    if (to.step !== null) go(to.step - 1, (to.beat ?? 1) - 1, false);
  }

  if (first.step !== null) {
    at = Math.max(0, Math.min(steps.length - 1, first.step - 1));
    beat = follow ? Math.max(0, Math.min(steps[at].beats.length - 1, (first.beat ?? 1) - 1)) : 0;
  }
  if (follow) {
    since = Date.now();
    void wake();
  }
  pause();
  host.note('');
  render(true);
  extrasChanged();
  if (build) {
    loadStrings().then((c) => {
      if (left) return;
      const parsed = parseBuild(query, c.strings as StringSpec[]);
      build = parsed.build;
      chosen = chosenStrings(build, c.strings);
      if (parsed.dropped.length) host.note(`Some of the build could not be read (${parsed.dropped.join(', ')}); the guide shows the rest.`);
      restep();
      render(true);
      extrasChanged();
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
      if (viewer) viewer.onTakeOver = null;
      pause();
      sleep();
      line.dispose();
      knot?.stop();
      gone.abort();
      labels.remove();
      // Back on the wall before the stage is handed on.
      scene?.stand(null);
      viewer?.bench(null);
      viewer?.overlay(null);
      scene?.dispose();
      scene = null;
    },
  };
}
