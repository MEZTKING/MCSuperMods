# ADR 0157: The Java project on every target: one generator with per-version seams

Drafted by the orchestrator on 2026-12-12, after 1.5.36 was published and every plan was closed. The user approved [ADR 0149](0149-minecraft-26-4-release.md)'s reserve **B1220** (the Java project, the eject, on 26.4) on 2026-12-10 ("do all of them"), "to start with its spike and ADR". The plan was `docs/PLAN-approved-reserves.md` (deleted at its close B1348 and folded into this ADR's "Close (B1348)" and ADR 0151's "Close of the amendment (B1348)"; briefs B1340 the spike, B1220 the shared generator, B1342 the 26.4 seams, B1345 the ejected builds and parity on 26.4 in CI), beside ADR 0151's reserves B1257 to B1260 and ADR 0155's B1318.

**Status: Accepted with findings at close B1348 (2026-12-12).** Each decision as built, the spike's answers as they held, ejected parity on 26.4, timings, budgets and findings F1 to F6 are in "Close (B1348)" below. Earlier: Proposed (2026-12-12), D1 to D9 and three vetoable defaults; the spike B1340 answered JQ1 to JQ12 and its answers are folded in as "Amended after the spike (B1340)" (2026-12-12), which amends D1, D4, D5, D7 and D8.

## Context

