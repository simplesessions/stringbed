import { z } from 'zod';

export type HeadShape = 'oval' | 'isometric' | 'teardrop';
export type BeamProfile = 'box' | 'ellipse' | 'aero' | 'tapered-box';
export type Finish = 'matte' | 'satin' | 'gloss';
export type Feature = 'o-ports' | 'aero-fins';
export type HexColor = string; // "#rrggbb"
export type BeamFace = 'outer' | 'inner' | 'front' | 'back';
export type RacquetSide = 'left' | 'right';

/**
 * A hole in a maker's stringing instructions: the count of holes out from the centre of the head
 * (H) or throat (T), the same on each side. "8T" is the eighth hole from the centre of the throat.
 */
export type HoleLabel = string;

/** The maker's own stringing instructions for one frame, as published. Every field is as stated. */
export interface StringingPattern {
  /** The end the centre mains go in at, where stated. */
  mainsStart?: 'head' | 'throat';
  /** Holes the mains pass by on the outside of the frame. Empty: the source says there are none. */
  mainsSkip: HoleLabel[];
  /**
   * Two-piece: where the mains tie off (each side), where the crosses start, and where they tie
   * off (the starting end, at the head, and the last cross, at the throat), where stated.
   */
  twoPiece?: { mainsTieOff?: HoleLabel[]; crossesStart?: HoleLabel; crossesTieOff?: HoleLabel[] };
  /** One-piece, where stated (the guide strings two pieces; kept for the record). */
  onePiece?: { mainsTieOff?: HoleLabel[]; crossesStart?: HoleLabel; crossesTieOff?: HoleLabel[] };
  /**
   * Where it is published: the maker's own instructions, a retailer's listing of them, or a
   * third party's pattern chart (such as a stringing-machine maker's), named in `name`.
   */
  source: { url: string; by: 'maker' | 'retailer' | 'chart'; name?: string };
}

export interface Variant extends Partial<Pick<RacquetSpec, 'model' | 'generation' | 'year' | 'specs' | 'geometry' | 'paint' | 'parts' | 'sources' | 'verified' | 'colourway' | 'colourways' | 'stringing'>> {
  id: string;
  label: string;
  /** Opt in only when the same finishes are sold for this size. */
  inheritColourways?: boolean;
}

export interface Colourway {
  id: string; // kebab-case, e.g. "espresso-brown"
  name: string; // "Espresso Brown"
  year?: number;
  paint: RacquetSpec['paint'];
  parts?: { [K in Exclude<keyof RacquetSpec['parts'], 'dampener'>]?: Partial<RacquetSpec['parts'][K]> };
  sources: string[];
}

export interface TrimPart {
  color: HexColor;
  /** "frame": the part carries the frame's paint zones as vertex colours (its own colour is unused). */
  paint?: 'frame';
  /**
   * Grommets only: the strip covers this fraction of the beam's thickness, centred on the outer
   * edge, like the channel on a real frame; the painted frame shows either side. Default: the
   * whole outer half of the section.
   */
  channel?: number;
  /**
   * Grommets only, on a fine model: pieces moulded in another colour, by frame coordinate u (the
   * bridge is u = 0.34). The strip, the collars and the barrels inside the hoop all take it.
   * Later zones win. A standard model ignores it.
   */
  zones?: Array<{ from: number; to: number; color: HexColor }>;
  /** Grommets only, on a fine model: the throat piece, the holes of the middle `mains` mains on the bridge, in its own colour. */
  bridge?: { mains: number; color: HexColor };
}

