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
import { beatMs, type Beat, type EndRef, type LineRef, type Mark, type Pull, type Step, type View } from '../../src/stringing';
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
export type Shot = { kind: 'whole' } | { kind: 'box'; box: Box3; from: Vector3 };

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
}

/** The two kinds of string on the bed; the racquet's stock string when the visitor chose none. */
export interface Strands {
  mains: Strand;
  crosses: Strand;
}
export interface ShowOptions {
  reduced: boolean;
  strands?: Strands | null;
}
/** The pause at the end of a step before its beats play again, ms. */
const LOOP_HOLD = 1600;

export class GuideScene implements Overlay {
  readonly node = new Group();
  readonly hides = ['strings_mains', 'strings_crosses'];
  private readonly frameParts: Mesh[] = [];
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
  private beatLength = 1000;
  private started = 0;
  private reduced = false;
  private strands: Strands;
  /** Told each time another beat starts playing. */
  onBeat: ((index: number) => void) | null = null;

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
  private hits(origin: Vector3, dir: Vector3, far: number): number[] {
    const ray = new Raycaster(origin, dir.clone().normalize(), 0, far);
    return ray.intersectObjects(this.frameParts, false).map((h) => h.distance).sort((a, b) => a - b);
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

  // ---------- the camera ----------

  /** Where to look for a step. */
  shot(view: View): Shot {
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
        return { kind: 'box', box, from: new Vector3(0.12, 0.06, 1) };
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
        return { kind: 'box', box, from: new Vector3(out.x * 0.35, out.y * 0.35 + 0.06, 1) };
      }
      case 'lines': {
        for (const l of view.lines) for (const end of ['from', 'to'] as const) box.expandByPoint(this.holeOutside({ ...l, end }));
        box.expandByScalar(0.008);
        pad(0.15);
        const across = view.lines.every((l) => l.axis === 'crosses');
        // Seen from below, a cross's weave over and under the mains shows as a wave.
        return { kind: 'box', box, from: across ? new Vector3(0.1, -0.32, 1) : new Vector3(0.28, 0.1, 1) };
      }
    }
  }

  // ---------- drawing a step ----------

  show(step: Step, { reduced, strands = null }: ShowOptions): void {
    this.clear();
    this.reduced = reduced;
    this.strands = strands ?? this.stockStrands;
    this.started = performance.now();
    this.beat = -1;
    this.beatLength = beatMs(step.beats.length);
    // Strings already in, as strung.
    const already = this.strung(step.strung);
    if (already) this.node.add(already);
    for (const b of step.beats) this.shown.push(this.beatOf(b));
    for (const s of this.shown) this.node.add(s.live, s.done);
    this.tick(this.started, null);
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

  private beatOf(b: Beat): Shown {
    const shown: Shown = { live: new Group(), done: new Group(), flows: [], rings: [], pulls: [] };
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
      this.pullArrow({ ...l, end }, shown);
    }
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
    const pts = met.map((m, i) => new Vector3(m.at, l.at, zc + ((i % 2 === 0) === (p.over ?? true) ? amp : -amp)));
    return p.start === 'from' ? pts : pts.reverse();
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
      this.shared(m.at, shown);
      return;
    }
    const at = this.holeOutside(m.kind === 'tie' ? m.into : m.at);
    // A tie-off hole is a shared one, and the step marks it so: no second ring over it.
    if (m.kind === 'hole') this.ring(at, 0.005, shown);
    if (m.kind === 'tie') {
      // The knot itself: a small fat lump of string round the anchor, just past the hole.
      const g = new CylinderGeometry(0.0022, 0.0022, 0.006, 10);
      const k = this.put(new Mesh(g, this.accent), g, undefined, true);
      const past = at.clone().sub(this.holeOutside(m.at)).setZ(0).normalize();
      k.position.copy(at).addScaledVector(past, 0.0105);
      k.quaternion.setFromUnitVectors(UP, m.at.axis === 'mains' ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0));
      shown.live.add(k);
      // From the last string's end, round to the tie-off hole.
      const from = this.holeOutside(m.at);
      this.trace([from, from.clone().add(at).multiplyScalar(0.5).addScaledVector(this.outward(m.at), 0.004), at], this.radius(m.at.axis), 1, shown);
    }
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
    const n = this.shown.length;
    if (this.reduced || n === 0) return { index: n - 1, local: Infinity };
    const loop = n * this.beatLength + LOOP_HOLD;
    const at = t % loop;
    const index = Math.min(n - 1, Math.floor(at / this.beatLength));
    return { index, local: at - index * this.beatLength };
  }

  tick(now: number, camera: Camera | null): boolean {
    const t = now - this.started;
    const { index, local } = this.playing(t);
    this.shown.forEach((s, i) => {
      s.live.visible = i === index;
      s.done.visible = i < index;
    });
    if (index !== this.beat) {
      this.beat = index;
      this.onBeat?.(index);
    }
    const s = this.shown[index];
    if (!s) return false;
    const drawn = this.reduced ? 1 : MathUtils.smootherstep(local / (this.beatLength * 0.72), 0, 1);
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
    return !this.reduced || t < 50;
  }

  private clear(): void {
    for (const c of [...this.node.children]) c.removeFromParent();
    for (const b of this.built) {
      b.geometry.dispose();
      b.material?.dispose();
    }
    this.built = [];
    this.shown = [];
  }

  dispose(): void {
    this.clear();
    this.onBeat = null;
    this.node.removeFromParent();
    this.accent.dispose();
    this.arrowMaterial.dispose();
    (this.frameParts[0]?.material as Material | undefined)?.dispose();
  }
}

const key = (l: LineRef) => `${l.axis}${l.index}`;
