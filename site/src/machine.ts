// A stringing machine, drawn plain: no maker's shape, no badge, nothing printed on it. Two parts.
// The table turns with the racquet and is built in racquet space: the turntable's beam under the
// frame, the mounts at the head and throat, the four side supports, the glide rails and the clamps.
// The stand does not turn and is built in the room's space, floor at y = 0: the base, the column
// and the tension head (a drum and a weighted bar, or a gripper on rails worked by a crank or a motor).
import { BoxGeometry, CylinderGeometry, Group, LatheGeometry, MathUtils, Mesh, MeshStandardMaterial, Quaternion, Vector2, Vector3, type BufferGeometry, type Object3D } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Clamps, Tensioner } from '../../src/stringing';

/** The string bed's height above the floor the machine stands on, metres. */
export const BED_HEIGHT = 0.3;
/** How far from the turntable's centre the tension head grips the string. */
export const GRIP_REACH = 0.3;
/** The deck's top, below the string bed. */
export const DECK_DROP = 0.085;
/** How far the gripper travels as it pulls. */
const TRAVEL = 0.03;
/** The glide rails a fixed clamp's base rides on: this far either side of the turntable's long axis. */
const RAIL = 0.05;

type V3 = [number, number, number];
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

/** Where the table meets the frame, in racquet space. */
export interface TablePlan {
  /** The middle of the string bed: the turntable's axis runs through it. */
  centre: Vector3;
  /** The string bed's plane. */
  z: number;
  /** Just inside the frame at 12 and 6 o'clock. */
  head: Vector3;
  throat: Vector3;
  /** On the outside of the frame, two each side. */
  sides: Vector3[];
}

export class Machine {
  /** Turns with the racquet: hang it on the racquet. */
  readonly table = new Group();
  /** Stands still: put it in the room. */
  readonly stand = new Group();
  private readonly made: BufferGeometry[] = [];
  /** Painted castings, brushed plate, polished steel, rubber and black plastic, and the anodised knobs. */
  private readonly body = new MeshStandardMaterial({ color: 0x3f444c, roughness: 0.62, metalness: 0.25 });
  private readonly plate = new MeshStandardMaterial({ color: 0x9a9fa6, roughness: 0.5, metalness: 0.6 });
  private readonly steel = new MeshStandardMaterial({ color: 0xd3d6da, roughness: 0.2, metalness: 1 });
  private readonly dark = new MeshStandardMaterial({ color: 0x1d1f23, roughness: 0.78, metalness: 0.05 });
  private readonly knobs = new MeshStandardMaterial({ color: 0x2c5f8f, roughness: 0.38, metalness: 0.7 });
  private readonly glass = new MeshStandardMaterial({ color: 0x0c1116, roughness: 0.12, metalness: 0.2, emissive: 0x16343a, emissiveIntensity: 0.9 });
  /** What moves as the head pulls. */
  private carriage: Object3D | null = null;
  private bar: Object3D | null = null;
  private crank: Object3D | null = null;
  private centreX = 0;
  private railY: [number, number] = [0, 0];

  constructor(plan: TablePlan, readonly tensioner: Tensioner, readonly clamps: Clamps = 'fixed') {
    this.table.name = 'machine_table';
    this.stand.name = 'machine_stand';
    this.buildTable(plan);
    this.buildStand();
    this.pull(0);
  }

  private part(g: BufferGeometry, material: MeshStandardMaterial, to: Object3D, name: string): Mesh {
    const m = new Mesh(g, material);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    this.made.push(g);
    to.add(m);
    return m;
  }

  /** A block with its edges eased. */
  private box(to: Object3D, material: MeshStandardMaterial, size: V3, at: V3, name = 'machine', ease = 0.0025): Mesh {
    const r = Math.min(ease, Math.min(...size) * 0.45);
    const m = this.part(r > 0.0004 ? new RoundedBoxGeometry(size[0], size[1], size[2], 3, r) : new BoxGeometry(...size), material, to, name);
    m.position.set(...at);
    return m;
  }

