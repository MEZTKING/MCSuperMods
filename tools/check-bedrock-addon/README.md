# check-bedrock-addon

Checks Bedrock add-ons that **Export for Bedrock** makes, without Bedrock (ADR 0155 D14 and A11). CI runs it on MSM's sample and on every library example (`.github/workflows/ci.yml`).

```sh
node tools/check-bedrock-addon/index.ts [add-on files or folders...] [--sample] [--library] [--target <target id>|all] [--json] [--write-floor] [--write-marks]
```

- **An add-on**: a `.mcaddon`, two `.mcpack` files, two pack folders, or a folder holding any of these (an export's folder). Each pack is known by its manifest's module type. Without `--target` it is checked against the default target's facts (both built-in targets pair with the same Bedrock version).
- `--sample` exports `fixtures/sample-bedrock-addon` on each target with the real exporter and the real `.mcstructure` writer, checks it, and compares every file but the structures with the goldens `@msm/exporters` keeps in `fixtures/sample-bedrock-addon/addon/<target id>/` (`packages/exporters/test/bedrock-addon/sample.golden.test.ts`; the structures are pinned there as jobs).
- `--library` builds every starter (each question at its default) and every example the target offers, exports each with the real exporter twice (the bytes must match), checks each, and counts the entries that export with **nothing left out** (whole, or with changes) and those that go **whole**. Both counts must stay at or above `floor.json`; `--write-floor` writes the counts measured. It also compares the **Works on Bedrock** marks (below) with what it measured and fails when they differ; `--write-marks` writes them.
- `--server <folder>` loads the sample and the library on a real **Bedrock Dedicated Server** instead (B1445; below). It takes `--sample`, `--library`, `--target` and `--json` only.
- `--json` prints one JSON report. The exit code is 0 when everything passed, 1 when something failed or the library fell below its floor, 2 for bad arguments.

## On a Bedrock Dedicated Server (`--server`, local only)

```sh
node tools/check-bedrock-addon/index.ts --server <Bedrock Dedicated Server folder> [--sample] [--library] [--target <target id>|all] [--json]
```

**It needs your own agreement to Mojang's terms.** Bedrock Dedicated Server is Mojang's software, downloaded from minecraft.net under the Minecraft End User License Agreement and Privacy Policy. Only you can agree to them: download and unpack the server yourself into a folder of your own, outside the repository. This tool never downloads anything, refuses to run without the folder, and is **never run in CI**; no file of the server, its logs or Mojang's packs is ever committed, cached or put in a workflow. B1445 ran it in a session's scratchpad on 2026-12-20 after the user agreed (`docs/reference/spikes/b1445/README.md`).

What it does, a target at a time (`server.ts`, `server-addons.ts`):

1. Exports the sample (`--sample`) and every library entry the floor counts (`--library`: those with nothing left out) with the real exporter as pack folders. Each add-on gets four UUIDs made from its key, and each library entry is built in a namespace of its own (`msm_l<n>`), so several share one world.
2. Sets three lines of the folder's `server.properties` (`level-name=msm-check`, `content-log-console-output-enabled=true`, `content-log-level=info`) and puts the file back as it was afterwards.
3. Starts the server once with an empty world, to learn the warnings and errors the server gives of its own; then, twenty add-ons a start, makes the world `worlds/msm-check/` afresh with each add-on's packs in `behavior_packs/<ns>_bp` and `resource_packs/<ns>_rp` and the world's two lists written by `@msm/interop`'s `writeBedrockWorldPacks` (the lists **Put it in a Bedrock world…** writes), starts the server (`LD_LIBRARY_PATH` set to the folder), sends `stop` once it says "Server started." and reads everything it printed. The world is removed at the end.
4. Gives each warning and error to the add-on whose namespace (`ns:` or `/ns/`), pack folder or UUID it names, and checks each behaviour pack is in the server's `Pack Stack` line. An add-on with a line, or a start with a line naming no add-on (such as Bedrock's "Failed to parse field" after an item's error), runs again alone, and that run is its answer.

It prints each add-on with a warning or an error and its lines, then a count a target (loaded clean, with warnings, with errors). The exit code is 1 when the server gave any add-on an error or left a behaviour pack out of its pack stack, 2 for bad arguments or a folder without `bedrock_server` and `server.properties`.

What the server cannot show: it does not read a resource pack's files (it only hands the pack to players who join), so pictures, models, client entities, sounds and words are checked offline only; nothing is drawn; and it says nothing of the Windows game's development folders or the `minecraft://` link. Those stay the user's Windows check (`docs/guide/bedrock-projects-check.md`).

## What it checks

The structural checks (`checks.ts`), every rule's names from the paired version's add-on facts:

| Check | What |
|---|---|
| `manifest` | Both manifests well formed: the facts' format, a name, a description, three-number versions, the facts' `min_engine_version`, the facts' module type. |
| `uuid` | Four UUIDs (two headers, two modules), each valid, all different. |
| `dependency` | The behaviour pack depends on the resource pack by its UUID and version; the resource pack does not depend back (A7). |
| `folder` | Every file in a folder its pack takes (Microsoft's list of a pack's contents), with an ending that folder takes; names of letters, digits, `_`, `-` and `.` only. |
| `identifier` | Every identifier `namespace:name` within the facts' pattern, no reserved namespace; picture short names the same. |
| `reference` | Every picture, flipbook tile, geometry, animation, render controller, loot table, sound file and sound event, item, block, mob, function and language key a file names is in the add-on, or is a name in the facts (`minecraft:` items and blocks, the built-in geometries, the default render controller); `languages.json` lists exactly the `.lang` files; every block, item and mob has its words in `en_US.lang`; every mob has a client entity. |
| `leftover` | No `$msm` reference left in any text. |
| `format` | Block and item files at least the facts' format version (A2). |
| `json` | Every `.json` file parses as UTF-8 JSON. |
| `structure` | Every `.mcstructure` reads with MSM's reader (`@msm/interop`), within the facts' largest size, naming only Minecraft's blocks or the add-on's own. |
| `icon` | Each `pack_icon.png` a square PNG of at most 256 pixels a side (A7). |
| `origin` | For an export: every file is listed with its origin (an element, a project asset not under `assets/minecraft/`, or MSM's own manifest, icon, lists and texts), and every listed file is there. |
| `zip` | Each zip's entries in sorted order, with one fixed time. |
| `determinism` | For an export: the same project gives the same bytes twice; for the sample, the files equal the goldens. |
| `schema` | Every JSON file validated against the JSON schema of its file type, and every `.lang` line against MSM's line rule. A JSON file with no schema fails. |

## The schemas

- **`@minecraft/bedrock-schemas`** at the paired Bedrock version (MIT, "Copyright (c) Microsoft Corporation"; its `LICENSE` stays in the installed package). A devDependency of `@msm/tools` only (B1302), never in the app: `tools/check-deps` refuses it anywhere else, and this tool's test fails if the app or any package's `src/` imports it. Each file's schema is found through the package's catalogue (`schemas/catalog.json`: each document's pack type and pack folder; the root `catalog.json`'s file patterns where one folder holds several types). The resource pack's `animations/` and `animation_controllers/` take the behaviour pack's documents of the same name, which say they serve both packs; `blocks.json` takes the document whose title names it. The schemas are draft-07 and validated with Ajv (`ajv`, MIT, a devDependency of `@msm/tools`).
- **Corrections.** The package's schemas are made from sampled files, and a few contradict their own descriptions or Microsoft's pages. Each is corrected by name in `schemas.ts` (`PACKAGE_CORRECTIONS`) before use, and the test fails when one no longer applies, so an update of the package that fixes it is noticed: `languages.json` and `flipbook_textures.json` are lists, a format 2 manifest's module versions are three numbers, geometry numbers are numbers, `set_data`'s data may be a number, the items that tempt a mob are a list, a block's `minecraft:loot` is a path, and a block's collision box may be one box. One file the schemas name, `common/expression.schema.json`, is not in the package; it is taken as any value.
- **MSM's own** in `packages/targets/<target id>/bedrock-schemas/` (the same bytes in every target, compared by the test; credits in its `SOURCE.md`), written from Microsoft's documentation (CC BY 4.0): shaped, shapeless and furnace recipes (the package's recipe schema is the brewing mix's alone), the resource pack's `sounds.json` and the `.lang` line rule. A recipe of another type, such as a smithing transform, has no schema and fails.

## The floor

`floor.json` pins, a target, the library entries that export with nothing left out (`nothingLeftOut`) and those that go whole (`whole`). B1300's classifier counted 86 and 33 under ADR 0155 D6 as first written; the real exporter measured 73 and 5 on both targets at B1314 (`floor.test.ts` says why). The pack's own metadata (`msm:mod`, `pack.mcmeta`) is not given to the exporter, as the manifests are the add-on's metadata.

## The marks

`packages/plugins/library/src/bedrock-marks.json` holds, a target, the library entries Bedrock takes with nothing left out (**Works on Bedrock**) in two lists: those with no change beyond a name (`works`) and those whose changes are more than a name (`withChanges`, **Goes with changes**; ADR 0160 D2 as found). An entry whose only change is a name (every left-out line with `section: 'name'`: Bedrock's rule on `/`, `-` and `.`) is not marked with changes, as a Bedrock project's names keep to the rule. The library reads the file as data through `@msm/plugin-library/bedrock-marks` (never its index, which is in the window's first paint), and the app's lazy `components/bedrock-marks/` chunk puts **Works on Bedrock** starters first in New project and folds the Creator's other flows under **Java only** in a Bedrock or Both project. `floor.test.ts` fails when the marks differ from the measured set; `--library --write-marks` writes them. B1435 measured 73 a target: 33 with no change beyond a name, 40 with changes beyond it.
