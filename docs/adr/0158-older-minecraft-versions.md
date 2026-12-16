# ADR 0158: Older Minecraft versions: Minecraft 1.21.11 as a target, packs first, then Fabric mods

Drafted by the orchestrator on 2026-12-15, after 1.5.38 was prepared and every plan was closed. The user asked "what else should we make" and, given a list of six, answered "do all of them". This ADR is the first item of that list: **older Minecraft versions (1.21.x): data and resource packs first, then Fabric mods, as a new target.** Items 2 to 5 of the list (NeoForge mods, Bedrock add-ons as a project type, the plugin and template catalogue, working on a mod together) follow as ADRs 0159 to 0162, drafted beside this one; item 6 (a polish batch) is the plan's wave 0. The plan was `docs/PLAN-older-versions.md` (briefs B1370 to B1385 and FX7 to FX10, reserves B1386 to B1392; deleted at the close B1385, its facts, rules and notes in "From the plan" below).

**Status: Accepted with findings at close B1385 (2026-12-16).** Proposed 2026-12-15 and amended after the spike (B1371, 2026-12-15). D1 to D13 and eight vetoable defaults below. The spike B1370 answered OQ1 to OQ17; its answers are folded in as "Amendment after the spike (B1370)" below, which holds where it and D1 to D13 differ; "Close (B1385)" says what was built, and holds where it and the sections above differ.

## Context

**Every target today is a 26.x release.** `packages/targets/` holds `mc-26.3` and `mc-26.4` (both `channel: 'release'`, Java 25, Minecraft's unobfuscated jars). The support policy ([ADR 0037](0037-second-target-mc-26.4-and-target-upgrade.md) D1 as [ADR 0136](0136-version-upgrades-noticed-moved-and-explained.md) default 4 words it, applied at [ADR 0149](0149-minecraft-26-4-release.md)) is the newest release, the release before it and the next version's test builds. `packages/targets/CLAUDE.md` says "Don't add pre-26.1 targets in v1", and DESIGN section 1's non-goals table says "Minecraft versions before 26.1: the obfuscated era doubles engine-mod work. Vanilla-only export for 1.21.x may come later via a target plugin." ROADMAP's Post-1.0 Ideas carry "Pre-26.1 vanilla export: 1.21.x pack export via a target plugin, using existing mcdoc schemas."

**What 1.21.x is.** The targets' own pack history (`packages/targets/mc-26.4/vendor/mcmeta/versions.json`, written by `tools/sync-mcmeta --only versions` from mcmeta, read 2026-12-15) lists the 1.21 line from `1.21` (2024-06-13, data pack 48, resource pack 34) to **`1.21.11`** (2025-12-09, data pack **94.1**, resource pack **75.0**), then `26.1` (2026-03-24, 101.1 and 84.0). 1.21.11 is the last release of the line on that list (verify at implementation with Mojang's version manifest: `tools/new-target --check`). The 1.21 line already has item components (since 1.20.5), singular data folder names (`recipe`, `loot_table`, `tags/item`; 1.21 renamed them, and `loadPackHistory` knows the renames), item model definitions under `assets/<ns>/items/` (since 1.21.4) and `min_format`/`max_format` in `pack.mcmeta` (since 1.21.9; verify at implementation). It differs from 26.x in Minecraft's obfuscated jar (Fabric maps it with Loom; Mojang's own names are available through `officialMojangMappings()`), in Java (1.21.x runs on Java 21; 26.x on Java 25; verify each from Mojang's version JSON `javaVersion.majorVersion`), and in every format change of 26.1, 26.2 and 26.3 (26.3 renamed `worldgen/configured_feature` to `worldgen/feature` and `worldgen/configured_carver` to `worldgen/carver`, [ADR 0022](0022-worldgen-element-model-and-validators.md)).

**What the code already allows.** `TargetFacts` is plain data with optional facts for everything after the identity (`fabric?`, `geckolib?`, `paper?`, `loadJavaProject?`, `loadBedrockAddonFacts?`, `loadPreviewFacts?`, `redstone?`, `loadBuildingFacts?`, `worldgen.designer?`), and features already refuse in words where a fact is absent: the version picker's three "not yet for this version" lines (`app/src/renderer/src/components/wizard/wizard-model.ts` `notYetLines`, ADR 0149 D5) and `folders.dataSince?` for a data folder only some targets have (plugin API 1.49.0). `@msm/schemas`' `isVersionInRange` (`packages/schemas/src/version/compare.ts`) orders `1.21.9 < 25.1 < 26.3` and gates mcdoc's `#[since]` and `#[until]` at a target's `mcVersion`, and vanilla-mcdoc keeps its older versions' gates. `tools/new-target` makes a target from the newest one and re-pins one; it writes `VERIFY.md` for every hand-checked fact ([ADR 0136](0136-version-upgrades-noticed-moved-and-explained.md) "Close (B827)" lists the seven steps the 26.4 re-pin needed: the tool, `target.ts` by hand, `curated.ts`, the version-typed tests, the runtime and parity, goldens and the examples, coverage). `engine-mod` has one shared source tree and an overlay per version (`src/mc/<mc>/`, [ADR 0038](0038-per-version-runtime-builds.md) D2), Loom's non-remapping variant and `options.release = 25`. Convert a world already writes an older Java world through Chunker (ADR 0146); its facts name `JAVA_1_21_11`.

**Room.** After B1219 (ADR 0151 "Budgets as measured"): first paint about 5,697,666 bytes of a stop line of 5,767,168 (about 69 KB); renderer about 23,442,000 of 23,907,532 (about 465 KB); `app.asar` about 35,970,000 of 36,700,160 (about 730 KB); the AI prompt 108,495 characters of 110,400. Each target's `target.ts` is about 100 to 111 KB of source and is imported by `@msm/targets` into first paint; each target's vendored vanilla-mcdoc and mcmeta data gzip to about 390 KB and go into `app.asar` (`out/main/vendor/`).

## Decision

### D1. One older target: Minecraft 1.21.11

MSM gains the target **`mc-1.21.11`** (`@msm/target-mc-1.21.11`, `mcVersion` `1.21.11`, `channel: 'release'`), the last release of the 1.21 line: of the 1.21 versions it is the closest to 26.x (the smallest change set, the same pack metadata form, item model definitions), and it is where the 1.21 line's players, servers and mods ended. Its facts follow the ordinary rules: verified with date and source in its own `CHANGES.md`, `(verify at implementation)` until then. Identity facts as read on 2026-12-15 from the targets' vendored pack history: data pack 94.1, resource pack 75.0, released 2025-12-09; its data version and Java major are read by B1370 from Mojang's version JSON (verify at implementation; 21 expected). **1.21.1** (the 1.21 version most long-lived modpacks stayed on, and NeoForge's) is reserve B1386, packs only, on the user's word (vetoable default 1).

### D2. Packs first, then Fabric mods; what a target can do comes from its facts

The target lands in two halves inside one plan:

1. **Packs** (B1372, B1373, B1375 and B1377 to B1379; moving mods between versions B1381): `mc-1.21.11` without a `fabric` fact. Data and resource packs, the combined vanilla export, Export as a Map, Play without mods (ADR 0084's managed instance with no runtime, the packs in the test world), the Rules made of commands from the data pack alone ([ADR 0144](0144-rules-on-paper.md)'s no-mod overlay, as the vanilla data pack export already applies it), every kind that lowers to pack files. A release can carry this half alone.
2. **Fabric mods** (B1374, B1376, B1380, B1382 and B1383, from wave D1 on beside the packs half): the runtime on 1.21.11 (D8), then `fabric` facts on the target, the Fabric content jar, Play and Test in Minecraft with mods, the parity fixtures.

No switch or list says what a target can do: the facts do (D9).

### D3. The support policy grows an older line, marked in the facts

The support policy becomes: the newest release, the release before it, the next version's test builds, **and the older lines the user asked for** (today 1.21.11), kept until the user drops them. An older line is marked by a new optional fact **`TargetFacts.support?: 'older'`** (absent means current; plugin API: the next free minor at B1373's merge, 1.54.0 if no other plan has taken it; `@experimental`). `channel` stays `'release'`, so nothing that reads `channel` changes. An older target:

- is never `defaultTargetId` (`@msm/targets` skips `support: 'older'` when it picks the first release; the list stays newest first by `compareGameVersions`, so 1.21.11 sorts last);
- is labelled "Minecraft 1.21.11 (older version)" in the picker, the status bar and the export dialog;
- is not where the `examples/` mirror, the Showcase's clips or the community repository are written (they stay on the default);
- gets upgrade notices like any mod (a 1.21.11 mod is told about 26.4 as a newer release, D7); a 26.x mod is never told about it.

This replaces `packages/targets/CLAUDE.md`'s "Don't add pre-26.1 targets in v1" and DESIGN section 1's non-goal row "Minecraft versions before 26.1"; both are edited at the close (B1385), this ADR superseding them from now.

### D4. The floor is 1.21

No target older than **1.21** is made without a new ADR. The facts model and every kind assume item components (1.20.5 and later), the singular data folder names (1.21 and later) and data-driven registries for the kinds MSM makes; a 1.20.x or older target would need NBT item stacks, plural folders and their own lowerings. The pack history's older formats stay what they are today: Bring in reads packs of older versions ([ADR 0151](0151-bring-in-a-pack-or-mod.md) D5), and Convert a world writes older worlds.

### D5. Schemas: one vanilla-mcdoc pin, gated at the target's version

