# Stringing roster

The racquets whose stringing guide follows published stringing instructions: the maker's own
where we have them, otherwise a third-party pattern chart that names the same generation. Each
spec's `stringing` field holds them, with the source in `stringing.source` (`by`: `maker` or
`chart`). Every value was read from the source itself, never from a search summary. The guide's test checks
that every hole named here lands on the model.

Racquets not listed get the generic two-piece method, and the guide's first step says to check the
maker's pattern before starting.

## How the labels are read

Makers name holes by counting along the frame from the centre of the head (H) or the throat (T),
the same on each side. Skipped holes ("skip 8H") belong to crosses that the outer mains go round.
Past the last main, the count goes on into the crosses' holes: from the top cross at the head, and
from the bottom cross at the throat (`holeOf` in `src/stringing.ts`). This reading agrees with
Wilson's diagrams and with the last-cross hole on Yonex's sheet for every group.

In the two-piece columns, an H hole under "Crosses tie-off" is where the crosses' starting tail is
tied off (so no starting knot), and the T hole is where the last cross is tied off.

## Sources

- **Wilson:** one PDF per frame, `https://storage.googleapis.com/wilson-public/stringing/…`, linked
  from wilson.com. Read December 2026. Each sheet's pattern was checked against ours.
- **Yonex:** the tennis stringing instructions (catalogue pages, uploaded November 2025),
  `https://cdn.shopify.com/s/files/1/0710/8457/2893/files/stringing_instructions_tennis.pdf`,
  linked from us.yonex.com/pages/stringing-instructions. Read December 2026.

- **Klipper USA** (a stringing-machine maker): pattern charts by brand,
  `https://klipperusa.com/pages/<brand>-tennis-racquet-patterns`. Read December 2026. Their "T" is
  the top of the frame (our H) and "B" the bottom (our T). Where a row names the same generation as
  a maker's sheet we have, it agrees hole for hole (Wilson Pro Staff 97L v14; Yonex EZONE 100). Most
  rows are older frames or name no generation, and a frame's holes change between generations, so
  only rows naming the generation we model are used. The guide says these come from a pattern
  chart, not the maker's sheet. No Solinco chart.

## Notes

- **Wilson Defyer 100, 100L, 100UL (7H) and Ultra 111 v5 (8H):** the crosses' start hole is the
  outer main's head hole, not the top cross's. Their diagrams draw the crosses starting on the
  right; the guide starts them on the left, a mirror image, so the hole is the same one.
- **Yonex "No Shared Holes":** on Yonex's sheet this means no hole carries both a main and a cross.
  The tie-off holes still take two strings, and the guide still marks them.
- **Left out:**
  - Yonex Percept 100D: its crosses' start, 8H, is not a skipped hole on its 18 mains, so the sheet
    does not agree with itself.
  - Yonex Percept 97 (plain): not on the sheet.
  - Yonex VCORE 2026: the sheet may predate this generation, so its VCORE holes are not used until a sheet that names it is found.
  - Head, Babolat and the other brands: no maker's sheet we can read yet (five frames use Klipper's chart, below). Checked December 2026:
    - Head publishes a sheet per frame on head.com, but the site turns automated requests away with
      a bot check; the sheets need downloading in a browser.
    - Babolat (product pages) and Tecnifibre (product pages, FAQ) give the pattern only ("16x20"),
      with no skipped holes, tie-offs or start holes.
    - Dunlop and Solinco turn automated requests away (a bot check and a 403).
    - Prince's site is a single page with no product or stringing information.
    - Tennis Warehouse lists skips and tie-offs for most frames (a retailer source), but turns
      non-browser requests away.

## Wilson

