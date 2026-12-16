# ADR 0152: Publish to Modrinth: one door that uploads the user's mod as a new Modrinth project or a new version of one, with the user's own token, after a dry run that shows exactly what will be sent

Drafted by the orchestrator on 2026-12-10, while three plans are open: the Minecraft 26.4 release ([ADR 0149](0149-minecraft-26-4-release.md)), Change anything in Minecraft ([ADR 0150](0150-change-anything-in-minecraft.md)) and Bring in a pack or mod ([ADR 0151](0151-bring-in-a-pack-or-mod.md)), with a fourth planned by another planner the same day ([ADR 0155](0155-export-to-bedrock.md), Export to Bedrock, `PLAN-export-bedrock.md`, briefs B1300 to B1319, reserves B1320 to B1329). The user asked the same day to "do all" of a list that included publishing to Modrinth from the app. The plan was `docs/PLAN-publish-modrinth.md` (briefs B1261 to B1270; reserves B1271 to B1273), folded into "Close (B1270)" and deleted at the close. Two sibling ADRs were drafted with it: [ADR 0153](0153-project-history.md) (project history, whose points draft the changelog) and [ADR 0154](0154-datapack-performance-check.md).

**Status: Accepted with findings at close B1270 (2026-12-11).** Each decision as built, M1 to M12 as answered, budgets, findings F1 to F12, the vetoable defaults and the user's questions are in "Close (B1270)" below; the plan is folded in there and deleted. [ADR 0151](0151-bring-in-a-pack-or-mod.md) D13 is amended as D15 says.

## Context

**What exists to build on** (read at `eee92840`):

- **Exports to bytes.** The session builds every route in memory: `buildContentJar(options)` (the Fabric mod jar, `msm_runtime` nested by default, GeckoLib nested or depended on, `fabric.mod.json` `depends` on Fabric API, [ADR 0026](0026-fabric-content-jar.md), [ADR 0072](0072-vanilla-model-renderer.md) D5), `buildPaperPlugin()` ([ADR 0134](0134-paper-server-plugins.md)), and the private `#buildPack(pack)` for the data pack and the resource pack (`app/src/renderer/src/session/project-session.ts`). **Share my mod** is the jar with its defaults ([ADR 0083](0083-very-easy-mode.md) D4).
- **The mod's own facts.** The kind `msm:mod` (`packages/schemas/mcdoc/msm/mod.mcdoc`, lowered by `packages/plugins/blocks-items/src/lowering/mod.ts`) holds `mod_id`, `version`, `name`, `description`, `authors` and `licence` (an SPDX id, written as Fabric's `license`); a project without one exports `defaultFabricModJson` with `DEFAULT_MOD_VERSION`. The pack picture is `assets/<ns>/pack.png` (Pack settings).
- **Target facts for Modrinth.** Each target's `fabric.apiModrinth` (`ModrinthFileFacts`: the Fabric API file on `cdn.modrinth.com/data/P7dR8mSH/…`) and `geckolib` (`url` on `cdn.modrinth.com/data/8BmcQJ2H/…`, `modrinthVersionId`) already name the two Modrinth projects a mod depends on; `mcVersion` names the game version; `paper` exists on 26.3 only.
- **Modrinth reads.** `@msm/interop` `modrinth/` (B1239): `api.ts` (one injected `GET`, `MODRINTH_API_HOST`, `MODRINTH_CDN_HOST`, `ModrinthError` with codes, `modrinthAddressAllowed` with the e2e stub base on loopback only), `search.ts`, `projects.ts`, `download.ts`, `licences.ts` (SPDX ids to families), `resolve.ts`, `updates.ts` (`MODRINTH_USER_AGENT`, the app's generic user agent). Nothing writes to Modrinth.
- **A secret kept by main.** `app/src/main/ai/ai-key-store.ts` `createAiKeyStore({ msmHome, safeStorage, fileName?, logLabel? })`: `safeStorage`'s asynchronous API, a file under `<msmHome>`, the renderer sees only whether a key is set and its last four characters, never logged; AI pictures already keep their own keys through `fileName` ([ADR 0093](0093-ai-pictures.md)). The key card's three steps with **Save and check** ([ADR 0125](0125-ai-helper-clarity.md)).
- **Licences and credit.** [ADR 0151](0151-bring-in-a-pack-or-mod.md) D13: `settings['msm.source']` records brought-in content with its licence; every export and share warns when the licence does not allow sharing or asks for credit; "MSM never uploads anything". This ADR changes that last sentence (D15).
- **Pictures of the mod.** Try it draws the mod live ([ADR 0085](0085-try-it-in-app-test-area.md)); Home's My things and the Showcase draw stills from a project's lowered files (`app/src/renderer/src/showcase/drawn-still.ts`); Play runs the mod in MSM's managed instance, whose `screenshots/` folder holds the user's own F2 pictures.
- **Project history** ([ADR 0153](0153-project-history.md), proposed beside this one): save points with labels, named points, compare, a point marked when something is published.

**Modrinth's API v2** (read on 2026-12-10 from `docs.modrinth.com/api/` and the open-source server's scope list; no account was used and nothing was sent):

