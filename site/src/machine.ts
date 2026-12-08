// A stringing machine, drawn plain: no maker's shape, no badge, nothing printed on it. Two parts.
// The table turns with the racquet and is built in racquet space: the deck under the frame, the
// posts at the head and throat, the four side supports and the clamps. The stand does not turn and
// is built in the room's space, floor at y = 0: the base, the column and the tension head.
import { BoxGeometry, CylinderGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, Vector3, type BufferGeometry, type Object3D } from 'three';
import type { Clamps, Tensioner } from '../../src/stringing';

/** The string bed's height above the floor the machine stands on, metres. */
export const BED_HEIGHT = 0.3;
/** How far from the turntable's centre the tension head grips the string. */
export const GRIP_REACH = 0.3;
/** The deck's top, below the string bed. */
export const DECK_DROP = 0.085;
/** How far the gripper travels as it pulls. */
const TRAVEL = 0.03;

const BODY = 0x5b5f66;
const DARK = 0x2a2c30;
const STEEL = 0xa9adb3;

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
  private readonly body = new MeshStandardMaterial({ color: BODY, roughness: 0.6, metalness: 0.35 });
  private readonly dark = new MeshStandardMaterial({ color: DARK, roughness: 0.5, metalness: 0.3 });
  private readonly steel = new MeshStandardMaterial({ color: STEEL, roughness: 0.35, metalness: 0.8 });
  /** What moves as the head pulls. */
  private carriage: Object3D | null = null;
  private bar: Object3D | null = null;
  private crank: Object3D | null = null;

  constructor(plan: TablePlan, readonly tensioner: Tensioner) {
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

  private box(to: Object3D, material: MeshStandardMaterial, size: [number, number, number], at: [number, number, number], name = 'machine'): Mesh {
    const m = this.part(new BoxGeometry(...size), material, to, name);
    m.position.set(...at);
    return m;
  }

  /** A round bar from `a` to `b`. */
  private rod(to: Object3D, material: MeshStandardMaterial, a: Vector3, b: Vector3, r: number, name = 'machine'): Mesh {
    const m = this.part(new CylinderGeometry(r, r, a.distanceTo(b), 16), material, to, name);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), b.clone().sub(a).normalize());
    return m;
  }

  // ---------- the table (racquet space: the bed's plane is z, up is +z) ----------

  private buildTable({ centre, z, head, throat, sides }: TablePlan): void {
    const t = this.table;
    const deck = z - DECK_DROP;
    const long = head.y - throat.y;
    // The deck: a bar under the racquet's long axis, and one across it for the side supports.
    this.box(t, this.body, [0.06, long + 0.07, 0.014], [centre.x, (head.y + throat.y) / 2, deck - 0.007], 'machine_deck');
    const reach = Math.max(...sides.map((s) => Math.abs(s.x - centre.x))) + 0.03;
    for (const y of [...new Set(sides.map((s) => Number(s.y.toFixed(4))))]) this.box(t, this.body, [reach * 2, 0.03, 0.012], [centre.x, y, deck - 0.006], 'machine_deck');
    // The posts at 12 and 6: narrow enough to stand between the two centre mains, with a hold-down over the frame.
    for (const [p, out] of [[head, 1], [throat, -1]] as const) {
      this.box(t, this.dark, [0.006, 0.012, DECK_DROP + 0.004], [p.x, p.y - out * 0.006, deck + (DECK_DROP + 0.004) / 2], 'machine_post');
      this.box(t, this.body, [0.028, 0.03, 0.03], [p.x, p.y - out * 0.012, deck + 0.015], 'machine_post');
      this.box(t, this.dark, [0.014, 0.034, 0.004], [p.x, p.y + out * 0.008, z + 0.0145], 'machine_post');
    }
    // The side supports: a pad against the outside of the frame on a post up from the deck.
    for (const s of sides) {
      const out = Math.sign(s.x - centre.x) || 1;
      this.box(t, this.dark, [0.008, 0.026, 0.024], [s.x + out * 0.004, s.y, z], 'machine_support');
      this.rod(t, this.steel, new Vector3(s.x + out * 0.014, s.y, deck), new Vector3(s.x + out * 0.014, s.y, z + 0.006), 0.006, 'machine_support');
      this.box(t, this.body, [0.014, 0.012, 0.012], [s.x + out * 0.009, s.y, z], 'machine_support');
    }
  }

  /**
   * A clamp holding a string at `at` (racquet space), its jaws along `along`. A fixed clamp stands
   * on the deck; a flying one hangs on the two strings it holds, `beside` being the other.
   */
  clamp(kind: Clamps, at: Vector3, along: Vector3, z: number, beside: Vector3 | null): Group {
    const g = new Group();
    g.name = 'machine_clamp';
    const turn = Math.atan2(along.y, along.x);
    if (kind === 'fixed' || !beside) {
      const deck = z - DECK_DROP;
      this.box(g, this.dark, [0.022, 0.007, 0.014], [0, 0, 0.001], 'machine_clamp');
      this.rod(g, this.steel, new Vector3(0, 0, deck - z), new Vector3(0, 0, -0.006), 0.0045, 'machine_clamp');
      const base = this.part(new CylinderGeometry(0.017, 0.019, 0.014, 24), this.body, g, 'machine_clamp');
      base.rotation.x = Math.PI / 2;
      base.position.z = deck - z + 0.007;
      g.position.set(at.x, at.y, z);
    } else {
      // Over both strings, with a little handle standing up from it.
      const mid = at.clone().add(beside).multiplyScalar(0.5);
      const span = at.distanceTo(beside) + 0.008;
      this.box(g, this.dark, [0.02, span, 0.008], [0, 0, 0.001], 'machine_clamp');
      this.box(g, this.steel, [0.008, 0.008, 0.022], [0, 0, 0.014], 'machine_clamp');
      g.position.set(mid.x, mid.y, z);
    }
    g.rotation.z = turn;
    return g;
  }

  // ---------- the stand (room space: the floor is y = 0, the bed's plane y = BED_HEIGHT) ----------

  private buildStand(): void {
    const s = this.stand;
    const h = BED_HEIGHT;
    const deck = h - DECK_DROP - 0.014;
    this.box(s, this.body, [0.7, 0.024, 0.2], [0.2, 0.012, 0], 'machine_base');
    this.rod(s, this.steel, new Vector3(0, 0.028, 0), new Vector3(0, deck - 0.012, 0), 0.026, 'machine_column');
    this.rod(s, this.dark, new Vector3(0, deck - 0.014, 0), new Vector3(0, deck, 0), 0.052, 'machine_hub');
    const x = GRIP_REACH;
    if (this.tensioner === 'drop-weight') {
      // A drum the string winds onto, turned by a bar with a weight on it.
      this.box(s, this.body, [0.06, h - 0.07, 0.07], [x + 0.05, (h - 0.07) / 2 + 0.014, 0], 'machine_tower');
      const pivot = new Group();
      pivot.position.set(x + 0.05, h - 0.034, 0);
      s.add(pivot);
      const drum = this.part(new CylinderGeometry(0.03, 0.03, 0.05, 28), this.dark, pivot, 'machine_drum');
      drum.rotation.x = Math.PI / 2;
      this.box(pivot, this.steel, [0.03, 0.01, 0.026], [-0.016, 0.031, 0], 'machine_gripper');
      this.rod(pivot, this.steel, new Vector3(0, 0, 0.034), new Vector3(0.4, 0, 0.034), 0.006, 'machine_bar');
      const weight = this.part(new CylinderGeometry(0.03, 0.03, 0.075, 24), this.dark, pivot, 'machine_weight');
      weight.rotation.z = Math.PI / 2;
      weight.position.set(0.27, 0, 0.034);
      this.bar = pivot;
      return;
    }
    // A gripper on a carriage that runs along a rail, away from the racquet.
    this.box(s, this.body, [0.07, h - 0.075, 0.08], [x + 0.13, (h - 0.075) / 2 + 0.014, 0], 'machine_tower');
    this.box(s, this.steel, [0.27, 0.022, 0.044], [x + 0.1, h - 0.05, 0], 'machine_rail');
    const carriage = new Group();
    carriage.position.set(x, h, 0);
    s.add(carriage);
    this.box(carriage, this.dark, [0.04, 0.032, 0.05], [0.008, -0.023, 0], 'machine_gripper');
    for (const side of [-1, 1]) this.box(carriage, this.steel, [0.034, 0.014, 0.005], [0.008, -0.002, side * 0.005], 'machine_gripper');
    this.carriage = carriage;
    if (this.tensioner === 'crank') {
      // The crank at the far end of the rail: an arm and a knob, turned by hand.
      const crank = new Group();
      crank.position.set(x + 0.245, h - 0.05, 0);
      s.add(crank);
      const hub = this.part(new CylinderGeometry(0.016, 0.016, 0.02, 20), this.dark, crank, 'machine_crank');
      hub.rotation.z = Math.PI / 2;
      this.rod(crank, this.steel, new Vector3(0.012, 0, 0), new Vector3(0.012, 0.075, 0), 0.005, 'machine_crank');
      this.rod(crank, this.dark, new Vector3(0.012, 0.075, 0), new Vector3(0.05, 0.075, 0), 0.008, 'machine_crank');
      this.crank = crank;
    } else {
      // The motor's housing, with a sloped face and two plain buttons towards whoever is stringing.
      this.box(s, this.body, [0.13, 0.075, 0.13], [x + 0.19, h - 0.05, 0], 'machine_housing');
      const face = this.box(s, this.dark, [0.1, 0.004, 0.05], [x + 0.19, h - 0.004, 0.05], 'machine_panel');
      face.rotation.x = 0.5;
      for (const dx of [-0.02, 0.02]) {
        const b = this.part(new CylinderGeometry(0.008, 0.008, 0.006, 16), this.steel, s, 'machine_button');
        b.rotation.x = 0.5;
        b.position.set(x + 0.19 + dx, h - 0.001, 0.052);
      }
    }
  }

  /** Where the tension head grips the string, in the room. */
  get grip(): Vector3 {
    return new Vector3(GRIP_REACH, BED_HEIGHT, 0);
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
    this.body.dispose();
    this.dark.dispose();
    this.steel.dispose();
  }
}
