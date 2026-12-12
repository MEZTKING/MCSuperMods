# Publish to Modrinth: plan and briefs

Orchestrator, 2026-12-10, at commit `eee92840` (the 26.4 plan at M3 merged and M4 to come; ADR 0150's C0 and C1 but B1223 merged; ADR 0151's I0, B1241 and B1243 merged). Design: [ADR 0152](adr/0152-publish-to-modrinth.md) (Proposed: D1 to D17, eight vetoable defaults). The user asked on 2026-12-10 to "do all" of a list that included publishing to Modrinth from the app. Brief ids **B1261 to B1270**; reserves **B1271 to B1273**. Two sibling plans were written with this one: project history ([ADR 0153](adr/0153-project-history.md), [`PLAN-project-history.md`](PLAN-project-history.md), B1274 to B1287) and the data pack performance check ([ADR 0154](adr/0154-datapack-performance-check.md), [`PLAN-datapack-performance.md`](PLAN-datapack-performance.md), B1288 to B1299). Three plans are open before them: Minecraft 26.4 (`PLAN-minecraft-26-4.md` (deleted at its close B1217, folded into ADR 0149), B1209 to B1220), Change anything in Minecraft (`PLAN-change-minecraft.md` (deleted at its close B1233, folded into ADR 0150), B1221 to B1236) and Bring in a pack or mod (`PLAN-import-packs-and-mods.md` (deleted at its close B1256, folded into ADR 0151), B1237 to B1260); another planner's Export to Bedrock plan ([ADR 0155](adr/0155-export-to-bedrock.md), [`PLAN-export-bedrock.md`](PLAN-export-bedrock.md)) holds B1300 to B1329. Section 4 names every file this plan shares with them and when it may take each one.

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| The user, 2026-12-10 | One door that publishes the mod to Modrinth as a new project or a new version, with the user's own token, nothing sent without a click | All |
| ADR 0152 D2 | The token kept by main like the AI key; Settings > Modrinth with Save and check | B1263, B1265 |
| ADR 0152 D3, D4 | The routes (Fabric mod, data pack with its resource pack, resource pack, Paper plugin), loaders, game versions and dependencies from the target; new, recorded or existing project | B1261, B1264, B1265 |
| ADR 0152 D5, D6, D7 | Version number into the mod, the changelog from history, the description from What this mod does, categories, licence, links, icon and gallery | B1262, B1264, B1265, B1266 |
| ADR 0152 D8, D11, D13 | The dry run built by the same pure function main sends, its hash checked by main | B1261, B1263, B1265 |
| ADR 0152 D12; ADR 0151 D13 | Brought-in licences and AI disclosure checked before publishing | B1267 |

**Not in scope:** a modpack project from the Modpack Studio (reserve B1271); CurseForge (reserve B1272); changing an existing project's page, gallery order or status, and submitting for review from MSM (reserve B1273); any test, CI job or spec that talks to Modrinth; any change to `@msm/plugin-api`, `packages/targets`, the other plans' briefs and the reserves of closed batches.

## 1. What was checked, and what is true in the code

Checked at `eee92840` and on Modrinth's public documentation on 2026-12-10 (no account, no request to the API):

