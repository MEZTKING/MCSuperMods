# Approved reserves: plan and briefs

Orchestrator, 2026-12-12, at commit `00d2121b` (1.5.36 published; no plan open). This plan carries only work the user has already approved and that has not run:

- [ADR 0151](adr/0151-bring-in-a-pack-or-mod.md)'s reserves **B1257 to B1260**, approved on 2026-12-10 ("do all of them") as wave I4b and not run before that plan's close (B1256). Design: ADR 0151 "Amendment (2026-12-12)" R1 to R4 (Proposed).
- [ADR 0155](adr/0155-export-to-bedrock.md)'s **B1318** (the round trip), a planned brief of that batch that waited only for B1260. Design: ADR 0155 D16 and "Amendment (2026-12-12)" (Proposed).
- [ADR 0149](adr/0149-minecraft-26-4-release.md)'s reserve **B1220** (the Java project on 26.4), approved on 2026-12-10, "to start with its spike and ADR". Design: the new [ADR 0157](adr/0157-java-project-on-every-target.md) (Proposed: one generator with per-version seams; the spike's questions JQ1 to JQ12) and ADR 0149 "Amendment (2026-12-12)".

Brief ids: the reserves keep their own (**B1257**, **B1258**, **B1259**, **B1260**, **B1318**, **B1220**); new briefs are **B1340 to B1348**. B1332 to B1339 stay unassigned (ADR 0155's close).

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| The user, 2026-12-10, B1257 ("CurseForge in the app with the user's own key, after reading CurseForge's terms") | The terms read: they forbid what bringing a mod in needs, so the refusal and its words, in the app, the guide and search | B1257 |
| The user, 2026-12-10, B1258 | **Make a changed copy for my game**: a mod's jar with the add-on's changes inside, classes byte for byte, for the user's own game; saving or sharing only where the licence allows | B1341, B1258 |
| The user, 2026-12-10, B1259 | A Modrinth modpack (`.mrpack`) brought in as an MSM modpack: its Modrinth mods pinned, other files checked and kept, overrides kept and written back | B1259, B1343 |
| The user, 2026-12-10, B1260; ADR 0155 D16 | Bedrock resource packs brought in (pictures, sounds, words) with the same Bedrock names the export writes with; the round trip of MSM's own add-on | B1260, B1344, B1318 |
| The user, 2026-12-10, B1220 | **Export as a Java project…** on 26.4, from one generator shared by both targets; CI builds and tests the eject on both | B1340, B1220, B1342, B1345 |

**Not in scope:** B1218 (Paper on 26.4) and B1219 (GeckoLib on 26.4), which wait for upstream; ADR 0155's B1320 to B1330 (B1330's names included), ADR 0151's findings F2 to F15 and named follow-ups, and every other reserve or follow-up not named above; reading or decompiling any mod's code; a Bedrock behaviour pack's content; anything the user has not approved.

## 1. What was checked, and what is true in the code

Checked at `00d2121b` and on public pages on 2026-12-12 (nothing downloaded into the repository):

- **Q1 CurseForge.** The **3rd Party API Terms and Conditions** (support.curseforge.com article 9000207405, updated 2024-08-14): a key is issued to the Developer who applies (18 or older), "non-transferable and may not be shared with any third party" (2.2); no saving or caching of "any data obtained through the API or SDK" (3.1); no product or service that "competes, directly or indirectly, with CF" (3.1); a quota at Overwolf's discretion (2.3). "About the CurseForge API" (article 9000208346): keys after an application, reviewed on authors' earnings, server and CDN load and authors' consent. The Project Distribution Toggle (article 9000207877) lets an author shut out third-party apps. `api.curseforge.com` answers 403 without a key (ADR 0151's context). Conclusion in ADR 0151 R1: refusal, with words.
- **Q2 Bring in's refusals.** `app/src/main/bring-in/jobs.ts` lines 101 to 104 refuse `modpack` ("…Make a modpack of your own in the Modpack Studio…") and `bedrock-pack` ("This is a Bedrock pack. MSM brings in Java packs and mods only."); `packages/interop/src/packs/identity.ts` already names both kinds (`modrinth.index.json`; a `manifest.json` with `format_version` and `header`); `BringInOpenAnswer` (`app/src/shared/bring-in.ts`) refuses them with `kind`; the window's drop handler is `isBringInFile` in `components/bring-in/open.ts`, used by `App.tsx`.
- **Q3 Modpacks.** `packages/core/src/modpack/modpack.ts`: `msm.modpack.json` format 1 with `name`, `version`, `summary`, `targetId`, member `projects` and pinned `mods` (`url` on `https://cdn.modrinth.com/` only, SHA-1, SHA-512, size); no overrides. `packages/exporters/src/modpack/mrpack.ts` writes `modrinth.index.json` (every download `env` required on both sides, `dependencies` `fabric-loader` and `minecraft`) and `overrides/mods/<jar>` for member jars. The Modpack Studio is `app/src/renderer/src/modpacks/`; main's side `app/src/main/platform/modpacks.ts`. `@msm/interop` `modrinth/updates.ts` already makes one batched `version_files` call (ADR 0136 D9).
- **Q4 The `.mrpack` format** (from MSM's own writer and memory; Modrinth's format page answered 404 and 403 to a fetch on 2026-12-12, so **verify at implementation**): `formatVersion` 1, `game` `minecraft`, `versionId`, `name`, `summary`, `files[]` (`path`, `hashes.sha1`, `hashes.sha512`, `env.client` and `env.server` each `required`, `optional` or `unsupported`, `downloads[]`, `fileSize`), `dependencies` (`minecraft`, `fabric-loader`, `quilt-loader`, `forge`, `neoforge`), `overrides/` then `client-overrides/` or `server-overrides/` laid over it; downloads only from `cdn.modrinth.com`, `github.com`, `raw.githubusercontent.com` and `gitlab.com`.
- **Q5 Bedrock names.** Each Java target's `src/bedrock-addon-facts/shared.ts` (the same bytes in both; `packages/targets/all/test/` compares them) holds `paths` (`texts/languages.json`; `textures/blocks`, `textures/items`, `textures/entity`, `textures/terrain_texture.json`, `textures/item_texture.json`, `textures/flipbook_textures.json`, and the rest), `languages`, `sounds`, `textures`; `Target.loadBedrockAddonFacts` is set on the main and test bundles only and the window reads the facts through `bedrockExport:facts` (ADR 0155 D5 as built). `@msm/interop` `bedrock/` reads worlds, LevelDB, `.mcworld` and `.mcstructure`, not packs. `tools/check-deps/layers.json`: `@msm/exporters` may not import `@msm/interop`.
- **Q6 Change this mod.** B1252's add-on is a new mod beside the brought-in one, `settings['msm.addOn']`, its own `original/` copy of the base; `app/src/renderer/src/bring-in/add-on.ts` and `add-on-play.ts` (Play installs the base as an extra mod and writes the add-on's packs above it); What this mod does' parts are found by an `import.meta.glob` of `whats-in-mod/parts/*.part.tsx` (14 parts, `add-on.part.tsx` among them); ADR 0150's take-out writes a filter anchored at both ends (B1247 G5: a recipe goes with its recipe advancement).
- **Q7 The eject.** `packages/targets/mc-26.3/src/java-project/`: 76 files, 47,846 lines; `loadJavaProject` a dynamic `import()` (ADR 0126 D2); `runtime-sources.generated.ts` and `runtime-client-sources.generated.ts` written only by `tools/sync-runtime-sources` (`SEAMS_26_3 = 'engine-mod/src/mc/26.3/java/dev/mcsupermods/runtime'`, `CLIENT_SEAMS`). `engine-mod/src/mc/26.3/java` and `26.4/java` hold 36 files each; the sets differ by one file each (`registry/fluid/MsmFlowingFluid.java` on 26.3, `mixin/EntityFluidMixin.java` on 26.4). `.github/workflows/ci.yml` (line 705 onwards): the eject's export, ejected builds, headless checks and ejected parity run `if: matrix.mc == '26.3'`; ejected mobs draw with GeckoLib; `engine-mod/versions/26.4.properties` has no GeckoLib. `tools/check-deps/layers.json`: `@msm/target-*` may import `@msm/plugin-api`, `@msm/schemas`, `@msm/core`, `@msm/target-migrate`.
- **Q8 Room** (B1295's measure at 1.5.36, from an empty `app/out`): first paint 5,692,005 bytes (stop line 5,767,168: about 75,000 of room); renderer 23,269,495 (stop line 23,907,532: about 638,000); `app.asar` about 35,567,000 (stop line 36,700,160: about 1,133,000); AI prompt 107,820 of 110,400; plugin API 1.52.0; e2e 94 spec files.

## 2. Decisions and questions for the user

The decisions are ADR 0151 R1 to R4, ADR 0155's amendment and ADR 0157 D1 to D9. No question blocks a wave; each is a vetoable default, asked at the close with the checks:

1. CurseForge stays in your browser: MSM never asks for a CurseForge key, because CurseForge's rules for apps forbid keeping files downloaded through them, and bringing a mod in keeps it. Right? (R-a)
2. A changed copy of a mod's jar goes into your own game (MSM's instance, or a game folder with the original moved aside and a way back); saving or sharing it as a file needs a licence that allows it. Right? (R-b)
3. The changed copy keeps the mod's id, version, metadata and code exactly; only its file name says it is changed. Right? (R-c)
4. A `.mrpack` made for 26.3 or 26.4 with Fabric comes in as a modpack; one for another Minecraft or loader is refused, naming it. Right? (R-d)
5. Mods on Modrinth become pinned mods of the modpack; files from GitHub or GitLab (the hosts the format allows) are downloaded when you press, checked and kept. Right? (R-e)
6. A modpack's settings files and other extras are kept as they are; a resource or data pack inside comes in as a mod of yours only when you press **Bring this in**. Right? (R-f)
7. Bedrock pictures go to Java's picture of the same name where your Minecraft has one, else into your mod; Ogg sounds come in, WAV and FSB sounds are named and left out. Right? (R-g)
8. A Bedrock behaviour pack's blocks, items, mobs and scripts are not brought in. Right? (R-h)
9. The Java project on 26.4 comes from one generator shared with 26.3, and 26.3's projects stay exactly as they are. Right? (ADR 0157 defaults 1 and 3)
10. Until GeckoLib has a 26.4 build, a 26.4 Java project draws simple mobs with MSM's own renderer and refuses mobs that use GeckoLib models, by name. Right? (ADR 0157 default 2)

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, never push, owner files complete, no loosened tests, `df -h` before building).