| Racquet | Pattern | Mains start | Skip | Mains tie-off | Crosses start | Crosses tie-off |
|---|---|---|---|---|---|---|
| `wilson-blade-100-v10-2026` | 16x19 | head | 8H, 8T | 6H | 8H | 5H, 6T |
| `wilson-blade-100l-v10-2026` | 16x19 | head | 8H, 8T | 6H | 8H | 5H, 6T |
| `wilson-blade-100ul-v10-2026` | 16x19 | head | 8H, 8T | 6H | 8H | 5H, 6T |
| `wilson-blade-104-v10-2026` | 16x19 | head | 8H, 7T, 9T | 7H | 8H | 6H, 8T |
| `wilson-blade-98-18x20-v10-2026` | 18x20 | head | 8H, 10H, 8T, 10T | 9T | 8H | 6H, 7T |
| `wilson-blade-98-v10` | 16x19 | head | 8H, 8T | 6H | 8H | 5H, 7T |
| `wilson-blade-pro-100-v10` | 16x20 | head | 7H, 9H, 7T, 9T | 8H | 7H | 6H, 8T |
| `wilson-blade-pro-98-16x19-v10-2026` | 16x19 | head | 7H, 9H, 7T, 9T | 8H | 7H | 5H, 6T |
| `wilson-blade-pro-98-18x20-v10-2026` | 18x20 | head | 8H, 10H, 9T | 8T | 8H | 6H, 11T |
| `wilson-clash-100-pro-v3-2025` | 16x20 | throat | 7H, 9H, 7T, 9T | 8T | 7H | 5H, 6T |
| `wilson-clash-100-v3` | 16x19 | throat | 7H, 9H, 7T, 9T | 6T | 7H | 5H, 8T |
| `wilson-clash-100l-v3-2025` | 16x19 | throat | 7H, 9H, 7T, 9T | 6T | 7H | 5H, 8T |
| `wilson-clash-108-v3-2025` | 16x19 | throat | 7H, 9H, 7T, 9T | 6T | 7H | 5H, 8T |
| `wilson-defyer-100` | 16x19 | head | 8H, 8T | 7H | 7H | 6H, 7T |
| `wilson-defyer-100l` | 16x19 | head | 8H, 8T | 7H | 7H | 6H, 7T |
| `wilson-defyer-100ul` | 16x19 | head | 8H, 8T | 7H | 7H | 6H, 7T |
| `wilson-defyer-98-pro` | 16x20 | head | 7H, 9H, 7T, 9T | 8H | 7H | 5H, 8T |
| `wilson-pro-staff-97-v14` | 16x19 | throat | 7T, 9T, 7H, 9H | 6T | 7H | 5H, 8T |
| `wilson-pro-staff-97l-classic` | 16x19 | throat | 7T, 9T, 7H, 9H | 6T | 7H | 5H, 8T |
| `wilson-pro-staff-team-classic` | 16x19 | throat | 7H, 9H, 7T, 9T | 8T | 7H | 5H, 6T |
| `wilson-rf-01` | 16x19 | throat | 7H, 9H, 7T, 9T | 6T | 7H | 5H, 8T |
| `wilson-rf-01-future` | 16x19 | throat | 7H, 9H, 7T, 9T | 6T | 7H | 5H, 8T |
| `wilson-rf-01-pro` | 16x19 | throat | 7H, 9H, 7T, 9T | 6T | 7H | 5H, 8T |
| `wilson-ultra-100-v5-2025` | 16x19 | throat | 8H, 8T | 7T | 8H | 6H, 6T |
| `wilson-ultra-100l-v5-2025` | 16x19 | throat | 8H, 8T | 7T | 8H | 6H, 6T |
| `wilson-ultra-100ul-v5-2025` | 16x19 | throat | 8H, 8T | 7T | 8H | 6H, 6T |
| `wilson-ultra-111-v5-2025` | 16x18 | throat | 7H, 9H, 7T, 9T | 7T | 8H | 5H, 6T |
| `wilson-ultra-25-v5` | 16x19 | throat | 8H, 8T | 7T | 8H | 6H, 6T |
| `wilson-ultra-99-pro-v5` | 16x18 | throat | 7H, 9H, 7T, 9T | 8T | 7H | 5H, 6T |
| `wilson-ultra-pro-16x19-v4` | 16x19 | throat | 8T, 8H | 6T | 8H | 5H, 11T |
| `wilson-ultra-pro-18x20-v4` | 18x20 | head | 9T, 8H, 10H | 7T | 8H | 6H, 12T |

## Yonex

