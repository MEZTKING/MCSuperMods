# Export to Bedrock: plan and briefs

Orchestrator, 2026-12-10, at commit `eee92840` (the 26.4 plan's M0 to M3 and B1215b merged; ADR 0150's C0 and C1 merged; ADR 0151's I0 and B1241, B1243 merged, B1240 and B1242 not yet; plugin API 1.50.0). Design: [ADR 0155](adr/0155-export-to-bedrock.md) (Proposed: D1 to D18, BQ1 to BQ21, limits EL1 to EL14, nine vetoable defaults). The user's words (2026-12-10, "do all" of a list including): **Export to Bedrock**, a project as a Bedrock add-on (a behaviour pack and a resource pack, `.mcaddon` or `.mcpack`) where the two editions overlap, with a plain report of what is Java-only and left out, each with a reason. Brief ids **B1300 to B1319**; reserves **B1320 to B1329**; **B1330 to B1339** are not assigned (kept for findings at the fold or the close). Another planner uses B1261 to B1299 and ADRs 0152 to 0154. Three plans are open beside this one: Minecraft 26.4, the release ([ADR 0149](adr/0149-minecraft-26-4-release.md), [`PLAN-minecraft-26-4.md`](PLAN-minecraft-26-4.md)), Change anything in Minecraft ([ADR 0150](adr/0150-change-anything-in-minecraft.md), [`PLAN-change-minecraft.md`](PLAN-change-minecraft.md)) and Bring in a pack or mod ([ADR 0151](adr/0151-bring-in-a-pack-or-mod.md), [`PLAN-import-packs-and-mods.md`](PLAN-import-packs-and-mods.md)), whose approved reserve **B1260** reads Bedrock packs in while this plan writes them out (ADR 0155 D16). Section 4 names every file this plan shares with them and when it may take each.

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| The user, 2026-12-10 | **Export for Bedrock…**: a `.mcaddon` (or two `.mcpack` files) from any project, with **What Bedrock gets** and **Left out** before, and `MSM Bedrock report.txt` beside the files | B1303, B1311, B1312 |
| The user, 2026-12-10 (blocks, items, recipes, loot tables) | Blocks with Bedrock's components, states and geometry; items; recipes; loot tables | B1305, B1306, B1307 |
| The user, 2026-12-10 (textures, sounds, language files) | `terrain_texture.json`, `item_texture.json`, flipbooks, `sound_definitions.json`, `.lang` files | B1304 |
| The user, 2026-12-10 (simple mobs) | Behaviour and client entity files, the project's Blockbench geometry and animations, spawn rules, spawn eggs | B1308 |
| The user, 2026-12-10 (functions, structures) | Functions whose every command exists on Bedrock; structures as `.mcstructure` | B1309, B1310 |
| The user, 2026-12-10 (version, identifiers, UUIDs, icons, testing) | The paired Bedrock version's facts in the targets; identifier rules; stable UUIDs; pack icons; checks without Bedrock; the user's check list | B1300, B1301, B1302, B1314 |
| ADR 0119 D1 (Everything visible live) | **On Bedrock**, a preview tab following edits, and the dialog's card | B1313, B1312 |
| ADR 0151 reserve B1260 | One set of Bedrock names for reading and writing packs; a round trip of MSM's own add-on | B1302, B1318 |

**Not in scope:** a Bedrock target or Bedrock-first editing; MSM's runtime on Bedrock (rules, scripts, events, key binds, HUD, screens, vehicles: reserve B1323); particles (B1325); world generation (B1326); worn armour looks (B1322); block types that need code (B1324); Minecraft's own files changed (B1321); reading anything from the user's Bedrock install; Bedrock Dedicated Server in CI (B1320 is a person's script); any change to the other plans' briefs, the reserves and follow-ups of closed batches.

## 1. What was checked, and what is true in the code

Checked at `eee92840` and on public pages on 2026-12-10 (nothing downloaded into the repository):

