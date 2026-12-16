# coverage-check

Checks that everything a data pack or resource pack can hold in vanilla Minecraft has a kind in MSM, or a written reason why not ([ADR 0148](../../docs/adr/0148-plain-everywhere.md) D4). `docs/COVERAGE-AUDIT.md` section 1 is written from its output.

```sh
node tools/coverage-check/index.ts [--json]
```

It prints a table (folder or registry, target, kind or reason), the reasons counted per target and any problem; the exit code is 0 when there is none, 1 when there is one, 2 for a bad argument. `--json` prints the rows, the problems and the counts.

## What it checks

For each built-in target (`@msm/targets`' `builtInTargets`), from the target's vendored mcmeta data (`vendor/mcmeta/files.json` beside `registries.json`):

- **Data folders**: every folder under `data/minecraft/`, with tag and world generation folders one level deeper (`tags/item`, `worldgen/biome`) and world generation tags two (`tags/worldgen/biome`); the left-out `.nbt` pattern counts as the `structure` folder. The names `tags` and `worldgen` come from the target's `folders.data`.
- **Asset folders**: every folder under `assets/minecraft/`. Files directly under the namespace (`sounds.json`, `gpu_warnlist.json`) are not folders and are not listed.
- **Registries**: the registries of `registries.json` that a pack fills or tags: each with a data folder of its own (a tag registry `tag/x` by `tags/x`), each registry a tag registry tags, the target's `dev.worldDataFolders`, and each registry a built-in kind names.

A folder is matched by a `minecraft:` kind of the built-in plugins (`app/src/renderer/src/plugins/built-in.ts`, loaded as `tools/check-project` loads them) when the kind, lowered once with its new-element data on that target, writes a file in it. A registry is matched by any kind whose `registry` (or id without `minecraft:`) is that registry, so `registry/block` is matched by `msm:block`.

On a target that reads some data paths under other names (`folders.dataRenamed`, plugin API 1.54.0, ADR 0158 A4), the lowered paths and the kinds' registries are renamed as the host renames them: on 1.21.11 `data/worldgen/configured_feature` and `registry/worldgen/configured_feature` are matched by `minecraft:worldgen/feature`, and `worldgen/feature` there is the code registry of feature types, which no kind names.

## reasons.json

Every entry without a kind needs one line, keyed by the entry as the table prints it (`data/<folder>`, `assets/<folder>` or `registry/<name>`):

| `reason` | Means | Needs |
|---|---|---|
| `cut` | Decided against | `adr` (four digits) |
| `waits` | Comes later | `on`: what it waits on |
| `code-only` | A registry vanilla fills only from code, so a pack cannot add to it | |
| `covered-by` | Another route writes it | `on`: a kind id (checked) or an asset route such as `project assets` |

Each line has a plain `why`. A line applies on every target where its entry has no kind. The test (`coverage-check.test.ts`, in `pnpm --filter @msm/tools test`) fails on an entry with neither a kind nor a reason, on a reason whose entry exists unmatched on no target (gone, or now matched: remove the line), on a `cut` without an ADR, on a `waits` or `covered-by` without `on`, on a `covered-by` naming a kind no built-in plugin contributes, and on a line given twice. So a new target (`tools/new-target`) or a re-pin whose game has a new folder fails until a kind or a reason is added.
