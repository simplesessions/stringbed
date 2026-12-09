import { describe, expect, test } from 'bun:test';
import { Mesh, Vector3 } from 'three';
import { BED_HEIGHT, GRIP_REACH, Machine, type TablePlan } from '../../site/src/machine';
import type { Clamps, Tensioner } from '../../src/stringing';

const plan: TablePlan = {
  centre: new Vector3(0, 0.52, 0),
  z: 0,
  head: new Vector3(0, 0.68, 0),
  throat: new Vector3(0, 0.36, 0),
  sides: [new Vector3(-0.13, 0.6, 0), new Vector3(0.13, 0.6, 0), new Vector3(-0.13, 0.44, 0), new Vector3(0.13, 0.44, 0)],
};
const names = (m: Machine): string[] => {
  const out: string[] = [];
  for (const g of [m.table, m.stand]) g.traverse((o) => void (o instanceof Mesh && out.push(o.name)));
  return out;
};

describe('the stringing machine', () => {
  for (const tensioner of ['drop-weight', 'crank', 'electronic'] as Tensioner[]) {
    for (const clamps of ['fixed', 'flying'] as Clamps[]) {
      test(`${tensioner}, ${clamps} clamps: its own head, and every part named machine_*`, () => {
        const m = new Machine(plan, tensioner, clamps);
        const n = names(m);
        expect(n.every((x) => x.startsWith('machine'))).toBe(true);
        expect(n.includes('machine_weight')).toBe(tensioner === 'drop-weight');
        expect(n.includes('machine_crank')).toBe(tensioner === 'crank');
        expect(n.includes('machine_panel')).toBe(tensioner === 'electronic');
        // Only fixed clamps need the turntable's glide rails.
        expect(m.table.getObjectByName('machine_rail') !== undefined).toBe(clamps === 'fixed');
        // The string is drawn to the head at the bed's height, beyond where it is gripped.
        expect(m.tail.x).toBeGreaterThan(GRIP_REACH);
        expect(Math.abs(m.tail.y - BED_HEIGHT)).toBeLessThan(0.006);
        m.dispose();
      });
    }
  }

  test('pulling moves the head, and letting go puts it back', () => {
    const drop = new Machine(plan, 'drop-weight');
    const bar = drop.stand.getObjectByName('machine_weight')!.parent!;
    expect(bar.rotation.z).toBeGreaterThan(1); // raised at rest
    drop.pull(1);
    expect(bar.rotation.z).toBe(0); // level at tension
    drop.pull(0);
    expect(bar.rotation.z).toBeGreaterThan(1);
    const crank = new Machine(plan, 'crank');
    const carriage = crank.stand.getObjectByName('machine_gripper')!.parent!;
    const rest = carriage.position.x;
    crank.pull(1);
    expect(carriage.position.x).toBeGreaterThan(rest + 0.02);
    crank.pull(0);
    expect(carriage.position.x).toBe(rest);
  });

  test('a fixed clamp stands on the deck; a flying clamp hangs on its two strings', () => {
    const m = new Machine(plan, 'crank');
    const low = (kind: Clamps) => {
      const g = m.clamp(kind, new Vector3(0.01, 0.66, 0), new Vector3(1, 0, 0), 0, new Vector3(0.02, 0.66, 0));
      let z = Infinity;
      g.updateMatrixWorld(true);
      g.traverse((o) => { if (o instanceof Mesh) { o.geometry.computeBoundingBox(); z = Math.min(z, o.geometry.boundingBox!.clone().applyMatrix4(o.matrixWorld).min.z); } });
      return z;
    };
    expect(low('fixed')).toBeLessThan(-0.06);
    expect(low('flying')).toBeGreaterThan(-0.01);
  });
});