- **E1** Projects are Java-first: `Project.targets` names `mc-26.3` and `mc-26.4`; every kind lowers by `ElementKind.lower(element, target)` (`packages/plugin-api/src/contributions.ts`); exporters write vanilla packs, the Fabric content jar, the Java project and the Paper plugin. `@msm/exporters/paper-plugin` is a package entry loaded by `import()` only, never re-exported from `src/index.ts` (the pattern for `@msm/exporters/bedrock-addon`).
- **E2** `tools/check-deps/layers.json`: `@msm/exporters` may depend on `@msm/plugin-api`, `@msm/schemas`, `@msm/core`, `@msm/targets` and the built-in plugins, **not** `@msm/interop`; plugins on `@msm/plugin-api`, `@msm/schemas`, `@msm/targets`. So the `.mcstructure` writer (`packages/interop/src/bedrock/mcstructure.ts`) is passed to the assembler as a function by the host (ADR 0155 D8).
- **E3** `ConversionFacts.bedrock` (`BedrockFacts`, plugin API 1.46.0, `packages/plugin-api/src/target.ts` from line 4716): `version` `[1, 26, 60, 0, 0]` on both targets, `paletteVersion`, `biomeIds`, `biomesWithoutId`, `fallbackBiome`, `loadBlockTables()`; `conversion-facts/shared.ts` is byte for byte the same in both targets (`packages/targets/all/test/conversion-facts.test.ts`); `conversion-facts/tables/measured.generated.ts` written only by `tools/measure-bedrock-blocks` (about 36 KB for both targets), re-measured on the 26.4 release by B1215 (same bytes). Chunker 1.21.0 is still the newest release (B1215).
- **E4** `msm:geo_model` stores a `minecraft:geometry` document and `msm:animation` an animation document as GeckoLib takes them from Bedrock (`packages/plugins/models-anim/src/kinds/index.ts`; `lowering/shared.ts` makes a numeric `format_version` a string). Blockbench import writes them (`@msm/interop` `blockbench/`).
- **E5** Resource pack kinds: `minecraft:lang`, `minecraft:sounds`, `minecraft:model`, `minecraft:block_definition`, `minecraft:item_definition`, `minecraft:atlas`, `minecraft:font`, `minecraft:equipment`, `minecraft:particle` and others; data pack kinds include `minecraft:recipe`, `minecraft:loot_table`, `minecraft:function`, `minecraft:advancement`, `minecraft:predicate`, `minecraft:item_modifier`. MSM's own: `msm:block`, `msm:item`, `msm:entity` with behaviours such as `msm:breakable`, `msm:light_emitter`, `msm:flammable`, `msm:shape`, `msm:health`, `msm:movement`, `msm:ai_goals`, `msm:attack`, `msm:food`, `msm:tool`, `msm:durability`, `msm:armor`, `msm:breedable`, `msm:tameable`, `msm:rideable`; `msm:building` and `minecraft:structure` in the structures plugin. `TargetFacts.blocks.modelTemplates` names 87 vanilla model templates (names only; MSM has no vanilla model bodies).
- **E6** `@msm/schemas/mcfunction` parses function lines on each target's vendored command tree; `CommandFacts.forms` (`CommandFormName`, about 140) are the forms MSM's own lowerings write.
- **E7** `Project.settings` is `Record<string, Json>`, saved as written; no stable project id; the pack picture is `assets/<ns>/pack.png` (`studios/PackSettings.tsx` `packPicturePath`); `DEFAULT_MOD_VERSION` is `1.0.0` in the Fabric jar exporter (no project version).
- **E8** Exports run in the renderer (`session/project-session.ts` imports `@msm/exporters/paper-plugin` lazily; `paperPluginPreview`); File > Export lives in `app/src/main/menu.ts`, the toolbar's More > Export in `components/Toolbar.tsx` (`onExportPaperPlugin`); the Paper card is `components/ExportPaperDialog.tsx` with its words in `export-paper-model.ts`.
- **E9** Newest stable Bedrock: **1.26.70** (`bedrock-samples` `version.json`: `1.26.70.3` dated 08-12-2026; `1.26.60.5` 27-10-2026; `1.26.50.4` 15-09-2026). Mojang numbers both editions by year since 2026 (minecraft.net's "Bedrock Edition 26.60" changelog; a hotfix 26.62).
- **E10** `Mojang/bedrock-samples`: folders `behavior_pack/`, `resource_pack/`, `metadata/`, `documentation/`, `version.json`; **licence: the Minecraft End User License Agreement** (`LICENSE.md`), not MIT. Read in a scratch folder by the spike only; nothing of it committed or used in a test.
- **E11** Microsoft's Creator documentation (`MicrosoftDocs/minecraft-creator`, learn.microsoft.com): CC BY 4.0 for documentation, MIT for code (repository page). The manifest reference (updated 2026-04-21): `format_version` 2 for resource and behaviour packs, 3 in preview since 1.21.110 (semver strings, pack settings, `metadata.authors` required); `min_engine_version` `[a, b, c]` and "always use the highest version currently available"; modules `resources`, `data`, `world_template`, `script`; `metadata.generated_with` (names of `[a-zA-Z0-9_-]` up to 32 characters, semver versions) and `product_type` `"addon"`.
- **E12** Identifiers: Microsoft's add-on guidance says not to use `minecraft:` for custom content; MCPE-53306 records a custom block in `minecraft` refused; MCPE-137614 lists namespaced and non-namespaced file types. Allowed characters not found (BQ3).
- **E13** `Blockception/Minecraft-bedrock-json-schemas`: schemas for the behaviour and resource file types MSM would write; its page names BSD-3-Clause and its README mentions Microsoft's CC BY 4.0 and MIT for parts (BQ17 confirms before anything is vendored).
- **E14** Budgets at `eee92840`'s plans (the renderer 22,390,537 at the last brief that reported it, per `PLAN-publish-modrinth.md` P10; first paint 5,623,674 after B1215; ADR 0152's shares +1,000 bytes, +30 KB and +45 KB; ADRs 0153 and 0154 not read): first paint 5,601,147 at B1205 (stop line 5,767,168; the open plans' shares about +27,000 in all); renderer 22,271,869 (stop line 22,858,956; shares +490 KB, leaving about 97 KB); `app.asar` 34,089,628 (stop line 34,603,008; shares +350 KB, leaving about 163 KB); AI prompt 110,296 after B1215b (ceiling 110,300); e2e 87 spec files (90 after the open plans).

## 2. Decisions and questions for the user

The decisions are ADR 0155 D1 to D18. Asked at the close with the checks (none blocks a wave):

1. The add-on is for Bedrock 26.60 or newer (the version Convert a world uses), moving to 26.70 when the converter does. Right?
2. One `.mcaddon` file by default; two `.mcpack` files or two folders under More options. Right?
3. A function with any command Bedrock lacks is left out whole, rather than exported without that line. Right?
4. Block types that need code on Bedrock (doors, beds, signs, crops and the like) are left out, not exported as plain blocks with the same look. Right?
5. Names (never files) from Microsoft's documentation and Mojang's published Bedrock samples may be written into MSM's facts, as MSM does for Java's registries. Right?
6. The add-on's version goes up by one at each export, so Bedrock takes the new one. Right?
7. Mobs drawn with Minecraft's own bodies (no model of your own) are left out until their Bedrock names are checked. Right?
8. The AI helper can check what goes to Bedrock and explain the report, but never exports by itself. Right?
9. A copied project makes the same add-on (the same UUIDs) unless you press **New UUIDs**. Right?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, owner files complete, no loosened tests, `df -h` before building).

