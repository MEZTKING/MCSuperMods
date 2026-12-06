# Pictures: where the reference sheets are

MSM draws pictures with Blockloom only ([ADR 0141](../../adr/0141-blockloom-is-the-only-drawer.md)): the vendored `@blockloom/core` 1.17.0 draws every picture slot but the lucky block (B950: block faces, plants, items, worn layers, masks, the effect icon and particles; the banner and shield masks in the mask grey, the trims in the trim key's greys), and the lucky block and the few finishes it does not draw get their placeholder in the look's colours (the slot's own layout where it has one). No Minecraft texture is opened, traced, measured or compared (ADR 0092 D12).

The measured contact sheets, the report and how to regenerate them are in [`quality/`](quality/README.md) (ADR 0140 D9, B941).

MSM's own vanilla-style generator of ADR 0092 option B (the Classic drawer), its contact sheet `sheet.png` (`UPDATE_ART_SHEET`) and its goldens were removed by B960 (ADR 0141 D1). The git history keeps them: the last commit with the sheet is the parent of B960's.

What the earlier notes here still say about the colour maths holds for the parts that remain (`art/colour.ts`, `art/ramp.ts`, `art/noise.ts`): Node and Electron both run V8, whose `Math.cbrt`, `Math.pow`, `Math.atan2`, `Math.hypot`, `Math.sin` and `Math.cos` come from its own fdlibm port on every platform, so the same inputs give the same bytes on Linux, Windows and macOS. `ART_HUE_SHIFT` (12 degrees, now in `art/ramp.ts`) is kept for the picture clean-up and the trim key.