- **Read first:** root `CLAUDE.md`; the ADR named in the brief in full (ADR 0151 with its 2026-12-12 amendment; ADR 0155 D5, D16 and its amendment; ADR 0157); `app/CLAUDE.md`, `packages/interop/CLAUDE.md`, `packages/targets/CLAUDE.md` or the scoped `CLAUDE.md` of the area; the last DEVLOG entry; section 7.
- **Who runs what:** every brief at the effort its heading names; a stuck brief is rerun at high effort.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, the audits (`docs/COVERAGE-AUDIT.md`, `LIVE-VIEW-AUDIT.md`, `ONE-MODE-AUDIT.md`), `docs/adr/`, the scoped `CLAUDE.md` files and this plan. Lines for them go in the report's "Notes for the plan".
- **Nothing of anyone else's in the repository.** No pack, mod, modpack, Bedrock pack, picture, sound, class file or text from Modrinth, CurseForge, GitHub or any other source is committed, bundled or used in a test, fixture, example or the docs. Tests use MSM's own made-up packs, jars, modpacks and Bedrock packs written by helpers at test time (`packages/interop/test/helpers/made-up-packs.ts`, `app/test/helpers/`), with formats from the targets' facts, never typed. A test that wants real downloads reads `MSM_REAL_PACKS_DIR` and skips without it, reporting only counts, sizes and times. Spikes report counts and names only. Never Mojang's or Microsoft's files either (ADR 0150's and ADR 0155 D5's rules: names, never files).
- **Read, never run** (ADR 0151 D2, D14): brought-in files are untrusted data, read only in the bring-in `utilityProcess` with D2's limits; every path checked against the root; a `.mcaddon`'s packs are the only nested archives opened, one level deep, inside the same limits; class files are copied as stored, never read beyond D10's names, never loaded by MSM.
- **Network:** only on the user's press; Modrinth through `@msm/interop` `modrinth/` (`api.modrinth.com`, `cdn.modrinth.com`); a modpack's other files only from the hosts R3 names; never `api.curseforge.com`; e2e through local stubs (`MSM_E2E_MODRINTH`) with `watchNetwork`.
- **No version literal** outside `packages/targets` (`node tools/check-deps/index.ts`). Bedrock names only from `bedrock-addon-facts/`; a name missing there is added in both targets' `shared.ts` (the same bytes), never in the app.
- **One undo step** for every change to an open mod; a new mod or modpack is written and opened, not an undo step. Writing into a game folder moves the replaced jar aside and is undone by **Put the original back**, never by deleting.
- **Live view (ADR 0119 D1):** every brief names the view that shows its result: brought-in pictures, sounds and words use their kinds' views; a modpack's members use the Modpack Studio's cards; a kept file shows its text or picture; an ejected project is code (no live view; the export dialog's list of files).
- **Findable (ADR 0124 D15):** every new command, button, card and guide paragraph gets search words; B1346 adds the golden queries.
- **Plain words:** British English, no ids or paths in the default view, versions named from the facts, licences in words; every new user-facing sentence listed in the report for B1346.
- **Budgets** (stop lines: first paint 5,767,168; renderer 23,907,532; `app.asar` 36,700,160; AI prompt 110,400): each brief that touches the app measures before and after on its own base from an empty `app/out` (`pnpm --filter @msm/app build`, then `node tools/check-size/index.ts`) and stops before crossing a stop line or its share.
  - **First paint:** at most **+2,000 bytes** for the plan: B1257 0, B1258 300 (the palette line), B1343 500 (the palette line and the Modpack Studio's door), B1344 0, B1342 150 (`mc-26.4`'s hook line), B1346 800 (palette words), B1347 250 (the prompt's first-paint share, if any); every other brief 0.
  - **Renderer (lazy only):** at most **+170 KB**: B1257 2 KB, B1258 15 KB, B1260 25 KB, B1343 40 KB, B1344 30 KB, B1220 5 KB, B1342 30 KB, B1346 and B1347 5 KB together, 18 KB spare.
  - **`app.asar`:** at most **+280 KB**, the renderer's 170 KB with: B1259 15 KB (the index reader, the batched hash call), B1260 25 KB (the Bedrock pack reader and the TGA reader), B1258 20 KB (the jar writer job), B1343 10 KB (main's modpack writing and downloads), B1220 and B1342 40 KB together (main's chunks). B1346 builds `dist:dir` once and reports it.
  - **The AI prompt:** at most **+1,500** characters (107,820 now), by B1347 only.
  - **Time:** a changed copy of a made-up 25 MB jar within 10 s; a made-up `.mrpack` of 300 files read and reviewed within 2 s (downloads stubbed); a made-up Bedrock pack of 2,000 pictures brought in within 15 s; the 26.4 eject of `fixtures/sample-mod` within 10 % of 26.3's. A miss is a finding, not a stop.
- **Gradle and servers:** at most two Gradle or server briefs at once (HANDOFF). This plan's: B1340, B1341 (wave R0), B1258 (R1, a server check), B1342 (R2), B1345 (R3).
- **Tests:** one case an `it`; no golden rewritten without the report naming why it moved; a lazy door gets a test through `App`'s own lazy import or an e2e step (ADR 0151 F1's rule).

