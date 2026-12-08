// The holes' names over the racquet: which of them fit on screen without crowding. Pure: the page
// places the ones this picks.

export interface LabelSpot {
  x: number;
  y: number;
  /** In use on this beat: always shown, and first to claim its room. */
  now: boolean;
}

/**
 * Which labels to show: every one in use, then the rest in order wherever one stands at least
 * `gap` px clear of those already chosen. Zooming in spreads them out, so more appear.
 */
export function fitLabels(spots: readonly LabelSpot[], gap: number, bounds: { width: number; height: number }): boolean[] {
  const shown = spots.map(() => false);
  const taken: LabelSpot[] = [];
  const inside = (s: LabelSpot) => s.x >= 0 && s.y >= 0 && s.x <= bounds.width && s.y <= bounds.height && Number.isFinite(s.x + s.y);
  const clear = (s: LabelSpot) => taken.every((t) => Math.abs(t.x - s.x) >= gap || Math.abs(t.y - s.y) >= gap * 0.62);
  spots.forEach((s, i) => {
    if (!s.now || !inside(s)) return;
    shown[i] = true;
    taken.push(s);
  });
  spots.forEach((s, i) => {
    if (s.now || !inside(s) || !clear(s)) return;
    shown[i] = true;
    taken.push(s);
  });
  return shown;
}