export interface RacquetSpec {
  id: string; // kebab-case, equals the file name, e.g. "babolat-pure-aero-100"
  brand: string;
  line: string;
  model: string; // display name, "Pure Aero 100"
  generation: string; // "2026", "v10", "V2"
  year: number;
  specs: {
    headSizeSqIn: number; // 85..115
    lengthIn: number; // 26..29
    stringPattern: [number, number]; // [mains, crosses], each 12..22
    beamMm: [number, number, number]; // [tip, mid, shaft], each 14..32
    unstrungWeightG?: number;
    // As published, never converted between strung and unstrung. Balance is from the butt.
    balanceMm?: number; // unstrung, 250..420
    strungWeightG?: number; // 150..420
    strungBalanceMm?: number; // 250..420
    swingweight?: number; // strung, kg cm², 180..420
    stiffnessRa?: number; // 40..85
  };
  geometry: {
    head: { shape: HeadShape; aspect: number }; // aspect = inner length / inner width, 1.2..1.45
    beam: { profile: BeamProfile };
    throat: { style: 'open-v' | 'open-u' | 'swept-v' | 'arched-v'; bridge: 'curved' | 'flat' };
    features: Feature[];
    /**
     * Handle cross-section. elongationMm = pallet width in the string plane (bevel 1 to 5) minus
     * its depth along the face normal (bevel 3 to 7). Default 0, a regular octagon. Every handle
     * has the same girth: grip size is the buyer's choice, not part of the frame.
     */
    handle?: { elongationMm: number }; // 0..8
    /**
     * "fine": modelled to be looked at closely (see `core/detail.ts`): every grommet, a bumper guard
     * with its string channel, a wrapped grip with rounded bevels. Default: the standard model.
     */
    detail?: 'fine';
  };
  paint: {
    base: HexColor;
    finish: Finish;
    metallic?: number;
    /** Colour of the halftone rows above the side bands. */
    shoulderFade?: HexColor;
    /** Slanted hoop bands. Inner and outer are the u extents at opposite edges of the beam. */
    ribbons?: Array<{ side: RacquetSide; inner: [number, number]; outer: [number, number]; color: HexColor }>;
    // from/to are frame coordinate u, 0..1. `faces` limits a zone to some faces of the beam:
    // outer (the edge away from the strings), inner (the string side), front, back. Default: all.
    // `side` limits it to one half of the racquet, as seen from the front (left is -X). Default: both.
    // `bridge: false` leaves the bridge out of a zone that runs across the throat junction. Default: in.
    zones: Array<{ from: number; to: number; color: HexColor; blend?: number; faces?: BeamFace[]; side?: RacquetSide; bridge?: false }>;
    pattern?: { type: 'camo'; color: HexColor; scale: number; seed: number };
    /**
     * The model name in original capitals up the throat arms (`core/lettering.ts`). The owner's one
     * exception to the no-wordmarks rule: a model name only (never a maker's name or logo), in our
     * own letterforms, and only the letters that module draws.
     */
    lettering?: {
      text: string;
      color: HexColor;
      /** Edge ink on DRIVE or the second colour of EZONE. */
      accent?: HexColor;
      /** A second, small word on the other arm (the "PURE" of a Pure Aero). */
      small?: string;
      /** A dotted fade of this colour up the other arm from the shaft. */
      fade?: HexColor;
    };
  };
  parts: {
    grip: { color: HexColor };
    collar: { color: HexColor };
    buttCap: { color: HexColor };
    strings: { color: HexColor; gaugeMm: number }; // gauge 1.0..1.4
    grommets: TrimPart;
    bumper: TrimPart;
    dampener: null | { color: HexColor };
  };
  sources: string[]; // URLs
  verified: boolean;
  /** Name of the colourway the spec itself describes, e.g. "Blast Blue". */
  colourway?: string;
  /**
   * Every generation of one line shares a lineage, e.g. "babolat-pure-aero". Default: brand and
   * line, kebab-cased; set it when two lines share a `line` value (Pure Aero vs Pure Aero Rafa).
   */
  lineage?: string;
  /** Short name of this size or version within its frame family, e.g. "MP", "100", "Pro 98". */
  variantLabel?: string;
  /**
   * Other sizes or versions of the same frame (same line and generation): each lists only the
   * top-level fields that differ, which replace the base's. `loadAllSpecs` expands them into
   * full specs, so every variant is built and published under its own id.
   */
  variants?: Variant[];
  /** Set by `loadAllSpecs` on an expanded variant: the id of the family's base spec. Not in files. */
  variantOf?: string;
  /**
   * Other official colourways of the same frame. Each replaces the paint and overrides any part
   * colours it lists; geometry is shared. Built as its own file: `<id>--<colourway id>.glb`.
   */
  colourways?: Colourway[];
  /** The maker's stringing instructions for this frame, where researched. A variant never inherits them. */
  stringing?: StringingPattern;
}

