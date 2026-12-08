import { test, expect } from 'bun:test';
import { Box3, Vector3, type Object3D, type Mesh, type MeshStandardMaterial, type TubeGeometry } from 'three';
import { bedLines } from '../../src/restring';
import { beatMs, stringingSteps } from '../../src/stringing';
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
    const t0 = performance.now();
    scene.show(step, { reduced: false });
    const beat = beatMs(step.beats.length);
    // Each beat in turn, near the end of its draw: what is shown sits on the racquet.
    step.beats.forEach((b, i) => {
      scene.tick(t0 + (i + 0.9) * beat, null);
      scene.node.updateMatrixWorld(true);
      let tubes = 0;
      scene.node.traverse((o) => {
        if (!(o as Mesh).isMesh) return;
        // A beat that has not played yet is hidden, its arrows still parked.
        for (let a: Object3D | null = o; a; a = a.parent) if (!a.visible) return;
        const box = new Box3().setFromObject(o);
        for (const p of [box.min, box.max]) {
          expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
          expect({ at: p.toArray(), ok: Math.abs(p.x) < reach.x && p.y > 0 && p.y < reach.y && Math.abs(p.z) < reach.z }).toMatchObject({ ok: true });
        }
        if ((o as Mesh).geometry?.type === 'TubeGeometry' && o.name !== 'strings_guide') {
          tubes++;
          expect((o as Mesh<TubeGeometry>).geometry.drawRange.count).toBeGreaterThan(0); // drawn by now
        }
      });
      expect(tubes).toBeGreaterThanOrEqual(b.pulls.length);
    });
    const shot = scene.shot(step.view);
    if (shot.kind === 'box') {
      expect(shot.box.isEmpty()).toBe(false);
      const size = shot.box.getSize(new Vector3());
      expect(Math.max(size.x, size.y)).toBeLessThan(0.45);
    }
  }
  // The rings where the centre mains go in stand just outside the throat, beneath the bed.
  const start = stringingSteps([beds.mains.lines.length, beds.crosses.lines.length]).find((s) => s.title.startsWith('Start at'))!;
  scene.show({ ...start, beats: [start.beats[0]] }, { reduced: true });
  const bottom = Math.min(...beds.mains.lines.map((l) => l.from));
  const rings: Mesh[] = [];
  scene.node.traverse((o) => (o as Mesh).geometry?.type === 'RingGeometry' && rings.push(o as Mesh));
  expect(rings.length).toBe(4);
  for (const r of rings) {
    expect(r.position.y).toBeLessThan(bottom);
    expect(r.position.y).toBeGreaterThan(bottom - 0.05);
  }
  scene.dispose();
  expect(scene.node.children).toHaveLength(0);
}, 60_000);

test('a step plays its beats in turn: one live, those before it strung, those after it not yet', async () => {
  const root = await load(files[0]);
  const beds = bedLines(root)!;
  const scene = new GuideScene(root, beds);
  const step = stringingSteps([beds.mains.lines.length, beds.crosses.lines.length]).find((s) => s.title === 'Work the mains outwards')!;
  const heard: number[] = [];
  scene.onBeat = (i) => heard.push(i);
  const t0 = performance.now();
  scene.show(step, { reduced: false });
  const n = step.beats.length;
  const beat = beatMs(n);
  scene.tick(t0 + beat * 2.5, null);
  expect(heard.at(-1)).toBe(2);
  // The strings already in, then each beat as a live group and a done group.
  const groups = scene.node.children.filter((o) => o.type === 'Group').slice(step.strung.length ? 1 : 0);
  expect(groups).toHaveLength(n * 2);
  expect(groups.map((g) => g.visible)).toEqual(Array.from({ length: n }, (_, i) => [i === 2, i < 2]).flat());
  // The chosen strings: a beat's strings are strung in them once it has played.
  scene.show(step, { reduced: true, strands: { mains: { color: '#ff0000', finish: 'gloss', gaugeMm: 1.2, sides: 5 }, crosses: { color: '#00ff00', finish: 'matte', gaugeMm: 1.3, sides: 0 } } });
  const colours = new Set<string>();
  scene.node.traverse((o) => {
    const m = o as Mesh<any, MeshStandardMaterial>;
    if (m.name === 'strings_guide' && o.parent?.parent?.visible !== false) colours.add(m.material.color.getHexString());
  });
  expect([...colours]).toEqual(['ff0000']);
  scene.dispose();
});
