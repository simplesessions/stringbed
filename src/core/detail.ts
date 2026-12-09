import type { RacquetSpec } from './spec';

/**
 * How finely a racquet is modelled. `standard` reads at thumbnail size and keeps every file small.
 * `fine` (a spec opts in with `geometry.detail: "fine"`) is for looking closely: a denser frame, a
 * bumper guard with a string channel, a raised grommet strip with a collar at every hole, a barrel
 * where each string leaves the frame, round strings, a wrapped grip with rounded bevels.
 */
export interface Tessellation {
  /** Rings from the head tip down to each throat junction (one side of the hoop). */
  hoopHalfRings: number;
  /** Ring gaps along each throat arm, junction to shaft. */
  armRings: number;
  /** Ring gaps across the bridge, junction to junction (even). */
  bridgeRings: number;
  /** Ring gaps along the shaft, grip top to the arms' apex. */
  shaftRings: number;
  /** Points around ellipse and aero sections (multiple of 4). */
  roundPoints: number;
  /** Segments per rounded corner of box sections. */
  boxCornerSegments: number;
  /** Ring gaps along the bumper, tip to its end, each side. */
  bumperGaps: number;
  /** Ring gaps along the grommet strip, each side. */
  grommetGaps: number;
}

export const STANDARD: Tessellation = { hoopHalfRings: 30, armRings: 10, bridgeRings: 14, shaftRings: 4, roundPoints: 16, boxCornerSegments: 3, bumperGaps: 14, grommetGaps: 12 };
export const FINE: Tessellation = { hoopHalfRings: 48, armRings: 16, bridgeRings: 20, shaftRings: 4, roundPoints: 24, boxCornerSegments: 4, bumperGaps: 28, grommetGaps: 48 };

type Detailed = { geometry: Pick<RacquetSpec['geometry'], 'detail'> };

export const isFine = (spec: Detailed): boolean => spec.geometry.detail === 'fine';
export const tessellationOf = (spec: Detailed): Tessellation => (isFine(spec) ? FINE : STANDARD);

/** Fine detail: how far the bumper guard stands off the frame at the tip, metres. */
export const FINE_BUMPER_OUT = 0.0012;

/**
 * How far the frame's own tip sits below the racquet's published length. A standard model's trim
 * is a skin (under 0.4 mm), so the frame carries the whole length. A fine model's bumper has real
 * thickness, and a racquet is measured over its bumper, so the frame stops short by that much.
 */
export const trimAllowance = (spec: Detailed): number => (isFine(spec) ? FINE_BUMPER_OUT : 0);