| Racquet | Pattern | Mains start | Skip | Mains tie-off | Crosses start | Crosses tie-off |
|---|---|---|---|---|---|---|
| `yonex-ezone-100` | 16x19 | throat | 8H, 7T, 9T | 8T | 8H | 6H, 9T |
| `yonex-ezone-100-plus-2025` | 16x19 | throat | 8H, 7T, 9T | 8T | 8H | 6H, 9T |
| `yonex-ezone-100-sl-2025` | 16x18 | throat | 8H, 7T, 9T | 8T | 8H | 6H, 9T |
| `yonex-ezone-100l-2025` | 16x19 | throat | 8H, 7T, 9T | 8T | 8H | 6H, 9T |
| `yonex-ezone-105-2025` | 16x19 | throat | 8H, 8T | 7T | 8H | 6H, 11T |
| `yonex-ezone-110-2025` | 16x18 | throat | 8H, 8T | 7T | 8H | 6H, 11T |
| `yonex-ezone-115-2025` | 16x18 | throat | 8H, 8T | 7T | 8H | 6H, 11T |
| `yonex-ezone-98-2025` | 16x19 | head | 8T, 8H | 7H | 8H | 6H, 11T |
| `yonex-ezone-98-plus-2025` | 16x19 | head | 8T, 8H | 7H | 8H | 6H, 11T |
| `yonex-ezone-98-tour-2025` | 16x19 | head | 8T, 8H | 7H | 8H | 6H, 11T |
| `yonex-ezone-ace` | 16x19 | throat | 8H, 8T | 7T | 8H | 6H, 11T |
| `yonex-ezone-alpha` | 16x18 | throat | 8H, 7T, 9T | 8T | 8H | 6H, 9T |
| `yonex-ezone-alpha-l` | 16x18 | throat | 8H, 7T, 9T | 8T | 8H | 6H, 9T |
| `yonex-ezone-alpha-sl` | 16x18 | throat | 8H, 7T, 9T | 8T | 8H | 6H, 9T |
| `yonex-ezone-junior-25` | 16x18 | throat | 8H, 7T, 9T | 8T | 8H | 6H, 9T |
| `yonex-ezone-junior-26` | 16x18 | throat | 8H, 7T, 9T | 8T | 8H | 6H, 9T |
| `yonex-percept-100-2023` | 16x19 | head | 7H, 7T, 9H, 9T | 8H | 7H | 5H, 9T |
| `yonex-percept-100l-2023` | 16x19 | head | 7H, 7T, 9H, 9T | 8H | 7H | 5H, 9T |
| `yonex-percept-97d-2023` | 18x20 | head | 8T, 8H, 10H, 10T | 9T | 8H | 6H, 10T |
| `yonex-percept-97h-2023` | 16x19 | head | 8T, 8H | 7H | 8H | 6H, 11T |
| `yonex-percept-97l-2023` | 16x19 | head | 8T, 8H | 7H | 8H | 6H, 11T |
| `yonex-percept-game-2025` | 16x19 | head | 7H, 7T, 9H, 9T | 8H | 7H | 5H, 9T |

## From Klipper USA's charts

| Racquet | Klipper row | Pattern | Skip | Mains tie-off | Crosses start | Crosses tie-off |
|---|---|---|---|---|---|---|
| `babolat-pure-aero-100-2018` | PURE AERO 2019 | 16x19 | 7H, 9H, 7T, 9T | 8T | 7H | 5H, 6T |
| `babolat-pure-aero-100-2022` | PURE AERO 2023 | 16x19 | 8H, 8T | 7T | 8H | 7H, 6T |
| `babolat-pure-drive-100-2020` | PURE DRIVE (2018 & 2021) | 16x19 | 7H, 9H, 7T, 9T | 8T | 7H | 6H, 6T |
| `head-radical-team-2025` | RADICAL TEAM 2023 & 2025 | 16x19 | 8H, 8T | 7H | 8H | 6H, 7T |
| `head-speed-mp-2024` | SPEED MP & MP L 2024 | 16x19 | 7H, 9H, 7T, 9T | 8H | 7H | 6H, 9T |

The mains start at the end that brings them to the tie-off holes (the chart names no start end).

## 2026-12-15 additions

The [08VC98L](https://www.yonex.com/tennis/08vc98l) and
[08VC26G](https://www.yonex.com/tennis/racquets/junior/08vc26g) product sheets give a throat start,
skips at 8H, 7T and 9T, mains tied at 8T and crosses from 8H tied at 6H and 9T.
[Klipper USA](https://klipperusa.com/pages/yonex-tennis-racquet-patterns) names the 2022 EZONE 110
explicitly. In our notation it skips 8H and 8T, ties mains at 7T and starts crosses at 8H with
tie-offs at 6H and 11T. Other new frames without a confirmed generation-specific pattern use the
guide's general pattern logic.
