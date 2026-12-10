# Changelog

Versions follow semver. The public contract is: part names and the coordinate convention in the
design doc (including the spool's `spool` and `spool_string`), the spec JSON shape, `catalog.json`
and `strings.json` (each with its own `version` field as the schema version), and the exports of the package entry. A change to any of those that breaks a consumer is a major
bump; new racquets, new colourways and fixes to existing models are minor or patch.

## Unreleased

- Stringing guide: the pull-loop tip is gone (it is not a published tennis stringing method), and "Ways through without forcing an awl" now starts with cutting a point on the string and drawing it through with pliers. The steps no longer ask for pull loops at the shared holes; they say to cut a point and draw it through.
- Stringing guide: the tie-offs are called tie-offs from the start. Step 1's beat reads "Tie-off holes: 7T left (mains), …" (it said "3 holes for more than one string"), the card is headed "Tie-off holes", a tie-off hole's name on the frame reads "7T · tie-off", the start of the mains and of the crosses says where each ties off, and the tie-off steps give the hole's label ("7T on the left") beside its description.
- Stringing guide on a phone: the step's text could not be scrolled to; the controls above it took all the room. The panel now scrolls as one under the picture, Back and Next stay pinned at the bottom, Watch / Follow along and the machine settings share one row, and Next brings the new step's top back into view.
- Stringing guide, on a machine: the machine is modelled, not blocked in. Eased castings, a turntable beam with glide rails, mounts with a blade and hold-down at head and throat, padded side supports with their knobs, fixed clamps on a swinging base and flying clamps with two handles; a drum, graduated bar and sliding weight on the drop weight, a spring housing, dial, lock lever and crank on the lockout, a housing with a sloped panel on the electronic head. Still generic: no maker's shape, nothing printed.
- Stringing guide, on a machine: it now works as a real one does. The tension head lets go after the clamp closes and runs back (the bar is raised) before the next string; a fixed clamp's jaws lie along the string; a drop weight's string runs onto the top of the drum; with flying clamps, the first main is clamped to the other centre main and the top cross is held with an offcut in the clamp's other slot, in the picture and in the words. Drop weight and crank wording say how the string goes on and comes off.
- Pure Aero 2026 family: the paint is matte, and a darker, bluer grey (`#445665`, upper head `#2f3c49`), sampled from a closer photo of the frame the owner sent; it was a gloss mid-grey.
- Stringing guide: once you turn, move or zoom the picture yourself, the guide stops moving the camera and keeps playing; a "Follow the guide" button appears over the picture and hands the camera back. Before, every new step pulled the camera away again.
- Models: fine detail, for looking closely. A spec opts in with `geometry.detail: "fine"`; the Babolat Pure Aero 2026 family (15 racquets: 98, 100, Team, Lite, Super Lite, Plus and the juniors) is the first. The same nine parts under the same names, with: a raised grommet strip round the whole hoop and a flared collar with its hole where each string comes out; inside the hoop, the barrel every string leaves the frame through; a bumper guard as two rails with the string channel between them; round strings; a grip wound as a spiral whose laps show, on a handle with its eight edges rounded; a rubber collar; a butt cap with a rounded flare and a trap door. About 21,000 triangles and 125 KB a file before any lettering (standard: about 5,000 and 37 KB); for the budget, see below. Every other racquet's file is byte-identical.
- Models: a fine model is its published length measured over the bumper, as a real racquet is, so its frame's tip, head and string bed sit 1.2 mm lower than before. The Build page's swingweight estimate for these racquets moves by about 0.15 kg cm² with it.
- Spec: optional `geometry.detail` (`"fine"`); rejected together with `o-ports`, which fine detail does not model yet. `catalog.json` racquets carry `detail` when it is set. Gallery: the download sheet says "Detail: Fine".
- Pure Aero 2026 colourway, rechecked against the product photos now that the trim shows: a darker blue-grey upper head (tip to about 3 o'clock), a black bumper, side grommets and collar, and neon-yellow grommets over the top of the head (seen in the bumper's channel and inside the hoop) and for the six centre mains on the bridge.
- Pure Aero 2026: the model name on the throat, on the ten racquets called Aero (not the Carlitos Juniors). The owner's one exception to the no-wordmarks rule: a model name only, in letterforms drawn in code (no font, no maker artwork). Laid out as on the frame: "AERO" starts on the shaft above the collar and runs about 60% of the way up one arm on a dark navy panel, its letters taller than the beam is wide (so its edges crop them), solid at the foot and a halftone of shrinking dots towards the tops; a small solid "PURE" stands on the shaft beside the A, and a fade of light-grey squares runs up the other side from the shaft. On the front, and again on the back turned half round the handle. No maker logo or name, as before.
- Budget: a fine model may be 35,000 triangles and 200 KB (was 30,000 and 150 KB), to make room for the dots; the Pure Aero 2026 files are now about 27,000 triangles and 180 KB. Standard models keep 15,000 and 150 KB.
- Spec: optional `paint.lettering` (`{ text, color, small?, fade? }`; the letters A, E, O, P, R and U only). It adds vertices to the `frame` part and moves none.
- Spec: `parts.grommets.zones` (pieces of the grommet set in another colour, by frame coordinate) and `parts.grommets.bridge` (the throat piece: the middle mains' holes on the bridge). Fine models only; a standard model ignores them.
- `generate` now fails a file over its triangle budget, as it does one over its size.
- Gallery: the stringing guide can be followed as well as watched. "Follow along" plays one string at a time and waits for you: a big "Done, next" (space or Enter too), what to do in hole names ("round the outside from 7H to 8H"), which way each cross starts (over or under the first main, the opposite of the one above), things to tick before leaving a step, the screen kept awake, and the place remembered on the device so a job left half done can be picked up (`&beat=<n>` in the address).
- Gallery: every hole is named on the frame as stringers and makers' sheets name it (7H, 8T), the ones in use picked out; a scrubber under the steps drags, stops and slows (0.5×, 1×, 2×) a step's film; dots on the bed show each cross going over (bright) or under (dark) a main, so a misweave shows.
- Gallery: "On a machine" lays the racquet face up on a generic, unbranded stringing machine (`&view=machine`): the turntable turns each string to the tension head, the string is pulled, and the clamps go on and come off, seen from the stringer's side or from above. "Method and machine" words the pulls and clamps for a drop weight, a crank or an electronic head, with fixed or flying clamps. The racquet's own view is unchanged and is still the default.
- Gallery: the knots are tied in 3D at their own tie-off hole, in step with the drawn diagram, which can be tapped stage by stage.
- Gallery: frames with an even number of mains can be strung in one piece (`&how=one-piece`, where the mains finish at the head) or around the world (`&how=atw`, where they finish at the throat, so the crosses still go in from the head down). The around-the-world pattern is one common one and has not been checked against a published source; the guide says so.
- Gallery: a stringing card (pattern, method, what to cut, skipped holes, tie-offs, the bed drawn with its holes named) that prints on one page, and a job log kept on the device (date, strings and tension, method, minutes, a note) that opens the build again or strings it again.
- Package: `methodsOf`, `holesOf`, `holeNamer`, `isOver`, `tensionEnd`, `benchAfter`, `benchBefore`, `moveOf`, `moveBy`, `METHOD_LABEL`, `TENSIONERS`, `TENSIONER_LABEL`, `CLAMPS_LABEL`, `STOCK_MACHINE`, `PULL_HOW`, `CLAMP_HOW`, `EMPTY_BENCH` and the types `Method`, `Machine`, `Tensioner`, `Clamps`, `Hole`, `Bench`; `StepOptions.single`, `.machine` and `.method`; `planOf` takes a method; `Beat.does`, `Beat.knot`, `Step.checks`, a `weave` mark and a `knot` view; `Lengths` has `wholeM`, `shortM`, `shortAtwM`.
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
