// Screen-space hole labels. Active holes get first choice, with a short leader
// if two names compete for the same space. Optional labels never displace them.
export interface LabelSpot {
  x: number;
  y: number;
  now: boolean;
  tie?: boolean;
}

interface Bounds { width: number; height: number }
interface Placement { x: number; y: number; width: number; height: number }

export function placeLabels(spots: readonly LabelSpot[], gap: number, bounds: Bounds): (Placement | null)[] {
  const out: (Placement | null)[] = spots.map(() => null);
  const taken: Placement[] = [];
  // Leave the working holes clear so the string entering the grommet stays visible.
  const targets = spots.filter(s => s.now && s.x >= 0 && s.x <= bounds.width && s.y >= 0 && s.y <= bounds.height);
  const clamp = (n: number, size: number, span: number) => Math.max(size / 2 + 3, Math.min(n, span - size / 2 - 3));
  for (const active of [true, false]) spots.forEach((s, i) => {
    if (s.now !== active || !Number.isFinite(s.x + s.y) || s.x < 0 || s.y < 0 || s.x > bounds.width || s.y > bounds.height) return;
    const width = s.tie ? (active ? 84 : 68) : (active ? 40 : gap);
    const height = active ? 22 : 17;
    const x = clamp(s.x, width, bounds.width);
    const y = clamp(s.y, height, bounds.height);
    const direction = y > bounds.height / 2 ? -1 : 1;
    for (const step of active ? [1, -1, 2, -2, 3, -3, 0] : [0]) {
      const cy = y + step * direction * (height + 4);
      if (cy < height / 2 || cy > bounds.height - height / 2) continue;
      if ((!active || step !== 0) && targets.some(t => Math.abs(t.x - x) < width / 2 + 6 && Math.abs(t.y - cy) < height / 2 + 6)) continue;
      if (taken.some(t => Math.abs(t.x - x) < (t.width + width) / 2 + 3 && Math.abs(t.y - cy) < (t.height + height) / 2 + 3)) continue;
      const box = { x, y: cy, width, height };
      taken.push(box);
      out[i] = box;
      return;
    }
  });
  return out;
}