`mc-1.21.11` vendors vanilla-mcdoc by `tools/sync-mcdoc` like any target, and the schema system gates it at `mcVersion` `1.21.11` (`isAvailable`, `normaliseRange`'s neighbours in `packages/schemas/src/form/normalise.ts`). Which commit it pins is B1370's measure (OQ3): the newest commit (what 26.4 pins; one file the app could share between targets, D12) against the last commit of the 1.21.11 era, each scored by validating every vanilla JSON file of 1.21.11 at that version. Default: the newest commit, unless the era commit has fewer errors on 1.21.11's own data. vanilla-mcdoc edits some formats in place without a gate (ADR 0136 F10): each such edit that breaks 1.21.11's data becomes a correction in `packages/schemas/src/msm/vanilla-corrections.ts`, which gains `until` beside its `since`. Commands are checked by the offline Spyglass over 1.21.11's command tree (`vendor/mcmeta/commands.json` from mcmeta's `1.21.11-summary`; verify the tag at implementation), gated by release as today.

### D6. Pack metadata, folders and kinds that 1.21.11 lacks

- `packFormats` keeps its `{ major, minor }` shape (94.1 and 75.0). The vanilla pack exporter's `pack.mcmeta` (`min_format`, `max_format` and `pack_format`, `packages/exporters/src/vanilla-packs/index.ts`) is written as today if B1370 finds 1.21.11 reads it (OQ7: its `::java::pack::Pack` gate and a 1.21.11 server's `/datapack list`); otherwise a target fact names the form, decided at the fold.
- Folder names come from `folders.data` and `folders.resource` as for every target (1.21.11's `worldgen/configured_feature` and `worldgen/configured_carver`; B1370 lists every difference, OQ5).
- A kind whose folder or registry 1.21.11 does not have is refused in words through the mechanism ADR 0149 D4 built: the folder keyed in `VersionedDataFolderKey` and `folders.dataSince?` (absent on 1.21.11), `msm.datapack.not-in-this-version` in words, its templates offered only where the folder exists. B1373 adds the keys B1370 lists. A component, field or value 1.21.11 does not have is a validation error from the gated schema, worded as today.

### D7. Moving a mod between 1.21.11 and 26.x

Through ADR 0136's engine, unchanged in kind:

- `mc-26.3`'s `previous` becomes `mc-1.21.11`, with a change set from 1.21.11 generated by `tools/diff-targets` (tied by `--check`) and a curated half (renames proved by shape, sentences, hints, in-game checks). The chain 1.21.11 → 26.3 → 26.4 is `@msm/core` `upgrade/`'s.
- **Moving up**: a 1.21.11 mod gets the upgrade notice for 26.4 (or 26.3) and moves through the dry run's report as one undo step, a copy kept in `.msm/upgrades/`.
- **Moving down**: File > **Move to another Minecraft version…** offers 1.21.11 to a 26.x mod. The dry run's report lists everything that cannot come (kinds, folders, components and values 1.21.11 does not have); the move is one undo step with a copy kept, and what it drops is in the report and in the move's record so moving back up puts it back (ADR 0136's inverses).
- The change set from 1.21.11 spans three releases and may be several times 26.4's (31.8 kB, a static import of first paint, ADR 0136 F3). If B1370 measures it beyond 8 KB of first paint (OQ4, OQ8), it is loaded on first use through a lazy hook on the target (ADR 0136 F3's named fallback; the hook's name and plugin API line decided at the fold).

### D8. The runtime on 1.21.11: one source tree, an overlay, Java 21

`msm_runtime` on 1.21.11 is the same source tree with a version overlay `engine-mod/src/mc/1.21.11/` (ADR 0038 D2), Mojang names only:

- **Build.** `engine-mod/versions/1.21.11.properties` gains three facts the build reads: `java_release` (21 for 1.21.11; 25 for the 26.x lines), the Loom plugin variant (the remapping one for an obfuscated jar, with `mappings loom.officialMojangMappings()`; the non-remapping one for 26.x) and the Loom version Fabric names for 1.21.11 (verify at implementation). `build.gradle.kts` reads them; the 26.x builds do not change. The toolchain stays JDK 25 (it compiles `--release 21`); the jar runs on Java 21.
- **Language level.** The shared code is written at the Java 21 language level (no unnamed variables, flexible constructor bodies, module imports or other Java 22 and later features), so one tree compiles on every line; three uses of `_` exist today. The 1.21.11 leg of CI's `engine-mod` matrix holds the rule. The root `CLAUDE.md` rule "engine-mod: Java 25" becomes "JDK 25, the shared code at Java 21" at the close.
- **Seams.** Every Mojang class, method or Fabric API that differs on 1.21.11 goes behind a seam in the overlay, as 26.3 and 26.4 do today (every version implements every seam). B1370 compiles the shared tree against 1.21.11 and classifies every error (OQ11 to OQ13); the fold decides between **a full port** (default: the required GameTests on 1.21.11 as on 26.x) and **a port with named features left out**, each refused in words by a fact the validators read, never silently missing.
- **Clean room** as always: `javap` signatures of the 1.21.11 jar as Loom maps it, never a method body.
- **GeckoLib** on 1.21.11 when a Fabric GeckoLib build for 1.21.11 exists on Modrinth (OQ14; pinned as 26.3's is); otherwise `auto` mobs drawn by the runtime's renderer and `geckolib` mobs refused by name, as 26.4 was before B1219.

### D9. What an older target leaves out, said before the user chooses

The version picker's lines come from the facts, as ADR 0149 D5 built them, with more things and older words:

| Thing | Fact | On 1.21.11 at first |
|---|---|---|
| Fabric mods | `fabric` | until B1382 |
| Paper server plugins | `paper` | left out (reserve B1387) |
| Export as a Java project | `loadJavaProject` | left out (reserve B1388) |
| GeckoLib models | `geckolib` | left out (reserve B1397; amended after the spike, A7) |
| Export for Bedrock | `loadBedrockAddonFacts` | left out (reserve B1389) |
| Try it's measured blocks and redstone | `loadPreviewFacts`, `redstone` | left out (reserve B1390) |
| Put a building in my world | `loadBuildingFacts` | left out (reserve B1391) |
| The World designer | `worldgen.designer` | left out (reserve B1392) |

On a current target a missing thing says "<thing>: not yet for this version" (unchanged); on an older one "<thing>: not on this older version". Each export or door that refuses says in words which version has it, as `session/version-words.ts` does today.

### D10. Vanilla parity and the audits on an older target

The golden rule (anything vanilla can make is possible through MSM) holds in full on the **current** targets, as today. On an older target it holds for **what both have**: every kind the current targets have lowers on 1.21.11 where its folder or registry exists there, and is refused in words where it does not (D6). `tools/coverage-check` runs on 1.21.11 by being in `builtInTargets`, as on every target; a folder or registry only 1.21.11 has (none expected; B1370 lists them, OQ5) gets a `waits` line on this ADR in `tools/coverage-check/reasons.json` ("older-only content") and is not a gap of the current targets. `docs/COVERAGE-AUDIT.md` and `docs/LIVE-VIEW-AUDIT.md` gain a short section for the older target at the close.

### D11. Live views on 1.21.11

Live views read the user's own 1.21.11 client jar in place, as for 26.x (ADR 0150's jar index works for any version; Play's instance downloads the jar). `@msm/terrain` draws 1.21.11's world generation over deepslate from the jar's worldgen data with `worldgen.terrainPreview` facts derived and pinned against the cached jar like 26.x's (B1375), its approximate parts named (OQ9). Try it shows 1.21.11's blocks, items and mobs from that jar; what it measures on the game (block shapes, light, redstone) waits for reserve B1390, and Try it says so in one line on an older target. No kind loses its live view on 1.21.11 (ADR 0119 D1); a measured view that waits is a line in the live view audit.

### D12. Budgets

- **First paint:** at most **+6,000 bytes** for the whole plan (the new target's facts in `@msm/targets`, the picker's lines). If B1370 measures more (OQ8), the older target's facts beyond its identity load on first use and the fold names how; the stop line (5,767,168) is not raised for this plan.
- **Renderer (lazy):** at most **+200 KB**.
- **`app.asar`:** at most **+500 KB** (mostly the target's vendored data). If one vanilla-mcdoc file serves two targets (D5), the main build writes it once by content (B1375), and the plan's share drops by about 210 KB.
- **The installer:** one more runtime jar (about the size of 26.4's).
- **The AI prompt:** at most **+300 characters** (one sentence on older versions, B1384).
- **CI:** a third leg in the `engine-mod` matrix (JDK 21 beside 25 for the game); its time is reported at the close.

### D13. Tools

- `tools/new-target` gains **`--older`**: `--from <the oldest target> --version <v> --older` makes a target whose `previous` is none and support `older`, and writes the oldest current target's change set from it (`src/changes/` beside `curated.ts`, as `mc-26.4` has from 26.3), with its `VERIFY.md`. `--check` lists the older lines' patch releases (none expected for 1.21).
- `tools/check-deps`' version pattern catches the older line's literals (`'1.21.11'`, `mc-1.21.11`) outside `packages/targets`, without catching the plugin API's own versions (`1.21.0`: Minecraft's numbering has no `.0` patch), Bedrock versions (`1.21.130`) or Blockbench's format numbers (named in the pattern's comment).
- `tools/check-deps` check 6 compares `mc-1.21.11`'s Fabric facts with `engine-mod/versions/1.21.11.properties` once both exist.

## The spike's questions (OQ1 to OQ17; B1370)

Data side:

- **OQ1** Mojang's version manifest: the newest 1.21.x release; its data version, `javaVersion.majorVersion` and pack formats from its version JSON and mcmeta's `version.json`.
- **OQ2** mcmeta's tags for 1.21.11 (`-summary`, `-registries`, `-data`) and `tools/sync-mcmeta` over them (the commands report's format, `files.json`, `blocks.json`).
- **OQ3** vanilla-mcdoc: the newest commit against the last commit of the 1.21.11 era, each built with `tools/sync-mcdoc` and gated at 1.21.11; every vanilla JSON file of 1.21.11 (from mcmeta's `1.21.11-data`, never committed) validated with `validateJson`; errors per pin by schema; the in-place edits that need an `until` correction.
- **OQ4** `tools/new-target --from mc-26.3 --version 1.21.11 --dry-run` as it is today: what it does with an older version; the derived facts; `tools/diff-targets` from 1.21.11 to 26.3 (changes, manual, additions, vanilla files; bytes of the generated set).
- **OQ5** The data and asset folders and pack registries of 1.21.11 against 26.3: each added, removed or renamed; each kind that has no folder on 1.21.11; anything only 1.21.11 has.
- **OQ6** Every library starter and example lowered and validated on a scratch 1.21.11 target: how many pass, and what fails by kind and reason.
- **OQ7** Whether 1.21.11 reads today's `pack.mcmeta` (its gated `::java::pack::Pack`; a 1.21.11 server's `/datapack list` with a sample data pack, and its log).
- **OQ8** The cost of a third target from an empty `app/out`, wired in a scratch copy: first paint, renderer, `app.asar`; the same with the change set of OQ4; the same with one vanilla-mcdoc file shared.
- **OQ9** `@msm/terrain` on 1.21.11's worldgen data from a cached 1.21.11 client jar: whether the map draws, and what is approximate.

Runtime side:

- **OQ10** Fabric for 1.21.11: Loader, Fabric API (the newest build whose Modrinth `game_versions` name 1.21.11), the Loom variant and version, whether Gradle 9.8.2 (the wrapper) runs it, `officialMojangMappings()`.
- **OQ11** The shared runtime source compiled against 1.21.11 at `--release 21` in a scratch copy with the 26.3 overlay as a start: the number of errors, by package and kind (a class or method that differs, a Fabric API module that differs, Java 22 and later syntax); which existing seams absorb them; an estimate of the overlay (files, lines); a recommendation for D8 (full port, or the features to leave out with their reasons).
- **OQ12** GameTests on 1.21.11: Fabric's GameTest API there against the runtime's use of it; `runGameTest` and `runClientGameTest`; the client GameTests' harness.
- **OQ13** Each Mixin of the runtime (and its target class and method) on 1.21.11.
- **OQ14** A Fabric GeckoLib build for 1.21.11 on Modrinth (version, id, channel, SHA-512) and whether the bridge compiles.
- **OQ15** Java: the managed instance and Prism Launcher start 1.21.11 on Java 21 from `target.java`; a `--release 21` jar loads there; a 26.x jar does not.
- **OQ16** `tools/run-fabric-server` on 1.21.11 (the server jar, Java 21 in CI beside 25: `actions/setup-java` with both).
- **OQ17** Paper for 1.21.11 (Fill's channel for its builds), for reserve B1387's trigger.

## Vetoable defaults

The user's "do all of them" approved the item; these are the defaults it is built on, asked with the checks at the close:

1. **One older version, 1.21.11**, the last of the 1.21 line. 1.21.1 only as a reserve, packs only (B1386).
2. **Packs first, then Fabric mods, in one plan**; the packs half can ship in a release before the runtime half is done.
3. **The older version is never where new mods start**, is labelled "(older version)" and stays until you say to drop it.
4. **Moving both ways**: a 1.21.11 mod can move up to 26.x, and a 26.x mod down to 1.21.11 with a report of what cannot come; one undo step each.
5. **Left out on 1.21.11 at first**: Paper plugins, the Java project, Export for Bedrock, Try it's measured blocks and redstone, putting a building in a world, the World designer and (since the spike, A7) GeckoLib models and the data-driven traders, each a reserve or a refusal in words (D9).
6. **Vanilla parity** is held in full on the current versions; on 1.21.11 MSM makes what both versions have, and anything only 1.21.11 has waits (D10).
7. **The runtime's shared code is kept at the Java 21 level** so one source tree serves 1.21.11 too (D8).
8. **`gitlab.com`** (the polish batch's FX8): kept as an allowed modpack download host only if a page of Modrinth's own lists it; otherwise removed, and a file from it is listed for the user to fetch.

## Consequences

- A third target means a third column in every per-target test (`all/test/`'s `describe.each`), a third engine-mod CI leg and a third runtime jar in the installer; every later plan's brief that adds a fact says what it is on 1.21.11 (absent is an answer).
- The older line's facts are measured once and then held: an older line gets no re-pins (1.21.11 is final) and no new measuring unless a reserve runs.
- The shared runtime code gives up Java 22 and later features.
- Moving mods between the lines makes the 1.21.11 change set part of `mc-26.3`, as vendored data read on first use (A6).
- An older target is in first paint by its identity only, so the renderer reaches its facts after `loadTarget` (A2).
- ADRs 0159 (NeoForge) and later may build on this: NeoForge's long-lived line is 1.21.1 (reserve B1386).
- Rejected: a target plugin outside `packages/targets` for 1.21.x (the ROADMAP idea): the facts model, tools, audits and tests already treat a target folder as the unit, and a plugin would have to repeat all of it; a separate runtime fork for 1.21.11 (every fix twice, ADR 0157 D7's reasoning); 1.21.1 as the first older target (the largest change set to 26.x, and `pack_format` metadata).

## Amendment after the spike (B1370)

Folded by the orchestrator on 2026-12-15 (B1371) from the spike's answers: `docs/reference/spikes/b1370/` (commit `1428f900`: `README.md` with "Briefs the answers move", `measured.json`, `library-on-1.21.11.txt`, `runtime-errors.txt`), run on `160eee6d`. Where this section and D1 to D13 differ, this section holds. The briefs it moved were rewritten in the plan's sections 4 and 5 (the plan is folded into "From the plan" below).

### The answers in brief

- **OQ1** Mojang's manifest (read 2026-12-15): 1.21.11, released 2025-12-09, is the last release before 26.1; data version **4671**, Java **21** (component `java-runtime-delta`), data pack 94.1, resource pack 75.0, an obfuscated jar with Mojang's mappings published.
- **OQ2** mcmeta has every 1.21.11 tag; `tools/sync-mcmeta` needs no change (the old flat command report, nothing converted); 170 registries (26.3: 190).
- **OQ3** On 1.21.11's own 13,022 schema'd files at `mcVersion` 1.21.11: the newest vanilla-mcdoc (`71d0840f`), 26.4's `c70c29dd` and 26.3's `0ca060a4` give 205 errors in 73 files each (177 of them causes 26.3's own data shares); the 1.21.11-era commit `90c395cd` gives 245 in 98. Two in-place edits need an `until` correction: 17 feature types missing from the `minecraft:feature_config` dispatcher, and `category` on the 11 `crafting_special_*` recipe types. `c70c29dd`'s export is byte for byte mc-26.4's vendored `symbols.json`.
- **OQ4** `tools/new-target --from mc-26.3 --version 1.21.11 --dry-run` runs (16 s) but diffs the wrong way (26.3 to 1.21.11), copies 26.3's optional measured facts, their hooks and its `versions.json`, and leaves `java` at 25. The change set from 1.21.11 to 26.3 is **2,041 changes** (1,252 manual), 552,982 bytes minified (36,108 gzipped), its vanilla files 626,293 bytes; 26.4's from 26.3 is 143 changes.
- **OQ5** 1.21.11 has no `villager_trade`, `trade_set`, the four `*_sound_variant` folders of cats, pigs, cows and chickens, `world_clock`, `decorated_pot_pattern`, `block_transformer`, `sulfur_cube_archetype`, `context_int_provider`, `context_float_provider` (twelve data folders) and `worldgen/block_state_provider`, `worldgen/material_condition`, `worldgen/material_rule` (three); it names `worldgen/feature` **`worldgen/configured_feature`** and `worldgen/carver` **`worldgen/configured_carver`**. Resource pack folders are the same. Nothing a pack can add on 1.21.11 that 26.x cannot (no "older-only content").
- **OQ6** 97 of the 193 example projects pass on a scratch 1.21.11 target as they are; the rest fail on 26.x formats 1.21.11 reads differently (`library-on-1.21.11.txt`: loot pools and entries, predicates and item modifiers, noise settings, noises, density functions, biomes, entity predicates, brewing recipes, `recipe_unlocked`, parameter points, dimension types, item models, trims, wolf and pig variants, placement modifiers, the unknown folders). `tools/check-project` moved each project from 26.4 down to 1.21.11 with no word: the upgrade path has no direction check.
- **OQ7** A vanilla 1.21.11 server reads today's `pack.mcmeta` (`min_format`, `max_format`, `pack_format`) and `min_format`/`max_format` alone; it refuses `pack_format` alone with an ERROR line; it enables a 26.4 pack (101.0) with no warning.
- **OQ8** First paint from an empty `app/out` (base 5,697,728): a third target with the tool's copy of 26.3's facts +127,612 bytes; without the 26.3-measured facts and hooks +81,483 (over the stop line); **identity and `folders` only +2,362**; with the change set imported by mc-26.3 +1,204,513. The renderer: +84,045 without the measured facts. The vendored data: 289,322 bytes gzipped (vanilla-mcdoc 157,904 of it).
- **OQ9** `@msm/terrain` over a cached 1.21.11 jar: 10 of 11 vanilla cases pass (density bit for bit); every preset's End draws no ground; the walker calls 1.21's names unsupported although deepslate reads them.
- **OQ10** Fabric Loader **0.20.1**; Fabric API **0.141.7+1.21.11** (Modrinth `aBAd8A8F`, release, 2026-12-04); Loom **`net.fabricmc.fabric-loom-remap` 1.19.3** (the runtime's own Loom version) with `mappings(loom.officialMojangMappings())` and `mod*` configurations, under the wrapper's Gradle 9.8.2.
- **OQ11** Only `registry/projectile/Projectiles.java`'s three `case ... _ ->` stand in the way of `--release 21`. Then **588 errors in 102 files** (93 shared, 9 of the 26.3 overlay's 26 main files): the GeckoLib bridge 115; 26.x-only game classes (`EntityTypes`, `BonemealSource` 36, `GuiGraphicsExtractor` 19, `ContainerInput`, `ItemStackTemplate`, `TradeSet`, `VillagerTrade`, `Bucketable`, `BlockTintSource`, `BlockTransformer`, `CauldronInteractions`, render states, `POPPED` 28) and 70 overrides of changed supertype methods; Fabric API's renamed modules (`creativetab.v1`, `menu.v1`, `client.keymapping.v1` and four classes). Estimate: an overlay of 60 to 90 files and 4,000 to 6,000 lines with 40 to 60 new seams (each with 26.3 and 26.4 implementations): about twice what the plan assumed. javac stops attributing some classes, so more may show.
- **OQ12** Fabric's GameTest (`fabric-gametest-api-v1` 3.1.28) and client GameTest (4.3.5) APIs run on 1.21.11: a minimal mod passed `runGameTest` (55 s) and `runClientGameTest` headless (66 s). The runtime's GameTests need `padding` (16 uses, absent on 1.21.11), `TestDedicatedServerConnection` (3 files) and `EntityTypes` (44 of the 48 failing files) behind seams.
- **OQ13** Every main Mixin's target has the same descriptor on 1.21.11; the client's `FogRendererMixin` does not fit (`FogRenderer.setupFog` returns a `Vector4f`).
- **OQ14** GeckoLib **5.4.6** for 1.21.11 (Modrinth `OUCukQHN`, release, 2026-11-23); the bridge does not compile against it (package `software.bernie.geckolib`, not `com.geckolib`).
- **OQ15** A `--release 21` jar loads on Java 21; a 26.x jar is refused by Fabric Loader in words. `target.java` reaches the instance recipe; the managed instance and Prism were not started (Windows). The local server's Java search (`packages/interop/src/server/java.ts`) names only 26.x's `java-runtime-epsilon`.
- **OQ16** `tools/run-fabric-server` passes unchanged with `--minecraft 1.21.11 --loader 0.20.1 --fabric-api 0.141.7+1.21.11 --java <JDK 21>`.
- **OQ17** Fill: 93 builds for 1.21.11, 64 `STABLE`, the newest `STABLE` build 133 (2026-12-12); Fill marks the version `UNSUPPORTED` (support ended 2026-06-15).

### Amended decisions

**A1 (D1) Identity, as measured.** `mc-1.21.11`: `mcVersion` `1.21.11`, `channel: 'release'`, `support: 'older'`, data version 4671, `java` 21, data pack 94.1, resource pack 75.0, `previous` none; its own `versions.json` from `sync-mcmeta --only versions --version 1.21.11`. None of 26.3's measured optional facts or hooks is copied (`redstone`, `worldgen.designer`, `paper`, `geckolib`, `fabric` until B1382, `loadJavaProject` and `src/java-project/`, the building, conversion, Bedrock add-on and preview facts).

**A2 (D3, D12) An older target's facts load on first use (architecture).** A third target's full facts cost about 79 KB of first paint against the plan's 6,000 bytes, so an older target is in first paint by its identity only:

- Each older target package exports `./identity` (`src/identity.ts`): plain data, `{ id, mcVersion, channel, support, dataVersion, java, packFormats, folders }` (about 2,400 bytes for 1.21.11); its full module (`.`) spreads it, so the two never disagree.
- `@msm/targets` is one API with two builds, pinned by a test to export the same names and types. The **complete** build (`src/index.ts`, as today) imports every target statically and serves Node: tools, tests, the app's main process, the plugins' and exporters' tests; `builtInTargets` lists every target there, the older last, so `coverage-check`, the real-data tests and every `describe.each` see 1.21.11 with no change. The **renderer** build (chosen for the renderer and its workers by a package export condition, or failing that by the renderer's alias in `app/electron.vite.config.ts`, never for vitest's Node runs) imports current targets statically, older targets' identities only, and their full modules with `import()` on first use.
- New in both: `targetChoices` (every built-in target's identity, newest first, older last: what a version picker lists) and `loadTarget(id): Promise<TargetBundle | undefined>` (cached; resolves at once for a current target). In the renderer build `builtInTargets`, `releaseTargets`, `targetById` and `targetFacts` answer the loaded targets (the current ones from the start, an older one after `loadTarget`); `defaultTargetId` is never an older target.
- The app calls `loadTarget` where a target id enters: opening a project (before its session is made), choosing a version in the starter wizard and in **Move to another Minecraft version…**, the version-upgrade notice. A target that fails to load is said in words. Every other renderer use of `targetById` stays synchronous, because it runs inside a project whose target is loaded.
- Rejected: an older target's facts in first paint (crosses the stop line); one lazy facts hook on `Target` (every synchronous reader of facts would have to await); a separate package name for the renderer (29 renderer files import `@msm/targets`).

**A3 (D5) One vanilla-mcdoc file, two targets.** `mc-1.21.11` pins **`c70c29dd`**, mc-26.4's commit: it scores as the newest on 1.21.11's own data and better than the era commit. The repository keeps the target's own vendored copy (the same bytes); the main build writes a vendored file once by content and `readVendored` finds it for both targets (about 157,900 bytes of `app.asar` saved). A later re-pin of mc-26.4 does not move mc-1.21.11 (an older line is final, Consequences): the two copies then differ, the build writes both, and check-size shows it. `vanilla-corrections.ts` gains `until` beside `since` and a second correction form, a dispatcher member (the 17 feature types of `minecraft:feature_config` until 26.3), with `category` on the `crafting_special_*` recipe types as a field correction until 26.3; each correction a test on 1.21.11 and both 26.x targets.

**A4 (D6) Pack metadata and folders.**

- `pack.mcmeta` stays as written today (`min_format`, `max_format`, `pack_format`); never `pack_format` alone. Because a 1.21.11 server enables a pack of any format with no warning, MSM gates the version itself: Play and Test in Minecraft use the project's target only, and an export names its version.
- The fifteen folders 1.21.11 lacks become `VersionedDataFolderKey` members (plugin API 1.54.0). This is not a breaking change: the twelve that are `DataFolderKey` members today stay so, and `folders.data` keeps naming them on every target as since 1.9.0 and 1.19.0; only `folders.dataSince` says whether the game reads one. mc-26.3 and mc-26.4 gain the fifteen `dataSince` entries (B1373; their outputs unchanged), mc-1.21.11 has none (B1375), and the kinds refuse there through `msm.datapack.not-in-this-version` with their templates offered only where the folder exists (B1394), as `dispense_behavior` does. The three under `worldgen/` are keyed so a value stays one path segment (B1373 names the keys).
- The renamed folders are a new fact, **`folders.dataRenamed?`**: a current path under `data/<ns>/` to this target's (`worldgen/feature` to `worldgen/configured_feature`, `worldgen/carver` to `worldgen/configured_carver`, and their tag folders; B1375 verifies each). The lowering driver writes lowered files to the renamed paths (B1377), and a schema lookup of `resource:<path>` at an older target honours it (B1375), so a feature element keeps its kind on 1.21.11.
- D10's "older-only content" line is not needed (OQ5); `coverage-check`'s rows for 1.21.11's code registries (`block_type`, `loot_number_provider_type`) get ordinary reasons (B1378).

**A5 (D2, D6) The format differences live in the older target.** The 26.x formats 1.21.11 reads differently (OQ6) are converted in one place, `packages/targets/mc-1.21.11/src/formats/` (B1377), and the plugins stay version-free:

- Each format is a pair of converters, down (26.x shape to 1.21.11) and up (the inverse), and each difference is classified: **converted** (a shape: loot `condition` and `modifier`, noises' octaves, density functions' arguments, `recipe_unlocked`, trims' `palette_id`, parameter points), **dropped with a sentence** (a 26.x-only field or component: `has_ender_dragon_fight`, `default_clock`, item model `transformation`, baby assets, environment attributes 26.x added), or **refused with a sentence** (a value or kind 1.21.11 cannot hold: brewing recipes as data, placement modifiers and test environment types it lacks). Noise settings and routers are converted where the shapes map and refused where they do not; B1377 decides each from the list and names it.
- **`Target.convertLowered?(files)`** (plugin API 1.54.0): an older target's conversion of lowered files from the current format to its own, with the problems of anything dropped or refused. `@msm/core`'s lowering driver applies `folders.dataRenamed` to paths and then `convertLowered` after every lowering on that target and before validation, the live views and the exporters (B1377). It is absent on every current target, so 26.3's and 26.4's outputs are byte for byte.
- Content the user writes on 1.21.11 is checked by the gated schema as D6 says; the converters leave a file already in 1.21.11's shape unchanged (each converter has that case as a test).

**A6 (D7) Moving between the lines: the lazy change set and the direction check.**

- **The change set is vendored data, not code.** mc-26.3's generated set from 1.21.11 and its vanilla files would cost 1,123,030 bytes of first paint, and as a lazy chunk they would still cross the renderer's stop line (room about 464,000 bytes). They are kept as vendored JSON beside the target's other vendored files (optional `TargetBundle.vendored` keys, gzipped into `app.asar` like the rest, read through `readVendored` in the app and from disk in Node). The curated half stays code if it fits B1381's first-paint share and is vendored too if not. **`Target.loadChanges?(readJson)`** (plugin API 1.54.0) answers the merged `TargetChangeSet`; a target has `changes` or `loadChanges`, never both. mc-26.4's set from 26.3 stays as it is.
- **Direction.** `@msm/core` `upgrade/` already knows a hop's direction; a move whose target is older is a move down, never an upgrade, and `tools/check-project --target` says so (OQ6). Today a down hop runs nothing but the saved report's inverse; now a down hop with no saved report (a mod made on 26.x) runs the older target's `migrateFrom(newer, project)`, and an up hop from an older target runs the older target's new **`migrateTo?(newer, project)`** before the newer target's own `migrateFrom`. Both are mc-1.21.11's, over A5's converters, with every drop and refusal in the report's "cannot come" part; mc-26.3's own `migrateFrom` keeps only the change set's renames, so nothing of 1.21.11's formats enters first paint. A move back after a move keeps ADR 0136's inverse of the saved report.
- **The library on an older target.** A starter or example made on 1.21.11 is made on its own target and moved down through the same chain (B1396), so E2's counts are counted after that move.
- Plugin API: `migrateFrom`'s documentation names the down move of an older target (B1373).

**A7 (D8) The runtime: a port with named features left out, in four briefs.**

- **Build facts**: `java_release=21`, `loom_plugin=net.fabricmc.fabric-loom-remap`, `loom_version=1.19.3` in `versions/1.21.11.properties`; 26.x: 25, `net.fabricmc.fabric-loom`, the same version. A Kotlin `plugins {}` block cannot take a variable id, so `settings.gradle.kts` chooses the plugin id and `build.gradle.kts` reaches Loom's extension by type; `mappings(loom.officialMojangMappings())` and the `mod*` configurations only under the remapping plugin. The toolchain stays JDK 25; a 1.21.11 game, server or GameTest run uses a Java 21 runtime (CI: `actions/setup-java` with 21 and 25).
- **Left out on 1.21.11**, each refused in words, never silently: (1) the data-driven traders (`msm:trader`'s offers, a profession's trades, the `trade_set` and `villager_trade` kinds; the kinds refuse by folder, A4, and the runtime's trader code is behind a seam whose 1.21.11 side logs the feature as left out); (2) **GeckoLib models**: `geckolib` absent on 1.21.11, the bridge out of the 1.21.11 build as `-PwithoutGeckolib` leaves it out today, `auto` mobs drawn by the runtime's renderer and `geckolib` mobs refused by name, as 26.4 was before B1219; GeckoLib 5.4.6 with the bridge behind a seam per GeckoLib line is reserve **B1397**; (3) any feature found standing on a 26.x-only registry, named by the brief that finds it, with the fact its validator reads.
- **Size and split.** The port is about twice the plan's estimate, so the overlay is four briefs, one Gradle slot after another: B1376 (the shared seams for 26.x-only classes and Fabric API's renamed modules, the 26.3 overlay's nine failing main files, `registry/` and `registry/types/`), B1393 (the rest of the main source set; a 1.21.11 server starts with the runtime), B1380 (the client source set, `FogRendererMixin`'s 1.21.11 version with the version-only Mixin plugin covering the client configuration), B1395 (the GameTests, `padding`, `TestDedicatedServerConnection`, the left-out list, the client GameTests, CI's 1.21.11 leg).
- The spike's scratch Temurin JDK 21 (`21.0.13.1+2`) is kept for these briefs in the main session's scratchpad (`jdk21/jdk-21.0.13.1+2`; the plan names the path).

**A8 Plugin API 1.54.0** (if free at B1373's merge; every member `@experimental`; all added by B1373, so only B1373 edits `target.ts`): `TargetFacts.support?`; the fifteen `VersionedDataFolderKey` members; `folders.dataRenamed?`; `Target.convertLowered?`; `Target.loadChanges?`; `Target.migrateTo?`; `migrateFrom`'s documentation for an older target. `targetFacts()` strips the new hooks as it strips `migrateFrom`.

**A9 (D9, D11) What 1.21.11 leaves out, and its live views.** D9's table gains GeckoLib (reserve B1397) and the data-driven traders (refused by folder). Paper: Fill has `STABLE` builds for 1.21.11 but calls the version unsupported; reserve B1387 stays on the user's word. The terrain preview draws 1.21.11's Overworld and Nether; the End and the walker's names are B1378's. Once any brief builds 1.21.11, Loom's cache holds a 1.21.11 jar that `packages/terrain/test/vanilla.test.ts` picks up, failing on the End: B1374 leaves 1.21.11 out of `loomJars()` with a line naming B1378, and B1378 takes the line out.

**A10 (D12) Budgets as shared after the spike.** The totals are unchanged (first paint +6,000 bytes, renderer +200 KB, `app.asar` +500 KB, the AI prompt +300 characters). The shares move to what was measured: first paint B1373 800, B1375 3,000, B1379 600, B1381 1,500; renderer B1375 100 KB, B1377 30 KB, B1379 20 KB and the rest as the plan lists; `app.asar` B1375 260 KB (the target with one vanilla-mcdoc file shared), B1381 150 KB (the change set's vendored files). FX9 lowered first paint to 5,694,164 bytes (−3,564); that drop is not lent to the plan.

**A11 (D13) `tools/new-target --older`, as the spike found it.** It runs `sync-mcmeta --only versions` for the new version, sets `java` from the version JSON, `previous` none and `support: 'older'`, writes `src/identity.ts` and the `./identity` export (A2), leaves out every 26.3-measured optional fact and hook with a `VERIFY.md` line each, diffs from the older target to the oldest current one into that target's vendored change-set files (A6), and drafts Loom from the `net.fabricmc.fabric-loom-remap` marker.

### The polish batch (wave 0)

Merged beside the spike: FX10 `f745897c` (ADR 0151 F35: the search golden report at the 1.5.38 build), FX8 `0eedaa4d` (F20: Modrinth's server list has no `gitlab.com`, so it is out of the modpack download hosts; vetoable default 8 answered by that source), FX7 `fa9d606c` (F31's first half: **Change this mod** lists a Modrinth-pinned base's files on a press; the second half stays out of scope), FX9 `e33b92f0` (F34: six `@msm/interop` folders free of side effects in the renderer, first paint 5,694,164 bytes). ADR 0151 records them; they close with this plan (B1385).

## Close (B1385)

Closed by the orchestrator on 2026-12-16, docs only (but for one doc comment and a workflow comment), on the branch after `60713ccb` (B1383c). The plan `docs/PLAN-older-versions.md` (written 2026-12-15 at `b2a5eb07`, amended by the fold B1371, deleted at this close) is folded into "From the plan" below. Every brief of the plan merged, with nine briefs the plan did not name at first (B1375b, B1375c, B1377b, B1377c, B1377d, B1395b, B1398, B1383b, B1383c) added by the orchestrator as the earlier briefs' reports found work; the reserves B1386 to B1392 and B1397 were not run and stay on the user's word. ADRs 0159 to 0162 (drafted beside this one) opened no plan while this one ran, so no shared file was handed over.

### What shipped, by brief

| Brief | Wave | Commit | What |
|---|---|---|---|
| Planning | | `896dccc2` | The plan, this ADR (Proposed), ROADMAP section, HANDOFF Next item |
| FX10 | W0 | `f745897c` | ADR 0151 F35: the search golden report at the 1.5.38 build (670 queries; 99.2 % and 99.0 % first; one new miss, `an animal you can ride`) |
| FX8 | W0 | `0eedaa4d` | ADR 0151 F20: Modrinth's server list (`WHITELISTED_MODPACK_DOMAINS`, read 2026-12-15) has no `gitlab.com`, so it is out of the modpack download hosts |
| FX7 | W0 | `fa9d606c` | ADR 0151 F31's first half: an add-on over a Modrinth-pinned base lists the mod's files on **List <mod>'s files from Modrinth** (`resolveAddOnBase`); renderer +1,898 bytes |
| FX9 | W0 | `e33b92f0` | ADR 0151 F34: `bedrock/`, `fabric/`, `git/`, `minecraft-install/`, `modrinth/` and `world/` free of side effects in the renderer; first paint −3,564 bytes (5,694,164) |
| B1370 | W0 | `1428f900` | The spike: OQ1 to OQ17 on the data and the runtime side (`docs/reference/spikes/b1370/`) |
| B1371 | W0b | `e6b4acf4` | The spike folded in: "Amendment after the spike (B1370)", A1 to A11; briefs B1393 to B1396 and reserve B1397 added |
| B1372 | D1 | `b74df9dc` | `tools/new-target --older`; `check-deps`' `VERSION_FACT` for an older release's strings and `mc-1.<n>` ids (`1.90.1` the invented older version) |
| B1374 | D1 | `d3c1b082` | The runtime's build: `java_release`, `loom_plugin` in `versions/<mc>.properties`, the plugin chosen in `settings.gradle.kts`, `--release` from the facts, `versions/1.21.11.properties`; `Projectiles`' three `_` named |
| B1373 | D1 | `3cc3cacf` | Plugin API 1.54.0 (A8); `@msm/targets` in two builds (`src/index.ts`, `src/renderer.ts` by the `browser` condition), `targetChoices`, `loadTarget`; 26.x's fifteen `dataSince` entries |
| Plan | D1 | `3523e316` | The first paint share raised to +7,300 after B1373's measure |
| B1376 | D2 | `1aad34b7` | The overlay, part 1: every existing seam, nine 1.21.11 versions, 19 new seams, `registry/` and `registry/types/` compiling (45 files, 2,546 lines) |
| B1375 | D2 | `d930a051` | `mc-1.21.11` made by the tool and verified by hand; wired (the renderer build by its identity); `until` and the dispatcher-member correction; `createSchemaIndex` honours `dataRenamed`; vanilla-mcdoc written once by content (156,832 bytes saved) |
| Plan | D2 | `a2e3d935` | The first paint share raised to +9,600 after B1375's measure |
| B1393 | D3 | `64f1a63c` | The overlay, part 2: fourteen seams, every package outside `client/` compiling; the traders left out at load with a warning (59 files, 3,253 lines) |
| B1380 | D3/D4 | `82f25e4a` | The overlay, part 3: ten client seams, `FogRendererMixin` one class a version, `HudCanvas`, the Mixin configs' level from `java_release`; `compileJava` and `assemble` green, a 1.21.11 server starts (69 files, 3,697 lines) |
| B1375b | D3 | `a4dcf261` | Tests of a fact 1.21.11 leaves out run on the targets that have it, by its presence (`targetsWith`, `targetsWithout`), with a test of what a target without it does; `docs/reference/older-versions-open-tests.md` (1,334 open cases by brief) |
| B1378 | D3 | `e992f1ef` | `coverage-check` honours `dataRenamed` (exit 0 on three targets); `@msm/terrain` `src/legacy.ts`, the End's ground on 1.21.11 |
| B1395 | D5 | `cb6d394f` | The overlay, part 4: gametest seams, the left-out list (191), the resource and gametest-resource overlays, Java 21 game runs, CI's third leg |
| B1375c | D3 | `4a516e0c` | The same scoping in `@msm/sim` and `@msm/interop`; 17 open cases listed |
| B1379 | D3 | `750eb999` | The picker from `targetChoices` ("(older version)", "not on this older version"), `loadTarget` before a session, the status bar, the export menu's routes, Try it's line, e2e `older-version-path`; Try it's world facts from the nearest target that has them; first paint −5,799 bytes (the starter dialog lazy) |
| B1377 | D3 | `6585b3c7` | `mc-1.21.11/src/formats/`: a down and an up converter per format, converted, dropped or refused; `convertLowered`; `@msm/core`'s lowering driver renames paths and converts |
| B1381 | D4 | `6afc8677` | mc-26.3's change set from 1.21.11 as vendored data (2,070 changes), `curated.ts`, `loadChanges`, `previous`; mc-1.21.11's `migrateFrom` and `migrateTo`; the chain both ways; `check-project` says "moved down from" |
| B1395b | D5 | `33e3386d` | 783 of 783 required GameTests and 17 of 17 client GameTests on 1.21.11 (the 36 failures fixed at their causes); seams `SignItems`, `SignWoodTypes`, `SpearConstants`; the pack `flat_everywhere` |
| B1394 | D4 | `50c25ef1` | Kinds refused by folder, templates only where the target takes them; vanilla packs on 1.21.11 (a vanilla 1.21.11 server loads the sample data pack); the library's counts pinned |
| B1377b | D4 | `7ff83900` | Elements read with the schema of the target they convert from (`elementFormatsTarget`), lowered files with the older target's own; functions' inline data converted; `older-target.*` in words |
| B1396 | D5 | `3a38b258` | **Move to another Minecraft version…** to and from 1.21.11 with **What cannot come**; the notice; New project on 1.21.11 made and moved down; 26.4's `minecraft:command` false positive; e2e `older-move-path` |
| Fix | | `d3b31004` | The eject copies B1395b's cactus rule line by line; the plants Java project goldens |
| B1382 | D6 | `f6737f95` | `fabric` facts on 1.21.11; signs and beds as 1.21.11 draws them; brewing left out with a warning; `run-fabric-server` and `release.yml` on the game's own Java; three runtime jars; Play, Test in Minecraft and Play without mods on 1.21.11 |
| Fix | | `4a446103` | The eject's cactus comment names no version (`check-deps`) |
| B1398 | D6 | `46597a62` | The games' thirteen data forms in 1.21.11's shapes, measured with two stand-in players on a vanilla 1.21.11 server (`docs/reference/spikes/b1398/`) |
| B1377c | D6 | `56c63955` | The converters' and the app's leftovers (noise settings, `has_sky_occluder`, enchantment providers, `give` lines, traders, advancement damage, sidecars); the app's show-only views in the target's formats |
| B1377d | D6 | `7f31a260` | A patch's `trapezoid` spread converted exactly to an inline `random_patch` |
| Fix | | `47b55b1e` | `check-project`: the older target's Fabric jar checked by its fact |
| B1383 | D7 | `afaac02c` | Parity on 1.21.11: the parity build on the remapping Loom, its left-out list (29), seams, `gametest-module.ts`, `WorldgenLevels`' beardifier; the counts below |
| B1384 | G | `c8998c4c` | Guide page `older-versions.md`, the changelog, six golden queries, FX7's sentences in the guide |
| Fix | | `35548470` | Entities' 1.21.11 goldens: a trader whose trade sets are all vanilla is left out there |
| B1383b | D7 | `65fc769f` | The last parity steps: the sample mod's leaves sheared (79 of 79), structures parity (2 of 2), worldgen parity on 1.21.11 (3 of 3), `legacy.ts`' preliminary surface and carvers |
| Fix | | `c7e81586` | Library test: a move down between current targets reads no `migrateFrom` |
| B1383c | D7 | `60713ccb` | Sim parity by the facts a scenario stands on (`STANDS_ON`); the schema walks by `elementFormatsTarget`; the villagers' headless check and parity on 1.21.11 |
| B1385 | C | this commit | This close |

### Each decision as built

- **D1, A1** as written: `mc-1.21.11`, data version 4671, Java 21, packs 94.1 and 75.0, `channel: 'release'`, `support: 'older'`, no `previous`. Left out with its feature in its `CHANGES.md`: `geckolib`, `paper`, `loadJavaProject`, `loadBedrockAddonFacts`, `loadPreviewFacts`, `redstone`, `loadBuildingFacts`, `worldgen.designer`, `items.dispenseBehaviours`, `loadConversionFacts`, `client`, `placeTemplate`, `gameRules.defaults`, `controls`, `worldgen.biomeAttributes`, `items.compostProviders`, `blocks.stemTags`, `blocks.plantSoils`, `entities.vanillaTradeSets` (F9). `dataForms` came back measured (B1398), `fabric` by B1382.
- **D2** both halves in one plan: the packs half (B1372 to B1379, B1381, B1394, B1396) and the Fabric half (B1374, B1376, B1393, B1380, B1395, B1395b, B1382, B1383 to B1383c). No release carried the packs half alone.
- **D3, A2** as written, the selector a package export condition: `@msm/targets` `src/index.ts` (complete, Node) and `src/renderer.ts` (the `browser` condition, which the renderer's Vite build and workers resolve and vitest does not; `app/electron.vite.config.ts` unchanged), sharing `registry.ts`, `current.ts`, `older-bundles.ts` and `older-sources.ts`, pinned to the same names by a test. The app calls `loadTarget` in the version picker, before a session is made when a project opens, in **Move to another Minecraft version…** and its dry run; a failed load is said in words. "(older version)" in the picker, the status bar ("For Minecraft 1.21.11 (older version)") and the move dialog.
- **D4** unchanged: no target older than 1.21.
- **D5, A3** as written: vanilla-mcdoc `c70c29dd` shared with mc-26.4 by content (`app/vendored-assets.ts`); `vanilla-corrections.ts` gained `until` and the dispatcher-member form (17 feature types until 26.3) and the member-field correction (`category` on the twelve special recipe types until 26.3).
- **D6, A4** as written: `pack.mcmeta` unchanged, never `pack_format` alone (`pack-mcmeta-formats.test.ts`); the fifteen folders refused through `datapack.not-in-this-version`, sixteen versioned keys in `@msm/plugin-datapack`'s `lowering/paths.ts`; templates offered only where the target takes them (the versioned folders', brewing as data, the `difficulty` test environment, the 26.x carver, the trader and village job, and the library's world flows and examples by `hasWorldDesigner`, Gear set and Throwable by `hasFabric`).
- **A5 as amended at B1377b: elements stay in the current formats.** An element is never written in an older target's formats; on an older target the app and `tools/check-project` read **elements** with the schema and registries of the current target they convert from (`@msm/core` `elementFormatsTarget`: the current target whose `previous` is the older one, else the oldest current target newer than it) and **lowered files** with the older target's own (`SchemaContext.elementsTarget` and `lowered`, loaded by the lazy `session/older-schemas.ts`). The plugins' live views stay in the current formats too (they read element data, not files). `convertLowered` runs in the lowering driver after `folders.dataRenamed` renames paths (`target-formats.ts`: `inTargetFormats`, `renamedDataPath`); a refused part is an error (`older-target.refused`, its file does not come), a dropped part a warning (`older-target.dropped`); inline data in functions (`formats/functions.ts`), a project's `.png.mcmeta` sidecars (`run-export`), `give` and `item replace` stacks and 26.x's tool predicates (as 1.21.11's own `match_tool` conditions, B1383b) are converted; the mob look pictures 26.x renamed are a table in the converters (`formats/textures.ts`). The classification table is `packages/targets/mc-1.21.11/src/formats/README.md`.
- **The exact trapezoid patch conversion (B1377d).** Read with `javap -c` (facts only): 26.x's `TrapezoidInt.sample` with `plateau` 0 and `max == -min` draws `nextInt(max + 1) - nextInt(max + 1)`, `OffsetPlacement` samples x, y, z in that order and `count` runs each try through to the feature; 1.21.11's `RandomPatchFeature.place` draws the same numbers in the same order for each of `tries`. So a placed feature of a constant `count`, then an `offset` of triangles (x and z the same), then only block predicate, surface threshold and water depth filters becomes an inline `random_patch`; any other shape keeps the `trapezoid` refusal and its sentence (a `biome` filter after the spread would throw inside 1.21.11's inner placed feature).
- **D7, A6** as written, with the counts: mc-26.3's change set from 1.21.11 regenerated by `tools/diff-targets` (2,070 changes: 1,281 manual, 3 auto, 786 none; vanilla files 4,298 added, 422 removed, 110 moved, 4,989 changed), vendored under `changesGenerated` and `changesVanillaFiles` (the additions file not bundled), the curated half (`curated.ts`: 93 certain renames reported only, moved registries, format families, commands, pack formats) in a chunk of its own; `target.changes-not-loaded` until `loadChanges` has run. `@msm/core` `upgrade/chain.ts`: an up hop runs the older target's `migrateTo` then the newer `migrateFrom`; a down hop runs the older target's `migrateFrom`, or nothing with `{ reversing: true }` for a recorded part; `loadChainChanges`, `moveDirection`. The app's dialog shows **What cannot come to Minecraft 1.21.11 (n)** before the report; a starter made on 1.21.11 is built with 1.21.11's facts, recorded as made on the default and moved down before it opens. Every example of the mirror moved 26.4 to 1.21.11 and back is equal (193 projects, 1,978 elements; down 16 dropped and 51 refused parts). 26.4's own `minecraft:command` false positive fixed at its cause (`TYPE_ONLY_REGISTRIES`).
- **D8, A7** as written, with what the port found: the overlay ended at 69 main files and 3,697 lines (B1380) with 43 new main seams (19 by B1376, 14 by B1393, 10 client seams by B1380) and three more by B1395b, each with its 26.3 and 26.4 forms; gametest seams `TestCalls`, `ClientTestCalls`, `TestEntityTypes`, `TestVanilla`, `GeoCalls` and the unit-test overlay's `TestLevelSettings`; optional overlays `src/mc/<v>/resources` (1.21.11: the 26.x `#minecraft:supports_*` block tags) and `gametest-resources` (fixtures in each version's format, the pack `flat_everywhere`); every `runGameTest` and `runClientGameTest` from a new world; the left-out list `gametest-left-out.properties` read by `generateLeftOut`, the build refusing a list that does not match. `FogRendererMixin` is one class a version (1.21.11's `setupFog` returns a `Vector4f` and writes the distances through `updateBuffer`); the client Mixin config needs no version-only plugin; the configs' `compatibilityLevel` and `depends.java` come from `java_release`; `MixinVersions.entityFluid` false on 1.21.11. Reflection by a Mojang name is replaced by a table or a search by type on 1.21.11 (obfuscated outside development). Left out: the data-driven traders (a warning at load, "data-driven trades (trade sets) are not on this older version of Minecraft"), the GeckoLib bridge, and by test: brewing as data, the `cooking_fuel` and `compostable` components, the block transformer. `tools/run-fabric-server` runs the game's own Java from the facts (`JAVA_HOME_<n>_X64`), gives an obfuscated production server an unsigned copy of Fabric API's GameTest module (`gametest-module.ts`); `release.yml` builds three runtime jars.
- **Play without mods waits for Fabric (B1379's decision, done by B1382).** Play without mods copies the world Play my game makes, which needs the runtime, so on 1.21.11 it came with B1382's `fabric` facts; `app/test/main/older-target-play.test.ts` covers Play, Test in Minecraft and Play without mods on Java 21. Play's instance did not move (its recipe already took `target.java`, and the local server's Java search already found `java-runtime-delta`), so DESIGN section 13 is unchanged.
- **D9, A9** as written: the picker's lines from the facts (Fabric mods until B1382; Paper server plugins, the Java project, GeckoLib models, Export for Bedrock, Try it's measured blocks and redstone, Put a building in my world, the World designer); the window carries neither the building nor the Bedrock add-on hook, so those two lines follow `placeTemplate`, held equal to both hooks by a test. The Java project route stays open on 1.21.11 and says in words that MCSuperMods makes Java projects only for newer versions (ADR 0149 D5).
- **D10** as written: `tools/coverage-check` honours `dataRenamed` and exits 0 on all three targets with no new `reasons.json` line; no older-only content (OQ5 held).
- **D11** as written: no live view needed an older-version line; `@msm/terrain` reads the 1.21 names (`src/legacy.ts`) and draws the End's ground; Try it says its one line.
- **D12** below ("Budgets as measured").
- **D13, A11** as written; `check-deps` check 6 reads an older target's `src/identity.ts` with its `target.ts` and compares `java` with the runtime's `java_release`.
- **Tests scoped by a fact's presence** (B1375b, B1375c, every later brief): a test of a fact 1.21.11 leaves out by design runs on the targets that have it, chosen by `targetsWith` and `targetsWithout` (one helper per test folder, `app/test/helpers/target-with.ts`), never by a target id, with a test of what a target without it does; a case expected to pass once a brief lands was listed in `docs/reference/older-versions-open-tests.md`, never skipped. The list ended at **All 0** (B1383c).
- **The Showcase:** a card whose example does not lower whole on the target is not shown there (B1377c, `wholeOn`); since B1377d no card uses it.

### The spike's answers as they held

OQ1, OQ2, OQ5, OQ7, OQ10, OQ12, OQ14, OQ16 and OQ17 held. **OQ3** held (`c70c29dd`, two `until` corrections). **OQ4**: the change set regenerated at 2,070 changes (1,281 manual) against the spike's 2,041. **OQ6**: 97 of 193 example projects as they were; the library ended at 684 of 814 cases (below). **OQ8**: the identity in first paint cost +5,264 bytes at B1375, not the spike's +2,362 (the schema corrections, about 2,810, were not in the spike's measure). **OQ9**: the End's ground drawn since B1378. **OQ11**: 588 errors, 473 without the GeckoLib bridge (B1374); the overlay ended at 69 files and 3,697 lines, within the spike's 60 to 90 files and under its 4,000 to 6,000 lines, with 46 new seams against its 40 to 60. **OQ13**: `FogRendererMixin` became a seam. **OQ15**: the local server's Java search already found `java-runtime-delta` (B1379). Loom: the tool drafted 1.20.2; 1.19.3, the spike's, is pinned.

### Counts

- **Library on 1.21.11** (`packages/exporters/test/fixtures/mc-1.21.11/library-counts.json`, E2): **684 of 814 cases pass** (starters 81 of 93, examples 265 of 311; the rest of the 814 are wizard alternatives, templates and flows); the other 130 are refused or left out in words: "a part left out in words" 83, "refused in words: cannot come" 50, "refused in words: not in this version" 50 (a case may give more than one reason). On the way: 567 cases and 161 passing before Fabric (B1394, B1396: starters 16 of 70, examples 114 of 234, counted after the move down), 663 of 814 with Fabric (B1382), 680 (B1398), 683 (B1377c), 684 (B1377d).
- **GameTests:** 783 of 783 required on 1.21.11 (974 less 191 left out: the sim parity scenarios 165, reserve B1390; traders 18; components 4; block transformer 1; brewing 3), client GameTests 17 of 17; 26.3 and 26.4 974 and 17 each, unchanged.
- **Parity on 1.21.11** (content jars; 29 parity tests left out by name): sample mod 79 of 79 (4 left out), sample mob 10, creatures 12, machines 19, portals 13, particles 12, rules 9, vehicles 15, vanilla blocks 29, plants and storage 22, mobs and commands 30 (1 left out), villagers and fluids 13 (the trading tests left out), game modes 7 and 7 on the vanilla data pack, script 15, client 15, rules for Paper's `fabric` column 41 of 41, live views 11 of 11, structures 2 of 2, worldgen 3 of 3 with `worldgenVanilla` 1 of 1 and its terrain comparison 11 of 11; the sample community games' count not recorded (F15). On 26.x the villagers' parity grew from 15 to 16 tests (the trade sets split out); every other count unchanged.
- **Worldgen parity on 1.21.11** through the engine, against 26.3: biomes 100 %, cells 99.93 %, height exact 99.91 %, within one 99.95 %, top four 94.50 % (26.3: 100, 99.93, 99.94, 99.98, 94.66); the vanilla step all but the End: biomes 100 %, cells 99.15 %, height exact 98.63 %, top four 98.30 %.
- **Sim parity on 1.21.11:** 131 of 163 scenarios match; the 32 that stand on redstone or preview facts differ and are named in `STANDS_ON` (all 163 match with 26.3's facts lent).
- **Search:** golden first rates 99.1 % and 98.8 % on 26.x, 97.9 % and 97.6 % on 1.21.11, top three 100 % on 26.x and 99.5 % and 99.6 % on 1.21.11 (B1384); eight golden queries added (B1379's, B1396's and B1384's six).
- **e2e:** 97 spec files with `older-version-path` and `older-move-path`, each green three runs in a row.
- **CI:** the 1.21.11 leg green in 8 min 34 s at B1395b (run 49728349178, before the content steps); run 49760243718 (B1383) green on 26.4 (F14).

### Budgets as measured

Each brief measured from an empty `app/out` on its own base. Stop lines: first paint 5,767,168, renderer 23,907,532, `app.asar` 36,700,160, the AI prompt 110,400; none raised.

| Brief | First paint (share) | Renderer (share) | `app.asar` or main |
|---|---|---|---|
| FX9 | **−3,564** (not lent) | −5,183 | |
| B1373 | **+2,065** (800, then 2,100) | +2,434 (3 KB) | |
| B1375 | **+5,264** (3,000, then 5,300) | +61,740 (100 KB) | main +204,047 (260 KB) |
| B1379 | **−5,799** (600) | +8,990 (20 KB) | |
| B1377 | about **+700** (0) | about +39,000 (30 KB) | not measured |
| B1394 | **+1,479** (0) | +4,479 (5 KB) | |
| B1377b | +491 (0) | +3,936 | |
| B1381 | +1,480 (1,500) | **+12,686** (10 KB) | main +113,296, vendored +89,285; `app.asar` 36,570,821 (150 KB share: +127,066) |
| B1396 | **+1,287** (0) | +6,603 (10 KB) | |
| B1382 | **+2,989** (0) | +3,468 (5 KB) | `app.asar` +4,009 (15 KB) |
| B1377c | +292 (0) | +3,979 | |
| B1377d | −42 (0) | +1,536 | |
| B1384 | −26 (0) | −26 (2 KB) | `app.asar` 36,624,764 |
| **The plan** | **+10,102** (5,694,164 to 5,704,266; share +9,600) | about **+195,000** (23,441,531 to 23,636,505; share +200 KB) | `app.asar` about **+655,000** (about 35,970,000 to 36,624,764; share +500 KB) |

The AI prompt is unchanged at 108,495 of 110,400 characters: B1384 found no sentence needed (its truth tests pass and no tool's words changed). The first paint ends 62,902 bytes under its stop line, the renderer 271,027, `app.asar` 75,396.

### Findings

- **F1 First paint over the plan's share** (+10,102 bytes against +9,600, itself raised twice from D12's +6,000 by `3523e316` and `a2e3d935`): B1373's `dataSince` entries (about 1,230), B1375's schema corrections (about 2,810), the gating code in five plugins' eager lowering (B1394), the session's load-before-move (B1396) and the sign atlas and bed and sign models on the eager export path (B1382); B1379's lazy starter dialog won back 5,799. Under the stop line; the next plans start from 5,704,266.
- **F2 Renderer shares over by brief** within the plan's total: B1377's converters about 39 KB against 30 KB, B1381's +12,686 against 10 KB (both in lazy chunks).
- **F3 `app.asar` over its share**: about +655 KB against +500 KB, 75,396 bytes under the stop line at B1384. ADRs 0159 to 0162 each need a trim or a raise with an ADR 0126 line before their first brief that adds to main.
- **F4 A dead mapping:** `packages/exporters/test/library.test.ts` (`NEEDS_FABRIC`) and `library-older-target.test.ts`' `REASONS` still map "needs Fabric (B1382)", which no built-in target gives since B1382.
- **F5 Search:** "older version of my mod" finds **New project from starter…** first and **History** second (B1379's word, History's many words); not a golden query.
- **F6 Aquifers on 1.21.11:** the worldgen parity fixture's `aquifers` dimension matches as on 26.x, but its export warns that the newer `exclusion` and `surface_level` are left out; a converter that keeps silent when they equal 1.21.11's built-in behaviour needs that behaviour measured.
- **F7 `assertValueEqual`'s argument order** is reversed on 1.21.11, so the parity tests' failure messages there read expected and actual swapped (pass and fail are right).
- **F8 In-game on a 1.21.11 client** (the user's checks, HANDOFF item 65): a project sign's board through the sign atlas, a project bed's own models, and `DelayedComponents` set only on the logical server (a remote client's passthrough components).
- **F9 Facts left out with no reserve:** `client`, `placeTemplate`, `gameRules.defaults`, `loadConversionFacts`, `controls` (key binds are checked without key names on 1.21.11), `worldgen.biomeAttributes` (1.21.11 has the colour attributes but no `gameplay/natural_mob_spawns`, which the fact's shape requires: a plugin API question), `items.compostProviders`, `blocks.stemTags`, `blocks.plantSoils`, `entities.vanillaTradeSets`; D9's table names none of them.
- **F10 `worlds` facts unread on a 1.21.11 server** (the void biome, floating islands, the fixed placement and the first-join criterion): `VERIFY.md` keeps the line with `controls`.
- **F11 Block render layers on 1.21.11:** blocks' cutout and translucent layers are not set (1.21.11's models have no `render_type`; only fluids are translucent), so a see-through project block may draw solid there.
- **F12 MSM's evaluators read the current formats:** `@msm/sim`'s live views play the shared `lowered/` on 1.21.11, and the loot and predicate engines' 1.21 type names wait, both for reserve B1390.
- **F13 Refused for want of a 1.21.11 form** (said in words, listed in `src/formats/README.md`): a 26.x carver, a `trapezoid` outside the patch shape, brewing recipes as data, a trim palette of the mod's own, a surface rule by id, and the rule tests `all_of`, `any_of`, `not` and `height_match`.
- **F14 CI not run on the close's commit:** B1383b, B1383c and the fixes after B1383 were `[skip ci]`; run 49760243718 (`afaac02c`) was green on 26.4, red on 26.3 at the library packs (fixed by `c7e81586`, checked locally) and on 1.21.11 at the villagers' warnings and sim parity (fixed by B1383c, checked locally). The 1.5.39 release's CI run is the first with everything on all three legs.
- **F15 The sample community games' parity count on 1.21.11** was not recorded: the export runs since B1398 and the 19 games' data packs load on a vanilla 1.21.11 server; the count is CI's first 1.21.11 run's.
- **F16 Outside the plan as written:** nine briefs added as reports found work, five orchestrator fixes (`d3b31004`, `4a446103`, `47b55b1e`, `35548470`, `c7e81586`), and files touched outside owner rows (B1379: `NewModDialog.tsx` new, `NewProjectDialog.tsx`, `AiStartDialog.tsx`); accepted at each merge.
- **F17 Stale texts fixed at this close:** `mc-26.3/test/java-project.test.ts`' doc comment (`zombie_gem` now in each version's `gametest-resources`), the sample mod's, sample villagers' and sample community games' READMEs (their 1.21.11 parity lines), and `ci.yml`'s matrix comment (the villagers' fix credited to B1377c and B1383c).
- **F18 Load-sensitive tests seen:** the sample creatures' 26.4 content jar hash timed out once at 5 s, two `blocks-items` Bedrock library tests run near their 5 s limit, and `MsmWeathering2GameTest`'s lightning test failed once on 26.4 (random strikes); each to fix at its cause.

### Vetoable defaults as built

All eight built as written, none vetoed yet. Default 5's list grew with what the port found: brewing recipes as data, compost chances and a fuel's burn time as components, the block transformer and dispense behaviours (by folder) are also not on 1.21.11, each said in words. Default 8 was answered by its source (FX8: no Modrinth source lists `gitlab.com`, so it was removed). The eight questions are asked with the checks (`docs/HANDOFF.md` "Waiting on the user" item 65).

### Reserves not run

B1386 (1.21.1, packs only), B1387 (Paper on 1.21.11), B1388 (the Java project), B1389 (Export for Bedrock), B1390 (Try it's measured facts; the sim parity scenarios and F12 wait on it), B1391 (Copy a building's facts), B1392 (the World designer) and B1397 (GeckoLib 5.4.6 on 1.21.11): each on the user's word.

## From the plan

- **Goal** (section 1): a user starts a mod on Minecraft 1.21.11, makes anything both 1.21.11 and 26.x have, exports its packs, plays them in 1.21.11, makes Fabric mods there as on 26.x, moves a mod between the two lines with a report, and is told before choosing what 1.21.11 lacks; nothing on 26.3 or 26.4 changes. Met, but for the user's in-game checks.
- **What was checked at planning** (`b2a5eb07`, no network): U1 the 1.21 line from the targets' pack history (held: 1.21.11 the last release); C1 the targets' static imports (now two builds); C2 the picker's three "not yet" lines (now from the facts with the older words); C3 the schemas' `since` only (now `until` too); C4 `packMcmeta` (unchanged); C5 the runtime's Loom, `--release 25` and the Java 22 syntax (now by version); C6 the tools (now `--older` and the older pattern); C7 to C10 the polish briefs (done).
- **Exit criteria as they ended:** E1 met (`mc-1.21.11` in `builtInTargets`, the real-data tests on it, `defaultTargetId` still `mc-26.4`, every 26.x golden byte for byte or named); E2 met (684 of 814, the rest in words); E3 met on a vanilla 1.21.11 server, the client check the user's; E4 met (`older-version-path` three runs green); E5 met (`older-move-path` three runs green, the mirror's round trip equal); E6 met (783 of 974 with the left-out list, 17 of 17 client; CI's 1.21.11 leg green at B1395b, F14); E7 met (the sample mod's content jar on a 1.21.11 Fabric server, three runtime jars in `dist:dir`, parity counts above; F15); E8 met; E9 within the stop lines, over the shares (F1 to F3); E10 met but the AI helper's sentence, which was not needed; E11 met.
- **Rules that worked:** the runtime as one chain in one Gradle slot (B1374, B1376, B1393, B1380, B1395, B1395b, B1382, B1383 to B1383c) beside the packs side; the open list of 1.21.11 cases by owning brief, each brief removing its rows, nothing skipped; a fact's presence, never a target id, choosing where a test runs; 26.x goldens byte for byte, every moved one named; plugin API members added once by one brief (B1373).
- **Notes from implementation:** the obfuscated 1.21.11 game makes reflection by Mojang names fail outside development (B1376, B1393); Fabric API's shipped GameTest module carries an intermediary annotation default the JVM rejects on a production server (B1383); a GameTest world left from another version breaks the portal tests (B1395); a 1.21.11 server enables a pack of any format with no warning, so MSM gates the version itself (A4).

## Status

**Accepted with findings at close B1385 (2026-12-16).** Proposed 2026-12-15, amended after the spike (B1371, 2026-12-15) with A1 to A11; A5 amended as built at B1377b (elements stay in the current formats, read with the schema of the target they convert from). Briefs B1370 to B1384, B1393 to B1396 and B1398 with B1375b, B1375c, B1377b, B1377c, B1377d, B1395b, B1383b and B1383c, and the polish briefs FX7 to FX10 (closing [ADR 0151](0151-bring-in-a-pack-or-mod.md)'s F20, F31's first half, F34 and F35); what shipped, each decision as built, counts, budgets and findings F1 to F18 in "Close (B1385)" above. The plan `PLAN-older-versions.md` is deleted and folded into "From the plan". DESIGN sections [1](../DESIGN.md#1-goals-and-non-goals), [9](../DESIGN.md#9-targets-and-exporters) and [10](../DESIGN.md#10-engine-mod-runtime). Reserves B1386 to B1392 and B1397 on the user's word. Unreleased at the close: in 1.5.39. Awaiting the user's checks and the eight questions (`docs/HANDOFF.md` "Waiting on the user" item 65).

**After the close (2026-12-16).** F15: the sample community games' parity on 1.21.11 is 40 of 40 on the content jar and on the vanilla data pack (`8257959f`, the stand-ins answering teleports and clicks as a 1.21.11 client; locally, CI to confirm). F3: [ADR 0159](0159-neoforge.md)'s B1401 made room in `app.asar` without a raise (35,570,627 bytes). **NeoForge on 1.21.11** ([ADR 0159](0159-neoforge.md), accepted with findings at B1419; its B1417): `mc-1.21.11` gained `neoforge` facts (NeoForge `21.11.48`, stable) and a NeoForge runtime from the same tree (`src/loader/neoforge/mc/1.21.11/`, `--release 21`), with 781 of its 783 required GameTests on NeoForge; so the picker's line for 1.21.11 offers NeoForge, and this ADR's "Fabric mods" on 1.21.11 read "Fabric and NeoForge mods". GeckoLib stays out on 1.21.11 on both loaders (reserve B1397).
