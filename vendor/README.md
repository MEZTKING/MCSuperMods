# Vendored packages

Third-party code kept in this repository unchanged, each under its own licence. Biome does not check this folder (`!**/vendor` in `biome.json`).

- `blockloom-core/`: `@blockloom/core` 1.17.0 (engine versions: block 2.0.0, item art 1.2.0, skin 1.0.0, mask 1.0.0, icon 1.0.0, painting 1.0.0; the unused item 1.0.0, theme 1.0.0 and item theme 1.0.0 come with it), the texture engine of [Blockloom](https://github.com/MEZTKING/blockloom), copied unchanged from the tag `core-v1.17.0` (commit bc16f7de8d8075b99ca625652a122127236068e5), MIT Licence, Copyright (c) 2026 Lelouch (`blockloom-core/LICENSE`). Used by `@msm/plugin-library` for the picture slots (ADR 0135; since B950 every slot but the lucky block) and the Painting flow's landscape. To update, copy the `core/` folder of a newer `core-v*` tag over it, name the tag and commit here, and update the golden test (`packages/plugins/library/test/art-blockloom.test.ts`, which runs every golden file the core ships).