const hex = z.string().regex(/^#[0-9a-f]{6}$/, 'expected a #rrggbb colour');
const color = z.object({ color: hex }).strict();
const trimZone = z.object({ from: z.number().min(0).max(1), to: z.number().min(0).max(1), color: hex }).strict().refine((z) => z.from < z.to, { message: 'from must be less than to', path: ['to'] });
const trimPart = z.object({ color: hex, paint: z.literal('frame').optional(), channel: z.number().min(0.2).max(1).optional(), zones: z.array(trimZone).optional(), bridge: z.object({ mains: z.number().int().min(1).max(22), color: hex }).strict().optional() }).strict();
const patternCount = z.number().int().min(12).max(22);
const beam = z.number().min(14).max(32);
const unit = z.number().min(0).max(1);
const hole = z.string().regex(/^([1-9]|1[0-9]|2[0-2])[HT]$/, 'expected a hole like "8T" or "10H"');
const stringingSchema = z
  .object({
    mainsStart: z.enum(['head', 'throat']).optional(),
    mainsSkip: z.array(hole),
    twoPiece: z.object({ mainsTieOff: z.array(hole).min(1).optional(), crossesStart: hole.optional(), crossesTieOff: z.array(hole).min(1).optional() }).strict().optional(),
    onePiece: z.object({ mainsTieOff: z.array(hole).min(1).optional(), crossesStart: hole.optional(), crossesTieOff: z.array(hole).min(1).optional() }).strict().optional(),
    source: z.object({ url: z.string().url(), by: z.enum(['maker', 'retailer', 'chart']), name: z.string().min(1).optional() }).strict(),
  })
  .strict();

const zone = z
  .object({
    from: unit,
    to: unit,
    color: hex,
    blend: z.number().min(0).max(0.5).optional(),
    faces: z.array(z.enum(['outer', 'inner', 'front', 'back'])).min(1).optional(),
    side: z.enum(['left', 'right']).optional(),
    bridge: z.literal(false).optional(),
  })
  .strict()
  .refine((z) => z.from < z.to, { message: 'from must be less than to', path: ['to'] });

const bandRange = z.tuple([z.number().min(0.35).max(1), z.number().min(0.35).max(1)]).refine(([a, b]) => a <= b);

const paintSchema = z
  .object({
    base: hex,
    finish: z.enum(['matte', 'satin', 'gloss']),
    metallic: z.number().min(0).max(1).optional(),
    shoulderFade: hex.optional(),
    ribbons: z.array(z.object({ side: z.enum(['left', 'right']), inner: bandRange, outer: bandRange, color: hex }).strict()).optional(),
    zones: z.array(zone),
    pattern: z
      .object({ type: z.literal('camo'), color: hex, scale: z.number().positive(), seed: z.number().int() })
      .strict()
      .optional(),
    lettering: z
      .object({
        text: z.enum(['AERO', 'DRIVE', 'EZONE']),
        accent: hex.optional(),
        color: hex,
        small: z.string().regex(/^[AEOPRU]{1,6}$/, 'lettering is drawn for the letters A, E, O, P, R and U only').optional(),
        fade: hex.optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

const baseSpecSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'expected kebab-case'),
    brand: z.string().min(1),
    line: z.string().min(1),
    model: z.string().min(1),
    generation: z.string().min(1),
    year: z.number().int(),
    specs: z
      .object({
        headSizeSqIn: z.number().min(55).max(120),
        lengthIn: z.number().min(16).max(29),
        stringPattern: z.tuple([patternCount, patternCount]),
        beamMm: z.tuple([beam, beam, beam]),
        unstrungWeightG: z.number().positive().optional(),
        balanceMm: z.number().min(250).max(420).optional(),
        strungWeightG: z.number().min(150).max(420).optional(),
        strungBalanceMm: z.number().min(250).max(420).optional(),
        swingweight: z.number().min(180).max(420).optional(),
        stiffnessRa: z.number().min(40).max(85).optional(),
      })
      .strict(),
    geometry: z
      .object({
        head: z
          .object({
            shape: z.enum(['oval', 'isometric', 'teardrop']),
            aspect: z.number().min(1.2).max(1.45),
          })
          .strict(),
        beam: z.object({ profile: z.enum(['box', 'ellipse', 'aero', 'tapered-box']) }).strict(),
        throat: z
          .object({ style: z.enum(['open-v', 'open-u', 'swept-v', 'arched-v']), bridge: z.enum(['curved', 'flat']) })
          .strict(),
        features: z.array(z.enum(['o-ports', 'aero-fins'])),
        handle: z.object({ elongationMm: z.number().min(0).max(8) }).strict().optional(),
        detail: z.literal('fine').optional(),
      })
      .strict()
      .refine((g) => !(g.detail === 'fine' && g.features.includes('o-ports')), { message: 'fine detail does not model o-ports yet', path: ['detail'] }),
    paint: paintSchema,
    parts: z
      .object({
        grip: color,
        collar: color,
        buttCap: color,
        strings: z.object({ color: hex, gaugeMm: z.number().min(1.0).max(1.4) }).strict(),
        grommets: trimPart,
        bumper: trimPart,
        dampener: color.nullable(),
      })
      .strict(),
    sources: z.array(z.string().url()),
    verified: z.boolean(),
    colourway: z.string().min(1).optional(),
    colourways: z
      .array(
        z
          .object({
            id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'expected kebab-case'),
            name: z.string().min(1),
            year: z.number().int().optional(),
            paint: paintSchema,
            parts: z
              .object({
                grip: color.partial(),
                collar: color.partial(),
                buttCap: color.partial(),
                strings: z.object({ color: hex, gaugeMm: z.number().min(1.0).max(1.4) }).strict().partial(),
                grommets: trimPart.partial(),
                bumper: trimPart.partial(),
              })
              .strict()
              .partial()
              .optional(),
            sources: z.array(z.string().url()).min(1),
          })
          .strict(),
      )
      .optional(),
    stringing: stringingSchema.optional(),
  })
  .strict();

const variantSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'expected kebab-case'),
    label: z.string().min(1),
    inheritColourways: z.literal(true).optional(),
  })
  .extend(
    baseSpecSchema
      .pick({ model: true, generation: true, year: true, specs: true, geometry: true, paint: true, parts: true, sources: true, verified: true, colourway: true, colourways: true, stringing: true })
      .partial().shape,
  )
  .strict();

