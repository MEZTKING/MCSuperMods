# Blockloom: wishlist for upstream

What MSM would like changed in Blockloom itself (https://github.com/MEZTKING/blockloom, the user's own project). MSM vendors `@blockloom/core` unchanged in `vendor/blockloom-core/` and updates it only by tag ([ADR 0135](../adr/0135-blockloom-block-pictures.md) D1), so anything that needs the core changed is written here, with its evidence, for the user to take upstream ([ADR 0140](../adr/0140-block-picture-taste-loop-and-quality-report.md) D12). When a tag carries a fix, reserve B950 picks it up and the entry is marked done with the tag.

Each entry: what is wrong, the evidence (material, face, finish, seed, the numbers from `tools/art-quality`, a crop under `docs/reference/art/quality/crops/`), the change asked for, and its status.

Core at the time of writing: `core-v1.1.0` (commit 31abd25), engine 1.0.0.

## Known before the report (2026-12-06)

### U1 `tint` gives black pixels

- **What:** `generate({ tint })` hands `{ h, s, l }` to a palette function that reads `{ hue, sat, light }`, so every pixel comes out black (found at B800, ADR 0135 D3). MSM uses `promptColor` instead.
- **Asked:** read the same field names in both places, and a golden case with a tint.
- **Status:** open.

### U2 A palette as input

- **What:** the core takes one tint (`promptColor`); a person's own colours cannot be given. MSM's **Match my picture** maps colours after the core has drawn (ADR 0140 D6), which loses the core's own ramp shaping.
- **Asked:** an option `palette: string[]` (two to eight colours, darkest first) that the material renderers use as their ramp.
- **Status:** open.

### U3 A deepslate ore

- **What:** there is no deepslate ore material; MSM draws deepslate with crystals and flecks in the ore's colour (ADR 0135 D3).
- **Asked:** a `deepslate_ore` recipe per ore, or an `ore` option on the deepslate material.
- **Status:** open.

### U4 The finish's parts as options

- **What:** `FINISH_CONFIG` ties grain, depth, dither and clutter together per finish; only `grain` can be set on its own. The pick-the-best loop (ADR 0140 D2) would like to vary depth, dither and clutter too.
- **Asked:** accept `depth`, `dither` and `clutter` in `GenerateOptions`, each overriding the finish's value.
- **Status:** open.

### U5 Tinted greys

- **What:** every tint is lifted to at least 0.24 saturation, so a grey look cannot tint (MSM keeps the material's own colours for greys, ADR 0135 D3).
- **Asked:** let a low-saturation `promptColor` darken or lighten without adding colour.
- **Status:** open.

### U6 Tiling guarantee

- **What:** not yet measured. ADR 0140's seam score (B941) will say which materials, faces and finishes do not tile.
- **Asked:** to be filled in from the report (B944): every material seamless on every face, and a golden case that checks it.
- **Status:** waiting for B941.

## From the quality report

(Filled in by B944 from `docs/reference/art/quality/report.md`.)
