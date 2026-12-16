# ADR 0158: Older Minecraft versions: Minecraft 1.21.11 as a target, packs first, then Fabric mods

Drafted by the orchestrator on 2026-12-15, after 1.5.38 was prepared and every plan was closed. The user asked "what else should we make" and, given a list of six, answered "do all of them". This ADR is the first item of that list: **older Minecraft versions (1.21.x): data and resource packs first, then Fabric mods, as a new target.** Items 2 to 5 of the list (NeoForge mods, Bedrock add-ons as a project type, the plugin and template catalogue, working on a mod together) follow as ADRs 0159 to 0162, drafted beside this one; item 6 (a polish batch) is the plan's wave 0. The plan is `docs/PLAN-older-versions.md` (briefs B1370 to B1385 and FX7 to FX10, reserves B1386 to B1392).

**Status: Proposed (2026-12-15), amended after the spike (B1371, 2026-12-15).** D1 to D13 and eight vetoable defaults below. The spike B1370 answered OQ1 to OQ17; its answers are folded in as "Amendment after the spike (B1370)" below, which holds where it and D1 to D13 differ.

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

Folded by the orchestrator on 2026-12-15 (B1371) from the spike's answers: `docs/reference/spikes/b1370/` (commit `1428f900`: `README.md` with "Briefs the answers move", `measured.json`, `library-on-1.21.11.txt`, `runtime-errors.txt`), run on `160eee6d`. Where this section and D1 to D13 differ, this section holds. The briefs it moves are rewritten in `docs/PLAN-older-versions.md` sections 4 and 5.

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

## Status

**Proposed (2026-12-15), amended after the spike (B1371, 2026-12-15).** The plan `docs/PLAN-older-versions.md` holds the briefs; the spike B1370 and the polish briefs FX7 to FX10 have run, the spike's answers are folded in above, and wave D1 starts from this amendment.
