import { test, expect } from 'bun:test';
import { Box3, Vector3, type Mesh, type TubeGeometry } from 'three';
import { bedLines } from '../../src/restring';
import { stringingSteps } from '../../src/stringing';
import { GuideScene } from '../../site/src/guide-scene';
import { catalog, load } from '../models';

// One file for each pattern, and every step of its guide drawn on it.
const byPattern = [...new Map(catalog.racquets.map((r) => [r.specs.stringPattern.join('x'), r.id])).values()];
const files = byPattern.map((id) => catalog.files.find((f) => f.id === id)!.path);

test.each(files)('%s: every step draws, inside reach of the racquet', async (path) => {
  const root = await load(path);
  const beds = bedLines(root)!;
  const scene = new GuideScene(root, beds);
  const reach = { x: 0.25, y: 0.8, z: 0.1 };
  for (const step of stringingSteps([beds.mains.lines.length, beds.crosses.lines.length])) {
    scene.show(step, false);
    scene.tick(performance.now() + 5000, null);
    scene.node.updateMatrixWorld(true);
    let tubes = 0;
    scene.node.traverse((o) => {
      if (!(o as Mesh).isMesh) return;
      const b = new Box3().setFromObject(o);
      for (const p of [b.min, b.max]) {
        expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
        expect({ at: p.toArray(), ok: Math.abs(p.x) < reach.x && p.y > 0 && p.y < reach.y && Math.abs(p.z) < reach.z }).toMatchObject({ ok: true });
      }
      if ((o as Mesh).geometry?.type === 'TubeGeometry') {
        tubes++;
        const g = (o as Mesh<TubeGeometry>).geometry;
        expect(g.drawRange.count).toBeGreaterThan(0); // drawn by now
      }
    });
    expect(tubes).toBeGreaterThanOrEqual(step.pulls.length);
    const shot = scene.shot(step.view);
    if (shot.kind === 'box') {
      expect(shot.box.isEmpty()).toBe(false);
      const size = shot.box.getSize(new Vector3());
      expect(Math.max(size.x, size.y)).toBeLessThan(0.45);
    }
  }
  // The rings where the centre mains go in stand just outside the throat, beneath the bed.
  const start = stringingSteps([beds.mains.lines.length, beds.crosses.lines.length]).find((s) => s.title.startsWith('Start here'))!;
  scene.show(start, true);
  const bottom = Math.min(...beds.mains.lines.map((l) => l.from));
  const rings = scene.node.children.filter((o) => (o as Mesh).geometry?.type === 'RingGeometry');
  expect(rings.length).toBe(4);
  for (const r of rings) {
    expect(r.position.y).toBeLessThan(bottom);
    expect(r.position.y).toBeGreaterThan(bottom - 0.05);
  }
  scene.dispose();
  expect(scene.node.children).toHaveLength(0);
}, 60_000);