- **Read first:** root `CLAUDE.md`; ADR 0155 in full (and its amendment after B1300 once written); ADR 0146 D4, D5, D7, A1, A7 to A9 and WL21; ADR 0134 D2 (the Paper exporter's shape); ADR 0126 D4 (lazy code); `packages/targets/CLAUDE.md`, `packages/exporters/CLAUDE.md`, `packages/plugins/CLAUDE.md`, `app/CLAUDE.md` as the area needs; the last DEVLOG entry; section 7.
- **Who runs what:** every brief at the effort its heading names; a stuck brief is rerun at high effort. At most five briefs of this plan at once.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, `docs/COVERAGE-AUDIT.md`, `docs/LIVE-VIEW-AUDIT.md`, `docs/ONE-MODE-AUDIT.md`, `docs/adr/`, the scoped `CLAUDE.md` files, this plan and the other plans. Lines for them go in the report's "Notes for the plan".
- **Nothing of Mojang's, ever.** No picture, sound, model, JSON body, text or code from `bedrock-samples`, a Bedrock install, Bedrock Dedicated Server or the Java jar is committed, bundled, used in a test, fixture, example or the docs, or written into an add-on. A spike reads `bedrock-samples` at a pinned tag in its scratch folder (`git clone --depth 1 --branch <tag>` or the tag's archive, read with Python `-I` from a folder of its own or by Node scripts kept outside it) and reports **counts, format version strings and names only**. Facts briefs may write **names** (identifiers, component names, format versions, Bedrock's own picture, sound, geometry and render controller names) with their source and date in `CHANGES.md` (ADR 0155 D5); Microsoft's documentation is credited (CC BY 4.0) in `CHANGES.md`.
- **Tests use MSM's own projects**: made-up elements, pictures from `makePng`, a tone `.ogg` MSM writes, geometry MSM's tests write, and `fixtures/sample-bedrock-addon` (B1314). A real Bedrock is never needed by a test.
- **No version literal** outside `packages/targets` (`node tools/check-deps/index.ts`, which already knows Bedrock's pattern since ADR 0146): Bedrock versions, format versions, component names and rules come from `loadBedrockAddonFacts` and `ConversionFacts`.
- **Determinism:** the same project and target give the same bytes (sorted entries, fixed timestamps, keys sorted, UUIDs from the project's record); a golden moves only with the report naming why.
- **References, never tables, in a plugin:** a lowering names a vanilla block, item, biome, tag, picture, sound or function lines with a `BedrockRef` (ADR 0155 D4); only the assembler resolves them (main).
- **Left out is said:** every part not written is a `BedrockLeftOut` with a reason code from the closed list in `@msm/plugin-api` and one plain sentence; nothing is dropped silently, renamed silently or changed silently (ADR 0155 D10).
- **Live view (ADR 0119 D1):** every brief names the view that shows its part (ADR 0155 D12) and how fast it follows an edit.
- **Findable (ADR 0124 D15):** every new command, dialog, tab and guide page gets search words; B1315 adds the golden queries (written by hand).
- **Plain words:** British English, no ids in the default view (ids under More options), Bedrock named "Bedrock" (the platforms it runs on in the guide); every new user-facing sentence listed in the report for B1315.
- **Budgets (ADR 0155 D17):**
  - **First paint:** each brief that touches the app or a built-in plugin's start-up module measures before and after on its own base from an empty `app/out` (`pnpm --filter @msm/app build`, then `node tools/check-size/index.ts`). Shares: B1302 900 bytes (six one-line `lowerBedrock` hooks), B1312 900 (menu, toolbar, palette, Home's card action; the dialog behind a lazy `open.ts`), B1313 200 (the tab's registration), every other brief 0. A brief over its share stops and reports. Stop line 5,767,168.
  - **Renderer (lazy only):** at most +95 KB in all: B1304 4 KB, B1305 16 KB, B1306 5 KB, B1307 6 KB, B1308 8 KB, B1310 1 KB, B1312 32 KB, B1317 3 KB, B1313 20 KB. Stop line 22,858,956. Each app brief reports the real total; if the room left (after the other plans' merged briefs) is less than this plan's remaining shares, it stops and reports.
  - **`app.asar`:** at most +150 KB: the renderer's 95 KB, B1303 20 KB, B1304 3 KB, B1309 10 KB, B1310 2 KB, B1301 and B1302 15 KB packed, B1311 5 KB. Stop line 34,603,008. The vendored schemas (B1314) are never in the app.
  - **The AI prompt:** within 110,300 characters by rewording (B1316).
  - **Time:** B1303 measures the plan and build of the sample (within 3 s on CI) and of a made-up 300-element project (within 10 s); B1313 the tab after an edit (within 300 ms). A miss is a finding, not a stop.
- **Gradle:** none. B1301 runs each target's dedicated server and the pinned converter (JDK 25), not Gradle; it counts as one of HANDOFF's two heavy jobs at a time.
- **Tests:** one case an `it`; exit criteria always include `pnpm lint`, `pnpm typecheck` and the touched packages' tests; app briefs also `pnpm build` and `tools/check-size`.

## 4. Waves and the owner of each shared file

| Wave | Briefs (effort, size) | After | Notes |
|---|---|---|---|
| X0 | **B1300** the spike (high, M) · **B1301** items measured (high, M) | at once | New files and the measuring tool only; no app, plugin API or plugin file. B1301 runs one server at a time. |
| X1 | **B1302** plugin API 1.51.0, the add-on facts and the skeleton (high, L) | B1300 folded into ADR 0155 and this plan; B1301 merged; no other plan holding `packages/plugin-api/` | One executor. Creates every stub the X2 briefs fill, so they never share a file. |
| X2 | **B1303** the assembler (high, L) · **B1304** pictures, words and sounds (medium, M) · **B1305** blocks (high, L) · **B1306** items (medium, M) · **B1307** recipes and loot tables (medium, M) · **B1308** mobs (high, L) · **B1309** functions (high, L) · **B1310** structures (medium, S) | B1302 merged | At most five at once: B1303, B1305, B1308 and B1309 first, then the rest. Each fills only its own stubs. |
| X3 | **B1311** main and its channels (high, M) · **B1314** the checks, the sample and CI (medium, M) | X2 merged; B1311 also after ADR 0151's B1240 has merged and while none of B1276, B1294 or B1263 holds `ipc.ts` | B1314 builds on the merged exporter. |
| X4 | **B1312** the dialog and the doors (high, M) · **B1313** the On Bedrock tab (medium, M) · **B1317** problems in plain words (medium, S) | B1311 merged; B1312 also after ADR 0151's B1244 (`App.tsx`, `menu.ts`, `built-in-commands.ts`) and while none of B1278, B1291 or B1265 holds them | B1313 and B1317 build into B1312's dialog only through B1312's named props: B1312 merges first, they rebase. |
| X5 | **B1315** e2e, guide, search, palette words, changelog (medium, M) · **B1316** the AI helper's words and `bedrock_check` (medium, S) | X4 merged; and the 26.4 plan's M4 (B1216), ADR 0150's C3 (B1231, B1232) and ADR 0151's I5 (B1254, B1255) merged; not while ADR 0152's P4 (B1268, B1269), ADR 0153's B1283 or ADR 0154's B1295 runs | One-owner files across all plans. |
| X6 | **B1318** the round trip with B1260's reader (medium, S) | X5 merged and ADR 0151's B1260 merged | If B1260 has not merged by the close, B1318 becomes a named follow-up. |
| X7 | **B1319** close (main session) | X5 (X6 if run) | ADR 0155 accepted with findings; DESIGN section for Export to Bedrock; this plan folded in and deleted. |
| Reserve | **B1320** to **B1329** (section 6) | | On the user's word. |

**Files this plan shares with the other three.** Whichever wave starts first with one of them holds it until that wave merges; the other waits (a brief that finds the file held stops before editing it and reports). The orchestrator records each handover in the section 7 of every plan concerned. ADRs 0152 to 0154 (another planner, written at the same time: Publish to Modrinth, `PLAN-publish-modrinth.md`, B1261 to B1273; project history, B1274 to B1287; the data pack performance check, B1288 to B1299) are in the fifth column as `PLAN-publish-modrinth.md` section 4 names them; the orchestrator reads the other two plans when they are written and adds their rows before X3.

| File | 26.4 plan | ADR 0150's plan | ADR 0151's plan | ADRs 0152 to 0154's plans | This plan |
|---|---|---|---|---|---|
| `packages/plugin-api/src/target.ts`, `contributions.ts`, `index.ts`, `version.ts`, `package.json`, `CHANGELOG.md`, `test/` | B1212 (merged, 1.49.0) | none | B1241 (merged, 1.50.0) | none (ADR 0152's plan rules out any plugin API change) | B1302 (X1, 1.51.0 or the next free minor) |
| `packages/targets/mc-26.3/src/index.ts`, `mc-26.4/src/index.ts` (lazy hooks), `CHANGES.md` of each | B1210 (merged); reserves B1218 to B1220 (`mc-26.4/src/target.ts`, `index.ts` if GeckoLib or the Java project moves in) | none | B1241 (merged) | none (ADR 0152's plan rules out `packages/targets`) | B1302 (X1: one hook line each, `CHANGES.md` lines) |
| `packages/targets/*/src/conversion-facts/` (`tables/`), `tools/measure-bedrock-blocks/` | B1215 (merged) | none | none | none | B1301 (X0: the item pass and `tables/items*`), then B1302 (the hook into `BedrockFacts`) |
| `packages/targets/*/vendor/` | B1210 (merged) | none | B1241 (merged: `vendor/mcmeta/versions.json`) | none | B1314 (X3: a new `vendor/bedrock-schemas/` only) |
| `tools/new-target/` (`VERIFY.md` lines) | B1209 (merged) | none | none | none | B1302 (X1: the Bedrock facts' re-read lines) |
| `packages/plugins/*/src/index.ts` or the kinds files where `lowerBedrock` is set (blocks-items, datapack, resourcepack, entities, models-anim, structures) | B1212 (merged: `datapack/src/kinds/generic.ts`) | B1228 (C2: `resourcepack/src/kinds/pack-mcmeta.ts` only) | none | none named | B1302 (X1: one hook line per kind, never `pack-mcmeta.ts`) |
| `packages/exporters/package.json` (`exports`), `packages/exporters/CLAUDE.md` | none | none | B1243 (merged: `src/assets.ts`) | none named | B1302 (X1: the `./bedrock-addon` entry) |
| `app/src/main/ipc.ts`, `app/src/preload/index.ts`, `app/src/shared/platform.ts` | B1213 (merged) | B1221 (merged) | B1240 (I1) | B1276 (H1), B1294 (F3), B1263 (P1) | B1311 (X3, after B1240 merged) |
| `app/electron.vite.config.ts` | none | none | B1240 (I1: the bring-in process entry) | none named | none (the assembler runs in main's own bundle) |
| `app/src/main/menu.ts`, `app/src/renderer/src/App.tsx` | none | B1224 (merged) | B1244 (I2) | B1278 (H2), B1291 (F2: `App.tsx`), B1265 (P2: File > Export > **Publish to Modrinth…** and one lazy mount) | B1312 (X4, after B1244 merged) |
| `app/src/renderer/src/components/Toolbar.tsx` | none | none | none named | none named | B1312 (X4: one Export entry) |
| `app/src/renderer/src/commands/built-in-commands.ts` | B1216 (M4) | B1224 (merged), B1231 (C3) | B1244 (I2), B1248 (I3), B1254 (I5) | B1278 (H2), B1283 (H5), B1291 (F2), B1295 (F4), B1265 (P2), B1268 (P4) | B1312 (X4: one command), B1315 (X5: sentences) |
| `app/src/renderer/src/components/home/YourMods.tsx` | none | none | none named | none named | B1312 (X4: the card's action) |
| `app/src/renderer/src/session/plain-problems.ts` | B1213, B1212 (merged) | B1225 (merged) | B1253 (I4: one merge line) | none named | B1317 (X4: one merge line for `plain-problems-bedrock.ts`) |
| The Studio preview's tab list (`app/src/renderer/src/components/preview/`, the file named in B1313's report) | none | B1225 (merged: the banner) | none | none named | B1313 (X4: one tab entry) |
| `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `docs/guide/`, `docs/site/.vitepress/config.ts`, `CHANGELOG.md` | B1216 (M4) | B1231 (C3) | B1254 (I5) | B1283 (H5), B1295 (F4), B1268 (P4) | B1315 (X5, last) |
| `packages/ai/src/prompt/` with its pinned hashes, `packages/ai/src/tools/`, `app/src/renderer/src/ai/tool-executor.ts`, `app/test/ai-prompt-truth*.test.ts` | B1216 (M4) | B1232 (C3) | B1255 (I5) | B1283 (H5), B1295 (F4), B1269 (P4) | B1316 (X5, last) |
| `packages/interop/src/bedrock/` (the reader and `mcstructure.ts`) | none | none | B1260 (I4b: a new `bedrock/packs/` folder) | none | read-only (B1311 passes `mcstructure.ts`'s writer to the assembler) |
| `.github/workflows/ci.yml` | B1211 (merged) | none | none | none named | B1314 (X3: one step) |

Owners within this plan:

| Shared file or folder | Owner |
|---|---|
| `docs/reference/spikes/b1300/` (new: `README.md` with BQ1 to BQ21 answered, `counts.json` with counts, format version strings and names only), the spike's scripts in the scratch folder (never committed) | B1300 (X0) |
| `tools/measure-bedrock-blocks/` (the item pass: `plan.ts`, `measure.ts`, `encode.ts`, `derive.ts`, `report.ts`, `measured.json`, the README, the test), `packages/targets/mc-26.3/src/conversion-facts/tables/items.generated.ts` and `items-unpack.ts` (new), the same in `mc-26.4` (new) | B1301 (X0) |
| `packages/plugin-api/` (ADR 0155 D4's types, `Target.loadBedrockAddonFacts?`, `BedrockFacts.loadItemTables?`, the version, the CHANGELOG, the tests); `packages/targets/mc-26.3/src/bedrock-addon-facts/` and `mc-26.4/src/bedrock-addon-facts/` (new: `shared.ts`, `commands.ts`, `index.ts`, the same bytes in both but `index.ts`), each target's `src/index.ts` (the hook line), `conversion-facts/shared.ts` (the `loadItemTables` member, in both), `CHANGES.md` of each; `packages/targets/all/test/bedrock-addon-facts.test.ts` (new); `tools/new-target/` (`VERIFY.md` lines); the six plugins' hook lines and each plugin's `src/bedrock/index.ts` (new, a dispatcher) with stub modules (`blocks-items`: `blocks.ts`, `geometry.ts`, `items.ts`; `datapack`: `recipes.ts`, `loot.ts`, `functions.ts`; `resourcepack`: `words.ts`, `sounds.ts`; `entities`: `mobs.ts`, `spawn-rules.ts`; `models-anim`: `geometry.ts`, `animations.ts`; `structures`: `structures.ts`); `packages/exporters/src/bedrock-addon/` (new: `index.ts` with the entry's types, and stubs `assemble.ts`, `parts/pictures.ts`, `parts/words.ts`, `parts/sounds.ts`, `parts/structures.ts`, `parts/commands/index.ts`), `packages/exporters/package.json` (`./bedrock-addon`) | B1302 (X1) |
| `packages/exporters/src/bedrock-addon/assemble.ts`, `resolve.ts`, `manifest.ts`, `identifiers.ts`, `lists.ts`, `report.ts`, `record.ts` (new), `index.ts`, `packages/exporters/test/bedrock-addon/` (new: all but the part tests below), `packages/exporters/src/problem-codes.ts` (its `bedrock.*` codes) | B1303 (X2) |
| `packages/exporters/src/bedrock-addon/parts/pictures.ts`, `flipbook.ts` (new), `parts/words.ts`, `parts/sounds.ts`, their tests; `packages/plugins/resourcepack/src/bedrock/` (`words.ts`, `sounds.ts`) and tests | B1304 (X2) |
| `packages/plugins/blocks-items/src/bedrock/blocks.ts`, `geometry.ts` and their tests | B1305 (X2) |
| `packages/plugins/blocks-items/src/bedrock/items.ts` and its tests | B1306 (X2) |
| `packages/plugins/datapack/src/bedrock/recipes.ts`, `loot.ts`, `functions.ts` and their tests | B1307 (X2) |
| `packages/plugins/entities/src/bedrock/` (`mobs.ts`, `spawn-rules.ts`), `packages/plugins/models-anim/src/bedrock/` (`geometry.ts`, `animations.ts`) and their tests | B1308 (X2) |
| `packages/exporters/src/bedrock-addon/parts/commands/` (the translator), `packages/targets/*/src/bedrock-addon-facts/commands.ts` (the table's rows, the same in both), their tests | B1309 (X2) |
| `packages/exporters/src/bedrock-addon/parts/structures.ts`, `packages/plugins/structures/src/bedrock/structures.ts` and their tests | B1310 (X2) |
| `app/src/main/bedrock-export/` (new, pure: `plan.ts`, `build.ts`, `preview.ts`, `jobs.ts`), `app/src/main/platform/bedrock-export.ts` (new: the save dialog, the files, **Open in Minecraft**), `ipc.ts`, `preload/index.ts`, `shared/platform.ts` and a new `shared/bedrock-export.ts` (types), `app/test/main-bedrock-export*.test.ts` (new), `ipc-contract.test.ts` (samples) | B1311 (X3) |
| `tools/check-bedrock-addon/` (new: `index.ts`, `checks.ts`, `README.md`, tests), `packages/targets/*/vendor/bedrock-schemas/` (new, pinned, with `LICENSE` and `SOURCE.json`; or MSM's own schemas if BQ17 says so), `fixtures/sample-bedrock-addon/` (new, MSM's own) with its goldens under `packages/exporters/test/bedrock-addon/sample.golden.test.ts` (new), `packages/plugins/library/test/bedrock-export-floor.test.ts` (new), `.github/workflows/ci.yml` (one step), `docs/guide/export-for-bedrock-check.md` (new: the user's check list) | B1314 (X3) |
| `app/src/renderer/src/components/bedrock-export/` (new: `ExportBedrockDialog.tsx`, `open.ts`, `WhatBedrockGets.tsx`, `LeftOutList.tsx`, `use-bedrock-export.ts`, `gather.ts`, `export-bedrock-model.ts`), `main/menu.ts` (File > Export > **Export for Bedrock…**), `App.tsx`, `components/Toolbar.tsx` (one entry), `commands/built-in-commands.ts` (one command), `components/home/YourMods.tsx` (the card's action), `app/test/components/bedrock-export/` (new), `app/test/components/Home.test.tsx` (the action) | B1312 (X4) |
| `app/src/renderer/src/components/bedrock-export/OnBedrockTab.tsx`, `on-bedrock-model.ts`, `parts/` (new: one view a kind, reusing the existing model, animated model, recipe grid, building and animated picture views), the preview's tab list (one entry), their tests | B1313 (X4) |
| `app/src/renderer/src/session/plain-problems-bedrock.ts` (new, lazy), `session/plain-problems.ts` (one merge line), `app/test/session/plain-problems-bedrock.test.ts` (new) | B1317 (X4) |
| `app/e2e/export-bedrock-path.spec.ts` (new), `app/e2e/fixtures.ts`, `app/test/search/golden-queries.json`, `app/src/renderer/src/search/sources/` (only if a new source is needed: named), `commands/built-in-commands.ts` (sentences), `docs/guide/` (`export-for-bedrock.md` new; `README.md`, `convert-a-world.md`, `copy-a-building.md`, `entities-and-models.md`, `blocks-and-items.md` pointers), `docs/site/.vitepress/config.ts`, `CHANGELOG.md` `[Unreleased]` | B1315 (X5) |
| `packages/ai/src/prompt/` (`app-map.ts` and the topic file the words fit), `packages/ai/src/tools/` (`bedrock_check`), `app/src/renderer/src/ai/tool-executor.ts` and a new `ai/bedrock-check-tool.ts`, `app/test/ai-prompt-truth*.test.ts` and the pinned hashes, `packages/ai/test/` | B1316 (X5) |
| `packages/exporters/test/bedrock-addon/round-trip-b1260.test.ts` or the app test B1260's reader needs (new, named in the report) | B1318 (X6) |

## 5. The briefs

### B1300 The spike: formats, versions, names and the library's fit (wave X0; high; M)

- **Purpose:** answer ADR 0155's BQ1 to BQ21 before any code, so the facts are written once.
- **Read first:** ADR 0155 in full; ADR 0146 A1, A7, A8; section 1 and section 3 ("Nothing of Mojang's, ever").
- **Owner files:** the B1300 row of section 4. Nothing else in the repository.
- **Work:**
  - Read Microsoft's Creator documentation (learn.microsoft.com; the `MicrosoftDocs/minecraft-creator` repository) for every file type of ADR 0155 D6: manifests, blocks and their components, items, entities and client entities, spawn rules, recipes, loot tables, geometry, animations and controllers, sound definitions and `sounds.json`, `blocks.json`, terrain and item texture lists, flipbooks, language files, functions and `tick.json`, structures, commands. Record each answer with its page and date.
  - Fetch `Mojang/bedrock-samples` at the tag of the paired version (`v1.26.60.5`, or the nearest tag with that version) and at `v1.26.70.3` into the scratch folder; count files by type and `format_version`, identifiers by character class, components used, language codes, sound categories, render controllers and materials named by entities; list the format version strings and the names the covered parts need (BQ20). Delete the clone. Record counts, version strings and names only.
  - BQ17: read Blockception's `LICENSE` file and README in full; count the schema files for each file type MSM writes; say whether MSM may vendor them (and under which notice), or must write its own.
  - BQ18 and BQ19: a throwaway classifier (in the scratch folder) over the library's 318 examples and 99 starters on both targets: for each element, would it go, go with changes, or be left out under ADR 0155 D6, and the ten most common reasons, counted; the renderer's and `app.asar`'s size from an empty `app/out`; the packed size the facts would take.
  - BQ21: identifiers MSM's covered parts would name that differ between the two tags.
- **Exit criteria:** `docs/reference/spikes/b1300/README.md` answers BQ1 to BQ21, each with its source, and says which of D3, D5, D6, D9 to D11, D13, D14 and D17 it would change and how; `counts.json` holds counts, version strings and names only (no file body, sentence or picture of Mojang's; a reviewer greps it for `{`-bodies other than counts); `pnpm lint`.
- **Out of scope:** any code in the repository; the facts themselves (B1302).

### B1301 Items measured (wave X0; high; M; JDK 25 server and converter, not Gradle)

- **Purpose:** ADR 0155 D7: the Java item to Bedrock item table (and back), measured on each target's server and the pinned converter.
- **Read first:** `tools/measure-bedrock-blocks/README.md` and its sources; ADR 0146 A5, A8; `packages/targets/*/src/conversion-facts/tables/`.
- **Owner files:** the B1301 row of section 4.
- **Work:** an item pass in the every-state world: every item of the target's item registry (`vendor/mcmeta/registries.json`) one stack each without components, in chests placed by the same frozen functions; to Bedrock and back with the runner; each slot read by `@msm/interop`'s reader (item name, data value, and what came back); items that become air or another item listed; the rows packed and written as `tables/items.generated.ts` with an `items-unpack.ts` beside it (typed locally; B1302 gives the API type and the hook), checked by `--check`; `measured.json` gains the item counts. The 26.4 target follows by `derive.ts`'s rule as the blocks do.
- **Exit criteria:** `node tools/measure-bedrock-blocks/index.ts` twice gives the same bytes; `--check` green; the tool's tests; `@msm/target-*` tests; `node tools/check-deps/index.ts`; `pnpm lint`, `pnpm typecheck`; the table's packed size in the report (within 10 KB for both targets together, else a finding).
- **Out of scope:** the plugin API (B1302); Convert a world's report using the table (a named follow-up).

### B1302 Plugin API 1.51.0, the add-on facts and the skeleton (wave X1; high; L)

- **Purpose:** ADR 0155 D2, D4, D5, D16: the types, the facts in both targets from B1300's answers, and every stub the X2 briefs fill.
- **Read first:** B1300's README; `packages/plugin-api/CLAUDE.md`; `packages/plugin-api/src/target.ts` (`ConversionFacts`, `BedrockFacts`, `loadConversionFacts`'s pattern), `contributions.ts`; `packages/targets/*/src/conversion-facts/` and `all/test/conversion-facts.test.ts`.
- **Owner files:** the B1302 row of section 4.
- **Work:**
  - Plugin API 1.51.0 (or the next free minor), `@experimental`, additive: `ElementKind.lowerBedrock?`, `ElementKind.bedrockLeftOut?`, `BedrockLowerContext` (the add-on facts, the target's facts, `bedrockId`, `pictureOf`, `projectElement(kind, id)`), `BedrockLowering`, `BedrockFile`, `BedrockStructureJob`, `BedrockSharedEntry`, `BedrockRef`, `BedrockLeftOut` with `BedrockLeftOutReason` (a closed list), `BedrockAddonFacts` and its parts, `Target.loadBedrockAddonFacts?`, `BedrockFacts.loadItemTables?` and `BedrockItemTables`; the CHANGELOG entry; tests that a plugin declaring `^1.0.0` loads.
  - `bedrock-addon-facts/` in both targets from B1300's answers (`shared.ts`, `commands.ts` with the rows B1300 found and B1309 completes, `index.ts`), the hooks as non-enumerable properties with a dynamic `import()`; `loadItemTables` wired to B1301's tables; `all/test/bedrock-addon-facts.test.ts`: the two `shared.ts` and `commands.ts` byte for byte the same, `version` equal to `ConversionFacts.bedrock.version`, every name list sorted, every format version present for every file type of D6; `CHANGES.md` lines with sources (Microsoft's documentation credited); `tools/new-target`'s `VERIFY.md` gains "re-read the Bedrock add-on facts" lines.
  - The skeleton: the `./bedrock-addon` entry in `packages/exporters/package.json`; `bedrock-addon/index.ts` (the entry's types: `BedrockAddonInput` with `writeMcstructure`, `BedrockAddonPlan`, `BedrockAddonResult`) and stub part modules, each returning nothing and naming its owner brief in a comment; each of the six plugins' `lowerBedrock` hook lines (`(e, ctx) => import('./bedrock/index').then((m) => m.lower(e, ctx))`) on the kinds of ADR 0155 D6, `bedrockLeftOut` sentences on the other kinds of those plugins (one sentence a kind, in words), and each plugin's `src/bedrock/index.ts` dispatching to stub modules that return a `BedrockLeftOut` "not yet" for every element.
- **Exit criteria:** `pnpm --filter @msm/plugin-api test`, `pnpm --filter "@msm/target-*" test`, `pnpm --filter @msm/targets test`, the six plugins' tests, `pnpm --filter @msm/exporters test`; `node tools/check-deps/index.ts`; `pnpm lint`, `pnpm typecheck`; first paint within +900 bytes from an empty `app/out`; the facts' packed size in the report.
- **Out of scope:** any real lowering (X2); the app.

### B1303 The assembler: references, manifests, lists, zips and the report (wave X2; high; L)

- **Purpose:** ADR 0155 D8, D9, D10 and D6's "Pack" row: one pure function from the lowerings, the assets and the record to the add-on's files and the report.
- **Read first:** `packages/exporters/CLAUDE.md`; `src/paper-plugin/index.ts` (the entry's shape), `src/zip.ts`, `src/manifest.ts`, `src/problem-codes.ts`; B1302's types.
- **Owner files:** the B1303 row of section 4.
- **Work:** `assemble(input)` (`plan` alone for the card, `build` for the files): resolve every `BedrockRef` with the block and item tables, biome facts and the part modules' answers (pictures, words, sounds, commands, structures through their stubs, filled by their owners); a reference with no answer removes the part holding it and adds a `leftOut` line; identifier rules and collisions (D10); the manifests with the record's UUIDs and version (`record.ts`: read, make on first export, bump; `New UUIDs`); the pack icons from the pack picture (square, scaled per BQ4) or MSM's default icon; `.mcaddon`, two `.mcpack` and folder layouts per BQ4; `MSM Bedrock report.txt` (grouped: Goes, Goes with changes, Left out, by part, sorted, the same words the dialog shows); the `bedrock.*` problem codes; a list of every file's origin for B1314's check.
- **Exit criteria:** tests over fake lowerings (every reference kind resolved and unresolved, collisions, a reserved namespace, the first export's record and a re-export's bump, each layout, the report's lines, determinism: the same input twice gives the same bytes); the timings of section 3 on a made-up 300-element project; `pnpm --filter @msm/exporters test`, `pnpm lint`, `pnpm typecheck`.
- **Out of scope:** the parts (B1304, B1309, B1310), the channels (B1311).

### B1304 Pictures, words and sounds (wave X2; medium; M)

- **Purpose:** ADR 0155 D6's pictures, words and sounds rows.
- **Read first:** B1300's BQ12 to BQ14; `packages/exporters/src/assets.ts`; the resourcepack plugin's `minecraft:lang` and `minecraft:sounds` kinds; ADR 0147's animated pictures.
- **Owner files:** the B1304 row of section 4.
- **Work:** `parts/pictures.ts`: every picture an exported element names copied under the facts' folders with a short name (D10), `terrain_texture.json` and `item_texture.json` built from the entries; `flipbook.ts`: Java's `animation` (frame time, interpolate, frames with times) to Bedrock's flipbook fields, a case the flipbook cannot hold named; `parts/words.ts` and the plugin's `words.ts`: each Java locale to Bedrock's code or left out, keys in Bedrock's forms, `languages.json`, the pack's name and description; `parts/sounds.ts` and the plugin's `sounds.ts`: the project's sound events to `sound_definitions.json` with their `.ogg` files, categories from the facts, block sound groups and mob sound hooks in `sounds.json`; a sound event that only names Minecraft's files plays Bedrock's twin when the facts name one, else is left out.
- **Exit criteria:** tests with MSM's own pictures (`makePng`), a two-language project and a tone `.ogg`; the live views named in the report (the animated picture view, Play); `pnpm --filter @msm/exporters test`, `pnpm --filter @msm/plugin-resourcepack test`, `pnpm lint`, `pnpm typecheck`; the plugin chunk's size.
- **Out of scope:** Minecraft's own pictures changed by a project (reserve B1321).

### B1305 Blocks (wave X2; high; L)

- **Purpose:** ADR 0155 D6's blocks row and D11.
- **Read first:** B1300's BQ5, BQ6; the blocks-items plugin's `msm:block` and its behaviours, its Java lowering; `TargetFacts.blocks` (`modelTemplates`, `soundTypes`).
- **Owner files:** the B1305 row of section 4.
- **Work:** `blocks.ts`: the block file (identifier, menu category from the creative tab, components from the behaviours by the facts' formulas, states and traits for facing, axis and slab half, permutations, loot by name), the `blocks.json` sound group entry, the left-out list by block type and behaviour; `geometry.ts`: the Java model of a block (the project's model elements, parents flattened; a vanilla template parent by name through the facts' template map) to the built-in full block with per-face material instances, or to a geometry file (cubes, per-face UVs, rotation as a bone's pivot and rotation), a model outside the facts' limits left out by name.
- **Exit criteria:** tests: a cube, a column, a facing block, a slab, a model of three boxes with one rotated, a door (left out with its sentence), a block in `minecraft` (left out); every block of the library's examples classified with its counts in the report; `pnpm --filter @msm/plugin-blocks-items test`, `pnpm lint`, `pnpm typecheck`; the chunk's size within 16 KB.
- **Out of scope:** items (B1306); block types that need code (reserve B1324).

### B1306 Items (wave X2; medium; M)

- **Purpose:** ADR 0155 D6's items row.
- **Read first:** B1300's BQ7; `msm:item` and its behaviours.
- **Owner files:** the B1306 row of section 4.
- **Work:** `items.ts`: the item file with the components of D6 from the behaviours through the facts, the icon by `pictureOf`, the menu category and group, block items with the block placer, armour as wearable with protection and no worn look, everything else left out by name.
- **Exit criteria:** tests for a sword, a pickaxe, food, a plain item, a block item, a helmet, a throwable (left out); the library's items classified with counts; `pnpm --filter @msm/plugin-blocks-items test`, `pnpm lint`, `pnpm typecheck`; within 5 KB.
- **Out of scope:** worn looks (reserve B1322).

### B1307 Recipes and loot tables (wave X2; medium; M)

- **Purpose:** ADR 0155 D6's recipes and loot rows, and the function kind's hand-over to D13.
- **Read first:** B1300's BQ10, BQ11; the datapack plugin's `minecraft:recipe` and `minecraft:loot_table`.
- **Owner files:** the B1307 row of section 4.
- **Work:** `recipes.ts` (each covered type with its Bedrock type and `tags`, ingredients and results as item references, tags through the facts' tag map, the identifier, `unlock` as BQ10 says); `loot.ts` (pools, entries, the functions and conditions with twins; a pool with anything else left out whole, not changed); `functions.ts` (the file's lines handed over as a `function_lines` reference, and its tick tag membership).
- **Exit criteria:** tests for every covered recipe type, a recipe naming an item Bedrock lacks (left out), a loot table with a twin-less function (that pool left out); `pnpm --filter @msm/plugin-datapack test`, `pnpm lint`, `pnpm typecheck`; within 6 KB.
- **Out of scope:** the command translator (B1309).

### B1308 Mobs (wave X2; high; L)

- **Purpose:** ADR 0155 D6's mobs row.
- **Read first:** B1300's BQ8, BQ9; `msm:entity` and its behaviours; `msm:geo_model`, `msm:animation`; the spawn data's Java lowering.
- **Owner files:** the B1308 row of section 4.
- **Work:** `mobs.ts`: the behaviour file (identifier, spawnable and summonable, the components of D6, each goal to its twin through the facts, breedable, tameable and rideable where the facts say so) and the client entity (geometry, the mob's picture, the vanilla render controller and material by name, idle and walk animations with a generated controller, spawn egg colours); `spawn-rules.ts` (biomes through the facts' names or tags, weight, group size, light); the models-anim plugin's `geometry.ts` and `animations.ts` (the stored documents with the facts' format versions, identifiers made unique); a mob with Minecraft's own body left out (vetoable default 7).
- **Exit criteria:** tests: a geo-model mob with goals (one without a twin, named), a spawn rule in two biomes, a mob with a vanilla body (left out); the library's mobs classified with counts; the live view named (the animated model view); `pnpm --filter @msm/plugin-entities test`, `pnpm --filter @msm/plugin-models-anim test`, `pnpm lint`, `pnpm typecheck`; within 8 KB.
- **Out of scope:** traders, vehicles, MSM's events (EL1), vanilla bodies (reserve B1329).

### B1309 Functions: the command translator (wave X2; high; L)

- **Purpose:** ADR 0155 D13.
- **Read first:** B1300's BQ15; `@msm/schemas/mcfunction`; `CommandFacts.forms`; `@msm/sim`'s `lineSupport` (for how lines are read, not changed).
- **Owner files:** the B1309 row of section 4.
- **Work:** the table's rows in `commands.ts` (each Java command path and argument kinds with its Bedrock form and rewrites, or `null` with a reason code), the same in both targets; the translator in `parts/commands/` (parse on the target's tree, match a row, rewrite each argument: block states and items through the tables, selectors by the facts' argument list, chat text to `rawtext`, effects in seconds; a line without a row or with an argument that does not pass is not carried); whole functions only; `tick.json`; the report's first three lines a function was left out for.
- **Exit criteria:** tests over made-up functions: each row carried with its expected Bedrock line, a macro line, an NBT argument, a `tellraw` with a click event (left out), a function with one bad line (left out whole); MSM's own forms (`CommandFormName`) each classified with counts; the library's functions classified; `pnpm --filter @msm/exporters test`, `@msm/target-*` tests, `pnpm lint`, `pnpm typecheck`; within 10 KB.
- **Out of scope:** rules and scripts (reserve B1323).

### B1310 Structures (wave X2; medium; S)

- **Purpose:** ADR 0155 D6's structures row.
- **Read first:** ADR 0146 A8 and WL21; `packages/interop/src/bedrock/mcstructure.ts` (read-only); the structures plugin's `minecraft:structure` and `msm:building`.
- **Owner files:** the B1310 row of section 4.
- **Work:** the plugin's `structures.ts` (a `BedrockStructureJob` with the template's or building's blocks in Java states and the name by the facts' rule); `parts/structures.ts` (the job through the injected writer and the block table; blocks that become air or another block counted for the report).
- **Exit criteria:** tests with a made-up template and a two-piece building, the writer faked in the exporter's test and real in one app test B1311 adds; `pnpm --filter @msm/plugin-structures test`, `pnpm --filter @msm/exporters test`, `pnpm lint`, `pnpm typecheck`.
- **Out of scope:** entities in templates.

### B1311 Main and its channels (wave X3; high; M)

- **Purpose:** ADR 0155 D8: the assembler run in main, the record written, the files saved.
- **Read first:** `app/CLAUDE.md` (IPC rules); `app/src/main/platform/convert-world.ts` (how main loads the conversion facts) and `copy-building.ts`; ADR 0145 D10 (paths).
- **Owner files:** the B1311 row of section 4.
- **Work:** channels `bedrockExport:plan`, `build`, `previewElement`, `openInMinecraft` (Windows only, the system's open on the written `.mcaddon`); the save dialog; the facts and tables loaded once through the target's hooks; `mcstructure.ts`'s writer passed in; the record returned for the renderer to keep in the project's settings (the renderer writes it, saved with the project); paths and sizes checked.
- **Exit criteria:** `app/test/main-bedrock-export*.test.ts` (each channel, a refused path, the writer real on a made-up template), `ipc-contract.test.ts`; `pnpm --filter @msm/app test`, `pnpm build`, check-size (main's growth in the report), `pnpm lint`, `pnpm typecheck`.
- **Out of scope:** the dialog (B1312).

### B1312 The dialog and the doors (wave X4; high; M)

- **Purpose:** ADR 0155 D1, D15 (doors), D12 (the card).
- **Read first:** `components/ExportPaperDialog.tsx`, `export-paper-model.ts`; ADR 0143's rules (sizes, tokens, `DialogContent`'s `size`, `Button.tsx`).
- **Owner files:** the B1312 row of section 4.
- **Work:** **Export for Bedrock…** behind a lazy `open.ts`; `gather.ts` (each element's `lowerBedrock` with the context, the asset list, the record); **What Bedrock gets** (counts by part), **Left out** (element, part, sentence; Show in the Studio), the version, **Save as** and, under More options, the layouts, the version and **New UUIDs**; **Export**; then **Show in folder**, **Open in Minecraft** on Windows, and the report; the doors of D15; the record written to settings on a successful export.
- **Exit criteria:** component tests (the card from a fake plan, More options, the record written once and bumped), Home's card action; `pnpm --filter @msm/app test`, `pnpm build`, check-size (first paint within +900, renderer within 32 KB), `pnpm lint`, `pnpm typecheck`; a `ui-shots` picture of the dialog in the report.
- **Out of scope:** the tab (B1313); words for problems (B1317).

### B1313 The On Bedrock tab (wave X4; medium; M)

- **Purpose:** ADR 0155 D12: every covered part seen before export, following edits.
- **Read first:** the Studio preview's tab list; the existing views named in D12 (the geo model and animated model views, the recipe grid, the building view, the animated picture view, Play).
- **Owner files:** the B1313 row of section 4.
- **Work:** the tab for every kind with a `lowerBedrock`, its status line, one part view a kind reusing the existing views with the element's Bedrock answer from `bedrockExport:previewElement`, a function's lines side by side; following an edit within 300 ms (debounced, the latest answer wins).
- **Exit criteria:** component tests (each part view from a fake answer, the status line's three states, a stale answer dropped); the timing in the report; `pnpm --filter @msm/app test`, `pnpm build`, check-size (first paint within +200, renderer within 20 KB), `pnpm lint`, `pnpm typecheck`.
- **Out of scope:** drawing Bedrock's own pictures or bodies (EL11).

### B1314 The checks, the sample and CI (wave X3; medium; M)

- **Purpose:** ADR 0155 D14.
- **Read first:** B1300's BQ17; `tools/check-project/`; `fixtures/sample-buildings/` (how a sample is laid out); `.github/workflows/ci.yml`.
- **Owner files:** the B1314 row of section 4.
- **Work:** `tools/check-bedrock-addon` (the structural checks of D14 and the schema validation); the vendored schemas pinned by commit with their licence, or MSM's own written from Microsoft's documentation (credited), never in the app's vendored list; `fixtures/sample-bedrock-addon` (MSM's own: every covered part, one function that carries and one that does not, a structure) with goldens on both targets; the library floor test (examples that export with nothing left out, pinned); one CI step running the tool on the sample and the library; `export-for-bedrock-check.md` (the user's check list of D14).
- **Exit criteria:** the tool green on the sample on both targets and failing on made-up broken add-ons (a missing picture, a duplicate UUID, a leftover `$msm`, a bad identifier); the floor's count in the report; `pnpm --filter @msm/tools test`, `pnpm --filter @msm/exporters test`, `pnpm lint`, `pnpm typecheck`.
- **Out of scope:** a Bedrock server (reserve B1320).

### B1315 e2e, guide, search, palette words and changelog (wave X5; medium; M)

- **Purpose:** the batch proven end to end and findable.
- **Read first:** section 3; every brief's notes (section 7); `app/e2e/paper-path.spec.ts`, `convert-world-path.spec.ts`; `docs/guide/paper.md`, `convert-a-world.md`.
- **Owner files:** the B1315 row of section 4.
- **Work:** `export-bedrock-path` over a made-up project (a block, an item, a recipe, a mob with a geo model, a function that carries and one that does not): the On Bedrock tab on the block (its geometry drawn), on the function (side by side, the bad line marked); File > Export > **Export for Bedrock…**, the card's counts and the left-out list, Export to a temporary folder, the `.mcaddon`'s entries and the report's lines; a second export with a change and the version one higher; the palette and Home's card action. Guide `export-for-bedrock.md` (what goes, what is left out and why, versions, identifiers, the version number, UUIDs, the On Bedrock tab, importing on each platform in words, limits EL1 to EL14), its sidebar entry, the pointers named in section 4; search words of ADR 0155 D15 with at least ten golden queries; the palette's sentences; `CHANGELOG.md` `[Unreleased]`.
- **Exit criteria:** the new spec green three runs in a row under `xvfb-run -a` (one more than the count after the other plans' specs) and the whole suite green once; `pnpm build`, `dist:dir`, check-size with `app.asar`; the golden first rates in the report, not lower.
- **Out of scope:** the AI helper (B1316).

### B1316 The AI helper's words and `bedrock_check` (wave X5; medium; S)

- **Purpose:** ADR 0155 D15's AI part.
- **Read first:** `packages/ai/src/tools/`, `packages/ai/src/prompt/` (`app-map.ts`), `app/src/renderer/src/ai/tool-executor.ts`, `app/test/ai-prompt-truth*.test.ts`; ADR 0125 D7.
- **Owner files:** the B1316 row of section 4.
- **Work:** a read-only tool `bedrock_check` (the plan's counts, the left-out list and reasons for the open project or one element; never files, never an export); the words for the door, the tab and the limits fitted within 110,300 characters by rewording; the truth tests pinned.
- **Exit criteria:** `pnpm --filter @msm/ai test`, the truth tests, `pnpm --filter @msm/app test`; the prompt's length in the report.
- **Out of scope:** the helper exporting (never, vetoable default 8).

### B1317 Problems in plain words (wave X4; medium; S)

- **Purpose:** the `bedrock.*` problem codes and the report's reason codes in plain sentences in Things to fix and the dialog.
- **Read first:** `session/plain-problems.ts` and a lazy sibling (`plain-problems-minecraft.ts`); B1303's codes; the reason list in `@msm/plugin-api`.
- **Owner files:** the B1317 row of section 4.
- **Work:** `plain-problems-bedrock.ts` (lazy) with one sentence a code and a reason, no ids in the default view, one merge line in `plain-problems.ts`.
- **Exit criteria:** a test that every code and reason has a sentence; `pnpm --filter @msm/app test`, `pnpm build`, check-size (within 3 KB, first paint 0), `pnpm lint`, `pnpm typecheck`.
- **Out of scope:** the guide (B1315).

### B1318 The round trip with B1260's reader (wave X6; medium; S)

- **Purpose:** ADR 0155 D16: what this batch writes, B1260 reads.
- **Read first:** B1260's report and module; B1314's sample.
- **Owner files:** the B1318 row of section 4.
- **Work:** the sample's exported `.mcaddon` read by B1260's reader: every picture and sound found at the path written, the names the same as the facts give; any difference fixed on the side that broke the facts' paths, or reported.
- **Exit criteria:** the test green; the touched packages' tests; `pnpm lint`, `pnpm typecheck`.
- **Out of scope:** bringing Bedrock packs in (B1260).

### B1319 Close (wave X7; main session)

ADR 0155 accepted with findings (each decision as built, the spike's answers as they held, the item table's counts, budgets, timings, findings, the vetoable defaults and the questions); a DESIGN section "Export to Bedrock" (its number the next free one after the other plans' closes) and its count in `docs/CLAUDE.md`; this plan folded into the ADR and deleted; ROADMAP ticked with a Milestone Log row; `docs/LIVE-VIEW-AUDIT.md` (the On Bedrock tab); `docs/COVERAGE-AUDIT.md`'s paragraph closed with the library floor; HANDOFF's "Waiting on the user" item with section 2's questions and the check list of `export-for-bedrock-check.md`; root and scoped `CLAUDE.md` status lines (`packages/exporters/CLAUDE.md`, `packages/targets/CLAUDE.md`, `packages/plugin-api/CLAUDE.md`); then the release cut after the other plans'.

## 6. Reserves

- **B1320** A person's Bedrock server check: a script that starts a Bedrock Dedicated Server the person downloaded themselves, with the sample's packs on a new world, and reads its log for pack errors; never in CI; on the user's word (ADR 0146 A11's reasons stand).
- **B1321** Minecraft's own pictures changed by a project (ADR 0150) mapped to Bedrock's picture names, as a resource pack over Bedrock's own; names only, from the facts.
- **B1322** Worn armour looks as Bedrock attachables.
- **B1323** Rules and scripts on Bedrock through Bedrock's Script API (`@minecraft/server`): a spike and an ADR first.
- **B1324** More block types (doors, trapdoors, fences, walls, stairs, crops) through Bedrock's components and, where needed, the Script API (after B1323).
- **B1325** Particles: MSM's particle kind to Bedrock's particle files where the shapes allow.
- **B1326** World generation: features and feature rules where Bedrock's forms fit, with a spike first.
- **B1327** Villager trades and loot of the games kinds where Bedrock has twins (trade tables).
- **B1328** A world template (`.mctemplate`): a converted world (ADR 0146) with the add-on applied.
- **B1329** Mobs with Minecraft's own bodies: a checked table of Bedrock's mob geometry names and picture layouts, on the user's Windows check.

## 7. Notes from implementation

- **Planning (orchestrator, 2026-12-10).** The newest stable Bedrock (1.26.70) was read from `bedrock-samples`' `version.json`, whose licence is the Minecraft EULA: the repository is a reference for counts and names only. The manifest facts in section 1 come from Microsoft's documentation (CC BY 4.0). Nothing was downloaded into the repository. The least sure facts are the identifier characters (BQ3), whether manifest version 3 is stable at 1.26.60 (BQ2), the formulas from Java's block values to Bedrock's components (BQ5) and how many of the library's examples go whole (BQ18); B1300 settles them before B1302 writes the facts. The renderer's and `app.asar`'s rooms are nearly spent by the four open plans together: every app brief measures the real total before it adds anything.
- **ADR 0156 (orchestrator, 2026-12-10; Proposed, ADR 0151's wave I1b).** Ids become unique within an id space: a project may hold a block state and an item definition, or an item and a recipe, of one id. The Bedrock exporter keys its work per element (id and kind), never by id alone, and two elements of one id that land on one Bedrock path are its own conflict. ADR 0151's **B1242b** adds optional members to `@msm/plugin-api` (`ElementKind.idSpaces`, `Problem.elementKind` and the patch and app-point kinds) at the next free minor: whichever of B1242b and B1302 starts second waits for the other to merge and takes the next minor (1.51.0 then 1.52.0, in merge order); the orchestrator records which in both plans.
- Briefs add their notes here through the orchestrator.