  /** A round bar from `a` to `b`. */
  private rod(to: Object3D, material: MeshStandardMaterial, a: Vector3, b: Vector3, r: number, name = 'machine', r2 = r): Mesh {
    const m = this.part(new CylinderGeometry(r2, r, a.distanceTo(b), 24), material, to, name);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize());
    return m;
  }

  /** A hand knob standing on `at`, its stem along `axis`: a waisted grip with a domed top. */
  private knob(to: Object3D, at: Vector3, axis: Vector3, r: number, name = 'machine_knob', material = this.knobs): Mesh {
    const h = r * 1.1;
    const profile = [[0, 0], [0.5, 0], [0.5, 0.25], [0.92, 0.32], [1, 0.45], [1, 0.8], [0.9, 0.95], [0.6, 1], [0, 1]].map(([x, y]) => new Vector2(x * r, y * h));
    const m = this.part(new LatheGeometry(profile, 20), material, to, name);
    m.position.copy(at);
    m.quaternion.setFromUnitVectors(Y, axis.clone().normalize());
    return m;
  }

  // ---------- the table (racquet space: the bed's plane is z, up is +z) ----------

  private buildTable({ centre, z, head, throat, sides }: TablePlan): void {
    const t = this.table;
    const deck = z - DECK_DROP;
    const long = head.y - throat.y;
    const mid = (head.y + throat.y) / 2;
    this.centreX = centre.x;
    this.railY = [throat.y - 0.03, head.y + 0.03];
    // The turntable: a beam under the racquet's long axis, arms across it for the side supports,
    // and the boss it turns on.
    this.box(t, this.plate, [0.074, long + 0.13, 0.016], [centre.x, mid, deck - 0.008], 'machine_deck', 0.004);
    const reach = Math.max(...sides.map((s) => Math.abs(s.x - centre.x))) + 0.045;
    for (const y of [...new Set(sides.map((s) => Number(s.y.toFixed(4))))]) this.box(t, this.plate, [reach * 2, 0.036, 0.014], [centre.x, y, deck - 0.007], 'machine_deck', 0.004);
    this.rod(t, this.dark, new Vector3(centre.x, centre.y, deck - 0.03), new Vector3(centre.x, centre.y, deck - 0.016), 0.05, 'machine_deck').rotation.set(Math.PI / 2, 0, 0);
    if (this.clamps === 'fixed') {
      // Fixed clamps ride two glide rails, one each side of the long axis.
      for (const sx of [-1, 1]) {
        const x = centre.x + sx * RAIL;
        this.rod(t, this.steel, new Vector3(x, this.railY[0], deck + 0.011), new Vector3(x, this.railY[1], deck + 0.011), 0.005, 'machine_rail');
        for (const y of this.railY) this.box(t, this.dark, [0.018, 0.014, 0.022], [x, y, deck + 0.009], 'machine_rail');
      }
    }
    // The mounts at 12 and 6: a blade thin enough to stand between the two centre mains, a rest
    // against the inside of the frame and a hold-down over it, on a block that locks to the beam.
    for (const [p, out] of [[head, 1], [throat, -1]] as const) {
      this.box(t, this.body, [0.036, 0.042, 0.048], [p.x, p.y - out * 0.026, deck + 0.024], 'machine_post', 0.005);
      this.box(t, this.steel, [0.005, 0.014, DECK_DROP + 0.004], [p.x, p.y - out * 0.008, deck + (DECK_DROP + 0.004) / 2], 'machine_post', 0.0015);
      this.box(t, this.dark, [0.012, 0.005, 0.026], [p.x, p.y - out * 0.0035, z], 'machine_post', 0.002);
      this.box(t, this.dark, [0.014, 0.036, 0.005], [p.x, p.y + out * 0.008, z + 0.0145], 'machine_post', 0.002);
      this.knob(t, new Vector3(p.x, p.y - out * 0.008, z + 0.017), Z, 0.008);
      this.knob(t, new Vector3(p.x + 0.018, p.y - out * 0.026, deck + 0.028), X, 0.011);
    }
    // The side supports: a padded cradle against the outside of the frame, on a post, with the
    // knob that brings it in.
    for (const s of sides) {
      const out = Math.sign(s.x - centre.x) || 1;
      const px = s.x + out * 0.022;
      this.box(t, this.body, [0.034, 0.038, 0.022], [px, s.y, deck + 0.011], 'machine_support', 0.004);
      this.rod(t, this.steel, new Vector3(px, s.y, deck + 0.02), new Vector3(px, s.y, z + 0.01), 0.007, 'machine_support');
      this.box(t, this.body, [0.026, 0.022, 0.018], [s.x + out * 0.016, s.y, z], 'machine_support', 0.004);
      this.box(t, this.dark, [0.006, 0.032, 0.026], [s.x + out * 0.003, s.y, z], 'machine_support', 0.0025);
      this.knob(t, new Vector3(s.x + out * 0.029, s.y, z), new Vector3(out, 0, 0), 0.01);
    }
  }

  /**
   * A clamp holding a string at `at` (racquet space). `across` points across the strings it works
   * on. A fixed clamp stands on a base that rides a glide rail, its two jaws lying along the
   * string; a flying one hangs across the two strings it holds, `beside` being the other.
   */
  clamp(kind: Clamps, at: Vector3, across: Vector3, z: number, beside: Vector3 | null): Group {
    const g = new Group();
    g.name = 'machine_clamp';
    const turn = Math.atan2(across.y, across.x);
    if (kind === 'fixed' || !beside) {
      const deck = z - DECK_DROP;
      const foot = deck - z + 0.022;
      // The head: two jaws either side of the string, long the way the string runs, and the lever that closes them.
      for (const side of [-1, 1]) this.box(g, this.steel, [0.0024, 0.028, 0.013], [side * 0.0023, 0, 0.0005], 'machine_clamp', 0.0008);
      this.box(g, this.dark, [0.012, 0.024, 0.011], [0, 0, -0.011], 'machine_clamp', 0.002);
      this.rod(g, this.dark, new Vector3(0, -0.012, -0.012), new Vector3(0, -0.036, -0.024), 0.0028, 'machine_clamp');
      this.knob(g, new Vector3(0, -0.036, -0.024), new Vector3(0, -1, -0.5), 0.0055);
      this.rod(g, this.steel, new Vector3(0, 0, foot), new Vector3(0, 0, -0.016), 0.0045, 'machine_clamp');
      // The base: it swings on an arm from a slider on the nearer rail, and a lever locks it.
      const rail = new Vector3(this.centreX + (at.x >= this.centreX ? 1 : -1) * RAIL - at.x, MathUtils.clamp(at.y, this.railY[0] + 0.02, this.railY[1] - 0.02) - at.y, 0)
        .applyAxisAngle(Z, -turn)
        .setZ(foot - 0.011);
      this.rod(g, this.body, new Vector3(0, 0, foot - 0.02), new Vector3(0, 0, foot), 0.013, 'machine_clamp', 0.011).rotation.set(Math.PI / 2, 0, 0);
      this.rod(g, this.dark, new Vector3(0, 0, foot - 0.011), rail, 0.0055, 'machine_clamp');
      const slider = this.box(g, this.body, [0.026, 0.034, 0.022], [rail.x, rail.y, rail.z], 'machine_clamp', 0.004);
      slider.rotation.z = -turn;
      this.knob(g, rail.clone().setZ(rail.z + 0.011), Z, 0.007);
      g.position.set(at.x, at.y, z);
    } else {
      // Two jaw bars across both strings, one under and one over, and the two handles that are squeezed to open them.
      const mid = at.clone().add(beside).multiplyScalar(0.5);
      const span = at.distanceTo(beside) + 0.014;
      for (const dz of [-0.0042, 0.0042]) this.box(g, this.steel, [span, 0.018, 0.0045], [0, 0, dz], 'machine_clamp', 0.0015);
      this.box(g, this.dark, [0.012, 0.02, 0.014], [0, 0, 0.012], 'machine_clamp', 0.003);
      for (const side of [-1, 1]) {
        this.rod(g, this.steel, new Vector3(0, side * 0.004, 0.016), new Vector3(0, side * 0.02, 0.05), 0.0028, 'machine_clamp');
        this.rod(g, this.dark, new Vector3(0, side * 0.0115, 0.032), new Vector3(0, side * 0.021, 0.052), 0.0042, 'machine_clamp');
      }
      this.knob(g, new Vector3(span / 2 - 0.004, 0, 0.0065), Z, 0.0045);
      g.position.set(mid.x, mid.y, z);
    }
    g.rotation.z = turn;
    return g;
  }

  // ---------- the stand (room space: the floor is y = 0, the bed's plane y = BED_HEIGHT) ----------

  private buildStand(): void {
    const s = this.stand;
    const h = BED_HEIGHT;
    const deck = h - DECK_DROP - 0.03; // the underside of the turntable's boss
    const top = 0.04; // of the base
    this.box(s, this.body, [0.78, 0.032, 0.27], [0.2, top - 0.016, 0], 'machine_base', 0.009);
    for (const fx of [-0.14, 0.54]) for (const fz of [-0.1, 0.1]) this.rod(s, this.dark, new Vector3(fx, 0, fz), new Vector3(fx, 0.008, fz), 0.02, 'machine_base');
    // A tray for the tools, let into the base on the stringer's side.
    this.box(s, this.dark, [0.17, 0.004, 0.075], [0.13, top + 0.001, 0.08], 'machine_tray', 0.002);
    for (const [dx, dz, w, d] of [[0, -0.039, 0.176, 0.004], [0, 0.039, 0.176, 0.004], [-0.086, 0, 0.004, 0.08], [0.086, 0, 0.004, 0.08]]) this.box(s, this.plate, [w, 0.008, d], [0.13 + dx, top + 0.004, 0.08 + dz], 'machine_tray', 0.0015);
    // The column the turntable turns on, and the knob that locks it.
    this.rod(s, this.dark, new Vector3(0, top, 0), new Vector3(0, top + 0.016, 0), 0.046, 'machine_column', 0.04);
    this.rod(s, this.steel, new Vector3(0, top + 0.016, 0), new Vector3(0, deck - 0.024, 0), 0.026, 'machine_column');
    this.rod(s, this.dark, new Vector3(0, deck - 0.024, 0), new Vector3(0, deck, 0), 0.044, 'machine_hub', 0.05);
    this.knob(s, new Vector3(0, deck - 0.012, 0.047), Z, 0.012);
    const x = GRIP_REACH;
    if (this.tensioner === 'drop-weight') {
      // A drum the string winds onto, turned by a bar with a weight that slides along it.
      this.box(s, this.body, [0.074, h - 0.105, 0.094], [x + 0.05, top + (h - 0.105) / 2 - 0.002, 0], 'machine_tower', 0.008);
      const axle = h - 0.034;
      for (const side of [-1, 1]) this.box(s, this.plate, [0.05, 0.062, 0.007], [x + 0.05, axle - 0.006, side * 0.032], 'machine_tower', 0.003);
      const pivot = new Group();
      pivot.position.set(x + 0.05, axle, 0);
      s.add(pivot);
      this.rod(pivot, this.dark, new Vector3(0, 0, -0.022), new Vector3(0, 0, 0.022), 0.03, 'machine_drum');
      for (const side of [-1, 1]) this.rod(pivot, this.steel, new Vector3(0, 0, side * 0.022), new Vector3(0, 0, side * 0.0255), 0.0335, 'machine_drum');
      // The gripper rides the drum: at tension it has come over the top, the string lying on the drum behind it.
      for (const side of [-1, 1]) this.box(pivot, this.steel, [0.024, 0.012, 0.0038], [0.02, 0.031, side * 0.0042], 'machine_gripper', 0.001);
      this.box(pivot, this.plate, [0.03, 0.008, 0.026], [0.02, 0.0245, 0], 'machine_gripper', 0.002);
      this.rod(pivot, this.steel, new Vector3(0, 0, 0.0255), new Vector3(0, 0, 0.062), 0.009, 'machine_bar');
      this.rod(pivot, this.dark, new Vector3(0, 0, 0.036), new Vector3(0, 0, 0.05), 0.024, 'machine_bar');
      this.rod(pivot, this.steel, new Vector3(0, 0, 0.043), new Vector3(0.43, 0, 0.043), 0.0065, 'machine_bar');
      for (let i = 0; i < 9; i++) this.rod(pivot, this.dark, new Vector3(0.1 + i * 0.03, 0, 0.043), new Vector3(0.1015 + i * 0.03, 0, 0.043), 0.0071, 'machine_bar');
      this.rod(pivot, this.dark, new Vector3(0.43, 0, 0.043), new Vector3(0.444, 0, 0.043), 0.0095, 'machine_bar');
      this.rod(pivot, this.dark, new Vector3(0.235, 0, 0.043), new Vector3(0.315, 0, 0.043), 0.031, 'machine_weight');
      for (const end of [0.229, 0.315]) this.rod(pivot, this.dark, new Vector3(end, 0, 0.043), new Vector3(end + 0.006, 0, 0.043), end < 0.3 ? 0.031 : 0.024, 'machine_weight', end < 0.3 ? 0.024 : 0.031);
      this.knob(pivot, new Vector3(0.275, 0.03, 0.043), Y, 0.009);
      this.bar = pivot;
      return;
    }
    // A gripper on a carriage that runs along two rails, away from the racquet.
    const electronic = this.tensioner === 'electronic';
    const far = x + (electronic ? 0.13 : 0.25);
    const rails = h - 0.04;
    this.box(s, this.body, [0.094, rails - 0.026 - top, 0.1], [x + 0.14, top + (rails - 0.026 - top) / 2 - 0.002, 0], 'machine_tower', 0.008);
    this.box(s, this.plate, [far - x + 0.07, 0.012, 0.074], [(x - 0.035 + far + 0.035) / 2, rails - 0.022, 0], 'machine_rail', 0.003);
    for (const side of [-1, 1]) this.rod(s, this.steel, new Vector3(x - 0.03, rails, side * 0.021), new Vector3(far, rails, side * 0.021), 0.006, 'machine_rail');
    for (const end of [x - 0.03, far]) this.box(s, this.dark, [0.014, 0.03, 0.07], [end, rails - 0.003, 0], 'machine_rail', 0.003);
    const carriage = new Group();
    carriage.position.set(x, h, 0);
    s.add(carriage);
    this.box(carriage, this.dark, [0.05, 0.03, 0.066], [0.03, -0.04, 0], 'machine_gripper', 0.004);
    this.box(carriage, this.body, [0.034, 0.016, 0.024], [0.03, -0.018, 0], 'machine_gripper', 0.003);
    // The jaws stand either side of the string, which lies in them at the bed's height.
    for (const side of [-1, 1]) this.box(carriage, this.steel, [0.036, 0.018, 0.0042], [0.03, -0.001, side * 0.0044], 'machine_gripper', 0.001);
    this.knob(carriage, new Vector3(0.03, -0.014, 0.012), Z, 0.007);
    this.carriage = carriage;
    if (!electronic) {
      // A lockout: the spring that sets the tension rides behind the gripper with its dial towards
      // the stringer, and the crank at the far end winds the carriage back until the spring trips the lock.
      this.rod(carriage, this.body, new Vector3(0.058, -0.014, 0), new Vector3(0.14, -0.014, 0), 0.02, 'machine_spring');
      this.rod(carriage, this.plate, new Vector3(0.099, -0.014, 0.019), new Vector3(0.099, -0.014, 0.024), 0.019, 'machine_dial');
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.15 + (0.7 * i) / 8);
        this.box(carriage, this.dark, [0.0012, 0.004, 0.0006], [0.099 - Math.cos(a) * 0.0145, -0.014 + Math.sin(a) * 0.0145, 0.0243], 'machine_dial', 0).rotation.z = Math.PI / 2 - a;
      }
      this.box(carriage, this.knobs, [0.0016, 0.013, 0.0008], [0.099 + 0.004, -0.014 + 0.005, 0.0246], 'machine_dial', 0).rotation.z = -0.65;
      this.knob(carriage, new Vector3(0.14, -0.014, 0), X, 0.012);
      this.rod(carriage, this.dark, new Vector3(0.075, 0.004, 0), new Vector3(0.06, 0.026, 0), 0.003, 'machine_lock');
      this.knob(carriage, new Vector3(0.06, 0.026, 0), new Vector3(-0.5, 1, 0), 0.006, 'machine_lock', this.dark);
      const crank = new Group();
      crank.position.set(far + 0.007, rails - 0.003, 0);
      s.add(crank);
      this.rod(crank, this.dark, new Vector3(0, 0, 0), new Vector3(0.022, 0, 0), 0.017, 'machine_crank');
      this.box(crank, this.steel, [0.008, 0.096, 0.016], [0.018, 0.036, 0], 'machine_crank', 0.003);
      this.rod(crank, this.steel, new Vector3(0.02, 0.076, 0), new Vector3(0.03, 0.076, 0), 0.004, 'machine_crank');
      this.rod(crank, this.dark, new Vector3(0.03, 0.076, 0), new Vector3(0.078, 0.076, 0), 0.0095, 'machine_crank', 0.0085);
      this.crank = crank;
    } else {
      // The motor's housing, with a sloped panel towards whoever is stringing: a dark display, a
      // dial for the tension and three plain buttons.
      this.box(s, this.body, [0.16, 0.09, 0.16], [far + 0.09, rails - 0.012, 0], 'machine_housing', 0.012);
      const panel = new Group();
      panel.position.set(far + 0.09, rails + 0.036, 0.052);
      panel.rotation.x = 0.55;
      s.add(panel);
      this.box(panel, this.dark, [0.13, 0.008, 0.07], [0, 0, 0], 'machine_panel', 0.003);
      this.box(panel, this.glass, [0.056, 0.002, 0.026], [-0.03, 0.0045, -0.012], 'machine_panel', 0.0008);
      for (let i = 0; i < 3; i++) this.rod(panel, this.plate, new Vector3(-0.048 + i * 0.018, 0.004, 0.02), new Vector3(-0.048 + i * 0.018, 0.0075, 0.02), 0.0058, 'machine_button');
      this.knob(panel, new Vector3(0.036, 0.004, 0.002), Y, 0.013);
    }
  }

  /** Where the tension head takes hold of the string, in the room. */
  get grip(): Vector3 {
    return new Vector3(GRIP_REACH, BED_HEIGHT, 0);
  }

  /**
   * Where a string in the tension head is drawn to: on through the jaws of a gripper on rails, so
   * it is still in them when they have run back; or onto the top of a drum.
   */
  get tail(): Vector3 {
    return this.tensioner === 'drop-weight' ? new Vector3(GRIP_REACH + 0.05, BED_HEIGHT - 0.004, 0) : new Vector3(GRIP_REACH + 0.09, BED_HEIGHT, 0);
  }

  /** The tension head at rest (0) through to holding full tension (1). */
  pull(u: number): void {
    const t = MathUtils.clamp(u, 0, 1);
    if (this.carriage) this.carriage.position.x = GRIP_REACH + t * TRAVEL;
    // The bar stands up at rest and floats level at tension.
    if (this.bar) this.bar.rotation.z = MathUtils.lerp(1.15, 0, t);
    if (this.crank) this.crank.rotation.x = t * Math.PI * 4;
  }

  dispose(): void {
    this.table.removeFromParent();
    this.stand.removeFromParent();
    for (const g of this.made) g.dispose();
    for (const m of [this.body, this.plate, this.steel, this.dark, this.knobs, this.glass]) m.dispose();
  }
}