- **Authentication:** a personal access token (PAT, made at `modrinth.com/settings/pats`, starting `mrp_` in the docs' example) in the `Authorization` header; each route needs a scope: `PROJECT_CREATE`, `PROJECT_READ`, `PROJECT_WRITE`, `VERSION_CREATE`, `VERSION_READ`, `USER_READ` among them; PATs cannot hold the PAT, session and account-deletion scopes. A wrong scope answers 401.
- **Create a project:** `POST /v2/project`, `multipart/form-data` with a `data` JSON part (`slug` matching `^[\w!@$()`.+,"\-']{3,64}$`, `title`, `description` (one or two sentences), `body` (Markdown), `categories`, `additional_categories`, `license_id` (SPDX), `license_url`, `project_type` (`mod` or `modpack`), `issues_url`, `source_url`, `wiki_url`, `discord_url`, `donation_urls`, `client_side` and `server_side` deprecated for `environment`, `is_draft` "deprecated, always mark this as true", `initial_versions` and `gallery_items` deprecated in favour of separate uploads) and an optional `icon` part (png, jpg, gif, webp and others). A project without versions cannot be submitted for review.
- **Create a version:** `POST /v2/version`, multipart: `data` (`project_id`, `name`, `version_number`, `changelog`, `dependencies` of `{ version_id?, project_id?, file_name?, dependency_type: required | optional | incompatible | embedded }`, `game_versions`, `version_type` `release | beta | alpha`, `loaders` (`minecraft` for resource packs), `featured`, `status`, `requested_status`, `file_parts`, `primary_file`, `file_types` (a part to `required-resource-pack` and others), `environment`) and one part per file (`.jar`, `.zip`, `.mrpack`, `.litemod`); a version needs at least one file unless it is a draft; files are validated as a mod, pack or modpack.
- **Gallery:** `POST /v2/project/{id|slug}/gallery?ext=png&featured=…&title=…&description=…&ordering=…` with the picture as the body, at most 5 MiB, scope `PROJECT_WRITE`, 204 on success.
- **Limits and manners:** 300 requests a minute per IP with or without a token (`X-Ratelimit-Limit`, `-Remaining`, `-Reset`); a unique user agent is required; staging at `staging-api.modrinth.com`.
- **Content rules** (`modrinth.com/legal/rules`): an honest description of what the project adds; the uploader must have the right to share every part; no reupload of another's content without permission; every dependency named on each version; unrelated things as separate projects; projects must disclose substantial generative AI use, may not be published publicly when mostly AI output, and icons and gallery pictures may not be made or derived from generative AI output.

Not read when drafted; each was "(verify at implementation)" and answered by the first brief (B1261) from the docs and the server's open source: the slug check route; the user route that answers the token's owner; the values of `environment`; whether one project may hold Fabric, data pack, resource pack and Paper versions side by side and how Modrinth then types it; the icon's largest size; whether the API has a field for the AI disclosure; how review is requested.

## Decision

### D1. One door, on the user's click only

**Publish to Modrinth…** (File menu under Export, the palette, search, and a button on the Fabric jar export's card) opens one dialog. Nothing is sent to Modrinth until the user presses a button that says what it sends: **Check my token**, **Find my project**, **Publish**. Opening the dialog, filling it and the dry run send nothing.

### D2. The user's own token, kept like the AI key

The token is the user's own Modrinth personal access token. Settings gains the page **Modrinth** with the same three-step card as the AI key ([ADR 0125](0125-ai-helper-clarity.md)): where to make a token on Modrinth's site (opened in the browser), the scopes to tick in words (create projects, read projects, change projects, create versions, read versions, read your account), and **Save and check**. Main keeps it through `createAiKeyStore({ fileName: 'modrinth-token.bin', logLabel: 'MSM Modrinth publishing' })`: encrypted with `safeStorage`, never in `settings.json` or a project, never sent to the renderer (only "set" and its last four characters), never logged, never in an error message, never sent anywhere but `api.modrinth.com` (or the e2e stub on this machine). **Check my token** asks Modrinth who the token belongs to and shows the user name. **Forget my token** deletes the file.

### D3. What is published: one Modrinth project for one mod, one version per route

A mod published from MSM is one Modrinth project. Each publish makes one Modrinth version for each route the user ticks, all with the same version number and changelog:

| Route | When offered | File | Loaders | Dependencies |
|---|---|---|---|---|
| **Fabric mod** | always | the content jar, runtime nested | `fabric` | Fabric API `required`; GeckoLib `embedded` when nested, `required` when not; MCSuperMods' runtime is nested, never a dependency |
| **Data pack** | the mod has data a vanilla data pack can hold | the data pack zip, with the resource pack zip as a second file typed `required-resource-pack` when the mod has assets | `datapack` | none |
| **Resource pack** | the mod has only pictures, sounds, models and words | the resource pack zip | `minecraft` | none |
| **Paper plugin** | the target has Paper facts | the Paper plugin jar | `paper` | none |
| **NeoForge mod** (added by [ADR 0159](0159-neoforge.md) D6, B1415) | the target has NeoForge facts; ticked when the mod's loaders include NeoForge (the Fabric route then only when they include Fabric) | the NeoForge content jar, runtime nested, `<mod id>-<version>+neoforge.jar` | `neoforge` | GeckoLib `embedded` when nested, read from the jar's `neoforge.mods.toml` and `META-INF/jarjar/`; NeoForge itself is the loader |

Game versions are the target's `mcVersion` (each of the project's targets, one version each when the mod targets two), checked against Modrinth's game version list on the press. The Modrinth project ids of Fabric API and GeckoLib are read from the target's existing Modrinth facts (`fabric.apiModrinth.url`, `geckolib.url`) by one pure helper; no new fact and no plugin API change. **Separate runtime and GeckoLib (for modpacks)** is not offered for publishing: "Players could not find MCSuperMods' runtime on Modrinth, so it goes inside your mod." The routes' exporters run with their usual checks: an error that blocks an export blocks the publish; vanilla pack safety ([ADR 0066](0066-vanilla-pack-safety.md)) leaves out what a pack cannot hold, said on the card. Whether Modrinth takes all four routes in one project is B1261's question; a route it refuses becomes its own project, said in words (vetoable default 2).

### D4. Where it goes

The dialog's first step asks once per mod:

- **A new project on Modrinth:** the title (the mod's name), the slug (from the name, checked free on the press of **Check the name**), the summary, the description, categories, the licence and links (D6). MSM creates it as a draft (`is_draft: true`), then uploads the versions, the icon and the pictures. MSM never submits a project for review: the done step opens the project's page on Modrinth with one sentence, "Look at your project's page, then press Submit for review on Modrinth." (vetoable default 3).
- **A new version of my project:** the project MSM recorded for this mod (D10), read on the press of **Find my project** with the token (drafts too); MSM checks the token's owner is a member of the project's team, and refuses in words otherwise.
- **A project I already have:** a Modrinth link or slug pasted, read and checked the same way, then recorded.

### D5. The version number and the changelog

**Version** shows the last published number and suggests the next (a patch bump; **Bigger change** and **New features** for the minor and major bumps), checked against the project's existing versions on the press. The number is written into the mod's `msm:mod` element (created with the mod's current id when the project has none, so `fabric.mod.json` keeps its id) as one undo step before anything is built, so the jar says the version Modrinth shows. **Version type** (release, beta, alpha) is under More options, release by default.

**What changed** is a text box the user owns. **Fill it in for me** drafts it from the project's history ([ADR 0153](0153-project-history.md)): the named points and the labels of the automatic points since the last published point, and the things added, changed and removed between that point and now, in plain sentences grouped as Added, Changed and Removed. Without history (a mod published before ADR 0153, or history turned off) the draft is made from the things in the mod compared with the record's list of what the last publish held (D10). The user edits the text; MSM sends exactly what the box holds.

### D6. The page: summary, description, categories, licence, links

- **Summary:** the `msm:mod` description, else one sentence the user writes (Modrinth asks for one or two sentences that do not repeat the title).
- **Description:** **Fill it in for me** drafts Markdown from the page **What this mod does** ([ADR 0151](0151-bring-in-a-pack-or-mod.md) D8): what it adds (blocks, items, mobs, world generation) by name, how to get them, what needs Fabric API, which Minecraft versions, and a line "Made with MCSuperMods." The user edits it; Modrinth's rule that the description says honestly what the project adds is quoted beside the box.
- **Categories:** Modrinth's category list read on the press of **Choose categories** (no list is vendored), with MSM's suggestion from what the mod holds (mobs, world generation, decoration, equipment, food, magic, adventure, utility) ticked for the user to change.
- **Licence:** the `msm:mod` licence (an SPDX id) in words; when there is none, a picker of common open licences in words with **All rights reserved** and **Something else** (an SPDX id and a link), written back into `msm:mod` in the same undo step as the version.
- **Links:** source, issues, wiki and Discord, all optional, under More options.

### D7. Pictures: the icon and the gallery

- **Icon:** the mod's pack picture (`assets/<ns>/pack.png`), else one picked from the gallery candidates or a file; scaled down by MSM to Modrinth's size (256 KiB, B1261's M6; cut square by `fitForModrinth`).
- **Gallery:** the user picks any number (each at most 5 MiB, MSM converts and scales to fit) from: **Pictures from Try it** (a new **Take a picture** in Try it saves the view as a PNG into `.msm/pictures/`, MSM's own folder, never exported), **Pictures of my things** (the stills My things draws for the mod's own things), **Screenshots from Play** (the managed instance's `screenshots/` folder, read-only) and **A picture from my computer**. Each gets a title and description; the first is featured. For an existing project, the chosen pictures are added to its gallery; MSM never removes or reorders a gallery picture (reserve B1273).

### D8. The dry run: exactly what will be sent

The last step before Publish, **What will be sent**, is built by the same pure function main uses to send (D11): every request in order with its method and address, the `data` JSON of each multipart request as it will be sent (pretty, sorted), each file's name, size and SHA-512, each picture with its size and query values, and the token shown only as "Your token (ending …abcd)". **Save this list** writes it to a text file the user picks. **Publish** sends that list and nothing else: main sends only a plan whose hash equals the hash of the dry run the user saw; any change to the mod, the form or the files after the dry run makes a new dry run before Publish is enabled again.

### D9. While sending, and after

Progress per request in words ("Uploading the Fabric mod, 2.1 MB…"), **Stop** between requests (a request already sent is not taken back: the done step says what reached Modrinth). Requests stay well under Modrinth's limit (one at a time; a 429 waits the time Modrinth names and says so). Errors are Modrinth's answers in plain sentences (a taken slug, a missing scope with the scope named, a refused file with Modrinth's reason, a game version Modrinth does not list). The done step lists what was made with links (the project, each version) and **Open on Modrinth**.

### D10. The record of where it went

`settings['msm.publish']` in the project (JSON, sorted keys, saved like every setting) holds, per site, `modrinth: { projectId, slug, title, versions: [{ id, number, route, gameVersions, publishedAt, files: [{ name, sha512 }] }] }` and, for D5's fallback, the ids of the things the last publish held. It holds no token and nothing about the user's account but the project's id and slug. It is read and written by one pure module with every field checked; a hand-edited or broken record is ignored with one sentence and offered **Forget this record**. A publish also marks a history point "Published <version> to Modrinth" ([ADR 0153](0153-project-history.md) D4).

### D11. Main sends; the renderer plans

The renderer builds the files (the session's build methods, a new public `buildPack(pack)` beside `buildContentJar`) and the plan (pure, `app/src/renderer/src/publish/`). Main receives the plan and the file bytes over zod-checked channels, turns them into requests with `@msm/interop` `modrinth/publish.ts` (pure: the multipart body written by MSM's own small writer, no new dependency), adds the token, and sends them with the app's generic user agent through Node's `fetch`. Only `https://api.modrinth.com/v2/` is ever written to; the e2e stub's loopback base (`MSM_E2E_MODRINTH`, B1240) is the only other address, honoured only on this machine. Tests run against a local stub only; no test, CI job or e2e spec talks to Modrinth.

### D12. Checks before publishing

Shown on the check step, each in one sentence, before the dry run:

- **Blocks:** an export error in a ticked route; no licence chosen; a version number already on the project; a picture over 5 MiB that cannot be made smaller; no file in a ticked route; a game version Modrinth does not list.
- **Asks to confirm (a tick box, then Publish is enabled):** the mod holds brought-in content ([ADR 0151](0151-bring-in-a-pack-or-mod.md) D13) whose licence does not allow sharing (all rights reserved, no licence, the author's own terms, no derivatives): "This mod holds files from <name> by <author> (<licence>). Modrinth's rules say you must have the right to share everything you upload." with **I have <author>'s permission to share this**; a licence that asks for credit or the same licence: the credit line is added to the description draft and said.
- **AI:** Modrinth asks projects to disclose substantial use of generative AI, forbids publishing mostly AI-made projects publicly, and forbids AI-made icons and gallery pictures. The check step asks "Did AI make a large part of this mod?" with what MSM knows ticked as a hint: changes the AI helper applied (history's AI points, [ADR 0153](0153-project-history.md) D4) and pictures made with **Make with AI** (from now on marked in the picture's PNG note, as Blockloom marks its own, [ADR 0135](0135-blockloom-block-pictures.md) D8). The answer goes into Modrinth's disclosure field when the API has one (B1261's M7: no v2 body sets it), else the done step says where to tick it on Modrinth's page. A gallery picture or icon MSM knows was made with AI is refused for the gallery with Modrinth's rule quoted. Blockloom's drawings are MSM's own procedural pictures, not generative AI, and are not flagged.
- **Says:** what vanilla pack safety left out of the data pack; the Fabric API dependency; that the project starts as a draft.

### D13. Safety

The token never leaves main (D2). The renderer never holds a request with the token in it. Main refuses a plan whose files are not the ones the dry run hashed, an address that is not Modrinth's (or the loopback stub's), a body over 500 MB in all (Modrinth documents no limit, M9; a staging run settles it, F3), and more than 64 requests in one publish. Nothing about the user's computer, other projects or Minecraft goes into a request: only the mod's built files, the pictures the user picked and the words in the form. Minecraft's own files are never uploaded (vanilla pack safety and [ADR 0150](0150-change-anything-in-minecraft.md)'s rules already keep them out of exports; a test pins that a publish holds no file the exporters would not write).

### D14. No plugin API change

Everything is host code: `@msm/interop` `modrinth/` (the write half), main's token store and channels, the renderer's `publish/` and dialog. No `TargetFacts` member is added (D3 reads the Modrinth URLs targets already have).

### D15. ADR 0151 D13 amended

ADR 0151 D13's "MSM never uploads anything" becomes: MSM uploads only through **Publish to Modrinth**, only on the user's press, with the user's own token, and only the mod's built files and the pictures and words the user chose. The library, examples, fixtures and community repository still never hold brought-in content.

### D16. Findable and explained

Search finds **Publish to Modrinth** ("publish my mod", "upload to modrinth", "share my mod online", "modrinth token", "new version on modrinth"); the Settings page is in the settings catalogue. The AI helper knows the door in words (fitted into 110,300 characters by rewording) and never publishes, never reads the token, and has no tool that sends anything. The guide gains `publish-to-modrinth.md` and a check page `publish-to-modrinth-check.md` (the user's first real publish, step by step).

### D17. Budgets

- **First paint:** at most +1,000 bytes (the palette lines, the File menu's command id, the lazy opener); the dialog, the Settings page and the planner lazy. Stop line 5,767,168.
- **Renderer (lazy only):** at most +30 KB. With the 26.4, ADR 0150 and ADR 0151 plans' shares spent in full, about 100 KB stays under the stop line 22,858,956 on the last measured base (22,390,537); ADRs 0153 and 0154 take 40 KB and 25 KB, and [ADR 0155](0155-export-to-bedrock.md) (Export to Bedrock, planned the same day by another planner) asks 95 KB. If every share of the seven open plans were spent in full, the renderer would pass its stop line by about 90 KB and `app.asar` by about 140 KB. Shares are ceilings and the briefs so far have spent less than theirs; each brief measures on its own base, and a brief that finds less room under a stop line than its share stops and reports. The orchestrator then names a brief that wins room back or asks the user about the stop line; no brief raises a stop line.
- **`app.asar`:** at most +45 KB (main's write client, the token store and channels, and the renderer's chunks). Stop line 34,603,008.
- **The AI prompt:** 110,300 characters, by rewording.
- **e2e:** one spec file.

### Vetoable defaults

1. One Modrinth project per mod, one version per route each time; the routes are ticked by what the mod holds (D3).
2. A route Modrinth will not take in the same project is offered as its own project (D3; B1261 finds out).
3. A new project is made as a draft and MSM never submits it for review; the user looks at the page and submits it on Modrinth (D4).
4. The version number is written into the mod, so the jar shows it (D5).
5. **Fill it in for me** drafts the changelog from the history and the description from What this mod does; the user's text is what is sent (D5, D6).
6. Brought-in content that may not be shared needs a tick "I have permission" before Publish; a warning alone is not enough when publishing (D12).
7. The AI question is asked every time, with MSM's hints; AI-made pictures are refused for the icon and gallery (D12).
8. MSM never removes or reorders anything already on a Modrinth project (D7).

## Consequences

- A mod made in MSM can be on Modrinth in one dialog, with its dependencies, versions, licence, pictures and changelog right, and the user sees every byte that leaves the computer before it goes.
- MSM writes to an outside service for the first time; the write client, the token store and the dry run's hash check carry that weight, and the tests never touch Modrinth.
- The project file gains one setting (`msm.publish`); history gains a point kind; ADR 0151 D13's "never uploads" sentence is amended (D15).
- Left for later: a modpack project from the Modpack Studio (reserve B1271), CurseForge with the user's own token (reserve B1272), changing an existing project's page and gallery and submitting for review from MSM (reserve B1273).

## Close (B1270)

Closed by the orchestrator on 2026-12-11 at `2bd2f7ee`, docs only. Waves P0 to P4 ran on 2026-12-10 and 2026-12-11 beside six other plans; the files shared with them (`ipc.ts`, `ipc-channels.ts`, `project-session.ts`, `App.tsx`, `built-in-commands.ts`, the specs, the golden queries, the prompt, `CHANGELOG.md`) were held in turn as the plan's section 4 said. The reserves **B1271** to **B1273** were not run (below). The Pictures step's thumbnails were blank in the built app until B1268 (F1). Releases: **1.5.34** (published 2026-12-11) carries the token, the dialog and **Fill it in for me**; **1.5.35** (cut 2026-12-11) the checks; B1268's guide, search words and the pictures' fix and B1269's words ship in the next version, not cut at this close.

### What shipped, by brief

| Brief | Wave | Commit | What |
|---|---|---|---|
| Planning | | `6afc8333` | This ADR proposed with ADRs 0153 and 0154, the plan, ROADMAP section, HANDOFF state line |
| B1261 | P0 | `f4526938` | The write client: `@msm/interop` `modrinth/multipart.ts`, `publish.ts` (`publishRequests`, `planHash`, `describeRequests`), `write.ts` (`modrinthSend` and the reads), `dependency-projects.ts`; the stub `test/helpers/modrinth-stub.ts`; M1 to M12 in `docs/reference/spikes/b1261/` |
| (fix) | | `93be108c` | Bring in's online failures narrowed to the reading codes beside the publish codes |
| B1263 | P1 | `b28f3814` | Main: `main/publish/` (token store, guards, plan hash, send), `platform/publish.ts` loaded on first use, fourteen `publish:*` channels and the progress event, the e2e token in memory |
| B1264 | P1 | `3ca397a4` | The plan: `app/src/renderer/src/publish/` (routes, dependencies, version, the `msm:mod` change, the record, licence, plan, checks, `build-files.ts`); `project-session.ts`'s `buildPack` and `buildPublishFiles` |
| B1262 | P1 | `a258d250` | Pictures: Try it's **Take a picture** (K) into `.msm/pictures/`, `publish/pictures.ts` (candidates, `fitForModrinth`), `own-thing-stills.ts`, main's `play-screenshots.ts` |
| B1265 | P2 | `ba635a23` | The dialog (Where, What, Page, Pictures, Version, Check, What will be sent, Done), Settings > **Modrinth**, File > Export, the palette, the Fabric jar dialog's door |
| B1266 | P3 | `46d6b03e` | **Fill it in for me**: the changelog from history, the description from What this mod does |
| B1267 | P3 | `656cd9da` | The checks: brought-in licences with the permission tick, the AI question with its hints, the `msm-ai` PNG note on Make with AI pictures, noted pictures refused for the icon and gallery |
| B1269 | P4 | `30a1e5ad` | The AI helper's words (`PUBLISH_LABELS`, the app map's line; no tool) |
| B1268 | P4 | `222c219a`, `ed875800` | e2e `publish-modrinth-path` over a local stub, guide pages `publish-to-modrinth.md` and `publish-to-modrinth-check.md`, thirteen golden queries, palette words, CHANGELOG; the Pictures step's thumbnails from `data:` addresses, then the same fix in Pack settings, Before and after and On Bedrock with the guard `no-blob-pictures.test.ts` |
| B1270 | P5 | this commit | This close |

### Each decision as built

- **D1 One door** as written: File > Export > **Publish to Modrinth…**, the palette's **Publish to Modrinth…** and **Modrinth token…**, search, and the Fabric jar dialog's **Publish to Modrinth…**. Modrinth's game versions, categories and loaders are read only on presses that already talk to Modrinth (**Find my project**, **Check the name**, **Choose categories**); opening and filling send nothing (the e2e holds it).
- **D2 The token** as written: `main/publish/token-store.ts` over the AI key store (`modrinth-token.bin`, "MSM Modrinth publishing"), the status with the tail and the user name **Check my token** read (kept in memory); Settings > **Modrinth** with the three-step card and the six scopes in words; every answer, event, log line and console line checked for the token in the tests. Whether the scope words match Modrinth's own settings page is not settled (F3).
- **D3 What is published** as written, with M4: one project takes Fabric, data pack, resource pack and Paper versions side by side (typed `mod`), so no route needs its own project. Routes: the Fabric mod always (runtime nested; a separate runtime asked for is said in D3's sentence), the data pack whenever the mod has data (ticked only when nothing needs the Fabric mod; the resource pack as its `required-resource-pack` second file when the mod has looks), the resource pack for a mod of looks only, the Paper plugin where the target has Paper (never ticked by itself). Dependencies from the built jar's `fabric.mod.json` and the targets' Modrinth addresses (`modrinthProjectOfUrl`). `environment`: Fabric `client_and_server`, Paper `dedicated_server_only`, packs none (M3). **Deviation:** game versions are the built target's `mcVersion` only (the session builds for `targets[0]`), so a mod with two targets publishes for one (F9).
- **D4 Where it goes** as written: a new project as a draft (`is_draft: true`, M12), the recorded one, or one pasted; the token's owner checked against the team; the done step's "Look at your project's page, then press Submit for review on Modrinth.".
- **D5 The version and the changelog** as written: the next patch suggested with the minor and major bumps, checked against the project's numbers; the number and licence written into `msm:mod` as one undo step "Set the version for Modrinth" (created with the jar's own id when missing). **Fill it in for me** drafts **What changed** from the history's points since the newest "Published" point and `diffPoints` against the mod in memory, else from the record's list, and asks before replacing the user's words. The draft lists things, not pictures or sounds (F7).
- **D6 The page** as written: the description drafted from **What this mod does**' model (what it adds, how to get them, what it changes, world generation, what you need, credits for brought-in sources, "Made with MCSuperMods."), beside its Markdown view; categories suggested by what the mod holds; the licence picker's ten choices in words; links under More options.
- **D7 Pictures** as written: the pack picture first (the icon's default), **Pictures from Try it** (the new **Take a picture**, key K, into `.msm/pictures/`), **Pictures of my things** (stills at 1280 by 720), **Screenshots from Play** (the managed instance's `screenshots/`, newest 50, 16 MB a file, real paths) and **A picture from my computer**; `fitForModrinth` cuts the icon square (at most 512, at least 128) under 256 KiB (M6) and shrinks gallery pictures under 5 MiB. The thumbnails were blank until B1268 (F1).
- **D8 The dry run** as written: the same `publishRequests` and `planHash` in the window's dry run and main's send; **Save this list**; every edit counts up a revision and a stale dry run is made again before **Publish** is enabled; main sends only a kept dry run whose hash and file SHA-512s match (kept 30 minutes and 1 GB), once.
- **D9 While sending** as written: progress in words, **Stop** between requests, one wait for a 429 of at most 60 s, refusals in words with what had reached Modrinth (`unauthorised` with the scope, `slug-taken`, `version-taken`, `file-refused`, `not-a-member`); the dialog cannot be closed while a send runs.
- **D10 The record** as written: `settings['msm.publish']` (at most 1,000 versions, the things of the last publish by id and kind), written after a send as "Record the publish", then `markPublished(version, 'Modrinth')` makes the history point.
- **D11 Main sends** as written; MSM's own multipart writer, no new dependency; only `api.modrinth.com/v2` or the loopback stub.
- **D12 Checks** as written for the blocks and the said lines; brought-in sources by their licence family (all rights reserved, no licence, the author's own terms and no derivatives need **I have <author>'s permission to share this**; credit, the same licence and no money are said); the AI question on every publish with its hints (history's points before the AI helper's Apply, pictures carrying the new `msm-ai` note) and the noted pictures refused for the icon and gallery. M7: no API field sets Modrinth's AI disclosure, so after "Yes" the done step says where to tick it on Modrinth's page. Pictures made with Make with AI before B1267 carry no note (F8).
- **D13 Safety** as written: at most 64 requests and 500 MB in all (M9's limit not documented, F3), redirects refused, every message scrubbed of the token.
- **D14 No plugin API change** held.
- **D15 ADR 0151 D13 amended** at this close (its "MSM uploads nothing" sentence now says what D15 says); the guide's sentence was changed by B1268.
- **D16 Findable** as written: thirteen golden queries ("publish my mod", "upload to modrinth", "put my mod on modrinth", "new version on modrinth", "modrinth token", "personal access token", "find a data pack on modrinth" stays Bring in's); the AI helper's line with no tool that sends (`ai-prompt-truth.publish.test.ts`); guide pages `publish-to-modrinth.md` and `publish-to-modrinth-check.md`; the Try it keys table gains K.
- **D17 Budgets**: below.

### M1 to M12 as answered (B1261)

From Modrinth's OpenAPI file (v2.7.0 at `366f528`) and unauthenticated reads, nothing sent (`docs/reference/spikes/b1261/README.md`): **M1** `GET /v2/project/{id|slug}/check` (200 taken, 404 free); **M2** `GET /v2/user` with `USER_READ`; **M3** `environment` values, Fabric `client_and_server`, Paper `dedicated_server_only`, packs none; **M4** one project holds every route, typed `mod` (vetoable default 2 not needed); **M5** `file_types` `required-resource-pack`; **M6** icon 256 KiB (on edit; assumed on create), gallery 5 MiB; **M7** disclosures exist but no v2 body sets them; **M8** review is the site's **Submit for review**; **M9** no documented limit for version files (MSM keeps 500 MB and 64 requests); **M10** answer shapes and codes of the five routes; **M11** game versions are Minecraft's names (26.3 and 26.4 listed as releases), loaders `fabric`, `datapack`, `minecraft`, `paper`; **M12** `is_draft` deprecated but read, a project made without versions stays a draft. Still "(verify at implementation)", for a staging run with the user's own staging token on the user's word: Modrinth's error texts, whether a 401 names the missing scope, the largest version file, a pack version without `environment`, `initial_versions: []`, the icon's size on create (F3).

### Budgets as measured

Each brief measured from an empty `app/out` on its own base (the briefs' own numbers; none measured again at this close).

| Brief | First paint (share) | Renderer (share) | Notes |
|---|---|---|---|
| B1261 with B1263 | 0 (0) | 0 | Main +45,143 bytes (`publish-*.js` 29,276, the contract 9,231 in `index.js`) against 15 KB; preload +3,138 |
| B1264 | **+354** (0) | +1,637 (6 KB) | `publish/` about 16 KB once the dialog loads it |
| B1262 | 0 (0) | +3,329 (4 KB) | About 9.8 KB once loaded; main +4,679 |
| B1265 | **+3,386** (800) | **+74,024** (8 KB) | The dialog's chunk 61,823, 26 KB of it B1262's and B1264's modules; 6,265 bytes over the renderer's stop line of the day (F2) |
| B1266 | **+58** (0) | **+11,664** (3 KB) | 3.7 KB of it Vite's preload list |
| B1267 | 0 (0) | **about +7,000** (1 KB) | The `ai-note` chunk 2 KB |
| B1269 | | | AI prompt 110,399 of 110,400 |
| B1268 | **+261** (0) | +1,200 | `app.asar` 35,557,285 |
| **The batch** | **+4,059** over D17's +1,000 (F2) | **about +98,850** over +30 KB (F2) | Main about +49,800 against +45 KB of `app.asar` |

At B1268 (`222c219a`, with every open plan's merged briefs): first paint 5,689,763 bytes (stop line 5,767,168); renderer 23,262,215 (stop line 23,907,532 since ADR 0126's second amendment of 2026-12-11, `2c5d1406`); `app.asar` 35,557,285 (stop line 36,700,160). AI prompt 110,399 of 110,400 at B1269, then 107,373 after the trim pass (`0be58abb`). e2e one new spec file (`publish-modrinth-path`); 93 at this close. Counts: 133 kinds, 334 templates, 99 starters, 319 examples, unchanged; plugin API unchanged.

### Findings

- **F1 The Pictures step's thumbnails were blank.** The window's content security policy has `img-src 'self' data:` and no `blob:`, and `PicturesStep.tsx` drew from `URL.createObjectURL`. The unit tests (happy-dom) do not enforce the policy; B1268's e2e found it and the thumbnails now load from `data:` addresses. The same blank pictures were in Pack settings' pack picture, Before and after's vanilla pictures (ADR 0136) and the On Bedrock tab (ADR 0155), fixed in `ed875800` with the existing `pngDataUrl`; `app/test/components/ui/no-blob-pictures.test.ts` now fails on any `createObjectURL` outside the sound player and the plugin sandbox's worker. Shipped blank in 1.5.34 and 1.5.35; fixed for the next version.
- **F2 Budgets over D17 by far.** First paint +4,059 against +1,000 (the commands' and catalogue's words, the jar dialog's line, App's handlers); renderer about +98,850 against +30 KB (the dialog, the planner and the pictures loaded together); main about +49,800 against 45 KB. B1265 took the renderer 6,265 bytes over the stop line of the day, and the main session raised the renderer budget to 23 MB (stop line 22.8 MB, ADR 0126's second amendment) before merging it. D17's shares were too small for a dialog of eight steps; later plans give a dialog of that size about 60 KB.
- **F3 Modrinth facts not settled** without a staging run (M2, M3, M6, M9, M10, M12 above), and whether `MODRINTH_SCOPE_WORDS` match Modrinth's own token page; the checks wait for a run against `staging-api.modrinth.com` with the user's own staging token, on the user's word, never automated.
- **F4 Vetoable default 2 is moot** (M4): Modrinth takes every route in one project.
- **F5 The AI disclosure is set by hand** on Modrinth's page (M7); the done step says where.
- **F6 A first publish puts the pack-only note on later pack exports.** Publishing creates an `msm:mod` element when the mod had none, and `hasMsmOutput` (`studios/export-state.ts`) counts its `msm`-layer file, so a mod of packs only then gets "Blocks and items do not fit in resource or data packs; use Export Fabric mod jar for them." on its vanilla pack exports. `hasMsmOutput` needs the `msm:mod` exception.
- **F7 The changelog draft lists things only**: the point of now is built in memory without asset bytes, so changed pictures and sounds are left to the user's words.
- **F8 Older AI pictures are not recognised**: only pictures picked from Make with AI after B1267 carry the `msm-ai` note.
- **F9 One target published.** A mod with two targets publishes versions for the target it was built for only; D3's "one version each when the mod targets two" needs a build per target.
- **F10 Copies of one helper.** Seven copies of a PNG-to-`data:` function in the renderer (`AssetList.tsx`, `TryItView.tsx`, `preview/bundle-source.ts`, `wizard/wizard-model.ts`, `history/compare/pairs.tsx`, `minecraft-files/compare/picture.compare.tsx`, PicturesStep's); one is enough.
- **F11 Load-sensitive tests** met by the briefs (`type-floor`, `redstone-ui`'s worker, `showcase/world-stills`, `command-blocks-section`, `polish-explains`, `game-studio`, `sections-prison`) failed under five workers and passed alone; the main session's `4f484d97` fixed the app's at their cause.
- **F12 The AI prompt was full** at B1269 (110,399 of 110,400); the main session's trim pass brought it to 107,373.

### Named follow-ups

In ROADMAP "Publish to Modrinth": F3's staging run on the user's word; F6's `hasMsmOutput` exception for `msm:mod`; F7's pictures and sounds in the changelog draft; F9's version per target; F10's one picture helper; the reserves below.

### Reserves not run

On the user's word (none given at the close): **B1271** a modpack project (the Modpack Studio's `.mrpack` as a Modrinth modpack); **B1272** CurseForge with the user's own API token; **B1273** changing an existing project's page, reordering or removing gallery pictures, and submitting for review from MSM (question 9).

### Vetoable defaults as built

Seven of the eight were built as written, none vetoed; default 2 was not needed (M4). (1) one project per mod, one version per ticked route; (3) a new project is a draft and MSM never submits it; (4) the version number is written into `msm:mod`; (5) **Fill it in for me** drafts, the box is what is sent; (6) brought-in content that may not be shared needs the permission tick; (7) the AI question every time, AI-made pictures refused for the icon and gallery; (8) nothing on a Modrinth project is removed or reordered. Defaults added on the way: the data pack is ticked only when nothing needs the Fabric mod and the Paper plugin never by itself; the AI answer and the ticks are asked each time and never stored; every licence but public domain gets a credit line in the description draft; Take a picture is K (F2 renames in MSM).

### The user's questions

The plan's nine questions were never put to the user and are asked with the checks (`docs/HANDOFF.md` "Waiting on the user" item 59); question 2 is answered by M4 and kept as information. Built on their defaults (yes to each; no to question 9 until the user says otherwise).

### From the plan

The plan (`docs/PLAN-publish-modrinth.md`, deleted at this close) held the facts P1 to P10, M1 to M12 as questions, the nine questions, the rules, the waves and owners and the briefs; what lasts is here.

- **P1 to P10 as they ended.** P1: `project-session.ts` has public `buildPack(pack)` and `buildPublishFiles(routes)`. P2: `msm:mod` gains the version and licence on a publish (F6). P3: the Modrinth project ids of Fabric API and GeckoLib are read from the targets' existing URLs, no fact added. P4: `@msm/interop` `modrinth/` has the write half (`multipart.ts`, `publish.ts`, `write.ts`, `dependency-projects.ts`). P5: the token store is the AI key store with its own file. P6: Settings has the page **Modrinth**. P7: Try it saves pictures (`tryit/take-picture.ts`). P8: M1 to M12 above. P9: ADR 0151's source record, licence words and page model are read. P10: the budgets above.
- **Rules that worked:** the one pure function for the dry run and the send, with main refusing any plan whose hash and files differ; no test, CI job or spec talking to Modrinth (a local stub on `127.0.0.1` through `MSM_E2E_MODRINTH`, B1261's in-memory stub served over HTTP); every answer, event and log line checked for the token.
- **Notes from implementation:** Modrinth's content rules (an honest description, the right to share every part, AI disclosure, no AI-made icons or gallery pictures) shaped the checks as much as the routes; B1261 read the OpenAPI file only, not `labrinth`'s source, so its open checks need a staging run.

## Status

**Accepted with findings at close B1270 (2026-12-11)**: briefs B1261 to B1269; reserves B1271 to B1273 not run, on the user's word; findings F1 to F12 and each decision as built in "Close (B1270)" above; vetoable default 2 not needed (M4). [ADR 0151](0151-bring-in-a-pack-or-mod.md) D13 amended (D15). DESIGN section 27 "Publish to Modrinth". The plan `PLAN-publish-modrinth.md` is deleted; its facts, rules and notes are above. Released in part: 1.5.34 (published) and 1.5.35 (cut) carry all but B1268's guide, search words and pictures' fix and B1269's words, which ship in the next version, not cut at this close. Awaiting the user's checks and answers (`docs/HANDOFF.md` "Waiting on the user" item 59).

**Amended by [ADR 0159](0159-neoforge.md) (accepted with findings at B1419, 2026-12-16):** D3's routes gain the **NeoForge mod** (`PublishRoute` `'neoforge-mod'`, one version in the same project, its checks as the Fabric route's: a jar without the runtime blocks, a part left out is said); DESIGN section 27.

Earlier: **Proposed (2026-12-10).** Waves P0 to P5 went ahead on the user's request of 2026-12-10 ("do all") and the standing words; the vetoable defaults were asked at the close with the checks.
