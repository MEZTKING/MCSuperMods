# B1341 spike: a changed copy of a mod's jar in the game

Measured 2026-12-12 on Minecraft 26.3 and the 26.4 release (Fabric Loader 0.20.1, Fabric API 0.165.2+26.3 and 0.169.3+26.4). The questions are CJ1 to CJ11 of `docs/PLAN-approved-reserves.md` (B1341; the plan was deleted at its close B1348 and folded into ADR 0151's "Close of the amendment (B1348)"), the assumptions of ADR 0151's amendment R2 that B1258 builds **Make a changed copy for my game** on. Every answer is the same on both versions; the only difference in `measured.json` is the count of Fabric API's own resource packs on the client (48 and 49), as in B1247.

The mod under test is MSM's own (`fixtures/changed-jar-probe/`): `msm_changed_jar_probe`, with its own words, one-colour pictures made by `png()`, two recipes with their recipe advancements and one more recipe, three loot tables, a block tag, a language file, two block states (at Minecraft's own pillar blocks, as B1247 did, since the mod registers no block), two models, a class of its own (`ProbeInit`, a main entry point), a Mixin of MSM's (`ProbeMixin`, at the head of `MinecraftServer.tickServer`), and two nested mods under `META-INF/jars/` (one stored, one deflated), built by the JDK's `jar` tool the way Java tooling writes jars (every deflated entry with a data descriptor). Its changed copies are written by the spike's own small writer (`changed-jar.ts`), which copies every untouched entry's local record byte for byte and writes a fresh central directory. The game was observed only through its public methods (Fabric Loader's mod list, the recipe manager and the recipe book's displays, loot tables rolled, tags' members, the advancement tree, a class's code source; on the client the language, the block atlas and the block state models' particle pictures) and its log. No Mojang file, and no mod or pack from anywhere else, is in the probe or this folder.

## One line per answer (for B1258)

| | Answer (both versions) | As ADR 0151 R2 assumed? |
|---|---|---|
| CJ1 | A replaced picture (16x16 became 32x32), a replaced model (deepslate's three axes took the new texture) and a replaced whole block state (hay block's three axes took the new model) are what the client shows; an added picture and model inside the jar load like the mod's own. | Yes. |
| CJ2 | A replaced recipe (stick became blaze rod) and loot table (apple became golden apple) are what the server uses, at start. | Yes. |
| CJ3 | A tag written whole inside the jar is used exactly as written: `[andesite, stone]` became `[cobblestone, stone]`; nothing below merges back the entry taken out. | Yes. |
| CJ4 | The language file is the jar's one file: the mod's lines with the changed line laid over and the added line read as written (`kept` kept, `changed` changed, `added` added). | Yes. |
| CJ5 | A recipe taken out **with** its recipe advancement: both absent, no log line. Taken out **without** it: **the server does not start** ("Failed to load datapacks, can't proceed with server load. You can either fix your datapacks or reset to vanilla with --safeMode", from "Unbound values in registry ... minecraft:recipe: [msm_changed_jar_probe:probe_removed_alone]"). A mod's pack cannot be switched off, so this is worse than B1247's G5, where only the world pack's reload failed. | Yes, and the rule is a must. |
| CJ6 | A `filter` in the jar's own `pack.mcmeta` hides **only packs below the mod**: Minecraft's `loot_table/blocks/calcite` became empty, but the mod's own `loot_table/probe_filtered` and its own picture `probe_filtered` stayed. A filter cannot take out the jar's own files. | Not assumed: R2 removes entries, which is the only way. |
| CJ7 | With the add-on's packs above the changed copy, **the packs win**: the recipe makes a diamond and the loot table gives one, both by `/reload` and with the pack in the world before the first start; the tag merges (`[cobblestone, diamond_block, stone]`); on the client the pack's picture (64x64) and language line win, and the copy's other changes stay. | Yes. |
| CJ8 | Entries copied as stored (compressed bytes, CRC-32, extra fields and data descriptors, 12 or 16 bytes) with a fresh central directory and no Zip64 load: Java's `ZipFile`, `ZipInputStream` (which checks each CRC-32 and descriptor) and zip file system read every entry; Fabric Loader loads the mod, its class runs (`init: ran`), its Mixin applies (`mixin: applied`), and the game reads every file. A copy with no change is the original's entries byte for byte. | Yes. |
| CJ9 | A jar signed with `jarsigner` (a key made at test time) with one entry changed: **Fabric Loader and the game do not check signatures** (the class's code source names 0 signers even for the intact signed jar); the mod loads, its class and Mixin run and the changed recipe applies. **Java's own check refuses it**: `JarFile` with verification throws `SecurityException: SHA-384 digest error for data/.../probe_recipe.json` on that entry, and `jarsigner -verify` says the same. With the signature files (`META-INF/MSMPROBE.SF`, `.RSA`) taken out as well, the copy reads as unsigned everywhere and loads the same. | Partly: R2 refused a signed jar if "Java refuses a changed signed entry". Java's verifier refuses it; the game does not. See below. |
| CJ10 | Nested jars under `META-INF/jars/`, one stored and one deflated in the original, copied as stored: both nested mods load and their recipes apply. | Yes. |
| CJ11 | Signed jars among the census's mods (B1237's sampled projects, each one's newest file for the target today, read in memory): on 26.3, 3 of 105 (2 of 30 Fabric, 0 of 15 Fabric content, 0 of 20 Forge, 1 of 20 NeoForge, 0 of 20 Quilt); on 26.4, 1 of 106 (1 of 30 Fabric, none of the others). None had per-entry digests without a signature. | Not assumed. |

Also measured (`start.both`): the original and its changed copy side by side in `mods/`, as a game folder would have them if the original were not moved aside: the server starts with **one of the two, silently**, and which one is not fixed (below).

## What B1258 must do differently

- **Take out a recipe with every advancement that names it.** In a jar, a recipe taken out while an advancement's `rewards.recipes` still names it stops the whole server (and, by the same loader, a single-player world: not measured). Taking out a recipe removes the recipe's entry and each advancement entry whose `rewards.recipes` names it, as B1252 does for the add-on's filter (G5).
- **Never use a filter for a jar's own files.** A `filter` in the jar's `pack.mcmeta` only hides packs below the mod. Taking something out of the copy removes its entry. A base mod's own `pack.mcmeta` (with any filter of its own) is copied as stored and keeps hiding what it hid.
- **Signed jars: make the copy, without the signature.** The game never checks a mod's signature, so a changed signed jar works in the user's own game, but it carries a signature that no longer matches and that any verifier (`jarsigner`, `JarFile` with verification, a launcher or tool that checks) refuses. The recommended rule: the changed copy of a signed jar leaves out the signature files (`META-INF/<name>.SF` and its `.RSA`, `.DSA` or `.EC` block) and keeps `META-INF/MANIFEST.MF` as stored (its digest lines are ignored without a signature file), so it is a plain unsigned jar; the page says "This mod was signed by its author. Your changed copy is not." A mod that checks its own signature in its code would notice; MSM cannot know (it never reads code), and signed mods are rare (CJ11). The alternative, for the fold to choose: refuse a signed jar by name and keep the add-on as the way to change it, as R2 first said.
- **Copy data descriptors.** Java tooling writes one after every deflated entry (23 of 23 in the probe's original). The writer copies the local record through the end of the descriptor (with or without its signature) and points the fresh central directory at it; nothing re-deflates.
- **Block states and tags whole.** Inside the jar the changed file is the mod's only copy (CJ1, CJ3), so a changed block state lists every variant (a missing one would fall through to a pack below, such as Minecraft's own file at a `minecraft:` path: G2's merge, not measured here) and a changed tag is the mod's entries less those taken out plus the additions.
- **Never leave both jars in `mods/`.** Fabric Loader keeps one of two jars of one mod id without a word, and not always the same one ("Two copies" below), so **Put it in my game…** moves the original aside before the copy goes in, and **Put the original back** takes the copy out before the original returns.
- **Play without the add-on's packs.** They would still sit above the copy and win (CJ7); with the same changes they agree, but an older add-on pack left in a world would override the copy. Play and **Put it in my game…** install the copy alone, as R2 says.
- **Zip64.** The spike's writer refuses a Zip64 original; no mod in the probe or the census needed it (CJ11's reader read every census mod's central directory without Zip64). B1258 either copies Zip64 records (the Zip64 extra field's offsets rewritten) or refuses such a jar by name.

## Two copies

`start.both` puts the original jar and its changed copy (one mod id, one version) in `mods/` together, six starts a run. Fabric Loader loads one of them, lists the mod once and logs nothing about the other; the game then has either the original's files or the copy's. Which one it kept (by the recipe) was not fixed: on 26.3, the original 4 times and the copy twice in each of two runs of six, in a different order each time; on 26.4, the copy 6 times in one run and 3 times in the next. So `measured.json` records only that every start started with one copy and no log line, and the probe prints which one it kept without comparing it. **Put it in my game…** must move the original out of `mods/` (R2's `mods/.msm-replaced/`), and **Put the original back** must take the copy out: two jars of one mod never fail loudly, they quietly pick one.

## Timing

The writer copied a made-up 25 MB jar of 404 entries (400 of 64 KiB of random bytes, each deflated with a data descriptor), one entry replaced, in 23 to 29 ms over four runs on both versions, every copied local record equal to the original's. B1258's budget is 10 s.

## Evidence

All readings are in `measured.json` (keyed `mc-26.3` and `mc-26.4`, then by step: `jars` each variant's layout, the writer's counts, Java's readers and `jarsigner -verify`; `gametest` the GameTest on the changed copy, then with the add-on's data pack enabled by a reload; `start` one plain dedicated server start for each variant, the changed copy with the add-on's data pack in the world before the first start, and both jars together; `client` the original, the changed copy with the add-on's resource pack selected above it, and the filter variant). `signed.json` holds CJ11's counts. Selected readings (the same on both versions):

- CJ1: `client.original.mods.atlas...probe_picture` 16x16, `client.changed.mods.` 32x32; `block.deepslate.axis=*` `probe_model_original`, then `probe_model_changed`; `block.hay_block.axis=*` `state_original`, then `state_changed`.
- CJ2, CJ3, CJ5: `start.original` stick, apple, `[andesite, stone]`, `probe_removed` makes flint with its advancement present; `start.changed` blaze rod, golden apple, `[cobblestone, stone]`, `probe_removed` and its advancement absent; `start.removed_alone` `started: no` with the two log lines quoted above.
- CJ4: `client.changed.mods.lang...kept` "kept", `changed` "changed", `added` "added" (original: "kept", "original", absent).
- CJ6: `start.filter.loot.minecraft:blocks/calcite` "empty" (otherwise "gives 1 minecraft:calcite"), `loot...probe_filtered` "gives 1 minecraft:egg"; `client.filter.mods.atlas...probe_filtered` 16x16.
- CJ7: `gametest.readings.addon.*` and `start.changed_addon` diamond, diamond, `[cobblestone, diamond_block, stone]`; `client.changed.pack.atlas...probe_picture` 64x64 and `lang...changed` "pack".
- CJ8: `jars.copied.writer.copiedBytesEqual` equal to `copied`; `jars.*.java` every reader "read N entries" with no error; `start.copied` the same readings as `start.original`; `class.init` "ran" and `class.mixin` "applied" in every start that started.
- CJ9: `jars.signed_changed.java.jarVerify.errors` the SHA-384 digest error, `jarsignerVerify` the same; `start.signed_changed` blaze rod with `class.signers` "0 signer(s)"; `jars.signed_changed_stripped.jarsignerVerify` "jar is unsigned.".
- CJ10: `start.*.mod.msm_changed_jar_probe_stored` and `_deflated` "loaded 1.0.0", their `nested` recipes "makes 1 minecraft:flint".

## Limits

- The block states sit at Minecraft's own pillar blocks; the game's resource manager treats a mod's file at any namespace the same way (B1247).
- A single-player world with a changed copy that breaks the data pack load (CJ5 without the advancement) was not started; the integrated server loads data packs with the same loader as the dedicated one.
- No mod checking its own signature in code was tried (none of MSM's own; reading other mods' code is out of scope).
- CJ11 read each census project's newest file for the target on 2026-12-12, which may be newer than the file B1237 read on 2026-12-10.

## How to run it again

From the repository root, with JDK 25 as `JAVA_HOME` (and `xvfb-run` for the client step):

```
node fixtures/changed-jar-probe/probe.ts --mc 26.3
node fixtures/changed-jar-probe/probe.ts --mc 26.4
node fixtures/changed-jar-probe/signed-census.ts --modrinth
```

Each probe run compiles the probe mod's two classes against Fabric Loader and the Mixin library from Gradle's cache, builds and signs the mod and writes every variant under `engine-mod/parity/build/changed-jar-probe/<mc>/`, builds the parity mod (`./gradlew -p parity jar`), runs the GameTest `ChangedJarProbeTest` through `tools/run-fabric-server` (`--gametest-filter msm_parity_tests:changed_jar_probe_test_*`), seventeen starts of a plain Fabric dedicated server in the same run folder (the parity mod's `server` entry point, `MSM_CHANGED_JAR_PROBE_STAGE=start`), and three client runs of `ChangedJarProbeClientGameTest` (`runClient` with `client-probe.init.gradle`, the variant in `engine-mod/parity/run/mods/`), then compares with `measured.json` and exits non-zero on any difference. `--steps jars,gametest,start,client,time` picks steps; `--update` writes the version's section instead. Without `MSM_CHANGED_JAR_PROBE_PACKS` the parity tests do nothing, so CI's parity runs are untouched. A run takes about 10 minutes a version. `signed-census.ts` reads `MSM_REAL_PACKS_DIR` when it is set; `--modrinth` fetches the census's projects into memory only (nothing is written to disk) and `--update` writes `signed.json`.
