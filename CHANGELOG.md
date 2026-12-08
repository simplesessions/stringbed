# Changelog

Versions follow semver. The public contract is: part names and the coordinate convention in the
design doc (including the spool's `spool` and `spool_string`), the spec JSON shape, `catalog.json`
and `strings.json` (each with its own `version` field as the schema version), and the exports of the package entry. A change to any of those that breaks a consumer is a major
bump; new racquets, new colourways and fixes to existing models are minor or patch.

## Unreleased

- Spec: optional `stringing` (`mainsStart`, `mainsSkip`, `twoPiece` and `onePiece` tie-off and start holes, `source`), the maker's stringing instructions in their own hole labels ("8H", "7T"). Variants do not inherit it. Filled from the makers' own sheets for 53 racquets (31 Wilson, 22 Yonex), and from Klipper USA's pattern charts for 5 more (3 Babolat, 2 Head) where a row names the generation we model; `source.by` says which (`maker`, `retailer` or `chart`, with an optional `name`) (`docs/stringing-roster.md`). `catalog.json` racquets carry it.
- Gallery: where a racquet has the maker's instructions, the stringing guide follows them (the end the mains start at, the skipped holes, the tie-off holes, where the crosses start and, where the maker ties the crosses' tail off in a hole, no starting knot) and links the maker's sheet, or says it follows a pattern chart and not the maker's own sheet. Where it does not, its first step says to check the maker's pattern first, as skips and tie-off holes differ by frame.
- Package: `planOf`, `holeOf`, `sourceName` and the types `Plan`, `Maker`, `Tie`, `Side`, `HoleLabel`, `StringingPattern`; `StepOptions.maker`, `Step.source`. `sharedHoles` takes an optional maker, and a `SharedHole` says `what` goes through it and its `name`.
- Gallery: the stringing guide now prepares you for the holes that take two strings. From the first step it marks them on the frame (a ring with two dots) and names them: the mains' tie-off holes (the throat or head hole of the main next in) and the crosses' tie-off hole (the outermost main's throat hole). It has you cut pull loops, slip one into each hole as its main goes in, and use them at the tie-offs. "Ways through without forcing an awl" lists the gentler options (pull loop, getting there while the hole is loose, a cut point, pulling with smooth-jawed pliers, how to use a rounded awl beside the string rather than into the grommet, checking the grommets). The tie-off markers now point at these holes rather than a guessed hole further along the frame.
- Package: `sharedHoles`, `SHARED_WAYS` and the types `SharedHole`, `SharedWay`; `Step.shared`; the `tie` mark now names its hole (`into`), and a new `shared` mark.
- Gallery: every modelled racquet has a stringing guide at `#/stringing/<racquet>` (`?step=<n>` opens a step), reached from the racquet page ("Stringing guide") and the Build page. It walks a two-piece job from cutting the string to trimming the knots: where to start (the two centre mains, from the throat), each main pair outwards, the tie-offs, then every cross from the head down. The camera moves in on each step; the string going in draws itself through the frame with arrows running the way it is pulled, rings pulse on the holes, clamps and the tension head's pull are shown, and each tensioned string plucks at its own pitch when sound is on. The three most common knots (starting knot, double half hitch, Parnell) are drawn as animated diagrams. Play steps through on its own; reduced motion keeps everything still.
- Gallery: the stringing guide opens full-window, with only the steps, a close button and Back / Play / Next (arrow keys, swipe and step dots too). Its steps are grouped as a stringer would name them (nine for most patterns, from "Cut the string and mount the frame" to "Check the bed and trim"); each plays its strings as beats, with a string-by-string list kept under it. Opened from the Build page ("How to string it with these strings"), it carries the build's strings: it names them, strings the model in their colours and gauges, gives each piece's tension (about 10% more on the tie-off strings) and plucks at it, and for a hybrid says to cut a half set or a reel of each; "Change them" goes back to the build.
- Package: new browser-safe exports `stringingSteps`, `pullsOf`, `lengthsOf`, `mainOrder`, `phaseStarts`, `beatMs`, `stepMs`, `isHybrid`, `STOCK_SETUP`, `KNOTS`, `PHASES`, `PHASE_LABEL` and their types (`Beat`, `Step`, `Piece`, `Setup`, ...).
- Gallery: the overgrip's sound is one soft stroke in place of four knocks.
- Gallery: choosing a dampener plays the bed with it on, a muted pluck, and taking it off lets the bed ring, in place of a thump.
- Fix: the Build page's dampener was squeezed under the lowest cross, half behind the frame. It now sits on that cross at full size, and `dampenerMass` weighs it there (about 3 mm higher).
- Gallery: softer sounds for choosing strings: one muted pluck in place of a buzz and a long tone. Lead tape is a papery stroke and a soft press in place of ticks and a thunk.
- Gallery: a quieter Build page (slim header, one section open at a time, only the ratings that moved, Copy link as the one filled button) and no brand directory or filters on racquet and string pages.
- Fix: the Build page's pinned columns were drawn over "About this racquet" on wide windows, and the size filter left a racquet or build for a floor.
- Strings carry their gauge numbers (`gaugeNames`, optional), shown beside the mm.
- Phones: a taller 3D stage, more room between it and its buttons, and a full screen: the stage edge to edge with its caption and key numbers over the foot.
- Fix: in the Line look, dark parts (black strings, spool flanges, black grips) draw their inner lines pale, so they no longer merge.
- Strings: 73 strings from 14 brands in `strings/`, written to `assets/strings.json` (version 1) with
  a `spool` entry, and a string spool model, `assets/models/string-spool.glb`, with parts `spool`
  and `spool_string`. New contract files: `strings.json` and the spool's part names.
- Gallery: a Strings room (`#/strings`, by brand) with a page and a spool for each string, and
  strings in the ⌘K search.
- Spec: optional `balanceMm`, `strungWeightG`, `strungBalanceMm`, `swingweight` and `stiffnessRa`
  under `specs`, for numbers published by the maker or a retailer. Filled so far from the makers'
  own pages: weight and balance for 10 racquets (Babolat, Dunlop), stiffness for 6 (Babolat).
- Package: new exports, all browser-safe except `loadAllStrings` (it reads the `strings/` folder):
  - strings: `stringSpecSchema`, `parseString`, `loadAllStrings`, `STRING_RATINGS`, `STRING_TAGS`,
    and types `StringSpec`, `StringMaterial`, `StringCatalog`;
  - spool: `buildSpool`, and types `SpoolPart`, `SpoolPartName`;
  - string bed: `bedLines`, `restring`, `strandGeometry`, and types `Bed`, `Beds`, `Line`, `Strand`;
  - lead tape: `placeTape`, `tapeAt`, `tapeGeometry`, and types `PlacedTape`, `TapePiece`, `TapeZone`;
  - mass: `stringMasses`, `tapeMasses`, `overgripMass`, `dampenerMass`, `baseline`, `readout`,
    `pitchHz`, constants `DENSITY`, `WRAP_M`, `TAPE_G_PER_INCH`, `OVERGRIP_G`, `DAMPENER_G`,
    `PUBLISHED_BED`, `REFERENCE_BED`, and types `Strung`, `PointMass`, `Baseline`, `Readout`;
  - subpaths `stringbed/strings.json` and `stringbed/strings/*`.
- Build page: `#/build/<racquet>` shows a racquet with chosen strings, tension, lead tape, overgrip
  and dampener, with an estimate of weight, balance, swingweight and how it plays. The address
  format is stable from `v=1`. The download stays the stock model.
- Fix: dark strings stay dark in the Pixel look.
- Spec: optional `geometry.handle.elongationMm` (pallet width minus depth). Handles of every brand
  but Solinco are now wider in the string plane than deep; part names and girth are unchanged.
- Spec: optional `side` (paint that differs left and right) and `bridge: false` on paint zones.
- Colourways of every brand corrected against product photos.
- Fix: grommet strips with a `channel` on box and tapered-box beams faced inward and did not show.
- Dunlop and Tecnifibre added.

## 1.0.0

First tagged release.

- GLBs are meshopt-compressed (`EXT_meshopt_compression` + `KHR_mesh_quantization`), about
  3.5x smaller: readers need a meshopt decoder.
- 300 racquets across the brands in `docs/racquet-roster.md`, generated as GLB in the realistic
  style, plus research-only placeholders.
- Package entry `stringbed`: `buildRacquet`, `parseSpec`, `modelToGlb`, `styles`, and the spec
  and catalog types. `three` is a peer dependency.
- Data files: `stringbed/catalog.json`, `stringbed/assets/*`, `stringbed/racquets/*`.
