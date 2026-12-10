# ADR 0152: Publish to Modrinth: one door that uploads the user's mod as a new Modrinth project or a new version of one, with the user's own token, after a dry run that shows exactly what will be sent

Drafted by the orchestrator on 2026-12-10, while three plans are open: the Minecraft 26.4 release ([ADR 0149](0149-minecraft-26-4-release.md)), Change anything in Minecraft ([ADR 0150](0150-change-anything-in-minecraft.md)) and Bring in a pack or mod ([ADR 0151](0151-bring-in-a-pack-or-mod.md)), with a fourth planned by another planner the same day ([ADR 0155](0155-export-to-bedrock.md), Export to Bedrock, `PLAN-export-bedrock.md`, briefs B1300 to B1319, reserves B1320 to B1329). The user asked the same day to "do all" of a list that included publishing to Modrinth from the app. The plan is [`docs/PLAN-publish-modrinth.md`](../PLAN-publish-modrinth.md) (briefs B1261 to B1270; reserves B1271 to B1273). Two sibling ADRs were drafted with it: [ADR 0153](0153-project-history.md) (project history, whose points draft the changelog) and [ADR 0154](0154-datapack-performance-check.md).

**Status: Proposed (2026-12-10).**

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

Not read, each "(verify at implementation)" and answered by the first brief (B1261) from the docs and the server's open source: the slug check route; the user route that answers the token's owner; the values of `environment`; whether one project may hold Fabric, data pack, resource pack and Paper versions side by side and how Modrinth then types it; the icon's largest size; whether the API has a field for the AI disclosure; how review is requested.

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

- **Icon:** the mod's pack picture (`assets/<ns>/pack.png`), else one picked from the gallery candidates or a file; scaled down by MSM to Modrinth's size (verify at implementation).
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
- **AI:** Modrinth asks projects to disclose substantial use of generative AI, forbids publishing mostly AI-made projects publicly, and forbids AI-made icons and gallery pictures. The check step asks "Did AI make a large part of this mod?" with what MSM knows ticked as a hint: changes the AI helper applied (history's AI points, [ADR 0153](0153-project-history.md) D4) and pictures made with **Make with AI** (from now on marked in the picture's PNG note, as Blockloom marks its own, [ADR 0135](0135-blockloom-block-pictures.md) D8). The answer goes into Modrinth's disclosure field when the API has one (verify at implementation), else the done step says where to tick it on Modrinth's page. A gallery picture or icon MSM knows was made with AI is refused for the gallery with Modrinth's rule quoted. Blockloom's drawings are MSM's own procedural pictures, not generative AI, and are not flagged.
- **Says:** what vanilla pack safety left out of the data pack; the Fabric API dependency; that the project starts as a draft.

### D13. Safety

The token never leaves main (D2). The renderer never holds a request with the token in it. Main refuses a plan whose files are not the ones the dry run hashed, an address that is not Modrinth's (or the loopback stub's), a body over 500 MB in all (verify at implementation against Modrinth's own limits), and more than 64 requests in one publish. Nothing about the user's computer, other projects or Minecraft goes into a request: only the mod's built files, the pictures the user picked and the words in the form. Minecraft's own files are never uploaded (vanilla pack safety and [ADR 0150](0150-change-anything-in-minecraft.md)'s rules already keep them out of exports; a test pins that a publish holds no file the exporters would not write).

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

## Status

Proposed (2026-12-10). Waves P0 to P5 go ahead on the user's request of 2026-12-10 ("do all") and the standing words; the vetoable defaults are asked at the close with the checks (HANDOFF "Waiting on the user", the next free item). DESIGN gets its own section at the close (the next free number; 27 expected after ADR 0150's 25 and ADR 0151's 26).
