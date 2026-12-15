# stringbed

Parametric tennis racquet asset library. Public repo: `simplesessions/stringbed`.

Start here, in this order:

1. `docs/superpowers/specs/2026-11-19-stringbed-design.md` — the approved design
2. `docs/racquet-roster.md` — the 382 racquets, their sources and trust notes
   (and `docs/stringing-roster.md`, the makers' stringing instructions the guide follows)
3. `docs/superpowers/plans/2026-11-19-stringbed-v1.md` — the build plan
4. `docs/roadmap.md` — future customization and visual styles

Rules that are easy to break by accident:

- No brand logos, wordmarks or string stencils in any asset or on the site. One exception, the
  owner's (2026-12-08): a spec may set `paint.lettering` to put its *model* name up the throat arms
  in our own letterforms (`src/core/lettering.ts`; the Pure Aero 2026 frames say "AERO" from the
  shaft up one arm, with a small "PURE" on the shaft, added at the owner's word 2026-12-09). The owner also approved DRIVE and EZONE in original lettering for the Gen 11 Pure Drive and eighth-generation EZONE. Still out: maker
  logos, maker names, any real typeface or artwork, string stencils. Do not widen this to another
  racquet or another word without the owner asking.
- Never hand-edit files in `assets/`. They are generated from `racquets/**/*.json` and
  `strings/**/*.json` (and the spool, from `src/core/spool.ts`).
- Part names and the coordinate convention in the design doc are a public contract.
- `src/core` must not import from `src/styles` or `site`.
- Every modelled racquet has an interactive stringing guide (`#/stringing/<racquet>`), owner's rule:
  no racquet ships without one. It is worked out from the racquet's string pattern and the string
  lines in its GLB, so a new racquet gets it for free; `tests/site/guide-scene.test.ts` draws every
  step on one file of each pattern. Keep it working when adding patterns or changing the strings.
- A spec opts in to fine detail with `geometry.detail: "fine"` (owner's change to the v1 "no
  intricate detail" rule; the Pure Aero 2026 family is the first): every grommet, the bumper's
  channel, round strings, a wound grip (`src/core/detail.ts`, `trim-fine.ts`, `handle.ts`; design
  doc, "Fine detail"). Same part names, same length (measured over the bumper, so the frame's tip is
  1.2 mm lower), own budget (35,000 triangles, 200 KB:
  the owner raised it from 150 KB on 2026-12-09 for the dotted lettering; standard models keep 150 KB). Standard models must stay byte-identical:
  `tests/core/fine.test.ts`.
- Design the gallery with the Impeccable skill (`.claude/skills/impeccable`). Its launcher
  downloads a binary; it has not been run here yet (see the design doc's open items).

Commands (Bun for everything; there is no npm lockfile): `bun install`, `bun test`,
`bun run typecheck`, `bun run generate` (`--check` to verify `assets/` matches the specs, as CI
does), `bun run dev` (gallery at `/`), `bun run build` (static site in `dist/`,
deployed to Vercel from `main`).

Layout: `racquets/` specs → `src/core` (model, named parts) → `src/styles` + `src/export`
(GLB) → `scripts/generate.ts` writes `assets/`; `site/` is the gallery and reads
`assets/catalog.json`.
`strings/` holds one JSON per string (`docs/string-roster.md`, `src/string-spec.ts`); `generate` writes them to `assets/strings.json` and builds `assets/models/string-spool.glb` (`src/core/spool.ts`).
`src/stringing.ts` is the stringing guide's steps (two-piece: centre mains from the throat outwards, crosses from the head down; starting knot, double half hitch, Parnell): nine grouped steps, each played as a few beats, worded for the strings and tensions of a build (`#/stringing/<racquet>?<build query>&step=n`, linked from the Build page) and for hybrids; it marks the holes that take two strings (the tie-off holes, `sharedHoles`) from the first step and says how to get through them without forcing an awl (`SHARED_WAYS`); `site/src/stringing-page.ts`, `guide-scene.ts` (the 3D arrows and close-ups) and `knot-figure.ts` (the animated knot diagrams) draw it.
The guide is watched or followed (`single`: one string a beat, `Beat.does` in hole names from `holesOf`, `&beat=n`), on the wall or on a machine (`&view=machine`: `site/src/machine.ts`, a generic unbranded model built in code, not an asset; the wording by `StepOptions.machine`), two-piece, one-piece or around the world (`methodsOf`, `&how=`; the around-the-world pattern is not yet checked against a published source and says so: keep that until it is). `knot-3d.ts` ties the knots at their hole, `hole-labels.ts` thins the hole names, `guide-card.ts` is the printable card, `guide-store.ts` what the device remembers (machine, place, job log; nothing leaves the browser). Tests: `tests/stringing-methods.test.ts`, `tests/site/guide-more.test.ts` (every method and the machine on one file of each pattern).
A racquet spec's optional `stringing` is the frame's published stringing instructions (`docs/stringing-roster.md`); the guide follows it (`planOf`, `holeOf`). Fill it from the maker's own sheet where there is one (`by: 'maker'`), else from a pattern chart row that names the same generation (`by: 'chart'`); read the source in full, never a search summary or a guess, and check it with the guide's test.
`src/restring.ts`, `tape.ts`, `mass.ts` and `play.ts` are the browser-safe build logic (strings on the bed, lead tape, weight/balance/swingweight, play estimate); all but `play.ts` are exported from `src/index.ts`. In `site/src`, `routes.ts` holds every `#/` address; `strings-page.ts`, `string-view.ts` and `strings-data.ts` are the Strings room; `build-page.ts` is the Build page and `build-state.ts` holds the Build page's address (`#/build/<racquet>?v=1&...`, stable: do not change what a `v=1` link means). Design: `docs/superpowers/specs/2026-11-24-strings-and-build-design.md`.
`site/src/rope.ts` is the guide's step line, `court.ts` the home finder's "Help me choose" court (`#/find?court=x,y`), `compare.ts` holding two racquets (each with its build) up against each other (`#/compare/<a>/<b>?a=<build>&b=<build>`; drag, hold, or C), and `stand.ts` with `stand-store.ts` the racquet stand: racquets put aside with their builds, kept on the device. Drags and springs use `@ui-sdk/core`'s standalone helpers.
`placeholders/` holds research-only records for racquets not yet modelled
(see `docs/placeholder-roster.md`); no model is built from it, but `generate` copies it into
the catalog and the gallery lists it as "No model yet".
