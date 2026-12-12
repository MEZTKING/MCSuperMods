# ADR 0157: The Java project on every target: one generator with per-version seams

Drafted by the orchestrator on 2026-12-12, after 1.5.36 was published and every plan was closed. The user approved [ADR 0149](0149-minecraft-26-4-release.md)'s reserve **B1220** (the Java project, the eject, on 26.4) on 2026-12-10 ("do all of them"), "to start with its spike and ADR". The plan is `docs/PLAN-approved-reserves.md` (briefs B1340 the spike, B1220 the shared generator, B1342 the 26.4 seams, B1345 the ejected builds and parity on 26.4 in CI), beside ADR 0151's reserves B1257 to B1260 and ADR 0155's B1318.

**Status: Proposed (2026-12-12).** D1 to D9 and three vetoable defaults below; the spike B1340 answers JQ1 to JQ12 and the orchestrator folds its answers in as "Amended after B1340" before B1220 starts.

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

## Vetoable defaults

1. One shared generator with per-version seams (D1, D2), not a copy per target (D7).
2. On 26.4, until GeckoLib has a 26.4 build: `renderer: geckolib` mobs refused by name, `renderer: auto` mobs ejected with the runtime's own renderer copied (D5).
3. The 26.3 eject stays byte for byte; no template is improved during the move (D3).

## Consequences

- "Export as a Java project…" works on the version new mods start on; the version picker stops saying it does not.
- One generator for every target: the next target adds a seams file, as the runtime adds an overlay.
- CI builds and tests ejected projects on both versions.
- The shared package is a new member of `packages/targets`; `tools/check-deps` keeps it free of version literals and of target imports.

## Status

**Proposed (2026-12-12).** To be amended after B1340 and accepted with findings at the plan's close (B1348).
