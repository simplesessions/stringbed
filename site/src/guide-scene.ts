// The stringing guide drawn on the racquet: the strings already in, the one going in now as a line
// that draws itself through the frame, arrows that flow the way it is pulled, and rings that pulse
// where to look. Everything is in racquet space and hangs off the model the viewer is showing.
import {
  Box3,
  BoxGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
  SphereGeometry,
  DoubleSide,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Raycaster,
  RingGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
  type Camera,
  type Material,
  type Object3D,
} from 'three';
import { strandGeometry, type Bed, type Beds, type Strand } from '../../src/restring';
import { EMPTY_BENCH, beatMs, benchAfter, tensionEnd, type Beat, type Bench, type EndRef, type Hole, type KnotId, type LineRef, type Machine as MachineKind, type Mark, type Pull, type Step, type View } from '../../src/stringing';
import { anchorLine, knotStages, stageStops, type KnotFrame } from './knot-3d';
import { BED_HEIGHT, GRIP_REACH, Machine } from './machine';
import { ROUGHNESS } from '../../src/styles/finish';
import { MARKER_LAYER } from './look-passes';

/** The guide's one signal colour: a hot orange that reads on every paint job and on the wall. */
export const GUIDE_HEX = '#ff5a1f';
const INK = 0x201c18;
const MACHINE = 0x5b5f66;
/** How fast the arrows run along the string, metres a second. */
const FLOW = 0.075;
/** The string going in draws itself in this long, then holds. */
const DRAW_MS = 1400;
const PULSE_MS = 1500;
const UP = new Vector3(0, 1, 0);

/** What the guide does to the viewer. */
export interface Overlay {
  readonly root: Object3D;
  readonly node: Object3D;
  /** Parts of the model to hide while it is on. */
  readonly hides: string[];
  /** Move what moves; true when anything did. */
  tick(now: number, camera: Camera): boolean;
}

/** Where the camera goes for a step: the whole racquet, or a box seen from a side. */
export type Shot = { kind: 'whole' } | { kind: 'box'; box: Box3; from: Vector3; space: 'racquet' | 'room' };
/** Where the camera stands when the racquet is on the machine: where the stringer does, or straight above. */
export type Eye = 'stringer' | 'above';
const EYES: Record<Eye, Vector3> = { stringer: new Vector3(0, 0.78, 1), above: new Vector3(0, 1, 0.07) };
/** On the machine a beat takes its time: the table turns, the string goes in, the head pulls, the clamp closes. */
const BENCH_BEAT_MS = 2300;
/** The parts of a beat on the machine, as fractions of it. */
const TURN = 0.24;
const DRAW_FROM = 0.2;
const DRAW_FOR = 0.5;
const PULL_FROM = 0.66;
const PULL_FOR = 0.16;
const CLAMP_AT = 0.85;
/** Once the clamp holds, the tension head lets go and runs back (the bar is raised) for the next string. */
const RELEASE_FROM = 0.89;
const RELEASE_FOR = 0.1;
/** The handle swings clear of the tension head when a main is pulled at the throat. */
const HANDLE_CLEAR = 0.24;

interface Flow {
  curve: CatmullRomCurve3;
  length: number;
  arrows: Mesh[];
  tube: Mesh<TubeGeometry>;
  /** Index count of one tubular segment. */
  perSegment: number;
  segments: number;
}

/** What a beat puts up: `live` while it plays, `done` (its strings as strung) once it has. */
interface Shown {
  live: Group;
  done: Group;
  flows: Flow[];
  rings: Mesh[];
  pulls: Array<{ node: Object3D; base: Vector3; dir: Vector3 }>;
  /** On the machine: the clamps holding as the beat begins and once it has played, and the string in the tension head. */
  before: Group;
  after: Group;
  grip: Mesh | null;
  /** The knots tied on the beat: each a line that draws itself, stage by stage. */
  knots: Array<{ tube: Mesh<TubeGeometry>; perSegment: number; segments: number; stops: number[] }>;
  /** The table turns from one angle to another as the beat begins. */
  turn: { from: number; to: number };
}

/** The two kinds of string on the bed; the racquet's stock string when the visitor chose none. */
export interface Strands {
  mains: Strand;
  crosses: Strand;
}
export interface ShowOptions {
  reduced: boolean;
  strands?: Strands | null;
  /** Hold on this one beat of the step, with the ones before it strung: for following along. */
  only?: number | null;
  /** What is on the machine as the step begins. */
  bench?: Bench;
}
/** How long a beat held on its own plays before it starts again, ms. */
export const HELD_BEAT_MS = 2800;
/** A beat that ties a knot plays long enough to follow every turn of it. */
export const KNOT_BEAT_MS = 9000;
/** The part of its beat a knot is tied in. */
const KNOT_FROM = 0.2;
const KNOT_FOR = 0.74;
/** The pause at the end of a step before its beats play again, ms. */
const LOOP_HOLD = 1600;

