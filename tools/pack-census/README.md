# pack-census

The census of B1237 (ADR 0151): what real data packs, resource packs and mods hold, measured against MSM's own placement and schemas on each built-in target. Run by hand, never in CI: it uses the network. Its answers are in `docs/reference/spikes/b1237/`.

```sh
NODE_USE_ENV_PROXY=1 node --max-old-space-size=5120 tools/pack-census/index.ts \
  --work <scratch>/work --downloads <scratch>/downloads \
  [--out docs/reference/spikes/b1237/census.json] [--targets mc-a,mc-b] \
  [--packs 35] [--mods 30] [--content-mods 15] [--other-mods 20] [--largest 10] [--aggregate-only]
```

`NODE_USE_ENV_PROXY=1` is only needed behind a proxy (Node's own `fetch` does not read `HTTPS_PROXY` without it). Keep `--work` and `--downloads` outside the repository.

## What it does

- **Samples** Modrinth's most downloaded projects with a version for each target's `mcVersion` (`GET /v2/search`, `index=downloads`, the `project_type` and `versions` facets; mods by the loader's category): `--packs` data packs and resource packs, `--mods` Fabric mods, `--content-mods` Fabric mods in the categories of mods that add blocks, items, mobs or land (decoration, mobs, worldgen, equipment, food, adventure; the most downloaded are mostly libraries and client mods), `--other-mods` Forge, NeoForge and Quilt mods (their identity files only), and the `--largest` largest packs it finds under 1 GB among the 300 most downloaded data and resource packs of each target (their primary files' sizes from `GET /v2/versions`). Each project's newest version for the loader and Minecraft version is asked once (`GET /v2/project/{id}/version`).
- **Downloads** each primary file from `cdn.modrinth.com` only, into a new empty folder of its own under `--downloads`, checks its SHA-512 against Modrinth's as it streams (a mismatch deletes it), reads it through `@msm/interop`'s pack reader (`openPackArchive` over `openNodeRangeFile`; never extracted, never run) and deletes the folder. Nothing downloaded outlives its read.
- **Reads** (`classify.ts`): the pack's root, `pack.mcmeta` (leniently), what it is (`identifyPack`), its overlays, and every file placed as the bring-in will place it: B1222's `placeOf` asked about the same path in Minecraft's namespace (the tool's copy of B1242's namespace option), the five asset folders the exporters copy, or kept as is with the folder and who reads it. Plural folders of older versions are renamed first. JSON is parsed strictly, then leniently; each placed element is validated with `validateJson` against the target's schema and registries (the pack's own ids included), lowered in memory and compared with the file (JSON equal once parsed; functions line for line; structure templates read back by MSM's own `.nbt` importer). For a mod: its metadata, Mixin configurations and the `@Mixin` targets of their classes (`readClassNames`: the annotation's names only, no method body), entry points, nested jars, access widener, load conditions, and what its files name (block states, item definitions and language keys).
- **Keeps** each file's counts in `--work/results/` (a stopped run picks up where it was), sampled problem messages in `--work/problem-samples.json` (they can name a pack's ids, so they stay outside the repository) and Modrinth's answers about its own API in `--work/api.json`. `--out` receives counts, slugs and licence ids only; `--aggregate-only` rewrites it from `--work` without the network.
- **Rate:** one API call every 400 ms at most (150 a minute; Modrinth allows 300) and a pause when fewer than 60 calls remain; a generic user agent naming the app, nothing about the person running it.