**What the eject is today.** "Export as a Java project…" writes a Fabric project that does what `msm_runtime` does with the mod's definitions, with no dependency on the runtime ([ADR 0033](0033-java-project-eject-v1.md)). Its generator is the 26.3 target's `packages/targets/mc-26.3/src/java-project/` (76 files, 47,846 lines of TypeScript, most of it Java templates; checked 2026-12-12 at `00d2121b`), loaded on first use through `Target.loadJavaProject` ([ADR 0126](0126-java-project-generator-loaded-on-first-use.md) D2; a renderer chunk of 976,443 bytes and a main chunk of 1,228,398 bytes when it was split out). It copies runtime code rather than writing it again where it can ([ADR 0142](0142-client-batch.md) D10): `runtime-sources.generated.ts` (the script engine and seven script Mixins) and `runtime-client-sources.generated.ts` (the client batch's classes and their 26.3 seams), written only by `tools/sync-runtime-sources` from `engine-mod/src/main/java/` and `engine-mod/src/mc/26.3/java/` (`SEAMS_26_3`).

**26.4 has none.** `mc-26.4` sets neither `javaProject` nor `loadJavaProject`; the version picker says "Export as a Java project: not yet for this version" and the export answers `export.no-java-project-target` in words that name 26.3 ([ADR 0149](0149-minecraft-26-4-release.md) D5). New mods start on 26.4 since B1213, so the eject is now out of reach for the default version. CI builds the ejected projects and runs the ejected parity GameTests on 26.3 only (`.github/workflows/ci.yml`, the `engine-mod` job: "26.3 only until the other versions' Java generators are confirmed", [ADR 0038](0038-per-version-runtime-builds.md) D5).

**Why it cannot simply be pointed at 26.4.** `packages/targets/CLAUDE.md`: a target never imports another target; `tools/check-deps` enforces it. The 26.3 generator's own header says "the next target copies the folder and adjusts names".

**How the runtime solved the same problem.** `engine-mod` has one shared source tree and a small overlay per version (`src/mc/<mc>/java`, [ADR 0038](0038-per-version-runtime-builds.md) D2): 36 files on each version on 2026-12-12, the same file names but one each (`registry/fluid/MsmFlowingFluid.java` on 26.3, `mixin/EntityFluidMixin.java` on 26.4). The runtime passes 971 or more required GameTests on both versions from that tree, so most Mojang names the generator writes are the same on both versions.

**Room.** At 1.5.36 (measured by B1295 from an empty `app/out`): renderer 23,269,495 bytes of a stop line of 23,907,532 (about 638 KB of room); `app.asar` about 35,567,000 of 36,700,160 (about 1.13 MB); first paint 5,692,005 of 5,767,168. A second copy of the generator would add about 0.98 MB to the renderer total (over the room) and about 1.2 MB to `app.asar` (all of the room).

**GeckoLib.** Ejected mobs draw with GeckoLib (the eject nests the target's GeckoLib jar). No Fabric GeckoLib build for 26.4 exists ([ADR 0149](0149-minecraft-26-4-release.md) reserve B1219, waiting for upstream). On 26.4 the runtime draws `renderer: auto` mobs with its own renderer ([ADR 0072](0072-vanilla-model-renderer.md)).

## Decision

### D1. One generator, in a version-free package beside the targets

The generator moves from `packages/targets/mc-26.3/src/java-project/` to a new package **`packages/targets/java-project/`** (`@msm/target-java-project`), as `migrate/` (`@msm/target-migrate`) holds the version-free migration engine: general code with no version literal, importing `@msm/plugin-api` (and `@msm/schemas` only if a file already does), never a target. Its entry is `makeJavaProjectGenerator(seams: JavaSeams): JavaProjectGenerator`. `tools/check-deps` gets its own `layers.json` entry, the version grep over its folder, and an import check that it imports no target; the targets' entry allows `@msm/target-java-project`.

### D2. Seams, as the runtime has them

Everything that differs between versions is a member of `JavaSeams`, a typed record each target fills in its own `src/java-project/seams.ts`: Mojang class, method and field names that differ, whole Java snippets where a version needs a different shape (the runtime's overlay classes copied byte for byte from `engine-mod/src/mc/<mc>/java/`), the Fabric and Gradle facts the build files name (already in `Target.fabric`), and the GeckoLib choice (D5). The shared templates never name a class that exists in one version only. Each target's `src/java-project/index.ts` is two lines: its seams and `export const javaProjectGenerator = makeJavaProjectGenerator(seams)`; `target.ts` keeps ADR 0126 D2's `loadJavaProject: () => import('./java-project/index')`, so the shared code and each target's seams stay lazy chunks and nothing reaches first paint. `JavaProjectGenerator` and the plugin API do not change.

### D3. 26.3 stays byte for byte

The move is a refactor for 26.3: every eject golden in `packages/exporters/test/`, `fixtures/sample-*`'s ejected outputs and e2e `eject-path` stay byte-identical. B1220 moves the code and the 26.3 seams before any 26.4 work starts, and changes no template.

### D4. 26.4 gets `loadJavaProject`

`mc-26.4` gets its seams (from the spike B1340's answers) and `loadJavaProject`. The version picker's line "Export as a Java project: not yet for this version" and the 26.4 wording of `export.no-java-project-target` then go by themselves, since both read the facts. `tools/sync-runtime-sources` writes the copied runtime classes once (version-free, into the shared package) and the client seams per target from `engine-mod/src/mc/<mc>/java/` (`SEAMS_26_3` and a `SEAMS_26_4`), with `--check` covering both.

### D5. Mobs on 26.4 without GeckoLib

While 26.4 has no Fabric GeckoLib build (B1219): a project with a `renderer: geckolib` mob is refused on 26.4 by name (`export.no-geckolib-target`, as Play's and the content jar's checks already do), and a `renderer: auto` mob is ejected with the runtime's own renderer classes copied as ADR 0142 D10 copies runtime code (vetoable default 2). If B1340 (JQ5) finds the copy too large or too tangled with the runtime, the fold amends this to refusing every mob on a 26.4 eject by name until B1219, and says so in the picker's line ("Export as a Java project: mobs not yet for this version"). When B1219 lands, the 26.4 seams switch to GeckoLib as 26.3 has it.

### D6. CI builds and tests the eject on both versions

The `engine-mod` job's eject steps (export, the ejected builds of the samples, their headless server checks, the ejected parity GameTests) run on 26.4 as on 26.3, by the matrix's `mc`; ADR 0038 D5's "26.3 only" ends when B1345 is green. Ejected parity on 26.4 counts per fixture are recorded at the close.

### D7. A copy per target is not taken

A copy of the folder per target (option B, as the generator's header proposed) would add about 0.98 MB to the renderer total, over the room under the stop line, and about 1.2 MB to `app.asar`, and every later fix to the eject would have to be made twice and drift. The runtime's own overlay layout (ADR 0038 D2) shows the shared tree works for these two versions.

### D8. Budgets

- **First paint:** 0 bytes from this ADR's briefs but the one hook line on `mc-26.4`'s target (at most 150 bytes). Stop line 5,767,168.
- **Renderer (lazy):** B1220 at most +5 KB (chunk boundaries move; the total stays within that of the code moved); B1342 at most +30 KB (the 26.4 seams chunk, the auto renderer's copied classes as template strings counted in it). Stop line 23,907,532.
- **`app.asar`:** at most +40 KB together (main's chunks of the same code). Stop line 36,700,160.
- **Time:** an eject of `fixtures/sample-mod` on 26.4 within 10 % of 26.3's on the same machine.

### D9. What does not change

The plugin API (no new member: `loadJavaProject` exists since 1.24.0); the eject's dialog, words and output layout; the runtime; Paper and GeckoLib on 26.4 (B1218, B1219 wait for upstream).

## The spike's questions (JQ1 to JQ12; B1340)

Answered on both versions in `docs/reference/spikes/b1340/README.md` with counts, before B1220 starts:

- **JQ1** The runtime's overlays: for each of the 36 files a version, whether the 26.3 and 26.4 copies differ, and in what (names, shapes, a class that exists in one version only).
- **JQ2** The 26.3 eject of each ejectable sample (`fixtures/sample-mod`, `sample-mob`, `sample-creatures`, `sample-machines`, `sample-portals`, `sample-particles`, `sample-rules`, `sample-vanilla-blocks`, `sample-plants-and-storage`, `sample-villagers-and-fluids`, `sample-mobs-and-commands`, `sample-script`, `sample-client`) with its build files rewritten to 26.4's Fabric facts: does it compile; the compile errors by Java file and by missing or changed Mojang name.
- **JQ3** Each error traced to the generator file and template that wrote it; the number of template sites that would become seams.
- **JQ4** The client seams (`CLIENT_SEAMS`) and the script Mixins on 26.4: same bytes, or which differ.
- **JQ5** Mobs without GeckoLib: the size (lines, bytes as template strings) of the runtime's `renderer: auto` classes an eject would copy, what they depend on in the runtime, and whether the ejected `sample-mob` draws with them on 26.4 (a client GameTest or a headless check that the classes load).
- **JQ6** After a hand patch of the errors (in the spike's scratch worktree, never merged), which ejected samples start on a 26.4 server (`tools/run-fabric-server --no-runtime`) and how many of their parity GameTests pass on the ejected jar.
- **JQ7** The build files: Loom, Gradle and the wrapper for 26.4 from `Target.fabric` (Loom 1.19.7 on 2026-12-10), whether anything in the ejected `build.gradle` is version-specific beyond them.
- **JQ8** `fabric.mod.json` and the Mixin configuration: the `minecraft` range (`~26.4`), the Java version, anything else.
- **JQ9** Sizes: the generator's chunk in the renderer and main today; an estimate of the 26.4 seams' chunk.
- **JQ10** Whether the move can keep every 26.3 golden byte-identical (which tests read the generator's internals by path; which import it statically).
- **JQ11** The data generator and resources the eject writes (lang, models, loot) on 26.4: anything that differs from 26.3 beyond what the content jar already lowers per target.
- **JQ12** A timing: the eject of `sample-mod` on 26.3 and (patched) on 26.4.

## Amended after the spike (B1340)

Folded by the orchestrator on 2026-12-12 from `docs/reference/spikes/b1340/README.md` and `measured.json` (the spike B1340, merged at `2ca3cac1`). The decisions below replace the text of the same number above where they differ; D2, D3, D6 and D9 stand as written. The ADR stayed Proposed until its close (B1348).

### The answers in brief

- **JQ1 The runtime's overlays.** 36 files a version (26 Java, 10 GameTest). One file each in one version only (`registry/fluid/MsmFlowingFluid.java` on 26.3, `mixin/EntityFluidMixin.java` on 26.4); all 25 shared Java files and all 10 GameTest files differ (`FluidFog` in a comment only). The differences are names, shapes and APIs in one version only (`SoundType` gone for `BlockSoundSets` and `block_sound_set` data, Fabric's `PoiHelper` and entity renderer registry gone, Brigadier's number, boolean and string argument types no longer accepted in the command tree).
- **JQ2 The 26.3 eject against 26.4's facts.** All 13 samples ejected; none compiled: 301 unique errors (client 46, creatures 19, machines 12, mob 3, mobs and commands 54, mod 46, particles 3, plants 47, portals 6, rules 6, script 3, vanilla blocks 33, villagers 23), every one in generated or copied Java, none in the build files.
- **JQ3 The errors' generator sites.** 18 changes, C01 to C18 (C18 in four parts), each traced to its generator file (the table in the spike's README); about 40 template sites in 17 files, two tables (138 sound-set rows, 21 argument-type rows), the 7 client seam files and one new Mixin. Three more changes compiled and failed at run time: **C16b** (Brigadier's `integer`, `double`, `bool` and `string` factories must be the game's own argument wrappers, or the server stops while it checks the command tree), **C19** (26.4 needs the runtime's `EntityFluidMixin` for entities in water-like and lava-like project fluids; 26.4's `fabric-content-registries-v0` 16.0.1 has no `FluidBehavior`) and **C20** (the dispense behaviour only on dispensable throwables).
- **JQ4 Client seams and script Mixins.** All 7 `CLIENT_SEAMS` differ on 26.4 (12,776 bytes on 26.3, 16,167 on 26.4) and the 26.4 overlay's copies compiled in `sample-client`'s eject; the 7 script Mixins and `CLIENT_SOURCES` have the same bytes on both versions and compiled unchanged.
- **JQ5 Mobs without GeckoLib.** The 26.3 eject draws every mob with GeckoLib, `auto` (the default) and `vanilla` alike; the samples hold 25 mobs and none is `geckolib`. The runtime's 4 renderer classes (`MsmVanillaRenderer`, `MsmVanillaModel`, `MsmVanillaRenderState`, `HandChain`: 785 lines, 37,811 bytes) with the 7 client classes already copied drew `sample-mob` on 26.4 without GeckoLib (parity 10 of 10; a client GameTest found the renderer with 7 parts and the mob's own texture) once 42 places in `MsmVanillaRenderer` read a generated `MobLook` record and a `DrawnMob` interface instead of the runtime, and the mob class carried a synced animation value instead of GeckoLib's controllers. A plain copy of the renderer's import closure would pull in 345 runtime classes (about 2.66 MB).
- **JQ6 The patched ejects on a 26.4 server.** All 13 started without `msm_runtime`; ejected parity full on 11 samples, `sample-mod` 82 of 83 (C20) and `sample-villagers-and-fluids` 13 of 15 (C19); vanilla blocks and mobs and commands stopped at command registration until C16b was patched.
- **JQ7 Build files.** `build.gradle.kts`, `settings.gradle.kts` and the wrapper are the same bytes on both versions; `gradle.properties` differs only in the three values of `Target.fabric`. No build seam.
- **JQ8 `fabric.mod.json` and Mixins.** Only the `minecraft` range differs; `compatibilityLevel` is `JAVA_25` on both; C19 adds one Mixin entry on 26.4.
- **JQ9 Sizes.** The generator's chunks today: renderer 1,624,730 bytes, main 1,918,898 (the Context's 976,443 and 1,228,398 are stale). The 26.4 seams chunk: about 30 KB without the mob renderer, about 70 to 75 KB with it, as source; B1342 measures it.
- **JQ10 Goldens.** The exporters' goldens go through `loadJavaProject` and survive a move; nothing in `app/` imports the generator statically; 12 test files in `packages/targets/mc-26.3/test/` import 15 of its internal modules by path; one import leaves the folder (`blocks.ts` imports `../sound-types.ts`); 40 emitted lines carry `26.3`, 31 from the generated runtime copies and 9 from templates.
- **JQ11 Data and resources.** Assets the same; data differs only where the content jar already lowers per target (one fluid per liquid in the fluid tags with `swimmable.json`, own block sounds as `block_sound_set` data). Nothing new for the data generator; C02 and C17 name what those files declare.
- **JQ12 Timing.** `sample-mod`'s eject with the 26.3 generator against each target's facts: first run 153 ms (26.3) and 381 ms (26.4, module loading), warm medians 41 and 45 ms (9.8 % apart).

### D1, as amended

As D1, and:

- **`SOUND_TYPES` is a seam.** `blocks.ts` imports `../sound-types.ts`, a file of the 26.3 target outside the generator's folder; that table becomes a member of `JavaSeams` (26.3's value the table as it is), so the rule "imports no target" holds. The shared package's only imports stay `@msm/plugin-api` (and `@msm/schemas` if a file already imports it).
- **The version check has one exemption.** The files `tools/sync-runtime-sources` writes (the generated runtime copies, whose headers and comments carry `26.3` byte for byte from `engine-mod`: 31 emitted lines) are exempt from the version grep over the shared folder, by their generated header, not by path patterns that could cover hand-written files. Their bytes stay as copied.
- **Nine template lines become 26.3 seams.** The 9 emitted lines that print `26.3` (`vanilla-blocks-java`, `portal-frame-java`, `vanilla-rules.ts`, `professions.ts`, `storage-block-entity-java`, `particle-java` twice, `fluids-java` twice) move into 26.3's seams with the same bytes; `26.3` in TypeScript comments that are never emitted is reworded.
- **Tests that read internals.** The 12 test files of `packages/targets/mc-26.3/test/` that import the generator's internal modules by path move to the shared package's `test/` or are repointed; the eject goldens are not touched.

### D4, as amended

`SEAMS_26_4` is exactly the 26.4 overlay's copies of the 7 `CLIENT_SEAMS` files, written by `tools/sync-runtime-sources` with the eject's header and package as `SEAMS_26_3` is. The 7 script Mixins and `CLIENT_SOURCES` are version-free and stay in the shared copies. The 26.4 seams are C01 to C18 at the generator sites of JQ3, plus:

- **C16b:** the game's own argument wrappers in place of Brigadier's factories for numbers, booleans and strings (the getters stay Brigadier's). It fails at server start, not at compile, so B1342's check is a server start of the ejected `sample-vanilla-blocks` and `sample-mobs-and-commands`, not a build alone.
- **C19:** the runtime's 26.4 `mixin/EntityFluidMixin.java`, copied from the 26.4 overlay by the same tool, with its Mixin configuration entry, in a project with water-like or lava-like fluids. (Its comment names Fabric API 0.165.4; it is still needed on 0.169.3. The copy keeps the runtime's bytes; the comment is the runtime's follow-up, not the eject's.)
- **C20:** C08's dispensing seam keeps the item's `dispensable` flag: the dispense behaviour goes only on dispensable throwables.

### D5, as amended

D5 covers `renderer: vanilla` as well as `renderer: auto`, which is every mob in the samples. On 26.4, while there is no Fabric GeckoLib build (B1219):

- A project with a `renderer: geckolib` mob is refused by name (`export.no-geckolib-target`), as before. B1219 keeps refusing them until it lands.
- `auto` and `vanilla` mobs are ejected with the runtime's own renderer: the 4 classes of JQ5 are copied by `tools/sync-runtime-sources` into the **version-free runtime client copies** in the shared package, beside the 7 classes already there, not into the 26.4 seams (they live in `engine-mod/src/main` and compile on both versions). Their links into the runtime are cut by a named list of replacements in the tool (the spike's 42 places; each must match exactly once and `--check` fails when the runtime's file moves), never by hand; the runtime itself does not change (D9). The generator writes a `MobLook` record (the mob's model, texture, variants and animations) and a `DrawnMob` interface, and the mob class carries a synced integer for its animation (the animation's index shifted left by 8, joined with a counter, as the runtime's `DATA_ANIM`) instead of GeckoLib's controllers.
- Which renderer an ejected mob uses is a seam (26.3: GeckoLib; 26.4: the runtime's), so the shared copies add nothing to a 26.3 eject and 26.3's bytes hold (D3).
- The fallback (refusing every mob on 26.4) is not taken: the copy is neither too large nor too tangled (JQ5). Vetoable default 2 and the plan's question 10 hold as written; the picker needs no "mobs not yet" line.

When B1219 lands, the 26.4 seams switch to GeckoLib as 26.3 has it.

### D7, as amended

The generator's chunks are 1,624,730 bytes in the renderer and 1,918,898 in main (B1340, JQ9, from an empty `app/out`), not the 976,443 and 1,228,398 of the Context. A copy per target would add about 1.62 MB to the renderer, more than twice the room under the stop line (about 638 KB), and about 1.9 MB to `app.asar`: D7 holds more firmly than first written.

### D8, as amended

- **First paint:** unchanged (the one hook line, at most 150 bytes).
- **Renderer (lazy):** B1220 at most +5 KB against today's chunk (1,624,730 bytes); B1342 at most **+75 KB** (the 26.4 seams chunk of about 30 KB, the 4 renderer classes and the `MobLook` and `DrawnMob` adapter in the shared copies, about 39 KB, and the mob template's variant, about 5 KB). B1342 measures the minified chunks and names each. The plan's renderer total rises by the same 45 KB and stays far under the stop line (23,907,532).
- **`app.asar`:** at most **+85 KB** together for B1220 and B1342 (main's chunks of the same code, the renderer copy included). Stop line 36,700,160.
- **Time:** as D8, and tight: the warm medians were 41 and 45 ms, 9.8 % apart, with the unpatched generator. B1342 times its own seams on both versions (12 rounds a target, the warm median compared, the first run reported apart as module loading); a miss is a finding for the close, not a stop.

## Vetoable defaults

1. One shared generator with per-version seams (D1, D2), not a copy per target (D7).
2. On 26.4, until GeckoLib has a 26.4 build: `renderer: geckolib` mobs refused by name, `renderer: auto` mobs ejected with the runtime's own renderer copied (D5).
3. The 26.3 eject stays byte for byte; no template is improved during the move (D3).

## Consequences

- "Export as a Java project…" works on the version new mods start on; the version picker stops saying it does not.
- One generator for every target: the next target adds a seams file, as the runtime adds an overlay.
- CI builds and tests ejected projects on both versions.
- The shared package is a new member of `packages/targets`; `tools/check-deps` keeps it free of version literals and of target imports.

## Close (B1348)

Closed by the orchestrator on 2026-12-12 at `311cd4d8`, docs only, with the plan `docs/PLAN-approved-reserves.md` (deleted at this close; the batch's table of briefs, its rules and its notes are in [ADR 0151](0151-bring-in-a-pack-or-mod.md) "Close of the amendment (B1348)"). This ADR's briefs: B1340 (`2ca3cac1`, the spike, folded at `345f72d7`), B1220 (`e5e2aeff`, the move), B1342 (`e28601aa`, 26.4), B1345 (`50324e7b`, CI), with B1346's `eject-path` case and guide pages (`311cd4d8`) and B1347's AI words (`442805cd`).

### Each decision as built

- **D1 One generator** as amended: `packages/targets/java-project/` (`@msm/target-java-project`, plugin API only), the generator moved with `git mv`; `makeJavaProjectGenerator(seams)` in `src/generate.ts`, the seams' types in `src/seams.ts`, a public `src/index.ts` and `src/internals.ts` for the targets' tests (the tests that pin 26.3's output stayed in `mc-26.3/test/` and reach the internals through `@msm/target-java-project/internals` with 26.3's seams; only `read.test.ts` moved). `tools/check-deps` greps the package for version literals except files that start with `tools/sync-runtime-sources`' header, checks its imports as the migration engine's, and `layers.json` lets targets depend on it. The package's comments say "the target" where they said 26.3.
- **D2 Seams** as written, with hooks B1220 added beyond the spike's sites (empty on 26.3): `throwables.propertyLines`, `boats.itemPropertyLines` and `boats.itemConstructor`, and `ArgumentKind.bounded` for C16b; B1342 added `holders` (26.4's score holder wildcard) and `vanilla`: the projectile items, mob effects and particle options moved from shared code into each target's seams (26.4 adds `ice_ball`, `freezing` and the `bubble_column_up` and `current_down` options). Each target's `src/java-project/` is `index.ts`, `seams.ts` and the generated `runtime-client-seams.generated.ts`; `target.ts` loads it with `import()`.
- **D3 26.3 byte for byte**: all 233 ejects of `examples/` and `fixtures/sample-*` on 26.3 hashed before and after B1220, identical (229 ejected, the same 4 refused); after B1342, 214 of them (210 ejected, the same 4 refused) identical again; the exporters' 26.3 goldens unchanged.
- **D4 26.4's `loadJavaProject`**: 26.4's seams C01 to C20 with C16b at B1340's sites, each from the runtime's 26.4 overlay and `javap` of the release jar, sources in `mc-26.4/CHANGES.md`; C19 by the sync tool's `VERSION_MIXINS` (the runtime's `EntityFluidMixin` with a `<mod id>.mixins.json`; Rhino nested only when the script engine is); C20 a `dispense_behavior` component only on a dispensable throwable. `tools/sync-runtime-sources` writes the version-free sources into the shared package and each target's client seams into that target (`SEAMS_BY_TARGET`, `--check` over both). The version picker no longer says "Export as a Java project: not yet for this version" on 26.4.
- **D5 Mobs without GeckoLib** as amended: `auto` and `vanilla` mobs on 26.4 are drawn by the runtime's `MsmVanillaRenderer`, `MsmVanillaModel`, `MsmVanillaRenderState`, `HandChain` and the model readers, copied by the sync tool with named exact replacements (`MOB_RENDERER_EDITS`, each with its count; a miscount fails the sync) over a generated `MobLook` and `DrawnMob`; a `renderer: geckolib` mob stops the export by name ("Target mc-26.4 has no GeckoLib version, so a Java project with entity … (renderer "geckolib") cannot be generated for it. Choose the renderer "auto" or "vanilla", or target a version with GeckoLib."). The exporter changed as well as the generator: without GeckoLib only `geckolib` mobs stop the eject, and the project's README and licence notes name the copied renderer and the fluid Mixin. 26.4's `SOUND_TYPES` is a literal list held equal to the target's facts by a test (importing `sound-sets.ts` split it out of the first paint's chunk). 26.3 keeps GeckoLib.
- **D6 CI on both versions**: the `engine-mod` job's 44 eject steps no longer carry `if: matrix.mc == '26.3'`; the six `--extra …/geckolib.jar` arguments are given only where the version has GeckoLib (`steps.facts.outputs.geckolib`); `vanilla-parity-3-batch-2.test.ts` writes its CI tree only for the selected target (`MSM_TARGET_ID`), since with two generators both trees had gone into one folder. `actionlint` clean. Not yet run on CI (F4).
- **D7** held: no copy per target.
- **D8 Budgets**: below (F1).
- **D9** as written but for the exporter's GeckoLib check (D5): no plugin API change, the eject's dialog and layout unchanged, the runtime unchanged.

### The spike's answers as they held

JQ1 to JQ12 held as built. JQ6's counts on 26.4 after the real seams: every ejected sample full (below), C16b, C19 and C20 closing the three gaps the hand patch had. JQ9's estimate held for the seams (26.4's chunk 47,324 bytes in the renderer, 57,848 in main) and was low for the whole (F1). JQ12: the 26.4 eject is as fast as 26.3's (below).

### Ejected parity on 26.4

Run locally by B1345 with CI's own steps and filters (`--no-runtime`, one sample at a time; CI's first run on both versions is F4): sample mod 83, mob 10, creatures 12, machines 19, portals 13, particles 11, plants and storage 22, script 15, vanilla blocks 21, villagers and fluids 15, mobs and commands 31, client 15, rules 3: **270 of 270**, as B1340 expected; every headless start (vanilla blocks, plants and storage, villagers and fluids, mobs and commands, batch 2, portals, particles, rules, script, client) ended `PASS: no msm_runtime`. B1342 first built and started six of them on 26.4 with their own wrappers on JDK 25; `sample-mob`'s build files name no GeckoLib. On 26.3 nothing changed. On 26.4 211 projects of `examples/` and the fixtures eject; the three tank projects are refused for `explode`, as on 26.3.

### Timings (D8)

In memory, 13 runs in one process, the first apart: `sample-mod` on 26.3 316 ms then a warm median of 33 ms, on 26.4 317 ms then 29 ms (before B1342 on 26.3: 343 ms then 36 ms); `sample-vanilla-blocks` 90 then 37 ms on 26.3, 77 then 38 ms on 26.4. Within D8's 10 %.

### Budgets (D8 as amended)

| Brief | First paint (share) | Renderer (share) | `app.asar` and main |
|---|---|---|---|
| B1220 | 0 (0) | +2,660 (5 KB): the `java-project` chunk 1,624,730 to 1,627,390 | main's chunk 1,918,898 to 1,921,843 (+2,945) |
| B1342 | **+1,496** (150) | **+97,349** (75 KB): the shared `src-*.js` 1,635,100, 26.3's seams 40,819, 26.4's 47,324 | `app.asar` **+211,652**: main's 1,927,688, 49,446 and 57,848 |
| Together | about +1,496 | about +100 KB against +80 KB | about +215 KB against +85 KB |

### Findings

- **F1 Budgets over D8.** B1342's first paint +1,496 bytes against 150 (the target's hook and its chunk names), its renderer +97 KB against 75 KB and B1220's and B1342's `app.asar` about +215 KB against 85 KB, mostly main's copy of the same chunks with the vanilla tables now in each target's seams. Accepted at the merge under the stop lines (ADR 0151 F24 for the batch).
- **F2 Stale comments that are emitted into ejects, left because changing them changes an eject's bytes** (26.3's goldens and B1342's 26.4 goldens): `EmitterSources`' class comment ("Every mob of the project is drawn with GeckoLib") and its `geo()` comment, which on 26.4 says what is no longer so (whether `geo()`'s answer matters for a mob drawn by the copied renderer was not checked at this close; `sample-client`'s 15 ejected checks pass on 26.4); `ModBoats`' Javadoc naming `BoatDispenseItemBehavior`, which on 26.4 is the item's `dispensed(DispenseBehaviorIds.BOAT)` property (C13); 26.4's `notes.portalFillFlags` and `notes.particleLayers` saying "26.4-snapshot-7" where the facts were read again on the release. The TypeScript comments around them were fixed at this close. Each wants a seam or a golden update in one brief.
- **F3 `tools/new-target` has no entry for `tools/sync-runtime-sources`**: a target made from 26.4 gets no client seams or version Mixins until one is added by hand.
- **F4 CI has not run the eject on 26.4 yet**: every batch commit carried `[skip ci]`; the first run on both versions shows the job's added time (14 Gradle builds of ejected projects) and confirms B1345's local 270 of 270.
- **F5 The runtime's `EntityFluidMixin` comment** names Fabric API 0.165.4; the Mixin is still needed on 0.169.3 (B1340). The copy keeps the runtime's bytes; the comment is the runtime's to fix.
- **F6 GeckoLib on 26.4 (B1219)** still waits for upstream; until it lands `geckolib` mobs stay refused on a 26.4 eject, and the 26.4 seams switch to GeckoLib when it does.

### Vetoable defaults as built

All three were built as written, none vetoed: (1) one shared generator with per-version seams; (2) on 26.4, `geckolib` mobs refused by name and `auto` and `vanilla` mobs drawn by the runtime's renderer copied (D5 as amended covers `vanilla` too); (3) the 26.3 eject byte for byte. They are questions 9 and 10 of `docs/HANDOFF.md` "Waiting on the user" item 63.

## Amendment (2026-12-12): GeckoLib on 26.4 (B1219)

Drafted by the orchestrator on 2026-12-12 for the plan `docs/PLAN-follow-ups-2.md` (deleted at its close B1361), when Modrinth first listed a Fabric GeckoLib build for 26.4 (`5.6-alpha-1`, version id `L2ekeT1K`, `version_type` alpha, published 2026-12-10). It amends D5 and answers F6; everything else stands as built. Accepted with findings at B1361 (2026-12-15), with the user's answer of that day; as built in "Close of the follow-ups (B1361)" below.

- **G1 The pin.** `mc-26.4`'s `geckolib` facts and `engine-mod/versions/26.4.properties` name the newest Fabric GeckoLib build whose `game_versions` contain 26.4, a release when one exists, else GeckoLib's own test build; the pin moves when GeckoLib releases. [ADR 0149](0149-minecraft-26-4-release.md) D6's trigger for GeckoLib names no channel (Paper's does, for a server that holds players' worlds); GeckoLib reaches only mods with a `renderer: geckolib` mob, nested by exact file and SHA-512. If the build does not compile with the runtime's bridge (or a 26.4 overlay of it) or an ejected project, B1219 stops and the facts stay absent.
- **G2 D5 with GeckoLib.** On a target with GeckoLib the generator uses it for every mob only where the target's seam says so: 26.3 "every mob" (byte for byte, ADR 0072 D8), 26.4 "when the project has a `geckolib` mob". A 26.4 project without one keeps the runtime's renderer copied (D5 as amended), so 26.4's existing goldens and its 270 ejected parity checks do not move; a 26.4 project with one ejects as 26.3 does.
- **G3 What follows by itself.** The version picker's "GeckoLib models: not yet for this version" goes on 26.4 (it reads the facts); CI's GeckoLib steps run on 26.4 (they read the properties file); Play and the content jar nest GeckoLib for `geckolib` mobs on 26.4 as on 26.3. No plugin API change.
- **Vetoable default.** GeckoLib's test build is used on 26.4 until its release (the plan's question 3).

## Close of the follow-ups (B1361)

Closed by the orchestrator on 2026-12-15, docs only, with the plan `docs/PLAN-follow-ups-2.md` (deleted at this close); the batch's table, rules and notes are in [ADR 0151](0151-bring-in-a-pack-or-mod.md)'s "Close of the follow-ups (B1361)".

### F1 to F6 as they ended

- **F1** stays as accepted at B1348.
- **F2 fixed** by B1356 (`a99ea8ed`): the emitted comments that differ by version are seams. `VersionNotes` gained `emitterMobs` (`EmitterSources`' class comment) and `emitterGeo` (`geo()`'s comment), `BoatSeams` gained `registerNote` (`ModBoats`' Javadoc); 26.3's values are the earlier text exactly, 26.4's say the mobs are drawn by the copied `MsmVanillaRenderer`, that `geo()` answers where emitters and hands are placed, and that the boat items carry `dispensed(DispenseBehaviorIds.BOAT)`; 26.4's `notes.portalFillFlags` and `notes.particleLayers` say "26.4". The 214 ejects of `examples/` and `fixtures/sample-*` on 26.3 hashed identical before and after; on 26.4 15 ejects moved by comment lines only (`EmitterSources`, `ModBoats`, `ModParticle`, `PortalFrame`, `EntityFluidMixin`) and five 26.4 goldens were recorded again. Whether `geo()`'s answer matters for a mob drawn by the copied renderer is still not checked (F7).
- **F3 fixed** by B1356: each target's record for `tools/sync-runtime-sources` is a data file in its own folder, `src/java-project/runtime-overlay.json` (`overlay`, `versionMixins`), replacing `SEAMS_BY_TARGET` and `VERSION_MIXINS`; `tools/new-target` copies the base's record and seams with the folder and points the record at the new line's runtime overlay when `engine-mod/src/mc/<line>/` already has every client seam and the base's version-only Mixins (`retargetOverlay`), else `VERIFY.md` says to. `MOB_RENDERER_EDITS` is keyed by runtime file, so it needs no entry per target. `new-target`'s test makes `mc-99.0` from `mc-26.4` and runs `sync-runtime-sources --check --root` over it.
- **F4 closed** by B1358 without a commit: CI run 48956567456 on `f1b10949` (the 1.5.37 release commit) is green on both versions with every 26.4 eject step: the ejected Gradle builds, the headless server checks (`PASS: no msm_runtime`) and ejected parity for sample mod, mob, creatures, machines, portals, particles, rules, vanilla blocks, villagers and fluids, plants and storage, mobs and commands, script, client and the batch 2 project.
- **F5 fixed** by B1356: `EntityFluidMixin.java`'s comment names Fabric API 0.169.3 (from `engine-mod/versions/26.4.properties`), and the sync copied it into 26.4's generated seams.
- **F6 answered** by B1219 (`ee1cf538`) under the amendment below.

### The amendment as built (B1219)

- **G1 The pin** as written: Modrinth read again (`v2/project/geckolib/version`, Fabric, `game_versions` 26.4): one build, `5.6-alpha-1` (version id `L2ekeT1K`, `version_type` alpha, published 2026-12-10, 1,203,320 bytes), its jar's SHA-512 equal to Modrinth's (downloaded to a scratch folder, never committed). `mc-26.4`'s `geckolib` facts and `engine-mod/versions/26.4.properties` name it, the target test ties the two together, and `mc-26.4/CHANGES.md` records it. The runtime's GeckoLib bridge compiles against it unchanged (no 26.4 overlay): `./gradlew build -Pmc=26.4` runs the 974 required GameTests with GeckoLib loaded (the `mx_geckolib_only` entity among them) and JUnit with `GeoParityTest`, and `runClientGameTest -Pmc=26.4` draws the GeckoLib mobs; `-Pmc=26.3` green as before. On a 26.4 server through `tools/run-fabric-server` with `MSM_GECKOLIB_JAR`: the sample mob (1 entity type, parity 10 of 10), creatures (6, 12 of 12) and client (2, 15 of 15) load with no error.
- **G2 D5 with GeckoLib** as written: `JavaSeams.geckolibMobs` replaces `mobRenderer`, 26.3 `every-project` and 26.4 `with-a-geckolib-mob` (with 26.3's `emitterMobs` and `emitterGeo` notes for such a project); the generator resolves the project's seams (`projectSeams`) and the exporter reads from the generated files whether GeckoLib drew the mobs before it writes the GeckoLib dependency, the build lines and `export.eject-uses-geckolib`. 26.3's ejects byte for byte; 26.4's existing goldens unchanged; a new golden `sample-mob-geckolib.java.golden.test.ts` (the sample mob copied at test time with `renderer: geckolib`) ejects on 26.4, builds with its wrapper on Java 25, starts headless (`PASS: no msm_runtime`, GeckoLib 5.6-alpha-1 loaded) and passes the sample mob's 10 ejected parity checks, as the plain eject still does. No plugin API change.
- **G3 What follows by itself** as written, and further than G1 said (F8): the version picker no longer shows "GeckoLib models: not yet for this version" on 26.4; CI's GeckoLib steps follow the properties file; Play and the content jar nest GeckoLib on 26.4 for `geckolib` and `auto` mobs alike.
- Tests that used 26.4 as a target without GeckoLib now strip the facts from a built-in target (the exporters' `java-project.test.ts` and `sample-mob.golden.test.ts`, the entities plugin's `validators-mobs.test.ts`, the app's publish fixture) or read from the eject whether the runtime's renderer drew it (`drawnByRuntime`); the wizard model's test reads the facts; e2e `entities-path` and `mobs-path` move a mod to another version only when the default lacks GeckoLib, so `mobs-path`'s second half runs only then.
- **Budgets:** first paint +423 bytes against a share of 0 (F9); the renderer and `app.asar` within the plan's 3 KB and 15 KB by the brief's measure.

### Findings (F7 onwards)

- **F7 `geo()`'s answer for a mob drawn by the copied renderer** is still not checked (from F2); `sample-client`'s 15 ejected checks pass on 26.4.
- **F8 GeckoLib's alpha reaches every 26.4 mod with a mob of its own, not only mods with a `geckolib` mob.** G1 and the plan's D-h said GeckoLib reaches only mods with a `renderer: geckolib` mob, but [ADR 0072](0072-vanilla-model-renderer.md) D5 nests GeckoLib for `auto` mobs too wherever the target has GeckoLib facts, so with the pin every 26.4 mod with an `auto` (the default) or `geckolib` mob carries `5.6-alpha-1` in Play, Test in Minecraft and the Fabric jar. B1219 was held, built and green, until the user answered on 2026-12-15 ("now": use GeckoLib's 26.4 alpha now, in every 26.4 mod with a mob); the scope is accepted as built.
- **F9 Budget:** B1219's first paint +423 bytes against 0 (the facts' new members in the chunk the first paint loads); the plan still ends about 1,912 bytes lower.
- **F10 Play and the eject differ for `auto` mobs on 26.4:** Play and the content jar draw them with GeckoLib, while a 26.4 Java project without a `geckolib` mob draws them with the runtime's renderer copied (G2 as written, so 26.4's existing ejects and their 270 parity checks did not move). On 26.3 both use GeckoLib.
- **F11 Stale texts after the merge**, left to a follow-up brief, **B1362**: `.github/workflows/ci.yml`'s comments that say 26.4 has no GeckoLib (about lines 205 and 1031); the AI helper's mobs sentence (`packages/ai/src/prompt/mobs.ts`: "the Java project export draws every mob with GeckoLib, or on a version without it with MSM's renderer, refusing \"geckolib\" ones"), reworded within its length; `packages/targets/mc-26.4/drafts/engine-mod.properties`; and the guide's lines that still say 26.4 has no GeckoLib (`targets.md`, `eject.md`, `entities-and-models.md`, `getting-started.md`; B1360 kept them while B1219 was held), with the changelog.

## Status

**Accepted with findings at close B1348 (2026-12-12)**: briefs B1340, B1220, B1342 and B1345 (with B1346's `eject-path` case and guide pages and B1347's words); each decision as built, the spike's answers as they held, ejected parity on 26.4 (270 of 270), timings, budgets and findings F1 to F6 in "Close (B1348)" above. DESIGN section 9. The plan `PLAN-approved-reserves.md` is deleted; the batch's table, rules and notes are in ADR 0151's "Close of the amendment (B1348)". ADR 0038 D5's "26.3 only" ends with B1345 (CI's first run is F4). Unreleased at the close: in the next version. Awaiting the user's checks and answers (`docs/HANDOFF.md` "Waiting on the user" item 63).

**Follow-ups (F2 to F6) and the amendment of 2026-12-12 (GeckoLib on 26.4, B1219): accepted with findings at close B1361 (2026-12-15)**: F2, F3 and F5 fixed by B1356, F4 closed by B1358's reading of CI run 48956567456, F6 answered by B1219 (`ee1cf538`); G1 to G3 as built and findings F7 to F11 in "Close of the follow-ups (B1361)" above. The user answered on 2026-12-15 ("now"): GeckoLib's 26.4 alpha `5.6-alpha-1` is used now, in every 26.4 mod with a mob (F8, the `auto`-mob scope of [ADR 0072](0072-vanilla-model-renderer.md) D5, accepted). DESIGN section 9. The plan `PLAN-follow-ups-2.md` is deleted; the batch's table, rules and notes are in ADR 0151's "Close of the follow-ups (B1361)". F2 to F5 in 1.5.37; B1219 in 1.5.38. The stale texts of F11 go to B1362. Awaiting the user's checks (`docs/HANDOFF.md` "Waiting on the user" item 64). Earlier: Proposed (2026-12-12), for that plan.

Earlier: **Proposed (2026-12-12)**, amended after B1340 the same day.