export class GuideScene implements Overlay {
  readonly node = new Group();
  readonly hides = ['strings_mains', 'strings_crosses'];
  private readonly frameParts: Mesh[] = [];
  // The frame proxies stay in racquet coordinates even when the machine turns.
  // Only fixed holes, clamp positions and mount points query these rays.
  private readonly frameHits = new Map<string, readonly number[]>();
  private readonly centre: Vector3;
  private readonly stock: { color: string; finish: 'satin' };
  /** The stock strings, for a step shown with none chosen. */
  get stockStrands(): Strands {
    const s: Strand = { color: this.stock.color as Strand['color'], finish: 'satin', gaugeMm: 1.3, sides: 0 };
    return { mains: s, crosses: s };
  }
  private readonly accent: MeshBasicMaterial;
  private readonly arrowMaterial: MeshBasicMaterial;
  private readonly ringMaterial: MeshBasicMaterial;
  /** What the current step put up, to take down. */
  private built: Array<{ geometry: BufferGeometry; material?: Material }> = [];
  private shown: Shown[] = [];
  private beat = -1;
  /** How long each beat of the step plays, ms. */
  private lengths: number[] = [];
  /** Ms into the step's loop, and when it was last moved on. */
  private clock = 0;
  private last = 0;
  private only: number | null = null;
  private reduced = false;
  /** Something changed that a frame has not shown yet. */
  private stale = true;
  /** The knot of the beat being built. */
  private tying: KnotId | null = null;
  private machine: Machine | null = null;
  private machineKind: MachineKind | null = null;
  private bench: Bench = EMPTY_BENCH;
  /** Where the camera stands when the racquet is on the machine. */
  eye: Eye = 'stringer';
  /** Stopped where it is: the scrubber has it. */
  paused = false;
  /** How fast the beats play: 1 is the usual pace. */
  speed = 1;
  private strands: Strands;
  /** Told each time another beat starts playing. */
  onBeat: ((index: number) => void) | null = null;
  /** Told once a frame, after everything has moved. */
  onFrame: (() => void) | null = null;
  private readonly inkMaterial: MeshBasicMaterial;

  constructor(readonly root: Object3D, readonly beds: Beds) {
    root.updateWorldMatrix(true, true);
    const toRoot = root.matrixWorld.clone().invert();
    const side = new MeshBasicMaterial({ side: DoubleSide });
    for (const name of ['frame', 'bumper', 'grommets']) {
      const part = root.getObjectByName(name) as Mesh | undefined;
      if (!part?.isMesh) continue;
      const proxy = new Mesh(part.geometry, side);
      proxy.matrixWorld.multiplyMatrices(toRoot, part.matrixWorld);
      this.frameParts.push(proxy);
    }
    const ys = beds.crosses.lines.map((l) => l.at);
    this.centre = new Vector3(0, (Math.min(...ys) + Math.max(...ys)) / 2, beds.mains.z);
    const strings = root.getObjectByName('strings_mains') as Mesh<BufferGeometry, MeshStandardMaterial> | undefined;
    this.stock = { color: `#${(strings?.material?.color ?? new Color(0xeeeeee)).getHexString()}`, finish: 'satin' };
    const stock: Strand = { color: this.stock.color as Strand['color'], finish: 'satin', gaugeMm: 1.3, sides: 0 };
    this.strands = { mains: stock, crosses: stock };
    this.accent = new MeshBasicMaterial({ color: GUIDE_HEX, toneMapped: false });
    this.arrowMaterial = new MeshBasicMaterial({ color: GUIDE_HEX, toneMapped: false, depthTest: false, transparent: true, opacity: 0.96 });
    this.ringMaterial = new MeshBasicMaterial({ color: GUIDE_HEX, toneMapped: false, depthTest: false, transparent: true, side: DoubleSide });
    this.inkMaterial = new MeshBasicMaterial({ color: INK, toneMapped: false });
    this.node.name = 'stringing_guide';
  }

  // ---------- where things are ----------

  private bedOf(axis: LineRef['axis']): Bed {
    return this.beds[axis];
  }

  /** Where the string meets the frame at this end, in the bed (the published lines run into the frame). */
  private endPoint(e: EndRef): Vector3 {
    const l = this.bedOf(e.axis).lines[e.index];
    const s = e.end === 'from' ? l.from : l.to;
    const z = this.bedOf(e.axis).z;
    return e.axis === 'mains' ? new Vector3(l.at, s, z) : new Vector3(s, l.at, z);
  }

  /** Out of the bed through this end. */
  private outward(e: EndRef): Vector3 {
    const sign = e.end === 'from' ? -1 : 1;
    return e.axis === 'mains' ? new Vector3(0, sign, 0) : new Vector3(sign, 0, 0);
  }

  /** The frame's surfaces along a ray, nearest first, within `far`. */
  private hits(origin: Vector3, dir: Vector3, far: number): readonly number[] {
    const key = `${origin.x},${origin.y},${origin.z}/${dir.x},${dir.y},${dir.z}/${far}`;
    const cached = this.frameHits.get(key);
    if (cached) return cached;
    const ray = new Raycaster(origin, dir.clone().normalize(), 0, far);
    const distances = ray.intersectObjects(this.frameParts, false).map((h) => h.distance);
    this.frameHits.set(key, distances);
    return distances;
  }

  /** Just outside the frame where a string through this point would leave it, heading `dir`. */
  private outside(point: Vector3, dir: Vector3): Vector3 {
    const start = point.clone().addScaledVector(dir, -0.02);
    const d = this.hits(start, dir, 0.075);
    if (d.length) return start.addScaledVector(dir, d[d.length - 1] + 0.003);
    // Off the frame's line: try straight out from the middle of the head.
    const radial = point.clone().sub(this.centre).setZ(0);
    const far = radial.length() + 0.05;
    const r = this.hits(this.centre, radial.normalize(), far);
    return r.length ? this.centre.clone().addScaledVector(radial, r[r.length - 1] + 0.003) : point.clone().addScaledVector(dir, 0.014);
  }

  /** Just inside the frame at this end: where a clamp holds the string. */
  private inside(e: EndRef): Vector3 {
    const dir = this.outward(e);
    const start = this.endPoint(e).addScaledVector(dir, -0.06);
    const d = this.hits(start, dir, 0.1);
    return d.length ? start.addScaledVector(dir, d[0] - 0.007) : this.endPoint(e).addScaledVector(dir, -0.01);
  }

  private holeOutside(e: EndRef): Vector3 {
    return this.outside(this.endPoint(e), this.outward(e));
  }