## 4. Waves and the owner of each shared file

At most four briefs at once, at most two of them Gradle or server briefs. No other plan is open; if one opens, the orchestrator records the handovers in both plans' section 7.

| Wave | Briefs (effort; kind) | After | Notes |
|---|---|---|---|
| R0 | **B1340** the Java project on 26.4: the spike (high; Gradle) · **B1341** a changed jar in the game: the spike (high; Gradle) · **B1257** CurseForge: the refusal in words (medium) · **B1259** the `.mrpack` reader, kept files and the writer (high) | at once | Two Gradle briefs. |
| Fold | Orchestrator, docs only | B1340 and B1341 merged | B1340's answers into ADR 0157 as "Amended after B1340" (D2's seams, D5's choice); B1341's into ADR 0151 R2 (CJ1 to CJ11, the signed-jar rule); this plan's briefs adjusted in section 5 and noted in section 7. |
| R1 | **B1220** one generator, 26.3 byte for byte (high) · **B1260** Bedrock packs: the reader and the names (high) · **B1258** the changed copy of a mod's jar (high; server) | the fold (B1220 and B1258 need B1340's and B1341's answers folded; B1260 needs no spike and may start as soon as a slot is free) | One server brief. |
| R2 | **B1342** 26.4's seams and `loadJavaProject` (high; Gradle) · **B1343** modpacks in the app (high) · **B1344** Bedrock packs in the app (medium) · **B1318** the round trip (medium; S) | B1342 after B1220; B1343 after B1259 and B1258 (it takes `ipc.ts` after B1258); B1344 and B1318 after B1260; B1343 merges before B1344, which then adds the modpack hand-over button (below) | One Gradle brief. |
| R3 | **B1345** the eject on 26.4 in CI (medium; Gradle and server) · **B1346** e2e, guide, search, palette words, changelog (medium) · **B1347** the AI helper's words (medium) | R2 merged (B1345 needs only B1342) | One Gradle brief. |
| R4 | **B1348** close (orchestrator) | R3 merged | ADRs 0151 (R1 to R4), 0155 (B1318) and 0157 accepted with findings; ADR 0149's B1220 line; DESIGN; this plan folded in and deleted. |

**Shared files and their owners, wave by wave.** A brief that finds one of these held by another running brief stops before editing it and reports.