export const racquetSpecSchema = baseSpecSchema
  .extend({
    lineage: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'expected kebab-case').optional(),
    variantLabel: z.string().min(1).optional(),
    variants: z.array(variantSchema).optional(),
  })
  .strict() satisfies z.ZodType<Omit<RacquetSpec, 'variantOf'>, unknown>;

/** The lineage a spec belongs to: its own, or brand and line kebab-cased. */
export function lineageOf(spec: Pick<RacquetSpec, 'lineage' | 'brand' | 'line'>): string {
  return spec.lineage ?? `${spec.brand} ${spec.line}`.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** A family's variant as a full spec: the base with the variant's fields in place of its own. */
export function withVariant(base: RacquetSpec, v: Variant): RacquetSpec {
  const { id, label, inheritColourways, ...fields } = v;
  // Stringing instructions are for one frame: a variant has its own or none.
  return { ...base, colourway: inheritColourways ? base.colourway : undefined, colourways: inheritColourways ? base.colourways : undefined, stringing: undefined, ...fields, id, variantLabel: label, variants: undefined, variantOf: base.id };
}

/** The spec as it would read for one of its colourways: that paint, those part colours. */
export function withColourway(spec: RacquetSpec, cw: Colourway): RacquetSpec {
  const parts = { ...spec.parts };
  for (const [k, v] of Object.entries(cw.parts ?? {})) {
    (parts as Record<string, unknown>)[k] = { ...(spec.parts as Record<string, object>)[k], ...v };
  }
  return { ...spec, paint: cw.paint, parts, colourway: cw.name, colourways: undefined };
}

export function parseSpec(data: unknown, fileName: string): RacquetSpec {
  const result = racquetSpecSchema.safeParse(data);
  if (result.success) return result.data;
  const lines = result.error.issues.map(
    (i) => `${fileName}: ${i.path.length ? i.path.join('.') : '(root)'}: ${i.message}`,
  );
  throw new Error(lines.join('\n'));
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Node only. Reads `<dir>/<brand>/*.json`, sorted by brand then model then id. */
export function loadAllSpecs(dir = 'racquets'): RacquetSpec[] {
  // Resolved at call time, not imported, so the library entry stays bundle-safe for browsers.
  const { readdirSync, readFileSync } = process.getBuiltinModule('node:fs');
  const { basename, join, resolve } = process.getBuiltinModule('node:path');
  const root = resolve(process.cwd(), dir);
  const specs: RacquetSpec[] = [];
  const brandDirs = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort(cmp);
  for (const brandDir of brandDirs) {
    const files = readdirSync(join(root, brandDir))
      .filter((f) => f.endsWith('.json'))
      .sort(cmp);
    for (const file of files) {
      const label = `${brandDir}/${file}`;
      let data: unknown;
      try {
        data = JSON.parse(readFileSync(join(root, brandDir, file), 'utf8'));
      } catch (e) {
        throw new Error(`${label}: invalid JSON: ${e instanceof Error ? e.message : String(e)}`);
      }
      const spec = parseSpec(data, label);
      if (spec.id !== basename(file, '.json')) {
        throw new Error(`${label}: id: "${spec.id}" does not match file name`);
      }
      specs.push(spec, ...(spec.variants ?? []).map((v) => withVariant(spec, v)));
    }
  }
  return specs.sort((a, b) => cmp(a.brand, b.brand) || cmp(a.model, b.model) || cmp(a.id, b.id));
}
