# Product

<!-- impeccable:product-schema 1 -->

> Written by the build agent without a live interview (the run was unattended). Facts come
> from the approved design doc, the README, the task brief and the owner's instructions to
> the builder; anything marked _inferred_ is the agent's reading and should be confirmed.

## Platform

web

## Users

Developers and designers who are building tennis apps, sites or games and need racquet
artwork. They arrive with a job: find a model that looks like the real frame, check that it
is light enough to use, and take the file. Some know racquets well enough to tell a Pure
Aero from a Blade at a glance; others only know the brand names. _(audience: from the
owner's brief; the situation and the two levels of racquet knowledge are inferred.)_

## Product Purpose

stringbed is a public library of tennis racquet assets. Each racquet is a small JSON data
file; a parametric generator turns every file into a lightweight `.glb` with named parts
(frame, strings, grip and so on). The gallery is where people browse every asset, inspect
one in 3D and download it. Success: a visitor finds the racquet they want, trusts what it
is (specs, size, triangle count, part names) and leaves with the file.

## Positioning

The racquets are icons, not replicas: each keeps only what gives the frame its identity
(head shape, beam thickness and cross-section, throat, string pattern, colourway), so the
lineup stays distinguishable at thumbnail size and every file stays small. Because they are
generated from data, every frame shares one scale and one coordinate convention, and parts
can be swapped or restyled later.

## Operating Context

- Assets are consumed in web pages, native apps and other projects; many may be shown at
  once, so file size and triangle count matter to the visitor.
- Files are glTF binary, Y up, butt cap at the origin, racquet along +Y, 0.6858 m tall
  (27 in), strings facing +Z. Part names and this convention are a public contract.
- The gallery is a static site on GitHub Pages under `/stringbed/`, reading
  `catalog.json` and the generated files. It is also a smoke test that the published
  assets work.

## Capabilities and Constraints

- Lineup now: 358 modelled racquets from Babolat, Dunlop, Head, Prince, Solinco, Tecnifibre,
  Wilson and Yonex (see `docs/racquet-roster.md`), shown in Realistic, Pixel, Line and
  Halftone looks.
- Strings: 73 strings from 14 brands (`assets/strings.json`, `docs/string-roster.md`), a Strings
  room with a page and a 3D spool per string, and strings in the search. Ratings are our own,
  1-5 against this set; the roster marks which facts are sourced and which are placeholders.
- Finding: each room's home floor can be filtered by what a racquet or string is strong on (rated 4
  or more out of 5), player level, head size, weight and pattern, or gauge, shape and value. Matches
  from every brand stand in one list, with its own address; what has no ratings or weight is counted,
  never silently dropped. This also serves a second visitor, someone choosing what to play with.
- Build my racquet: a page at `#/build/<racquet>` where a visitor picks strings, tension, lead
  tape, overgrip and dampener and sees them on the racquet. Its readout is an estimate:
  weight, balance and swingweight are arithmetic on numbers published by the maker or a retailer
  where they exist, and how the setup plays is our estimate from the string ratings, never a measurement.
  The address is a saved build and is stable from `v=1`. The download stays the stock model.
- Stringing guide: every modelled racquet has a step-by-step guide at `#/stringing/<racquet>`, worked
  out from its pattern: where to start, the order of every main and cross, the knots (starting knot,
  double half hitch, Parnell), with the camera moving in on each step and animated arrows on the
  model. It opens full-window with only the steps around it: nine grouped steps (each plays its
  strings in a few beats, with a string-by-string list for those who want it), arrow keys, swipe
  and dots to move between them. Opened from a build, it uses that build's strings: names them,
  strings them in their colours and gauges, gives their tensions and cutting lengths, and handles
  hybrids. It shows from the start which holes will take two strings (the tie-off holes), has you
  leave a pull loop in each as its first string goes in, and lists gentler ways through than an awl.
  Where we have the maker's own stringing instructions (53 frames so far, Wilson and Yonex, and
  5 Babolat and Head frames from a stringing-machine maker's pattern chart, `docs/stringing-roster.md`), the guide follows them: the end the mains start at, the holes they
  skip, the tie-off holes and where the crosses start, linked to the source and saying whose it is. Elsewhere it is a
  generic two-piece method, and its first step says to check the maker's pattern before starting.
- Planned, not built: downloading the restrung racquet, leather grips, butt-cap lead, string
  weave, build presets, more string brands and further visual styles (toon, voxel).
- At most two WebGL contexts on the page however many racquets exist; works without WebGL
  to the extent of listing racquets, specs and downloads; usable from 375 px; keyboard
  navigable; respects reduced motion.
- No licence has been chosen yet. The page must not claim the assets are free, open or
  licensed in any particular way until the owner picks one.
- Colourways and some specs are estimates in the data (`verified: false`). The catalog
  does not carry that flag; the page makes no claim either way.

## Brand Commitments

- Name: stringbed, lower case.
- No brand logos, wordmarks or string stencils anywhere, in assets or on the site. Brand,
  model and string names appear only as plain text labels. The one exception is in the models: a
  racquet may carry its model name on the throat in the project's own lettering (the Pure Aero 2026
  frames say "AERO", and "PURE" small on the other arm); never a maker's logo or name.
- The footer carries the README's trademark line verbatim and a link to the repo
  (`https://github.com/simplesessions/stringbed`).
- The owner chose Impeccable for the gallery's design; its guidance wins over generic
  defaults.

## Evidence on Hand

- `assets/catalog.json`, `assets/strings.json` and `assets/realistic/*.glb`: the real content
  (racquet files about 33-43 kB each; run `bun run generate` for the current counts).
- `docs/racquet-roster.md`: what gives each racquet its identity.
- No screenshots, testimonials, usage numbers or press exist. Do not invent any.

## Product Principles

1. The racquets are the content. The interface exists to get a visitor to the right
   model and the file, then gets out of the way.
2. Show, do not describe: a model's identity is proven by rendering it, at a shared scale,
   next to its neighbours.
3. Tell the truth about the file: format, size, triangles and part names come from the
   catalog, never from copy.
4. Built to grow: more racquets and more styles must slot in without a redesign.

## Accessibility & Inclusion

WCAG 2.2 AA as the working bar _(inferred)_. Keyboard reachable with visible focus,
`prefers-reduced-motion` disables auto-rotation and hover turns, and every 3D preview has
a text equivalent (name, specs, download) that works without WebGL.