| Shared file | R0 | R1 | R2 | R3 |
|---|---|---|---|---|
| `app/src/main/ipc.ts`, `app/src/preload/index.ts`, `app/src/shared/platform.ts`, `app/src/shared/ipc-contract.ts` | | B1258 | B1343 | |
| `app/src/shared/bring-in.ts` | | B1260 | B1343 | |
| `app/src/main/bring-in/jobs.ts` | | B1260 | B1343 | |
| `app/src/main/bring-in/protocol.ts`, `serve.ts`, `app/src/main/platform/bring-in.ts`, `bring-in-process.ts` | | B1258 | B1343 (only if the modpack index needs a job; named) | |
| `app/src/main/bring-in/write-project.ts` | | B1260 | B1344 (only if the Bedrock plan needs a field; named) | |
| `app/src/renderer/src/components/bring-in/BringInDialog.tsx` | B1257 | | B1344 | |
| `components/bring-in/use-bring-in.ts`, `ReviewStep.tsx`, `MadeOf.tsx`, `write-step.ts`, `app/src/renderer/src/bring-in/write.ts`, `map.ts`, `report.ts`, `source-record.ts` | | | B1344 | |
| `components/bring-in/open.ts` (the drop handler's extensions), `OnlineSource.tsx`, `ResultCard.tsx` | | | B1343 | |
| `app/src/renderer/src/bring-in/add-on-play.ts`, `app/src/main/platform/play.ts`, `test-in-minecraft.ts` | | B1258 | B1343 (`test-in-minecraft.ts` only, for kept files; named) | |
| `app/src/renderer/src/commands/built-in-commands.ts` | | B1258 (one command) | B1343 (one command) | B1346 (sentences) |
| `packages/interop/test/helpers/made-up-packs.ts` | B1259 | B1260 | | |
| `packages/interop/src/packs/index.ts`, `src/bedrock/index.ts`, `src/modrinth/index.ts`, `src/index.ts` (export lines) | B1259 | B1260 | | |
| `packages/targets/mc-26.3/src/bedrock-addon-facts/shared.ts`, `mc-26.4/src/bedrock-addon-facts/shared.ts` (the same bytes) | | B1260 | B1318 (only a name the round trip finds missing; named) | |
| `packages/plugin-api/` | | B1260 (only if a facts member is needed: **1.53.0**, `@experimental`; named) | | |
| `packages/targets/mc-26.3/src/java-project/`, `tools/sync-runtime-sources/`, `tools/check-deps/` (`layers.json` and its checks), the root `tsconfig.json` references | | B1220 | B1342 (`sync-runtime-sources` and the 26.4 side only) | |
| `packages/targets/mc-26.4/src/target.ts`, `mc-26.4/src/java-project/` (new) | | | B1342 | |
| `.github/workflows/ci.yml` | | | | B1345 |
| `app/e2e/` (`fixtures.ts`, every existing spec), `app/test/search/golden-queries.json`, `docs/guide/`, `docs/site/.vitepress/config.ts`, `CHANGELOG.md` | B1257 (golden queries and `bring-in-a-pack-or-mod.md` only) | | | B1346 |
| `packages/ai/src/prompt/` with its pinned hashes, `app/test/ai-prompt-truth*.test.ts` | | | | B1347 |

**Owner files by brief:**

| Brief | Owner files |
|---|---|
| B1340 | `docs/reference/spikes/b1340/` (new: `README.md`, `measured.json` with counts and names only); the spike's throwaway patch stays in its worktree, never merged |
| B1341 | `engine-mod/parity/src/main/java/dev/mcsupermods/parity/ChangedJarProbeTest.java` (new), the made-up probe mod it builds (new, MSM's own files, named in the report) and the parity mod's `fabric.mod.json` entry line, `fixtures/changed-jar-probe/` (new), `docs/reference/spikes/b1341/` (new) |
| B1257 | `app/src/renderer/src/components/bring-in/BringInDialog.tsx` (the card **From another site**), its test in `app/test/components/bring-in/`, `docs/guide/bring-in-a-pack-or-mod.md` (one paragraph), `app/test/search/golden-queries.json` (two queries), the palette words for the card if any (named) |
| B1259 | `packages/interop/src/packs/mrpack.ts` (new), `packages/interop/src/modrinth/hashes.ts` (new: the batched lookup by SHA-512), the export lines in `packs/index.ts` and `modrinth/index.ts`, `packages/interop/test/packs/mrpack.test.ts`, `test/modrinth/hashes.test.ts` (new), `test/helpers/made-up-packs.ts` (made-up `.mrpack` files); `packages/core/src/modpack/modpack.ts` (the optional `kept` list) and its tests; `packages/exporters/src/modpack/mrpack.ts` (kept files to their overrides folder, `env` as read) and its tests |
| B1220 | `packages/targets/java-project/` (new package `@msm/target-java-project`: `package.json`, `tsconfig.json`, `src/` with the generator moved from `mc-26.3`, `JavaSeams`, `makeJavaProjectGenerator`, the version-free runtime copies; `test/`), `packages/targets/mc-26.3/src/java-project/` (reduced to `index.ts` and `seams.ts`) and its tests, `tools/check-deps/` (`layers.json`, the version grep and the import check over the new folder), `tools/sync-runtime-sources/` (output paths), the root `tsconfig.json` references and any `tsconfig` that lists the folder (named), `app/electron.vite.config.ts` only if a chunk name or minify prefix must follow (named) |
| B1260 | `packages/interop/src/bedrock/packs/` (new: `manifest.ts`, `layout.ts`, `addon.ts`, `tga.ts`, `lang.ts`, `texture-lists.ts`, `sound-definitions.ts`, `index.ts`), the export line in `bedrock/index.ts`, `packages/interop/test/bedrock/packs/` (new), `test/helpers/made-up-packs.ts` (made-up Bedrock packs with MSM's own pictures, a TGA, an Ogg tone and `.lang` words); both targets' `bedrock-addon-facts/shared.ts` (names the reader needs, the same bytes) and `packages/targets/all/test/` for them; `app/src/renderer/src/bring-in/bedrock/` (new, pure: `places.ts`, `names.ts`, `report.ts`) and `app/test/bring-in/bedrock/` (new); `app/src/main/bring-in/jobs.ts` (the refusal replaced: a Bedrock pack opens), `write-project.ts` (a copy that turns TGA into PNG), `app/src/main/bring-in/bedrock.ts` (new), `app/src/shared/bring-in.ts` (the opened Bedrock pack's fields) |
| B1258 | `app/src/main/bring-in/changed-jar.ts` (new, pure: the jar written from stored entries and changes), `protocol.ts`, `serve.ts`, `app/src/main/platform/bring-in.ts`, `bring-in-process.ts` (the job), `app/src/shared/changed-jar.ts` (new), `ipc.ts`, `preload/index.ts`, `shared/platform.ts`, `shared/ipc-contract.ts`; `app/src/renderer/src/bring-in/changed-jar-plan.ts` (new, pure: what goes where, tags and language lines merged, what is taken out), `bring-in/add-on-play.ts`, `app/src/main/platform/play.ts` and `test-in-minecraft.ts` (Play and Test install the copy; named lines), `whats-in-mod/parts/changed-jar.part.tsx` (new), `commands/built-in-commands.ts` (one command), `session/plain-problems-import.ts` (the refusal's words), their tests, `app/test/helpers/made-up-jars.ts` (new) |
| B1342 | `packages/targets/mc-26.4/src/java-project/` (new: `index.ts`, `seams.ts`, the generated client seams), `mc-26.4/src/target.ts` (`loadJavaProject`), `mc-26.4/test/java-project*.test.ts` (new), `mc-26.4/CHANGES.md`, `tools/sync-runtime-sources/` (`SEAMS_26_4`), `packages/targets/java-project/` (only seams B1340 named and B1342 finds missing; named), `packages/exporters/test/` (26.4 eject goldens beside the 26.3 ones; named) |
| B1343 | `app/src/renderer/src/modpacks/` (new: `bring-in-modpack.ts`, `ModpackBringIn.tsx`, `kept-files.ts`, `open-bring-in.ts`; `ModpackStudio.tsx`, `build.ts`, `ModpackInstance.tsx`, `test-modpack.ts`), `app/src/main/platform/modpacks.ts` (writing the modpack folder and its kept files, downloads from the hosts R3 names), `app/src/main/bring-in/jobs.ts` (a modpack opens: its index answered), `app/src/shared/bring-in.ts`, `app/src/shared/modpack-bring-in.ts` (new), `ipc.ts`, `preload/index.ts`, `shared/platform.ts`, `shared/ipc-contract.ts`, `components/bring-in/open.ts` (`.mrpack`, `.mcpack` and `.mcaddon` accepted by the drop handler), `OnlineSource.tsx` and `ResultCard.tsx` (the chip **Modpacks**), `commands/built-in-commands.ts` (one command), `main/menu.ts` (File > **Bring in a modpack…**), their tests |
| B1344 | `app/src/renderer/src/components/bring-in/BringInDialog.tsx`, `use-bring-in.ts`, `ReviewStep.tsx`, `MadeOf.tsx`, `write-step.ts`, `BedrockReview.tsx` (new), `app/src/renderer/src/bring-in/write.ts`, `map.ts`, `report.ts`, `source-record.ts` (a Bedrock source), their tests; the button **Open it in the Modpack Studio** on the refused step for a modpack (one call of B1343's `open-bring-in.ts`) |
| B1318 | `app/test/bring-in/bedrock-round-trip.test.ts` (new); a fix on the side that broke the names, in `packages/exporters/src/bedrock-addon/`, `packages/interop/src/bedrock/packs/` or both targets' `bedrock-addon-facts/shared.ts` (named) |
| B1345 | `.github/workflows/ci.yml` (the `engine-mod` job's eject steps by `matrix.mc`), `tools/run-fabric-server/` only if a flag is missing (named), the ejected parity configuration in `engine-mod/parity/` only if 26.4 needs one (named) |
| B1346 | `app/e2e/bring-in-more-path.spec.ts` (new), `app/e2e/eject-path.spec.ts` (a 26.4 case), `app/e2e/fixtures.ts`, `app/test/search/golden-queries.json`, `commands/built-in-commands.ts` (sentences), `docs/guide/` (`bring-in-a-pack-or-mod.md`, `bring-in-check.md`, `modpacks.md`, `export-for-bedrock.md`, `targets.md`, the eject page (named), `README.md`), `docs/site/.vitepress/config.ts` if a page is added, `CHANGELOG.md` `[Unreleased]` |
| B1347 | `packages/ai/src/prompt/` (`app-map.ts` and the topic file the words fit), `app/test/ai-prompt-truth*.test.ts` and the pinned hashes, `packages/ai/test/` |

## 5. The briefs

### B1340 The Java project on 26.4: the spike (wave R0; high; Gradle)

- **Purpose:** ADR 0157's JQ1 to JQ12 answered on both versions, so the move (B1220) and the 26.4 seams (B1342) start from measured differences, and D5 (mobs without GeckoLib) is decided.
- **Read first:** ADR 0157 in full; ADR 0033, ADR 0038 D2 and D5, ADR 0126, ADR 0142 D10; `packages/targets/mc-26.3/src/java-project/index.ts` and `java.ts`; `tools/sync-runtime-sources/index.ts`; `engine-mod/src/mc/26.3/java` and `26.4/java`; `.github/workflows/ci.yml` from line 705; `packages/exporters/test/sample-*.java.golden.test.ts` (`MSM_*_JAVA_OUT`).
- **Owner files:** the B1340 row of section 4.
- **Work:** diff the runtime's overlays (JQ1); eject every sample JQ2 names with the 26.3 generator, rewrite each project's build files to `mc-26.4`'s `Target.fabric` facts in the scratch worktree, build each with its own wrapper and Java 25, and record every compile error by file and by name (JQ2, JQ3); compare the client seams and the script Mixins (JQ4); size the runtime's `renderer: auto` classes and what they need, and check whether an ejected `sample-mob` with them copied loads its client classes on 26.4 (JQ5); hand-patch the errors in the scratch worktree only and run the patched ejected samples on a 26.4 server with `tools/run-fabric-server --no-runtime` and the ejected parity GameTests where the 26.3 CI runs them (JQ6); answer JQ7 to JQ12 with numbers.
- **Exit criteria:** `docs/reference/spikes/b1340/README.md` with each answer, its evidence and what B1220 and B1342 must do differently if ADR 0157 assumed wrong (in particular D5's choice, with sizes); `measured.json` (counts and names only); nothing of Mojang's in either; `pnpm lint`; the scratch worktree's patch described, not committed.
- **Out of scope:** changing the generator; CI.

### B1341 A changed jar in the game: the spike (wave R0; high; Gradle)

- **Purpose:** ADR 0151 R2's assumptions measured on 26.3 and 26.4 before B1258 relies on them: CJ1 to CJ11.
- **Read first:** ADR 0151 D10, D11, R2 and "The spike's answers as they held (B1247)"; `engine-mod/parity/` and B1247's `ModOverrideProbeTest.java` and `fixtures/bring-in-probe/` (the pattern); `packages/interop/src/minecraft-install/jar-index.ts` (stored entries, CRC-32).
- **Owner files:** the B1341 row of section 4.
- **Work:** a made-up probe mod (MSM's own words, pictures from `makePng`, a recipe, a loot table, a tag, a language file, a block state, a model, a class of its own with a Mixin of MSM's) and its changed copies, made by a small writer in the test that copies stored entries as they are: **CJ1** a replaced picture, model and whole block state seen (client GameTest); **CJ2** a replaced recipe and loot table applied; **CJ3** a tag with additions written whole inside the jar used as written; **CJ4** a language file with lines laid over; **CJ5** a recipe removed with its recipe advancement and no error logged, and removed without it (what the log says); **CJ6** whether the mod's resources honour a `filter` in the jar's own `pack.mcmeta`; **CJ7** the changed jar with an add-on's packs above it: the packs win; **CJ8** entries copied as stored (compressed bytes, data descriptors, Zip64 off) load, and the jar's central directory written fresh is accepted; **CJ9** a jar signed with `jarsigner` (a key made at test time) changed in one entry: what Fabric and Java do; **CJ10** nested jars under `META-INF/jars/` copied as stored still load; **CJ11** where `MSM_REAL_PACKS_DIR` is set, how many of the census's mods (B1237's list) are signed, counts only.
- **Exit criteria:** `docs/reference/spikes/b1341/README.md` with each answer on both versions and what B1258 must do differently; the probe GameTests green on both versions (`./gradlew -p parity build` and the parity run as B1247's); nothing downloaded left on disk.
- **Out of scope:** the app.

### B1257 CurseForge: the refusal in words (wave R0; medium; S)

- **Purpose:** ADR 0151 R1: the reserve's answer. CurseForge's terms (section 1, Q1) forbid what bringing a mod in needs, so MSM does not use CurseForge's API with any key, and says why where the user looks for it.
- **Read first:** ADR 0151 D3 and R1; `components/bring-in/BringInDialog.tsx` (the card **From another site**); `docs/guide/bring-in-a-pack-or-mod.md`; `app/test/search/golden-queries.json`.
- **Owner files:** the B1257 row of section 4.
- **Work:** the card keeps **Open CurseForge** and **Open Planet Minecraft** and adds R1's sentence under them (no link to the terms in the app; the guide names them); the guide gains a short paragraph "Why MCSuperMods does not search CurseForge" with the terms' sections in words and the way that works (download in the browser, then From a file); search words "curseforge", "curseforge key", "curseforge api" leading to the card and the guide paragraph, with two golden queries. No setting, no key field, no network call.
- **Exit criteria:** the card's test (the sentence present, no request made); `pnpm --filter @msm/app test -- --maxWorkers=2` for the touched tests and the search suite (golden first rates not lower); check-size (first paint 0, renderer at most 2 KB); every new sentence in the report.
- **Out of scope:** any CurseForge request; Settings.

### B1259 The `.mrpack` reader, kept files and the writer (wave R0; high)

- **Purpose:** ADR 0151 R3's pure half: a `.mrpack` read into a modpack plan, the modpack format's kept files, and the writer that gives them back.
- **Read first:** section 1 Q3 and Q4; ADR 0046; ADR 0151 R3; `packages/interop/src/packs/` (`archive.ts`, `identity.ts`, `limits.ts`), `modrinth/updates.ts` and `download.ts`; `packages/core/src/modpack/modpack.ts`; `packages/exporters/src/modpack/mrpack.ts`.
- **Owner files:** the B1259 row of section 4.
- **Work:**
  - `packs/mrpack.ts`: `readMrpackIndex(archive)` over the opened archive: the index checked field by field (unknown fields skipped, never thrown on; a `path` outside the instance, absolute, with `..` or a drive refused), Minecraft and loader named, each file with its hashes, `env`, hosts and size; the overrides listed by folder and side, with resource packs, data packs and jars found by place and identity; D2's limits.
  - `modrinth/hashes.ts`: one batched call by SHA-512 (`POST /v2/version_files`, verify at implementation) answering project id, version id, title and the file's facts, field by field; an injected `GET`/`POST` as the other `modrinth/` modules.
  - `modpack.ts`: an optional `kept: { path, side: 'both' | 'client' | 'server', sha512, size }[]` (sorted by path; paths checked as the index's), parsed and written deterministically; format 1 unchanged; a file without `kept` reads as before.
  - `mrpack.ts`: kept files written to `overrides/`, `client-overrides/` or `server-overrides/` by side, each download's `env` written as given (defaulting to required as today), the rest byte for byte as today for a modpack without them (goldens unchanged).
  - A plan function `planModpackFromMrpack(index, targets)` (in `packs/mrpack.ts`): the target chosen from the targets' `mcVersion`, or the refusal's facts (version and loader named); which files are Modrinth's, which come from the other allowed hosts, which are refused by host.
- **Exit criteria:** `pnpm --filter @msm/interop test`, `@msm/core` and `@msm/exporters` tests (made-up `.mrpack` files: every `env`, each refusal, a hostile path, overrides on each side, a round trip of index and kept files through the writer equal once parsed); typecheck, lint, check-deps.
- **Out of scope:** main and the renderer (B1343).

### B1220 One generator, 26.3 byte for byte (wave R1; high; L)

- **Purpose:** ADR 0157 D1 to D3 (as amended after B1340): the generator in `@msm/target-java-project` with 26.3's seams, every 26.3 eject byte for byte.
- **Read first:** ADR 0157 with its amendment; B1340's README; ADR 0126 D2 and the ADR's findings (chunk sizes and how they were found); `packages/targets/CLAUDE.md`; `packages/targets/migrate/` (the version-free package pattern and its `check-deps` entry).
- **Owner files:** the B1220 row of section 4.
- **Work:** move the generator with `git mv` where files move whole; put every site B1340 named into `JavaSeams` (`seams.ts` in `mc-26.3`), and nothing else; `makeJavaProjectGenerator(seams)`; `mc-26.3/src/java-project/index.ts` exporting `javaProjectGenerator` as today, so `target.ts`'s dynamic import is unchanged; the version-free runtime copies (`runtime-sources.generated.ts`) in the shared package, the 26.3 client seams in `mc-26.3`, `tools/sync-runtime-sources` writing both (`--check` too); `tools/check-deps`: the new package's layer, the version grep and the import check over it; nothing imports the generator statically from a target or the app.
- **Exit criteria:** every eject golden in `packages/exporters/test/` byte-identical; `pnpm --filter "@msm/target-*" test`, `@msm/exporters` and `tools` tests; `node tools/sync-runtime-sources/index.ts --check`; `node tools/check-deps/index.ts`; typecheck, lint; e2e `eject-path` green on the built app; check-size before and after (the generator's renderer and main chunks named with their sizes; first paint unchanged); the report lists every seam with its 26.3 value.
- **Out of scope:** 26.4 (B1342); changing any template.

### B1260 Bedrock packs: the reader and the names (wave R1; high)

- **Purpose:** ADR 0151 R4's reading half and ADR 0155 D16's one set of names: a Bedrock resource pack read in the bring-in process and placed as Java pictures, sounds and words, from the facts the export writes with.
- **Read first:** ADR 0151 R4; ADR 0155 D5, D16, A3, A7 and "Each decision as built"; each target's `bedrock-addon-facts/shared.ts`; `packages/interop/src/packs/` and `bedrock/`; `app/src/main/bring-in/jobs.ts` and `write-project.ts`; ADR 0150's jar listing (`minecraft:listFiles`) and `minecraft-files/catalogue.ts` `placeOf`.
- **Owner files:** the B1260 row of section 4.
- **Work:**
  - `bedrock/packs/`: `manifest.ts` (header `name`, `description`, `uuid`, `version`, modules by type; read leniently as JSON with comments, which Bedrock allows), `layout.ts` (the pack's folders and files by the facts' `paths`), `addon.ts` (a `.mcaddon`'s `.mcpack` entries and folders opened one level deep inside D2's limits counted together), `tga.ts` (uncompressed and RLE, 24 and 32 bits, origin either way; anything else refused by name), `lang.ts` (`key=value` lines, `##` comments, a trailing tab comment), `texture-lists.ts` (terrain, item and flipbook lists), `sound-definitions.ts`.
  - The facts: any name the reader needs that `shared.ts` lacks (for example the reading side of `languages`, the picture extensions, the sound file forms) added in both targets as the same bytes, with the test that compares them; a plugin API member only if a type must change (1.53.0, `@experimental`, named).
  - `app/src/renderer/src/bring-in/bedrock/`: `places.ts` (each Bedrock file to a Java place: a picture to Minecraft's picture of the same group and name when the user's jar listing has it, else to the new mod's namespace; a flipbook to an `.mcmeta` where its fields map; an Ogg and its events; a `.lang` to the facts' Java locale; a behaviour pack's files listed as not brought in), `names.ts` (the facts read in reverse, never a name typed), `report.ts` (the review's groups and reasons in words).
  - Main: `jobs.ts` opens a Bedrock pack instead of refusing it (a behaviour pack is opened to list it); `write-project.ts` gains a copy that turns TGA into PNG in main (bytes never reach the window); `bedrock.ts` the glue.
- **Exit criteria:** `pnpm --filter @msm/interop test` (made-up packs: every manifest form, a `.mcaddon` with two packs, a pack inside one folder, each TGA form and a refused one, `.lang` edge cases, a hostile path, every limit), the targets' tests, the app's tests for `bring-in/bedrock/` (made-up packs placed with and without a jar listing), typecheck, lint, check-deps; check-size (renderer within 25 KB; main's chunk named).
- **Out of scope:** the dialog (B1344); Bedrock's own vanilla names B1330 would bring.

### B1258 The changed copy of a mod's jar (wave R1; high; server)

- **Purpose:** ADR 0151 R2 as amended after B1341: **Make a changed copy for my game**, Play with it, **Put it in my game…** with **Put the original back**, and the licence's rule for saving and sharing.
- **Read first:** ADR 0151 D10, D11, D13, R2 and B1341's README; `bring-in/add-on.ts`, `add-on-play.ts`, `licences.ts`; `whats-in-mod/parts/add-on.part.tsx`; `app/src/main/bring-in/` and `platform/bring-in.ts`; ADR 0133 and `platform/instances.ts` (game folders); ADR 0046 D5 (`mods/.msm-installed.json`).
- **Owner files:** the B1258 row of section 4.
- **Work:** `changed-jar-plan.ts` builds, from the add-on's lowered packs and the base's listing (read through B1240's `read` for the tags and language files it merges), the list of entries to replace, add and remove (CJ3 to CJ5's rules); `changed-jar.ts` writes the jar in the bring-in process (every other entry copied as stored, a fresh central directory; a signed jar refused as CJ9 says); the part **A copy for my game** on the add-on's page with **Make a changed copy for my game**, then **Play with it**, **Put it in my game…** (a game folder of ADR 0133's list; the base moved to `mods/.msm-replaced/`, written down in `.msm-installed.json`), **Put the original back**, and **Save it as a file…** only when the licence family allows sharing changed copies (else the words of `plain-problems-import.ts` and no button); Play and Test in Minecraft install the copy in place of the base and without the add-on's packs; the palette's command.
- **Exit criteria:** app tests (the plan for a made-up mod's picture, recipe, tag, language line and a taken-out recipe; the writer's output read back by `jar-index.ts` with every unchanged entry's stored bytes equal; Put it in my game and Put the original back on a made-up game folder; the licence rule on each family; one step each where the open mod changes); the changed copy of B1341's probe made by this writer loading on a 26.3 and a 26.4 server through `tools/run-fabric-server` with B1341's checks green; check-size.
- **Out of scope:** changing classes or `fabric.mod.json`; publishing a changed copy (refused).

### B1342 26.4's seams and `loadJavaProject` (wave R2; high; Gradle)

- **Purpose:** ADR 0157 D4 and D5: **Export as a Java project…** on 26.4.
- **Read first:** ADR 0157 with its amendment; B1340's README and B1220's report (the seam list); ADR 0072 (the runtime's own renderer) if D5 copies it; `engine-mod/src/mc/26.4/java`.
- **Owner files:** the B1342 row of section 4.
- **Work:** `mc-26.4/src/java-project/seams.ts` with every seam's 26.4 value from B1340's answers; the client seams from `engine-mod/src/mc/26.4/java` through `tools/sync-runtime-sources` (`SEAMS_26_4`, `--check`); D5 as amended (the `renderer: auto` classes copied, or every mob refused by name); `loadJavaProject` on `mc-26.4`'s target; 26.4 goldens for the samples the 26.3 goldens cover; `CHANGES.md` lines with sources; build at least `sample-mod`, `sample-mob` and `sample-client` ejected on 26.4 with their wrappers and start them on a 26.4 server (`--no-runtime`).
- **Exit criteria:** the targets', exporters' and tools' tests; `sync-runtime-sources --check`; check-deps; the three ejected builds and server starts green on 26.4 (logs' last lines in the report); the version picker no longer says "Export as a Java project: not yet for this version" on 26.4 (the wizard model's test reads the facts); check-size (renderer within 30 KB); the eject's timing on both versions.
- **Out of scope:** CI (B1345); GeckoLib (B1219).

### B1343 Modpacks in the app (wave R2; high)

- **Purpose:** ADR 0151 R3 in the app: a `.mrpack` from a file, a drop, the game folders or Modrinth's **Modpacks** chip opens as a new modpack in the Modpack Studio after a review; kept files installed and exported.
- **Read first:** ADR 0046, ADR 0133 D2 (the modpack's own instance), ADR 0151 D1 to D3 and R3; B1259's report; `app/src/renderer/src/modpacks/`; `platform/modpacks.ts`; `components/bring-in/open.ts`, `OnlineSource.tsx`.
- **Owner files:** the B1343 row of section 4.
- **Work:** `jobs.ts` answers a modpack's index (B1259's reader) instead of refusing it; the Modpack Studio's **Bring in a modpack…** (and File > **Bring in a modpack…**, the palette) with the review **What this modpack is made of** (Minecraft and loader in words, mods found on Modrinth by one batched call, files from other hosts with **Download them**, overrides kept, packs inside with **Bring this in**, the licence of each Modrinth mod in words); **Bring it in** writes the modpack folder (`msm.modpack.json`, `kept/`) through main and opens it; downloads from the allowed hosts only, SHA-512 checked; the modpack's instance installs kept files by side; Build writes them back (B1259's writer); `open.ts` accepts `.mrpack`, `.mcpack` and `.mcaddon`; `open-bring-in.ts` for B1344's button; the chip **Modpacks** in Find online (Modrinth's `project_type:modpack`), whose **Bring it in** downloads the `.mrpack` checked and opens this review.
- **Exit criteria:** app tests (a made-up `.mrpack` with Modrinth files, a GitHub file, a refused host, overrides on each side, a resource pack inside; the refusals by version and loader; the instance's files; the export's index equal once parsed to the brought-in one with kept files); the Modpack Studio's existing tests unchanged; check-size.
- **Out of scope:** Quilt, Forge and NeoForge packs (refused); updating a modpack's mods (ADR 0136's **Update mods** already does).

### B1344 Bedrock packs in the app (wave R2; medium)

- **Purpose:** ADR 0151 R4 in the dialog: a Bedrock pack's review, **Bring it in** and the new mod, with each picture, sound and word in its kind's live view.
- **Read first:** ADR 0151 D4, D7, R4; B1260's report; `components/bring-in/` and `bring-in/write.ts`, `map.ts`, `report.ts`, `source-record.ts`.
- **Owner files:** the B1344 row of section 4.
- **Work:** the review's Bedrock card (**What this Bedrock pack is made of**: pictures matched to Minecraft's, pictures for your mod, sounds, words by language, left out with reasons, a behaviour pack's parts listed), **Bring it in** through B1246's writer with B1260's places (TGA copies marked for main), the source record naming Bedrock, the pack's UUID and version; **Add to my open mod** as one undo step like any pack; the pictures in the texture view, sounds with **Play**, words in the words view; once B1343 has merged, the refused step's button **Open it in the Modpack Studio** for a modpack.
- **Exit criteria:** app tests over made-up packs (a resource pack with vanilla-named and own pictures, a TGA, a flipbook, Ogg and WAV sounds, two languages; a `.mcaddon`; a behaviour pack alone), with and without a jar listing; the dialog's lazy door through `App` (ADR 0151 F1's rule); check-size.
- **Out of scope:** behaviour pack content.

### B1318 The round trip (wave R2; medium; S)

- **Purpose:** ADR 0155 D16 as amended: what the export writes, the reader reads back.
- **Read first:** ADR 0155 D16 and its amendment; B1260's report; `fixtures/sample-bedrock-addon` and `tools/check-bedrock-addon`.
- **Owner files:** the B1318 row of section 4.
- **Work:** `bedrock-round-trip.test.ts` exports `fixtures/sample-bedrock-addon` on both targets with `@msm/exporters/bedrock-addon` (as the sample's golden test does), reads the `.mcaddon` with B1260's reader and places it with `bring-in/bedrock/`: every picture and sound found at the path written, each picture back at the sample's own picture path with equal pixels, every language line back as its Java line; a difference fixed on the side that broke the facts' names, or reported.
- **Exit criteria:** the test green on both targets; the touched packages' tests; lint, typecheck.
- **Out of scope:** bringing Bedrock packs in through the dialog (B1344).

### B1345 The eject on 26.4 in CI (wave R3; medium; Gradle and server)

- **Purpose:** ADR 0157 D6: the `engine-mod` job's eject steps on both versions.
- **Read first:** `.github/workflows/ci.yml` from line 705; ADR 0038 D5; B1342's report.
- **Owner files:** the B1345 row of section 4.
- **Work:** the steps gated `if: matrix.mc == '26.3'` for the eject (export, builds, headless checks, ejected parity) run on 26.4 too, the GeckoLib-dependent steps following ADR 0157 D5 as amended; the comment lines updated; the same steps run locally for 26.4 (every ejected build, every headless check, every ejected parity run) with counts.
- **Exit criteria:** the local 26.4 run's counts per sample in the report (parity passes per fixture, ejected); `actionlint` on the workflow if present, else a YAML parse; no 26.3 step changed in what it runs.
- **Out of scope:** the generator (B1342).

### B1346 e2e, guide, search, palette words and changelog (wave R3; medium)

- **Purpose:** the batch proven end to end and findable.
- **Read first:** section 3; every brief's notes (section 7); `app/e2e/bring-in-path.spec.ts` and `eject-path.spec.ts`; `docs/guide/bring-in-a-pack-or-mod.md`, `bring-in-check.md`, `modpacks.md`, `export-for-bedrock.md`, `targets.md`.
- **Owner files:** the B1346 row of section 4.
- **Work:**
  - `bring-in-more-path` over made-up files and local stubs with `watchNetwork`: the **From another site** card's CurseForge sentence and no CurseForge request; a made-up `.mrpack` dropped on the window, the refused step's **Open it in the Modpack Studio**, the review, **Bring it in**, the members and kept files, Build and the `.mrpack`'s index; a made-up Bedrock pack (TGA, Ogg, `.lang`) brought in, a picture in its view, a word in the words view; a made-up mod brought in, **Change this mod**, a picture changed, **Make a changed copy for my game**, **Put it in my game…** into a made-up game folder and **Put the original back**, **Save it as a file…** refused for an all-rights-reserved mod.
  - `eject-path`: a 26.4 case (a new mod on the default version, **Export as a Java project…**, the files written).
  - Guide: the four topics in `bring-in-a-pack-or-mod.md` (CurseForge's paragraph kept from B1257), `bring-in-check.md` (a real `.mrpack`, a real Bedrock pack, a changed copy played in the game), `modpacks.md`, `export-for-bedrock.md` (the round trip in one line), `targets.md` (the Java project on 26.4), the eject page; limits from every report.
  - Search words with at least ten golden queries ("import a modpack", "mrpack", "bedrock resource pack", "mcpack", "change a mod's jar", "java project 26.4", …); palette sentences; `CHANGELOG.md` `[Unreleased]`.
- **Exit criteria:** the new spec green three runs in a row under `xvfb-run -a`, `eject-path` green, the whole suite green once (95 spec files); `pnpm build`, `dist:dir`, check-size with `app.asar`; golden first rates not lower.
- **Out of scope:** the AI helper (B1347).

### B1347 The AI helper's words (wave R3; medium; S)

- **Purpose:** the helper knows the new doors: modpacks brought in, Bedrock packs, the changed copy, CurseForge's answer, the Java project on 26.4.
- **Read first:** `packages/ai/src/prompt/` (`app-map.ts`), `app/test/ai-prompt-truth*.test.ts`; ADR 0125 D7.
- **Owner files:** the B1347 row of section 4.
- **Work:** the words, fitted within +1,500 characters (107,820 now; budget 110,400) by rewording; the truth tests pinned. No new tool: `whats_in_mod` already reads an add-on.
- **Exit criteria:** `pnpm --filter @msm/ai test`, the truth tests, the touched app tests; the prompt's length in the report.
- **Out of scope:** the helper bringing anything in or writing a jar by itself (never).

### B1348 Close (wave R4; orchestrator)

ADR 0151's amendment (R1 to R4), ADR 0155's amendment (B1318) and ADR 0157 accepted with findings (each decision as built, B1340's and B1341's answers as they held, budgets, timings, findings, the vetoable defaults and the questions); ADR 0149's B1220 line closed; DESIGN section 26 (Bring in), section 29 (Export to Bedrock) and section 9 (the eject on every target) updated; this plan folded into the ADRs and deleted; ROADMAP ticked with a Milestone Log row; `docs/LIVE-VIEW-AUDIT.md` (Bedrock pictures, sounds and words, modpack members) and `docs/COVERAGE-AUDIT.md` if a row moves; HANDOFF's "Waiting on the user" item 63 with section 2's questions and the checks (a real `.mrpack` and a real Bedrock pack brought in, a changed copy played in the user's own game on Windows, the Java project on 26.4 built and played); root and scoped `CLAUDE.md` status lines (`packages/targets/CLAUDE.md` for `java-project/`); then the release cut.

## 6. Reserves

None. Anything a brief finds beyond its scope is a finding for the close, not a new brief, unless the user approves it.

## 7. Notes from implementation

- **Planning (orchestrator, 2026-12-12).** CurseForge's terms were read from the public support pages (3rd Party API Terms and Conditions, About the API, the Project Distribution Toggle); the terms' text was read through a page reader, so the close quotes them again from the page if the wording matters. Modrinth's `.mrpack` format page could not be fetched (404 and 403), so Q4 is MSM's writer and memory, marked "verify at implementation" for B1259. The Java project's room was taken from B1295's measure at 1.5.36, which makes a copy per target (about 0.98 MB) larger than the renderer's room (about 638 KB): ADR 0157 D7. B1330 (Bedrock's own names) is not approved, so Bedrock pictures at Minecraft's names are matched against the user's own jar listing (ADR 0150), not a name table.
- Briefs add their notes here through the orchestrator.