- **P1** Builds to bytes in `app/src/renderer/src/session/project-session.ts`: `buildContentJar(options)` (line 3343: report, `modId`, `data`), `buildPaperPlugin()` (line 3542), the private `#buildPack(pack)` used by `exportPack` (line 3117) for the data and resource packs; `SEPARATE_RUNTIME_OPTION` `separateRuntime` in `packages/exporters/src/fabric-content-jar/index.ts`; the content jar's `depends` names `fabric-api` (line 322) and `msm_runtime`, nests the runtime as `META-INF/jars/msm_runtime-<version>.jar` and GeckoLib by `nestedGeckolibPath`.
- **P2** `msm:mod` (`packages/schemas/mcdoc/msm/mod.mcdoc`; lowering `packages/plugins/blocks-items/src/lowering/mod.ts`): `mod_id` and `version` required strings, `name`, `description`, `authors`, `licence` (SPDX, written as `license`); without one, `defaultFabricModJson` with `DEFAULT_MOD_VERSION`. The pack picture is `assets/<ns>/pack.png` (`studios/PackSettings.tsx`, `packPicturePath`).
- **P3** Target facts: `packages/targets/mc-26.3/src/target.ts` line 2209 `fabric.apiModrinth` (`url` `https://cdn.modrinth.com/data/P7dR8mSH/versions/nJlcvFfj/…`), line 2238 `geckolib` (`url` `…/data/8BmcQJ2H/versions/kSxHvs99/…`, `modrinthVersionId`); `mc-26.4` has `apiModrinth` (line 2416) and no `geckolib`; `paper` on 26.3 only. The Modrinth project id is the path segment after `/data/`.
- **P4** `@msm/interop` `modrinth/` (B1239): `api.ts` (`ModrinthGet`, `ModrinthApi { get, base? }`, `MODRINTH_API_HOST`, `MODRINTH_CDN_HOST`, `MODRINTH_MAX_ANSWER_BYTES`, `ModrinthError` with `rate-limited`, `unreachable`, `bad-answer`, `bad-request`, `refused-address`, `too-large`, `hash-mismatch`, `modrinthAddressAllowed(url, stubBase?)` with loopback stubs only), `search.ts`, `projects.ts`, `download.ts`, `licences.ts` (`licenceFamily`), `resolve.ts` (`MODRINTH_API`), `updates.ts` (`MODRINTH_USER_AGENT`), `index.ts`. GET only.
- **P5** `app/src/main/ai/ai-key-store.ts` `createAiKeyStore({ msmHome, safeStorage, log?, platform?, fileName?, logLabel? })` with `status`, `set`, `clear`, `read` (main only), `AI_KEY_TAIL_LENGTH` 4, `ENCRYPTION_UNAVAILABLE_MESSAGE`; AI pictures use it with their own `fileName`.
- **P6** Settings pages: `components/SettingsDialog.tsx` `SETTINGS_PAGES` (line 182: eleven pages, `ai-helper` among them; `AiSettingsSection` the key card), the catalogue `components/settings-catalogue.ts`.
- **P7** Pictures: `showcase/drawn-still.ts` (`drawnStill`, `ownStill`, `stillSizeFor`); Try it's canvas `tryit/render/TryItCanvas.tsx`; Play's managed instance folder from `platform/play.ts` (the game folder Play reports); no Try it button saves a picture today.
- **P8** Modrinth's API v2 as ADR 0152's Context quotes it: `POST /v2/project` and `POST /v2/version` multipart with a `data` part, `POST /v2/project/{id}/gallery?ext=…&featured=…` (5 MiB), scopes `PROJECT_CREATE`, `PROJECT_READ`, `PROJECT_WRITE`, `VERSION_CREATE`, `VERSION_READ`, `USER_READ` (from the server's `pats.rs`; PATs cannot hold `PAT_*`, `SESSION_*`, `USER_AUTH_WRITE`, `USER_DELETE`, `PERFORM_ANALYTICS`), 300 requests a minute, a unique user agent required, staging at `staging-api.modrinth.com`. Not read: M1 to M12 below.
- **P9** ADR 0151's pieces this plan reads when merged: `settings['msm.source']` (`app/src/renderer/src/bring-in/source-record.ts`, `SOURCE_SETTING`, B1243, merged), `bring-in/licences.ts` (words per family, B1253), the page model `whats-in-mod/model.ts` (B1248).
- **P10** Budgets: first paint 5,623,674 bytes after B1215 (stop line 5,767,168); renderer 22,390,537 at the last brief that reported it (stop line 22,858,956); `app.asar` 34,089,628 at B1205 (stop line 34,603,008); AI prompt 110,296 of 110,300 (B1215b); e2e 87 spec files, 90 after the three open plans. The open plans' unspent shares come first; ADR 0152 D17 has the arithmetic.

**Questions B1261 answers before the dialog relies on them** (from Modrinth's documentation and the open-source server `modrinth/code` `apps/labrinth`, read only; "(verify at implementation)" until answered): **M1** the route that checks a slug is free; **M2** the route that names the token's owner and its answer for a token without `USER_READ`; **M3** the values of `environment` and which a Fabric content jar, a data pack, a resource pack and a Paper plugin should send; **M4** whether one project may hold `fabric`, `datapack`, `minecraft` and `paper` versions, and how Modrinth then types the project; **M5** a data pack version's second file as `required-resource-pack` (`file_types`); **M6** the icon's largest size and kinds; **M7** a field for the AI disclosure in the project or version; **M8** how review is requested (`requested_status` or the site only); **M9** the largest file and request Modrinth accepts; **M10** the answer shapes and error codes of the five routes, as the stub will mirror them; **M11** Modrinth's game version names for 26.3 and 26.4 (`GET /v2/tag/game_version`) and loader names (`/v2/tag/loader`); **M12** whether `is_draft` is still read, and the project's status after creation.

## 2. Decisions and questions for the user

The decisions are ADR 0152 D1 to D17. Asked at the close with the checks (none blocks a wave):

1. One Modrinth project per mod, with a Fabric version, a data pack version and a Paper version side by side when the mod has them. Right?
2. A route Modrinth will not take in the same project gets its own project. Right?
3. MSM makes a new project as a draft and never submits it for review; you look at it on Modrinth and press Submit there. Right?
4. The version number you publish is written into your mod, so the jar says the same. Right?
5. **Fill it in for me** drafts the changelog and description; what is in the box is what is sent. Right?
6. Files from someone else's pack or mod that may not be shared need your tick "I have permission" before Publish. Right?
7. MSM asks every time whether AI made a large part of the mod, and refuses AI-made pictures for the icon and gallery (Modrinth's rule). Right?
8. MSM never removes or reorders anything already on your Modrinth project. Right?
9. Would you rather MSM also submitted the project for review (reserve B1273)?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, owner files complete, no loosened tests, `df -h` before building, no new dependency).

- **Read first:** root `CLAUDE.md`; ADR 0152 in full; ADR 0151 D3 and D13; ADR 0125 (the key card); ADR 0041 D1 (the key store); `app/CLAUDE.md`, `packages/interop/CLAUDE.md` and the scoped `CLAUDE.md` of the area; the last DEVLOG entry; section 7.
- **Who runs what:** every brief at the effort its heading names; a stuck brief is rerun at high effort.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, `docs/COVERAGE-AUDIT.md`, `docs/LIVE-VIEW-AUDIT.md`, `docs/ONE-MODE-AUDIT.md`, `docs/adr/`, the scoped `CLAUDE.md` files, this plan and every other open plan. Lines for them go in the report's "Notes for the plan".
- **Never talk to Modrinth in a test.** Unit tests inject the `fetch`; app and e2e tests use a local stub on `127.0.0.1` through `MSM_E2E_MODRINTH` (B1240's hook, honoured on loopback only) that records every request; `watchNetwork` fails a spec on any other request. No token, real or test, is committed; tests use made-up strings that do not start with `mrp_`. A staging run (`staging-api.modrinth.com`) happens only with the user's own staging token, on the user's word, by hand, and is reported, never automated.
- **The token never leaves main** (ADR 0152 D2, D13): not in a log line, an error, an IPC answer, the renderer, a dry run (only "ending …abcd"), a crash report, a test snapshot. Review refuses a diff that passes the token through any value the renderer can read. Every new main log line is checked by a test that a fake token never appears in the logged text.
- **Nothing sent without a press.** Each network call starts from a button the user pressed, named in the report with its button.
- **No version literal** outside `packages/targets` (`node tools/check-deps/index.ts`): game versions from `mcVersion`, loaders from MSM's own route table, project ids of dependencies from the targets' Modrinth URLs.
- **One undo step** for the version and licence written into `msm:mod` before a publish; nothing else a publish does changes the project except the record (`settings['msm.publish']`), written in the same session after the send as a second, labelled step ("Record the publish").
- **Live view (ADR 0119 D1):** the dialog's page step shows the description as Modrinth will draw it (MSM's Markdown view), the pictures at their sizes, and the version card as a preview of Modrinth's; the guide's limits say what differs from Modrinth's page.
- **Findable (ADR 0124 D15):** every new command, setting and guide page gets search words; B1268 adds the golden queries (written by hand).
- **Plain words:** British English, no ids in the default view, Modrinth's own names for its things (project, version, gallery, summary, description) in English; every new user-facing sentence listed in the report for B1268.
- **Budgets (ADR 0152 D17):**
  - **First paint:** each app brief measures before and after on its own base from an empty `app/out` (`pnpm --filter @msm/app build`, then `node tools/check-size/index.ts`). Shares: B1265 800 bytes (the palette lines, the File menu command, the lazy opener), B1262 200 (Try it's button is in Try it's lazy chunk; its command id only), every other brief 0. Stop line 5,767,168.
  - **Renderer (lazy only):** at most +30 KB in all: B1262 4 KB, B1264 6 KB, B1265 15 KB, B1266 3 KB, B1267 1 KB, B1268 and B1269 1 KB. Stop line 22,858,956. A brief that finds less room under the stop line than its share stops and reports.
  - **`app.asar`:** at most +45 KB in all (main's part: B1261 8 KB, B1263 7 KB; the rest the renderer's chunks). Stop line 34,603,008. B1268 builds `dist:dir` once and reports it.
  - **The AI prompt:** new lines fit 110,300 characters by rewording; a raise is the close's to record.
- **Gradle:** none in this plan.
- **Tests:** one case an `it`; no golden rewritten without the report naming why it moved.

## 4. Waves and the owner of each shared file

| Wave | Briefs (effort) | After | Notes |
|---|---|---|---|
| P0 | **B1261** the Modrinth write client and its facts (high) | at once | `@msm/interop` only; one export line in `modrinth/index.ts`. |
| P1 | **B1262** pictures for the page (medium) · **B1263** main: the token store and the publish channels (high) · **B1264** the publish plan (high) | B1261 merged; B1262 also after ADR 0150's wave C2 (B1228 holds `tryit/` files); B1263 also after ADR 0151's B1240 (I1) has merged and while no other brief holds `ipc.ts` (below) | B1264 owns `project-session.ts` for one public method. |
| P2 | **B1265** the Publish dialog and Settings > Modrinth (high) | P1 merged; and ADR 0151's I2 (B1244: `App.tsx`, `main/menu.ts`, `built-in-commands.ts`) merged and none of B1216, B1231, B1254 running; `SettingsDialog.tsx` not held by ADR 0151's B1257 or ADR 0153's B1282 | |
| P3 | **B1266** the drafts: changelog from history, description from What this mod does (medium) · **B1267** the checks: brought-in licences and AI (medium) | B1265 merged; B1266 also after ADR 0153's B1276 (H1) and ADR 0151's B1248 (I3) have merged; B1267 also after ADR 0151's B1253 (I4) | B1266 and B1267 add parts to B1265's step files by name (below); no shared file between them. |
| P4 | **B1268** e2e, guide, search, palette words, changelog (medium) · **B1269** the AI helper's words (medium) | P3 merged; and the 26.4 plan's M4, ADR 0150's C3 and ADR 0151's I5 merged; not while ADR 0153's B1283 or ADR 0154's B1295 runs | One-owner files across all plans. |
| P5 | **B1270** close (main session) | P4 | ADR 0152 accepted with findings; DESIGN's next section; this plan folded in and deleted. |
| Reserve | **B1271**, **B1272**, **B1273** (section 6) | | On the user's word. |

**Files this plan shares with other open plans.** HANDOFF names some files with one owner at a time across all plans. Whichever wave starts first with one of them holds it until that wave merges; the other waits (a brief that finds the file held stops before editing it and reports). The orchestrator records each handover in the section 7 of every plan concerned.

| File | 26.4 plan | ADR 0150's plan | ADR 0151's plan | ADR 0153's plan | ADR 0154's plan | This plan |
|---|---|---|---|---|---|---|
| `app/src/main/ipc.ts`, `app/src/preload/index.ts`, `app/src/shared/platform.ts`, `shared/ipc-channels.ts`, `shared/ipc-contract.ts`, `app/test/ipc-contract.test.ts` | done | done (B1221) | B1240 (I1), B1252 (I4, only if Play needs a field) | B1276 (H1) | B1294 (F3) | B1263 (P1) |
| `app/src/main/e2e-hooks.ts` | none | B1231 (C3, if any) | B1240 (I1: `MSM_E2E_MODRINTH`) | none | none | B1263 (P1: the same base for POST) |
| `app/src/renderer/src/App.tsx` | none | done (B1224) | B1244 (I2) | B1278 (H2) | B1291 (F2) | B1265 (P2: one lazy mount) |
| `app/src/main/menu.ts` | none | none | B1244 (I2) | B1278 (H2) | none | B1265 (P2: File > Export > **Publish to Modrinth…**) |
| `app/src/renderer/src/commands/built-in-commands.ts` | B1216 (M4) | B1231 (C3) | B1244, B1248 (I2, I3), B1254 (I5) | B1278 (H2), B1283 (H5) | B1291 (F2), B1295 (F4) | B1265 (P2), B1268 (P4) |
| `app/src/renderer/src/components/SettingsDialog.tsx`, `components/settings-catalogue.ts` | none | none | B1257 (I4b) | B1282 (H4) | none | B1265 (P2: the page **Modrinth**) |
| `app/src/renderer/src/session/project-session.ts` | none | none | none (B1246 reads) | B1277 (H2), B1279 (H3) | none | B1264 (P1: public `buildPack`) |
| `app/src/renderer/src/components/ExportFabricJarDialog.tsx` | none | done (B1225) | B1253 (I4: one line) | none | none | B1265 (P2: one button) |
| `app/src/renderer/src/tryit/TryItView.tsx` (or the toolbar file B1262 names) | none | B1228 (C2: Try it files it names) | none | none | none | B1262 (P1) |
| `app/src/renderer/src/components/ai-pictures/` (the PNG note on AI pictures) | none | none | none | none | none | B1267 (P3) |
| `packages/interop/src/modrinth/index.ts`, `packages/interop/src/index.ts` | done | done | done (B1239) | B1275 (H0: `src/index.ts` only) | none | B1261 (P0: export lines; the second of B1261 and B1275 to merge rebases) |
| `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `docs/guide/`, `docs/site/.vitepress/config.ts`, `CHANGELOG.md`, `packages/ai/src/prompt/` with its pinned hashes, `packages/ai/src/tools/`, `app/src/renderer/src/ai/tool-executor.ts` | B1216 (M4) | B1231, B1232 (C3) | B1254, B1255 (I5) | B1283 (H5) | B1295 (F4) | B1268, B1269 (P4) |

**ADR 0155's plan** ([`PLAN-export-bedrock.md`](PLAN-export-bedrock.md), Export to Bedrock, committed by another planner at `8b161a8f` while this plan was written) holds the same kind of files in its waves: `ipc.ts`, the preload and `shared/platform.ts` (B1311, X3), `App.tsx`, `main/menu.ts`, `commands/built-in-commands.ts` and `Toolbar.tsx` (B1312, X4), `session/plain-problems.ts` (B1317, X4), and the one-owner e2e, search, guide, changelog and AI files (B1315, B1316, X5), with plugin API 1.51.0 (B1302, X1; none of this plan's briefs touches `packages/plugin-api/`). The same rule applies: whichever wave starts first holds a file until it merges.

Owners within this plan:

| Shared file or folder | Owner |
|---|---|
| `packages/interop/src/modrinth/publish.ts`, `multipart.ts`, `write.ts` (new: the authenticated `POST` and `PATCH` with the injected `fetch`), `dependency-projects.ts` (new: a Modrinth project id from a CDN URL), the export lines in `modrinth/index.ts`, `packages/interop/test/modrinth/publish*.test.ts`, `multipart.test.ts` (new), `packages/interop/test/helpers/modrinth-stub.ts` (new: an in-memory stub of the five routes, also used by app tests), `docs/reference/spikes/b1261/README.md` (new: M1 to M12) | B1261 (P0) |
| `app/src/renderer/src/publish/pictures.ts` (new: candidates, scaling to Modrinth's sizes, PNG conversion), Try it's **Take a picture** (the button in the file the report names, saving into `.msm/pictures/` through the session's file system), the reader of the Play instance's `screenshots/` (a main helper in `app/src/main/platform/play-screenshots.ts`, new, exposed by B1263's channels: B1262 hands its function to B1263 by name), `app/test/publish/pictures.test.ts` (new) | B1262 (P1) |
| `app/src/main/publish/` (new, pure: `token-store.ts` over `createAiKeyStore`, `send.ts`, `plan-hash.ts`, `guards.ts`), `app/src/main/platform/publish.ts` (new), `ipc.ts`, `preload/index.ts`, `shared/platform.ts` (`PlatformAdapter.publish?`), `shared/publish.ts` (new: types), `shared/ipc-channels.ts`, `shared/ipc-contract.ts`, `main/e2e-hooks.ts` (the stub for POST), `app/test/main-publish*.test.ts` (new), `ipc-contract.test.ts` (samples) | B1263 (P1) |
| `app/src/renderer/src/publish/` (new, pure: `plan.ts`, `routes.ts`, `dependencies.ts`, `version.ts`, `record.ts`, `licence.ts`, `checks.ts`, `mod-element.ts`), `session/project-session.ts` (public `buildPack(pack)`, `buildPublishFiles(routes)`), `app/test/publish/` (new, but `pictures.test.ts`) | B1264 (P1) |
| `app/src/renderer/src/components/publish/` (new: `PublishDialog.tsx`, `open.ts`, `steps/WhereStep.tsx`, `WhatStep.tsx`, `PageStep.tsx`, `PicturesStep.tsx`, `VersionStep.tsx`, `CheckStep.tsx`, `SendStep.tsx`, `DoneStep.tsx`, `use-publish.ts`, `ModrinthTokenSection.tsx`, `publish-words.ts`), `App.tsx`, `main/menu.ts`, `commands/built-in-commands.ts` (two commands), `SettingsDialog.tsx` and `settings-catalogue.ts` (the page), `ExportFabricJarDialog.tsx` (one button), `app/test/components/publish/` (new) | B1265 (P2) |
| `app/src/renderer/src/publish/drafts/` (new: `changelog.ts`, `description.ts`), the two **Fill it in for me** buttons in `VersionStep.tsx` and `PageStep.tsx` (lines named in the report), their tests | B1266 (P3) |
| `app/src/renderer/src/publish/checks-licence.ts`, `checks-ai.ts` (new), their lines in `CheckStep.tsx`, `components/ai-pictures/` (the PNG note `msm-ai` on pictures saved from **Make with AI**, in the file the report names), their tests | B1267 (P3) |
| `app/e2e/publish-modrinth-path.spec.ts` (new), `app/e2e/helpers/modrinth-stub-server.ts` (new), `app/e2e/fixtures.ts` (only if needed), `app/test/search/golden-queries.json`, `commands/built-in-commands.ts` (sentences), `docs/guide/publish-to-modrinth.md` and `publish-to-modrinth-check.md` (new), `docs/guide/README.md`, `playing-and-testing.md` and `bring-in-a-pack-or-mod.md` (pointers), `docs/site/.vitepress/config.ts`, `CHANGELOG.md` `[Unreleased]` | B1268 (P4) |
| `packages/ai/src/prompt/` (`app-map.ts` and the topic file the words fit), `app/test/ai-prompt-truth*.test.ts` and the pinned hashes | B1269 (P4) |

## 5. The briefs

### B1261 The Modrinth write client and its facts (wave P0; high)

- **Purpose:** ADR 0152 D3, D8, D11, D13: the requests a publish sends, built by one pure function both the dry run and main use; M1 to M12 answered.
- **Read first:** section 1 (P3, P4, P8); `packages/interop/src/modrinth/api.ts`, `projects.ts`, `download.ts` with their tests; ADR 0152's Context; Modrinth's API documentation (`docs.modrinth.com/api/`) and the server's routes in `github.com/modrinth/code` (`apps/labrinth/src/routes/v2/` and `v3/`, read only, MIT or AGPL: read for facts, nothing copied).
- **Owner files:** the B1261 row of section 4.
- **Work:**
  - `docs/reference/spikes/b1261/README.md`: M1 to M12, each with its source (a documentation page or a file and line of the server at a named commit) and what the client does with it.
  - `multipart.ts`: `multipartBody(parts, boundary?)` writing `multipart/form-data` bytes (a JSON part, file parts with name, file name and media type), with a fixed boundary when given (for tests and the dry run's hash) and a random one otherwise; CRLF exact; names and file names checked (no quotes or line breaks).
  - `publish.ts`: `PublishPlan` (the project step: new with its `data` and icon, recorded or existing by id; the versions, each with `data`, files and file types; the gallery items; the slug), `publishRequests(plan)` → `PlannedRequest[]` (method, path, query, the JSON part's object, each file's part name, file name, size, SHA-512 and SHA-1, the body's length), `planHash(plan)` (SHA-256 over a canonical form: sorted JSON and each file's SHA-512), and `describeRequests` (the dry run's lines, the token never in them).
  - `write.ts`: `modrinthSend(requests, { fetch, token, base?, userAgent, onProgress, signal })` sending one at a time with the `Authorization` header and the user agent; answers checked field by field into `ModrinthPublishAnswer` (project id and slug, version ids, gallery results); errors as `ModrinthError` with new codes `unauthorised` (with the missing scope when Modrinth names it), `slug-taken`, `version-taken`, `file-refused` (Modrinth's reason in words), `not-a-member`; a 429 waits for `X-Ratelimit-Reset` (at most 60 s) once, then stops with a sentence; only `https://api.modrinth.com/v2/` or the loopback stub base; refuses more than 64 requests or 500 MB in all (verify at implementation from M9).
  - Reads with the token: `modrinthMe` (M2), `modrinthSlugFree` (M1), `modrinthOwnProject(idOrSlug)` (drafts included, with team members), `modrinthGameVersions`, `modrinthLoaders`, `modrinthCategories` (M11).
  - `dependency-projects.ts`: `modrinthProjectOfUrl(url)` (the segment after `/data/` on `cdn.modrinth.com`, else `null`), tested on both targets' `fabric.apiModrinth.url` and 26.3's `geckolib.url` read through `@msm/targets`.
  - `test/helpers/modrinth-stub.ts`: an in-memory stub of the routes with M10's answer shapes (made-up ids and names), recording every request, with switches for a taken slug, a 401 naming a scope, a 429 with a reset header and a refused file.
- **Exit criteria:** `pnpm --filter @msm/interop test` (the multipart bytes against a hand-written expected body; the requests of a new project with two versions and two pictures; a recorded project's new version; the hash stable across runs and changed by any byte of a file; every error code; the token absent from `describeRequests` and from every thrown message), `pnpm typecheck`, `pnpm lint`, `node tools/check-deps/index.ts`; `app.asar` share named.
- **Out of scope:** main and the renderer.

### B1262 Pictures for the page (wave P1; medium)

- **Purpose:** ADR 0152 D7: the icon and gallery candidates.
- **Read first:** P2, P7; `showcase/drawn-still.ts`; `tryit/TryItView.tsx` and `tryit/render/TryItCanvas.tsx`; how My things draws its stills (`components/home/MyThings.tsx`); `platform/play.ts` (the game folder).
- **Owner files:** the B1262 row of section 4 (after ADR 0150's C2 has merged: its B1228 holds Try it files).
- **Work:** Try it's **Take a picture** (a button in Try it's tool row and the key named in the report, not in first paint) saving the canvas at its size as a PNG into `.msm/pictures/<date>-<n>.png`, with a toast and **Show my pictures**; `publish/pictures.ts`: `pictureCandidates(session)` (Try it pictures, the stills of the mod's own things through `ownStill`, Play's screenshots through a main reader handed to B1263, a file from the computer), `fitForModrinth(png, { maxBytes: 5 MiB, icon? })` (scaled down and re-encoded; an icon square, size from B1261's M6), pure apart from the canvas; `app/src/main/platform/play-screenshots.ts` listing the managed instance's `screenshots/*.png` (real paths inside the game folder, newest 50, 16 MB a file) as a pure function B1263 exposes.
- **Exit criteria:** app tests (candidates from a made-up project and folder; a 9 MB picture fitted under 5 MiB; the icon square; a hostile screenshot path refused), `pnpm --filter @msm/app test`, typecheck, lint; `pnpm --filter @msm/app build` and check-size (first paint within 200 bytes; Try it's chunk growth reported).
- **Out of scope:** the dialog (B1265).

### B1263 Main: the token store and the publish channels (wave P1; high)

- **Purpose:** ADR 0152 D2, D8, D11, D13.
- **Read first:** section 3's token rule; P5; `app/src/main/ai/ai-key-store.ts` and its tests; `platform/` services with zod channels (`ipc.ts`); `main/e2e-hooks.ts` and B1240's `MSM_E2E_MODRINTH`; B1261's report.
- **Owner files:** the B1263 row of section 4 (after ADR 0151's B1240 has merged and while no other brief holds `ipc.ts`).
- **Work:**
  - `publish/token-store.ts`: `createAiKeyStore({ msmHome, safeStorage, fileName: 'modrinth-token.bin', logLabel: 'MSM Modrinth publishing' })` with a status that also carries the checked user name (kept in memory only).
  - `platform/publish.ts`: channels `msm:v1:publish:tokenStatus`, `setToken`, `clearToken`, `checkToken` (B1261's `modrinthMe`), `findProject`, `slugFree`, `gameVersions`, `loaders`, `categories`, `dryRun` (the plan and file bytes in, `describeRequests` and `planHash` out; the bytes kept in main under the hash for at most 30 minutes and 1 GB), `send` (only a hash `dryRun` answered in this run; progress pushed on `msm:v1:publish:progress`; `cancel` between requests), `screenshots` (B1262's reader); types in `shared/publish.ts`; the preload; `PlatformAdapter.publish?`.
  - Guards (`guards.ts`): addresses, sizes, counts, a plan whose files differ from the dry run's refused; the token read only inside `send` and the token checks.
  - `e2e-hooks.ts`: the publish client's base from `MSM_E2E_MODRINTH` (loopback only), with no token store (a fixed fake token in memory under e2e).
- **Exit criteria:** `app/test/main-publish*.test.ts` (each channel over B1261's stub; a send without a matching dry run refused; a changed file after the dry run refused; cancel between requests; a fake token never in any answer, error or log line captured by the test; the encryption-unavailable path), `ipc-contract.test.ts`, `pnpm --filter @msm/app test`, typecheck, lint, check-deps; build and check-size (first paint unchanged; main's sizes).
- **Out of scope:** the dialog (B1265).

### B1264 The publish plan (wave P1; high)

- **Purpose:** ADR 0152 D3 to D6, D10, D12 (the general checks): everything the dialog shows and sends, as pure code over the project, the targets and the built files.
- **Read first:** P1 to P3, P9; `packages/exporters/src/fabric-content-jar/index.ts` (options, `depends`, nesting); `export-paper-model.ts`; `session/project-session.ts` (`buildContentJar`, `#buildPack`, `buildPaperPlugin`); B1261's report.
- **Owner files:** the B1264 row of section 4.
- **Work:**
  - `routes.ts`: which routes a project can publish (D3's table), each with its loaders, file names (`<mod id>-<version>.jar`, `<mod id>-<version>-data-pack.zip`, `-resource-pack.zip`, `-paper.jar`), game versions (`mcVersion` of each target), and the reason a route is not offered in words.
  - `dependencies.ts`: Fabric API `required` and GeckoLib `embedded` or `required` from the facts through B1261's `modrinthProjectOfUrl`; none for packs and Paper; the runtime nested always (`separateRuntime` refused with D3's sentence).
  - `version.ts`: the last number from the record, the next patch, minor and major; semver checked loosely (Modrinth's "ideally"); taken numbers from the project's versions.
  - `mod-element.ts`: the `msm:mod` change (version, licence; created with the current `mod_id` and name when missing) as one `applyChangeset` item labelled "Set the version for Modrinth".
  - `record.ts`: `settings['msm.publish']` read with every field checked and written with sorted keys; `recordPublish(record, answer)`.
  - `licence.ts`: the `msm:mod` licence to Modrinth's `license_id` and `license_url`; the picker's list in words (MIT, Apache 2.0, LGPL 3.0, GPL 3.0, MPL 2.0, CC0, CC BY 4.0, CC BY-SA 4.0, All rights reserved as `LicenseRef-All-Rights-Reserved`, Something else).
  - `plan.ts`: `buildPublishPlan(input)` (the form, the record, the built files, the pictures) → B1261's `PublishPlan`; `checks.ts`: D12's blocking and saying checks but the licence-of-brought-in and AI ones (B1267).
  - `project-session.ts`: public `buildPack(pack)` over `#buildPack` and `buildPublishFiles(routes)` building each ticked route's bytes with its report.
- **Exit criteria:** `app/test/publish/` (routes for a blocks mod, a pack-only mod, a mob mod with GeckoLib on 26.3, the same mod on 26.4, a Paper-capable mod; dependencies; version numbers; the record round trip and a broken record; the `msm:mod` change as one undo step and created when missing with the same `fabric.mod.json` id; every check), `pnpm --filter @msm/app test`, typecheck, lint, check-deps; build and check-size.
- **Out of scope:** the dialog; the drafts (B1266); licence and AI checks (B1267).

### B1265 The Publish dialog and Settings > Modrinth (wave P2; high)

- **Purpose:** ADR 0152 D1, D2, D4 to D9 as the user meets them.
- **Read first:** section 3; B1262 to B1264 reports; `components/ai/AiKeySetup.tsx` and `AiSettingsSection.tsx` (the three-step card); `components/ui/DialogContent.tsx`; `copybuilding/Host.tsx` and `convertworld/open.ts` (lazy openers); `ExportFabricJarDialog.tsx`.
- **Owner files:** the B1265 row of section 4.
- **Work:** the lazy dialog with the steps **Where** (new project, my recorded project with **Find my project**, a project I already have), **What** (the routes ticked, each with what it holds and why one is not offered), **Page** (title, slug with **Check the name**, summary, description with a Markdown view as Modrinth draws it, categories with **Choose categories**, licence, links under More options), **Pictures** (icon, gallery picks with titles, the first featured), **Version** (number with the bump buttons, type under More options, **What changed**), **Check** (B1264's checks; blocks, ticks and lines), **What will be sent** (B1263's dry run, **Save this list**), **Publish** (progress, **Stop**), **Done** (links, **Open on Modrinth**, the review sentence for a new project); the record written after a send as its own undo step, and the history's published point through ADR 0153's `markPublished` (B1277) when it has merged (else B1266 adds the call); Settings' page **Modrinth** (the token card: where to make a token, the six scopes in words, **Save and check**, the user name, **Forget my token**); File > Export > **Publish to Modrinth…**; palette commands `publishToModrinth` and `modrinthToken`; the Fabric jar dialog's **Publish to Modrinth…** button; Escape and focus as `DialogRoot` does.
- **Exit criteria:** app tests over a stubbed `window.msm.publish` (each step; nothing sent before Publish; Publish disabled until the dry run is fresh; an edit after the dry run makes it stale; the token's tail only; every refusal's words), `pnpm --filter @msm/app test`, typecheck, lint; build and check-size (first paint within 800 bytes; the dialog's chunks within 15 KB).
- **Out of scope:** the drafts (B1266) and the licence and AI checks (B1267), which add their parts here.

### B1266 The drafts: changelog and description (wave P3; medium)

- **Purpose:** ADR 0152 D5 and D6's **Fill it in for me**.
- **Read first:** ADR 0153 D3, D5 and D7; B1276's channels and B1274's `history/diff.ts`; ADR 0151 B1248's `whats-in-mod/model.ts`; B1264's `record.ts`.
- **Owner files:** the B1266 row of section 4 (after ADR 0153's B1276 and ADR 0151's B1248 have merged).
- **Work:** `drafts/changelog.ts` (the points since the last "Published" point, their names and labels, and the added, changed and removed things between that point and now, as Markdown grouped Added, Changed, Removed, in plain sentences with things' names; without history, from the record's list of things); `drafts/description.ts` (from the page model: what the mod adds by group with names, how to get them where the model says, the Minecraft versions, Fabric API when needed, credit lines for brought-in content that asks for it, "Made with MCSuperMods."); the two buttons, which replace an empty box and ask before replacing words the user wrote.
- **Exit criteria:** app tests (a history with three points and a publish, a project with no history, a brought-in pack's credit line, a mod with nothing to list), `pnpm --filter @msm/app test`, typecheck, lint; check-size.
- **Out of scope:** sending (B1265).

### B1267 The checks: brought-in licences and AI (wave P3; medium)

- **Purpose:** ADR 0152 D12's licence and AI checks; D15.
- **Read first:** ADR 0151 D13; B1243's `source-record.ts`, B1253's `bring-in/licences.ts`; ADR 0093 (AI pictures) and `components/ai-pictures/`; ADR 0135 D8 (Blockloom's PNG note) and `packages/plugins/library/src/art/blockloom/style.ts`; Modrinth's content rules section 6.
- **Owner files:** the B1267 row of section 4 (after ADR 0151's B1253 has merged).
- **Work:** `checks-licence.ts` (the source record's family: not shareable needs the tick, credit adds the line, open says nothing); `checks-ai.ts` (the question with hints: history's points labelled from the AI helper's Apply, pictures carrying the new `msm-ai` note; a picked icon or gallery picture with the note refused, quoting Modrinth's rule; the answer into the disclosure field if B1261's M7 found one, else the done step's sentence); the PNG note written on pictures saved from **Make with AI** from now on (a `tEXt` entry `msm-ai` with the service's name and the date; the reader shared with the check); their lines in `CheckStep.tsx`.
- **Exit criteria:** app tests (each licence family; the tick enabling Publish; the AI hints from a made-up history and a noted picture; a noted picture refused for the gallery; a Blockloom picture not flagged), `pnpm --filter @msm/app test`, typecheck, lint; check-size.
- **Out of scope:** blocking an export (never: this is publishing only).

### B1268 e2e, guide, search, palette words and changelog (wave P4; medium)

- **Purpose:** the batch proven end to end and findable.
- **Read first:** section 3; every brief's notes (section 7); `app/e2e/search-path.spec.ts` (`watchNetwork`), `ai-path.spec.ts` (main-side fakes); `docs/guide/ai-helper.md` (the key card's words).
- **Owner files:** the B1268 row of section 4.
- **Work:** `publish-modrinth-path` over a copy of a library example and a local stub server (`app/e2e/helpers/modrinth-stub-server.ts` on `127.0.0.1`, recording requests to a file the spec reads) through `MSM_E2E_MODRINTH`, with `watchNetwork`: Settings > Modrinth, a token saved and checked (the stub's user name; only the tail shown); File > Export > Publish to Modrinth…; a new project with a slug checked, two routes, a picture taken in Try it and one of the mod's stills, the version and a changelog filled in; the dry run's lines; the stub's recorded requests equal to the dry run's (bodies' hashes); nothing reached the stub before Publish; the done step's links; the record in `msm.project.json`; a second publish as a new version of the recorded project with the next number; a taken slug and a 401 naming a scope in words. Guide `publish-to-modrinth.md` (the token, the routes, where it goes, version and changelog, the page, pictures, the dry run, after publishing, Modrinth's rules in words, limits) and `publish-to-modrinth-check.md` (the user's first real publish, step by step, with what to look at on Modrinth); sidebar entries; search words and at least ten golden queries; the palette's sentences; `CHANGELOG.md` `[Unreleased]`.
- **Exit criteria:** the new spec green three runs in a row under `xvfb-run -a` and the whole suite once; `pnpm build`, `dist:dir`, check-size with `app.asar`; the golden first rates in the report, not lower.
- **Out of scope:** the AI helper (B1269).

### B1269 The AI helper's words (wave P4; medium)

- **Purpose:** ADR 0152 D16.
- **Read first:** `packages/ai/src/prompt/` (`app-map.ts`), `app/test/ai-prompt-truth*.test.ts`; ADR 0125 D7.
- **Owner files:** the B1269 row of section 4.
- **Work:** the words for the door, the token page and what the helper must not do (never publish, never ask for or read the token, point to the dialog), fitted into 110,300 characters by rewording; the truth tests pinned to the dialog's labels.
- **Exit criteria:** `pnpm --filter @msm/ai test`, the truth tests, `pnpm --filter @msm/app test`; the prompt's length in the report.
- **Out of scope:** a tool that sends (never).

### B1270 Close (wave P5; main session)

ADR 0152 accepted with findings (each decision as built, M1 to M12 as answered, budgets, findings, the vetoable defaults and the questions); ADR 0151 D13's sentence amended as ADR 0152 D15 says; DESIGN's next free section "Publish to Modrinth" and its count in `docs/CLAUDE.md`; this plan folded into the ADR and deleted; ROADMAP ticked with a Milestone Log row; `docs/LIVE-VIEW-AUDIT.md` (the page step's views); HANDOFF's "Waiting on the user" item with section 2's questions and the checks (the user's own token saved and checked; a first real publish to a draft project and its page looked at on Modrinth; a second version; nothing sent before Publish); root and scoped `CLAUDE.md` status lines; then the release cut after the open plans'.

## 6. Reserves

- **B1271** A modpack project: the Modpack Studio's `.mrpack` published as a Modrinth modpack (its members as dependencies by their pinned versions), on the user's word.
- **B1272** CurseForge with the user's own API token (its upload API; after reading CurseForge's terms for third-party tools), on the user's word.
- **B1273** Change an existing project's page from MSM (summary, description, links, icon), reorder or remove gallery pictures, and submit for review, each with its own dry run; on the user's word (section 2 question 9).

## 7. Notes from implementation

- **Planning (orchestrator, 2026-12-10).** Modrinth's documentation was read for the create-project, create-version and gallery routes, authentication, limits and content rules; the server's open source for the PAT scopes (`apps/labrinth/src/models/v3/pats.rs`). No account was used and nothing was sent. The content rules matter as much as the routes: an honest description, the right to share every part, dependencies on each version, and the generative AI rules (disclosure; no mostly-AI projects in public; no AI-made icons or gallery pictures), which is why the check step asks about AI and the licence of brought-in content. The project ids of Fabric API (`P7dR8mSH`) and GeckoLib (`8BmcQJ2H`) are already in the targets' download URLs, so no target fact is added. Budgets are tight across the six open plans (ADR 0152 D17); the shares here are small on purpose.
- **ADR 0156 (orchestrator, 2026-12-10; Proposed, ADR 0151's wave I1b).** ADR 0151's **B1242c** holds `session/project-session.ts` (elements and problems keyed by id and kind) before this plan's B1264; if B1264 starts first, B1242c waits for it to merge. The publish plan's checks that look up an element by id pass its kind (`ElementRef`, `findElement(project, id, kind)`).
- Briefs add their notes here through the orchestrator.