  private mount(where: 'head' | 'throat' | 'left' | 'right'): { at: Vector3; dir: Vector3 } {
    const c = this.centre;
    const ends = (axis: 'mains' | 'crosses', end: 'from' | 'to') => {
      const lines = this.bedOf(axis).lines;
      const mid = Math.floor((lines.length - 1) / 2);
      return { axis, index: mid, end } as EndRef;
    };
    const e = where === 'head' ? ends('mains', 'to') : where === 'throat' ? ends('mains', 'from') : ends('crosses', where === 'left' ? 'from' : 'to');
    const p = this.endPoint(e);
    if (e.axis === 'mains') p.x = c.x;
    else p.y = c.y;
    return { at: this.outside(p, this.outward(e)), dir: this.outward(e) };
  }

  // ---------- on the machine ----------

  /**
   * Put the racquet on a stringing machine of this kind, lying face up at bench height; null hangs
   * it back on the wall. The step on show is drawn again by the next `show`.
   */
  stand(kind: MachineKind | null): void {
    if (kind?.tensioner === this.machineKind?.tensioner && kind?.clamps === this.machineKind?.clamps && !!kind === !!this.machine) return;
    this.clear();
    this.machine?.dispose();
    this.machine = null;
    this.machineKind = kind;
    this.root.position.set(0, 0, 0);
    this.root.quaternion.identity();
    if (!kind) return;
    const c = this.centre;
    const lines = this.beds.mains.lines;
    const mid = lines[Math.floor((lines.length - 1) / 2)];
    const top = Math.max(...lines.map((l) => l.to));
    const bottom = Math.min(...lines.map((l) => l.from));
    // Just inside the hoop at 12 and 6, between the centre mains; and outside it two-fifths of the way up and down each side.
    const x = lines.length % 2 === 0 ? (mid.at + lines[lines.indexOf(mid) + 1].at) / 2 : mid.at + 0.006;
    const innerAt = (dir: Vector3) => {
      const d = this.hits(new Vector3(x, c.y, c.z), dir, 0.4);
      return new Vector3(x, c.y, c.z).addScaledVector(dir, (d[0] ?? (dir.y > 0 ? top - c.y : c.y - bottom)) - 0.001);
    };
    const sides = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => {
      const y = c.y + sy * (top - bottom) * 0.27;
      const d = this.hits(new Vector3(0, y, c.z), new Vector3(sx, 0, 0), 0.4);
      return new Vector3(sx * ((d[d.length - 1] ?? 0.13) + 0.001), y, c.z);
    }));
    this.machine = new Machine({ centre: c, z: c.z, head: innerAt(new Vector3(0, 1, 0)), throat: innerAt(new Vector3(0, -1, 0)), sides }, kind.tensioner, kind.clamps);
    this.node.add(this.machine.table);
    this.pose(this.angle(null));
  }

  /** The part of the machine that stands still, for the room; null on the wall. */
  get rig(): Object3D | null {
    return this.machine?.stand ?? null;
  }

  /** Everything the racquet sweeps on the machine, and the machine, in the room. */
  get room(): Box3 {
    return new Box3(new Vector3(-0.56, 0, -0.56), new Vector3(0.62, BED_HEIGHT + 0.12, 0.56));
  }

  /** The side the machine is seen from. */
  get from(): Vector3 {
    return EYES[this.eye].clone();
  }

  /** The turntable's angle that brings this end of a string to the tension head; with none, the handle to the left. */
  private angle(e: EndRef | null): number {
    if (!e) return -Math.PI / 2;
    if (e.axis === 'crosses') return e.end === 'to' ? 0 : Math.PI;
    return e.end === 'to' ? -Math.PI / 2 : Math.PI / 2 + HANDLE_CLEAR;
  }

  /** Face up at bench height, turned on the table. */
  private facing(theta: number): Quaternion {
    return new Quaternion().setFromAxisAngle(UP, theta).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2));
  }

  private pose(theta: number): void {
    const q = this.facing(theta);
    this.root.quaternion.copy(q);
    this.root.position.set(0, BED_HEIGHT, 0).sub(this.centre.clone().multiply(this.root.scale).applyQuaternion(q));
  }

  /** A point of the room in racquet space, with the table at `theta`. */
  private fromRoom(p: Vector3, theta: number): Vector3 {
    return p.clone().sub(new Vector3(0, BED_HEIGHT, 0)).applyQuaternion(this.facing(theta).invert()).divide(this.root.scale).add(this.centre);
  }

  /** A point of the racquet in the room, with the table at `theta`. */
  private toRoom(p: Vector3, theta: number): Vector3 {
    return p.clone().sub(this.centre).multiply(this.root.scale).applyQuaternion(this.facing(theta)).add(new Vector3(0, BED_HEIGHT, 0));
  }

  /** The clamps of a bench, as the machine has them. */
  private clampsOf(bench: Bench): Group {
    const g = new Group();
    if (!this.machine || !this.machineKind) return g;
    for (const e of bench.clamps) {
      const lines = this.bedOf(e.axis).lines;
      // A flying clamp holds its string to the one next in: the main nearer the centre, the cross above.
      const mid = (lines.length - 1) / 2;
      const next = e.axis === 'mains' ? (e.index === Math.floor(mid) && lines.length % 2 === 0 ? e.index + 1 : e.index + (e.index > mid ? -1 : 1)) : e.index + 1;
      const at = this.inside(e);
      // With no string beside it (the top cross), a flying clamp closes on an offcut in its other slot.
      const beside = lines[next] ? this.inside({ ...e, index: next }) : this.machineKind.clamps === 'flying' ? at.clone().add(e.axis === 'mains' ? new Vector3(0.011, 0, 0) : new Vector3(0, 0.011, 0)) : null;
      if (beside) (e.axis === 'mains' ? beside.setY(at.y) : beside.setX(at.x));
      g.add(this.machine.clamp(this.machineKind.clamps, at, e.axis === 'mains' ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0), this.bedOf(e.axis).z, beside));
    }
    return g;
  }

  // ---------- the camera ----------

  /** Where to look for a step, or for one beat of it. */
  shot(view: View, beat = 0): Shot {
    if (this.machine) return this.roomShot(view, beat);
    const shot = this.wallShot(view);
    return shot;
  }

  /** On the machine: the same things, seen from where the stringer stands, with the tension head in the picture. */
  private roomShot(view: View, beat: number): Shot {
    const from = EYES[this.eye];
    if (view.kind === 'whole') return { kind: 'box', box: this.room, from, space: 'room' };
    const theta = this.shown[beat]?.turn.to ?? this.angle(this.bench.facing);
    const box = new Box3();
    const add = (p: Vector3) => box.expandByPoint(this.toRoom(p, theta));
    if (view.kind === 'ends' || view.kind === 'knot') {
      for (const e of view.kind === 'knot' ? [view.at] : view.at) {
        add(this.holeOutside(e));
        add(this.endPoint(e).addScaledVector(this.outward(e), -0.03));
      }
      const least = view.kind === 'knot' ? 0.07 : 0.2;
      const size = box.getSize(new Vector3());
      box.expandByVector(new Vector3(Math.max(0, least - size.x) / 2, 0.01, Math.max(0, least - size.z) / 2));
      // A knot is looked at from over the frame, a little to its outside.
      const out = view.kind === 'knot' ? this.outward(view.at).applyQuaternion(this.facing(theta)) : null;
      return { kind: 'box', box, from: out ? new Vector3(out.x * 0.45, 1, out.z * 0.45 + 0.25) : from, space: 'room' };
    }
    for (const axis of ['mains', 'crosses'] as const) for (const [i] of this.bedOf(axis).lines.entries()) {
      add(this.holeOutside({ axis, index: i, end: 'from' }));
      add(this.holeOutside({ axis, index: i, end: 'to' }));
    }
    box.expandByPoint(new Vector3(GRIP_REACH + 0.1, BED_HEIGHT, 0));
    box.expandByScalar(0.02);
    return { kind: 'box', box, from, space: 'room' };
  }

  private wallShot(view: View): Shot {
    const box = new Box3();
    const pad = (min: number) => {
      const size = box.getSize(new Vector3());
      box.expandByVector(new Vector3(Math.max(0, min - size.x) / 2, Math.max(0, min - size.y) / 2, 0));
    };
    switch (view.kind) {
      case 'whole':
        return { kind: 'whole' };
      case 'bed': {
        for (const axis of ['mains', 'crosses'] as const) for (const [i] of this.bedOf(axis).lines.entries()) {
          box.expandByPoint(this.holeOutside({ axis, index: i, end: 'from' }));
          box.expandByPoint(this.holeOutside({ axis, index: i, end: 'to' }));
        }
        box.expandByScalar(0.012);
        return { kind: 'box', box, from: new Vector3(0.12, 0.06, 1), space: 'racquet' };
      }
      case 'ends': {
        const out = new Vector3();
        for (const e of view.at) {
          box.expandByPoint(this.holeOutside(e));
          box.expandByPoint(this.endPoint(e).addScaledVector(this.outward(e), -0.02));
          out.add(this.outward(e));
        }
        pad(0.16);
        out.normalize();
        return { kind: 'box', box, from: new Vector3(out.x * 0.35, out.y * 0.35 + 0.06, 1), space: 'racquet' };
      }
      case 'knot': {
        const out = this.outward(view.at);
        box.expandByPoint(this.holeOutside(view.at));
        box.expandByScalar(0.034);
        // From over the frame's edge: the turns show as bands across the anchor, not end on.
        return { kind: 'box', box, from: new Vector3(out.x * 0.95 + 0.1, out.y * 0.95 + 0.1, 0.8), space: 'racquet' };
      }
      case 'lines': {
        for (const l of view.lines) for (const end of ['from', 'to'] as const) box.expandByPoint(this.holeOutside({ ...l, end }));
        box.expandByScalar(0.008);
        pad(0.15);
        const across = view.lines.every((l) => l.axis === 'crosses');
        // Seen from below, a cross's weave over and under the mains shows as a wave.
        return { kind: 'box', box, from: across ? new Vector3(0.1, -0.32, 1) : new Vector3(0.28, 0.1, 1), space: 'racquet' };
      }
    }
  }

  // ---------- drawing a step ----------

  show(step: Step, { reduced, strands = null, only = null, bench = EMPTY_BENCH }: ShowOptions): void {
    this.clear();
    this.bench = bench;
    this.reduced = reduced;
    this.strands = strands ?? this.stockStrands;
    this.only = only === null ? null : MathUtils.clamp(only, 0, step.beats.length - 1);
    this.last = performance.now();
    this.beat = -1;
    const usual = this.only !== null ? HELD_BEAT_MS : this.machine ? Math.max(BENCH_BEAT_MS, beatMs(step.beats.length)) : beatMs(step.beats.length);
    this.lengths = step.beats.map((b) => (b.knot && b.marks.some((m) => m.kind === 'tie' || m.kind === 'hole') ? KNOT_BEAT_MS : usual));
    // Reduced motion: everything in the window is shown finished, and stays.
    this.clock = reduced ? this.loop - LOOP_HOLD : 0;
    this.stale = true;
    // Strings already in, as strung.
    const already = this.strung(step.strung);
    if (already) this.node.add(already);
    let on = bench;
    for (const b of step.beats) {
      const next = benchAfter(on, b, this.beds.mains.lines.length);
      this.shown.push(this.beatOf(b, on, next));
      on = next;
    }
    for (const s of this.shown) this.node.add(s.live, s.done, s.before, s.after);
    this.tick(this.last, null);
  }

  // ---------- the clock ----------

  /** The beats that play: all of the step's, or the one it is held on. */
  private get window(): { first: number; count: number } {
    return this.only === null ? { first: 0, count: this.shown.length } : { first: this.only, count: 1 };
  }

  /** One pass through the beats that play, with the pause at its end, ms. */
  get loop(): number {
    const { first, count } = this.window;
    return this.lengths.slice(first, first + count).reduce((a, b) => a + b, 0) + LOOP_HOLD;
  }

  /** How far through the pass it is, 0 to 1. */
  get progress(): number {
    return (this.clock % this.loop) / this.loop;
  }

  /** Go to a point of the pass, 0 to 1. */
  seek(to: number): void {
    this.clock = MathUtils.clamp(to, 0, 0.9999) * this.loop;
    this.stale = true;
  }

  /** Where each beat that plays starts, as points of the pass. */
  get marks(): number[] {
    const { first, count } = this.window;
    let before = 0;
    return this.lengths.slice(first, first + count).map((l) => {
      const at = before / this.loop;
      before += l;
      return at;
    });
  }

  /** The knot being tied now: which of its four stages is going in (from 0), or -1 with no knot on the beat. */
  get knotStage(): number {
    const { index, local } = this.playing(this.clock);
    const k = this.shown[index]?.knots[0];
    if (!k) return -1;
    const tied = MathUtils.clamp((local / this.lengths[index] - KNOT_FROM) / KNOT_FOR, 0, 1);
    return Math.min(k.stops.length - 1, k.stops.findIndex((stop) => tied <= stop + 1e-6));
  }

  /** Stop with this stage of the beat's knot just tied. */
  seekKnot(stage: number): void {
    const { first, count } = this.window;
    const i = this.shown.findIndex((s, n) => n >= first && n < first + count && s.knots.length > 0);
    if (i < 0) return;
    const stops = this.shown[i].knots[0].stops;
    const tied = stops[MathUtils.clamp(stage, 0, stops.length - 1)];
    const before = this.lengths.slice(first, i).reduce((a, b) => a + b, 0);
    this.clock = before + (KNOT_FROM + KNOT_FOR * tied) * this.lengths[i];
    this.paused = true;
    this.stale = true;
  }

  // ---------- the holes ----------

  /** Where each hole's name goes: just outside the frame at the hole, in racquet space. */
  place(holes: Hole[]): Array<{ hole: Hole; at: Vector3 }> {
    return holes.map((hole) => ({ hole, at: this.holeOutside(hole.at).addScaledVector(this.outward(hole.at), 0.007) }));
  }

  /** These strings as they are strung, in their own colour and gauge. */
  private strung(lines: LineRef[]): Group | null {
    if (!lines.length) return null;
    const g = new Group();
    for (const axis of ['mains', 'crosses'] as const) {
      const mine = lines.filter((l) => l.axis === axis).map((l) => this.bedOf(axis).lines[l.index]);
      if (!mine.length) continue;
      const strand = this.strands[axis];
      const geometry = strandGeometry({ lines: mine, z: this.bedOf(axis).z }, axis, strand);
      const material = new MeshStandardMaterial({ color: strand.color, roughness: ROUGHNESS[strand.finish], metalness: 0 });
      g.add(this.put(new Mesh(geometry, material), geometry, material, false));
    }
    return g;
  }

  private beatOf(b: Beat, on: Bench, next: Bench): Shown {
    const turn = { from: this.angle(on.facing), to: this.angle(next.facing) };
    const shown: Shown = { live: new Group(), done: new Group(), flows: [], rings: [], pulls: [], before: this.clampsOf(on), after: this.clampsOf(next), grip: null, knots: [], turn };
    this.tying = b.knot ?? null;
    const live = new Set(b.pulls.map((p) => key(p.line)));
    // Strings pulled to tension again without going in now: lit up straight.
    for (const l of b.tensioned.filter((x) => !live.has(key(x)))) {
      const curve = new CatmullRomCurve3([this.endPoint({ ...l, end: 'from' }), this.endPoint({ ...l, end: 'to' })]);
      const g = new TubeGeometry(curve, 8, this.radius(l.axis), 6, false);
      shown.live.add(this.put(new Mesh(g, this.accent), g, undefined, true));
    }
    for (const p of b.pulls) this.flow(p, shown);
    for (const l of b.tensioned) {
      const pull = b.pulls.find((p) => key(p.line) === key(l));
      const clamp = b.marks.find((m) => m.kind === 'clamp' && key(m.at) === key(l));
      const end = pull ? (pull.start === 'from' ? 'to' : 'from') : clamp?.kind === 'clamp' ? clamp.at.end : 'to';
      if (!this.machine) this.pullArrow({ ...l, end }, shown);
    }
    // On the machine the string runs from its hole to the tension head.
    const pulled = this.machine && tensionEnd(b);
    if (pulled && this.machine) {
      const grip = this.fromRoom(this.machine.tail, turn.to);
      const curve = new CatmullRomCurve3([this.endPoint(pulled), this.holeOutside(pulled), grip]);
      const g = new TubeGeometry(curve, 16, this.radius(pulled.axis), 6, false);
      shown.grip = this.put(new Mesh(g, this.accent), g, undefined, true);
      shown.live.add(shown.grip);
    }
    shown.live.name = 'guide_live';
    shown.done.name = 'guide_done';
    for (const m of b.marks) this.mark(m, shown);
    const done = this.strung(b.pulls.map((p) => p.line));
    if (done) shown.done.add(done);
    return shown;
  }

  /** The signal line is a little fatter than the string it stands for, so it reads. */
  private radius(axis: LineRef['axis']): number {
    return Math.max(0.0008, (this.strands[axis].gaugeMm / 2000) * 1.25);
  }

  private put(mesh: Mesh, geometry: BufferGeometry, material: Material | undefined, signal: boolean): Mesh {
    mesh.name = signal ? 'guide_signal' : 'strings_guide';
    if (signal) {
      mesh.layers.set(MARKER_LAYER);
      mesh.renderOrder = 10;
    } else {
      mesh.castShadow = true;
    }
    this.built.push({ geometry, material });
    return mesh;
  }

  /** One string going in: its path round the outside of the frame and through the bed, drawn and flowing. */
  private flow(p: Pull, shown: Shown): void {
    const start: EndRef = { ...p.line, end: p.start };
    const exit: EndRef = { ...p.line, end: p.start === 'from' ? 'to' : 'from' };
    const points: Vector3[] = [];
    const inAt = this.holeOutside(start);
    if (p.after) {
      const from = this.holeOutside(p.after);
      const bow = from.clone().add(inAt).multiplyScalar(0.5).addScaledVector(this.outward(start), 0.006);
      points.push(from, bow);
    } else {
      points.push(inAt.clone().addScaledVector(this.outward(start), 0.03));
    }
    points.push(inAt, this.endPoint(start));
    if (p.line.axis === 'crosses') points.push(...this.weave(p));
    points.push(this.endPoint(exit));
    const outAt = this.holeOutside(exit);
    points.push(outAt, outAt.clone().addScaledVector(this.outward(exit), 0.028));
    this.trace(points, this.radius(p.line.axis), MathUtils.clamp(Math.round(points.length > 2 ? 9 : 4), 4, 22), shown);
  }

  /** A line along `points` that draws itself, with arrows running along it. */
  private trace(points: Vector3[], radius: number, arrowsWanted: number, shown: Shown): void {
    const curve = new CatmullRomCurve3(points, false, 'centripetal');
    const length = curve.getLength();
    const segments = Math.max(24, Math.round(length * 500));
    const radial = 6;
    const g = new TubeGeometry(curve, segments, radius, radial, false);
    const tube = this.put(new Mesh(g, this.accent), g, undefined, true) as Mesh<TubeGeometry>;
    shown.live.add(tube);
    const arrows: Mesh[] = [];
    const count = MathUtils.clamp(Math.round(length / 0.04), 2, Math.max(2, arrowsWanted * 3));
    for (let i = 0; i < count; i++) {
      const cone = new ConeGeometry(0.0026, 0.007, 12);
      const a = this.put(new Mesh(cone, this.arrowMaterial), cone, undefined, true);
      a.renderOrder = 12;
      shown.live.add(a);
      arrows.push(a);
    }
    shown.flows.push({ curve, length, arrows, tube, perSegment: radial * 6, segments });
  }

  /** A cross, over and under the mains it meets, the way `p.over` says for the leftmost. */
  private weave(p: Pull): Vector3[] {
    const l = this.beds.crosses.lines[p.line.index];
    const zc = (this.beds.mains.z + this.beds.crosses.z) / 2;
    const amp = Math.max(Math.abs(this.beds.mains.z - this.beds.crosses.z), (this.strands.mains.gaugeMm + this.strands.crosses.gaugeMm) / 4000);
    const met = this.beds.mains.lines.filter((m) => m.from < l.at && m.to > l.at && m.at > l.from && m.at < l.to);
    const pts = met.map((m) => new Vector3(m.at, l.at, zc + (this.over(m, p.over ?? true) ? amp : -amp)));
    return p.start === 'from' ? pts : pts.reverse();
  }

  /** Whether a cross that goes over the leftmost main (`first`) goes over this one: the weave alternates main by main. */
  private over(m: Bed['lines'][number], first: boolean): boolean {
    return (this.beds.mains.lines.indexOf(m) % 2 === 0) === first;
  }

  /**
   * A cross's weave, to check by eye: at every main a bright dot where the cross goes over and a
   * dark one where it goes under. Down any main the dots of neighbouring crosses must alternate.
   */
  private weaveDots(lines: LineRef[], shown: Shown): void {
    const over: Vector3[] = [];
    const under: Vector3[] = [];
    const top = this.beds.crosses.lines.length - 1;
    const z = Math.max(this.beds.mains.z, this.beds.crosses.z) + 0.0022;
    for (const ref of lines) {
      if (ref.axis !== 'crosses') continue;
      const l = this.beds.crosses.lines[ref.index];
      // The top cross goes over the leftmost main; each cross below takes the other path.
      const first = (top - ref.index) % 2 === 0;
      for (const m of this.beds.mains.lines) {
        if (!(m.from < l.at && m.to > l.at && m.at > l.from && m.at < l.to)) continue;
        (this.over(m, first) ? over : under).push(new Vector3(m.at, l.at, z));
      }
    }
    for (const [points, material] of [[over, this.accent], [under, this.inkMaterial]] as const) {
      if (!points.length) continue;
      const g = new SphereGeometry(0.0015, 10, 8);
      const dots = new InstancedMesh(g, material, points.length);
      const m = new Matrix4();
      points.forEach((p, i) => dots.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)));
      dots.instanceMatrix.needsUpdate = true;
      dots.computeBoundingBox();
      dots.computeBoundingSphere();
      dots.name = 'guide_weave';
      dots.layers.set(MARKER_LAYER);
      dots.renderOrder = 11;
      this.built.push({ geometry: g });
      shown.live.add(dots);
    }
  }

  private pullArrow(e: EndRef, shown: Shown): void {
    const dir = this.outward(e);
    const base = this.holeOutside(e).addScaledVector(dir, 0.034);
    const group = new Group();
    const shaftG = new CylinderGeometry(0.0013, 0.0013, 0.02, 10).translate(0, 0.01, 0);
    const headG = new ConeGeometry(0.0042, 0.009, 14).translate(0, 0.0245, 0);
    for (const g of [shaftG, headG]) {
      const m = new Mesh(g, this.arrowMaterial);
      m.layers.set(MARKER_LAYER);
      m.renderOrder = 12;
      group.add(m);
      this.built.push({ geometry: g });
    }
    group.quaternion.setFromUnitVectors(UP, dir);
    group.position.copy(base);
    shown.live.add(group);
    shown.pulls.push({ node: group, base, dir });
  }

  private mark(m: Mark, shown: Shown): void {
    if (m.kind === 'clamp') {
      if (this.machine) return; // the machine's own clamps show it
      const at = this.inside(m.at);
      const g = new BoxGeometry(0.006, 0.006, 0.012);
      const mat = new MeshStandardMaterial({ color: INK, roughness: 0.5, metalness: 0.3 });
      const mesh = this.put(new Mesh(g, mat), g, mat, false);
      mesh.name = 'guide_clamp';
      mesh.position.copy(at).setZ(this.bedOf(m.at.axis).z);
      if (m.at.axis === 'crosses') mesh.rotation.z = Math.PI / 2;
      shown.live.add(mesh);
      return;
    }
    if (m.kind === 'mount') {
      const { at, dir } = this.mount(m.where);
      if (this.machine) return void this.ring(at, 0.008, shown); // the machine's own supports are there
      const g = new BoxGeometry(0.03, 0.012, 0.03);
      const mat = new MeshStandardMaterial({ color: MACHINE, roughness: 0.55, metalness: 0.4 });
      const mesh = this.put(new Mesh(g, mat), g, mat, false);
      mesh.name = 'guide_mount';
      mesh.quaternion.setFromUnitVectors(UP, dir);
      mesh.position.copy(at).addScaledVector(dir, 0.006);
      shown.live.add(mesh);
      this.ring(at, 0.008, shown);
      return;
    }
    if (m.kind === 'shared') {
      // Where a knot is being shown tied, the ring would cover it.
      if (!this.tying || this.only === null) this.shared(m.at, shown);
      return;
    }
    if (m.kind === 'weave') {
      this.weaveDots(m.lines, shown);
      return;
    }
    const at = this.holeOutside(m.kind === 'tie' ? m.into : m.at);
    // A tie-off hole is a shared one, and the step marks it so: no second ring over it.
    if (m.kind === 'hole') {
      this.ring(at, 0.005, shown);
      // A starting knot is tied where the piece goes in, round the string running past the hole.
      if (this.tying === 'starting') this.knot('starting', { at, along: m.at.axis === 'mains' ? new Vector3(Math.sign(-at.x) || 1, 0, 0) : new Vector3(0, 1, 0), out: this.outward(m.at) }, shown);
    }
    if (m.kind === 'tie') {
      // The knot itself, tied round the string that runs on past the tie-off hole.
      const past = at.clone().sub(this.holeOutside(m.at)).setZ(0).normalize();
      this.knot(this.tying ?? 'double-half-hitch', { at, along: past, out: this.outward(m.into) }, shown);
      // From the last string's end, round to the tie-off hole.
      const from = this.holeOutside(m.at);
      this.trace([from, from.clone().add(at).multiplyScalar(0.5).addScaledVector(this.outward(m.at), 0.004), at], this.radius(m.at.axis), 1, shown);
    }
  }

  /** A knot at a hole, with the anchor string it is tied round: it draws itself as the beat plays. */
  private knot(id: KnotId, f: KnotFrame, shown: Shown): void {
    const stages = knotStages(id, f);
    const curve = new CatmullRomCurve3(stages.flat(), false, 'centripetal');
    const segments = 220;
    const radial = 8;
    const g = new TubeGeometry(curve, segments, 0.0007, radial, false);
    const tube = this.put(new Mesh(g, this.accent), g, undefined, true) as Mesh<TubeGeometry>;
    tube.name = 'guide_knot';
    shown.live.add(tube);
    const [from, to] = anchorLine(f);
    const ag = new TubeGeometry(new CatmullRomCurve3([from, to]), 4, 0.0009, radial, false);
    const anchor = this.put(new Mesh(ag, this.inkMaterial), ag, undefined, true);
    anchor.name = 'guide_anchor';
    anchor.renderOrder = 9;
    shown.live.add(anchor);
    shown.knots.push({ tube, perSegment: radial * 6, segments, stops: stageStops(stages) });
  }

  /**
   * A hole that takes two strings: a wide steady ring with two dots in it side by side, the two
   * strings, along the line of the frame. They face the camera; the ring does not ripple.
   */
  private shared(e: EndRef, shown: Shown): void {
    const at = this.holeOutside(e);
    const along = e.axis === 'mains' ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    const parts: Array<[RingGeometry, Vector3]> = [[new RingGeometry(0.0068, 0.0084, 40), at]];
    for (const side of [-1, 1]) parts.push([new RingGeometry(0, 0.0016, 20), at.clone().addScaledVector(along, side * 0.0026)]);
    for (const [g, p] of parts) {
      const mesh = this.put(new Mesh(g, this.ringMaterial), g, undefined, true);
      mesh.name = 'guide_shared';
      mesh.position.copy(p);
      mesh.renderOrder = 13;
      mesh.userData.ripple = false;
      shown.live.add(mesh);
      shown.rings.push(mesh);
    }
  }

  /** Two rings round a spot, one steady, one rippling out from it. They always face the camera. */
  private ring(at: Vector3, r: number, shown: Shown): void {
    for (const ripple of [false, true]) {
      const g = new RingGeometry(r * 0.78, r, 32);
      const mat = ripple ? this.ringMaterial.clone() : this.ringMaterial;
      const mesh = this.put(new Mesh(g, mat), g, ripple ? mat : undefined, true);
      mesh.position.copy(at);
      mesh.renderOrder = 13;
      mesh.userData.ripple = ripple;
      shown.live.add(mesh);
      shown.rings.push(mesh);
    }
  }

  // ---------- moving ----------

  /** Which beat is playing, and how far into it, at `t` ms into the step. Reduced motion: the last, finished. */
  private playing(t: number): { index: number; local: number } {
    const { first, count } = this.window;
    if (this.shown.length === 0) return { index: -1, local: Infinity };
    const at = t % this.loop;
    let before = 0;
    for (let i = 0; i < count; i++) {
      const l = this.lengths[first + i];
      if (at < before + l || i === count - 1) return { index: first + i, local: at - before };
      before += l;
    }
    return { index: first, local: at };
  }

  tick(now: number, camera: Camera | null): boolean {
    const running = !this.paused && !this.reduced;
    if (running) this.clock += Math.max(0, now - this.last) * this.speed;
    this.last = now;
    const t = this.clock;
    const { index, local } = this.playing(t);
    const at = this.shown[index];
    const length = this.lengths[index] ?? 1000;
    const part = local / length;
    this.shown.forEach((s, i) => {
      s.live.visible = i === index;
      s.done.visible = i < index;
      s.before.visible = i === index && part < CLAMP_AT;
      s.after.visible = i === index && part >= CLAMP_AT;
    });
    if (this.machine && at) {
      // The table turns the pulled end to the tension head, the short way round.
      let by = (at.turn.to - at.turn.from) % (Math.PI * 2);
      if (by > Math.PI) by -= Math.PI * 2;
      if (by < -Math.PI) by += Math.PI * 2;
      this.pose(at.turn.from + by * MathUtils.smootherstep(part / TURN, 0, 1));
      const pull = at.grip ? MathUtils.smoothstep((part - PULL_FROM) / PULL_FOR, 0, 1) - MathUtils.smoothstep((part - RELEASE_FROM) / RELEASE_FOR, 0, 1) : 0;
      this.machine.pull(pull);
      if (at.grip) at.grip.visible = part >= PULL_FROM - 0.04 && part < RELEASE_FROM;
    }
    if (index !== this.beat) {
      this.beat = index;
      this.onBeat?.(index);
    }
    const s = this.shown[index];
    if (!s) return false;
    const drawn = this.machine ? MathUtils.smootherstep((part - DRAW_FROM) / DRAW_FOR, 0, 1) : MathUtils.smootherstep(local / (Math.min(length, 2 * HELD_BEAT_MS) * 0.72), 0, 1);
    const tangent = new Vector3();
    const q = new Quaternion();
    for (const f of s.flows) {
      f.tube.geometry.setDrawRange(0, Math.max(1, Math.round(drawn * f.segments)) * f.perSegment);
      const n = f.arrows.length;
      // The arrows run on along the string, in the string's own direction, behind the drawn end.
      const run = this.reduced ? 0 : ((t / 1000) * FLOW) / f.length;
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) / n + run) % 1;
        const a = f.arrows[i];
        a.visible = u <= drawn;
        if (!a.visible) continue;
        f.curve.getPointAt(u, a.position);
        f.curve.getTangentAt(u, tangent);
        a.quaternion.copy(q.setFromUnitVectors(UP, tangent));
        // Each arrow swells as it passes, so the flow reads at a glance.
        const swell = this.reduced ? 1 : 0.8 + 0.35 * Math.sin((u * n - run * n) * Math.PI);
        a.scale.setScalar(Math.max(0.6, swell));
      }
    }
    const tied = MathUtils.clamp((part - KNOT_FROM) / KNOT_FOR, 0, 1);
    for (const k of s.knots) k.tube.geometry.setDrawRange(0, Math.max(1, Math.round(tied * k.segments)) * k.perSegment);
    const pulse = this.reduced ? 0.5 : (t % PULSE_MS) / PULSE_MS;
    for (const r of s.rings) {
      if (camera) {
        camera.getWorldQuaternion(r.quaternion);
        r.quaternion.premultiply(this.root.getWorldQuaternion(q).invert());
      }
      if (r.userData.ripple) {
        r.scale.setScalar(1 + pulse * 1.6);
        (r.material as MeshBasicMaterial).opacity = this.reduced ? 0.4 : 1 - pulse;
      }
    }
    const tug = this.reduced ? 0 : Math.sin((t / 700) * Math.PI) * 0.5 + 0.5;
    for (const p of s.pulls) p.node.position.copy(p.base).addScaledVector(p.dir, tug * 0.009);
    this.onFrame?.();
    const moved = running || this.stale;
    this.stale = false;
    return moved;
  }

  private clear(): void {
    for (const c of [...this.node.children]) if (c !== this.machine?.table) c.removeFromParent();
    for (const b of this.built) {
      b.geometry.dispose();
      b.material?.dispose();
    }
    this.built = [];
    this.shown = [];
  }

  dispose(): void {
    this.clear();
    this.frameHits.clear();
    this.onBeat = null;
    this.onFrame = null;
    this.stand(null);
    this.node.removeFromParent();
    this.accent.dispose();
    this.inkMaterial.dispose();
    this.arrowMaterial.dispose();
    (this.frameParts[0]?.material as Material | undefined)?.dispose();
  }
}

const key = (l: LineRef) => `${l.axis}${l.index}`;
