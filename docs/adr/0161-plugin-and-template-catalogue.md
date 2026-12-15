# ADR 0161: The plugin and template catalogue: open Get more, share templates as data, hosted free in the user's community repository

Drafted by the orchestrator on 2026-12-15 beside ADR 0158 (older Minecraft versions, written by another orchestrator at the same time) and ADRs [0159](0159-neoforge.md), [0160](0160-bedrock-projects.md) and [0162](0162-working-together.md). The user's word of 2026-12-15, "do all of them", answered a list of five things to make next; this is the fourth. No plan is written yet: the four ADRs get a plan each, one after another, after ADR 0158's plan, and each plan starts with a spike. Docs only; nothing here is built.

**Status: Proposed (2026-12-15).**

## Context

**The request.** The plugin and template catalogue: Get more ([ADR 0137](0137-app-plugins-extension-points-permissions-and-the-catalogue.md)) is built but its catalogue waits on a key from the user; people browse, install and share plugins and templates. It needs a place to host the catalogue.

**What MSM has today** (read at `b2a5eb07`):

- **The plugin catalogue is built and closed.** ADR 0137 D8 and D9 (accepted with findings at B863): the catalogue is the community repository `MEZTKING/MCSuperMods-Community` (`plugins/<id>/plugin.json` a plugin, one entry a version with the package's URL, SHA-256, size, plugin API range, permissions and changelog); CI builds `plugins/index.json` and signs it with Ed25519 (`index.json.sig`); the app reads both from `raw.githubusercontent.com` (`app/src/main/platform/plugin-catalogue-facts.ts`) at most once a day and on opening Get more, checks the signature with the 32-byte public key it ships, and downloads a package pinned by the index's SHA-256. Recall, updates that never install by themselves, **Go back to the version before**, the permission dialog and "Not checked by MCSuperMods" for files and links are built. The review tools are `tools/community-repo/plugins/` (format, index, sign, verify, check with the verdicts `refused`, `review` and `auto`); the community repository's own files (workflows, pull request template, `CONTRIBUTING-plugins.md`, `maintainers.json` naming the user, an empty `index.json`, `recalled.json`) wait in `community/plugins/`, not pushed.
- **Why it is closed** (ADR 0137 F9, HANDOFF item 36): `CATALOGUE_PUBLIC_KEY` is `''` until the user makes the key pair; with no key, Get more says the catalogue is not open yet and makes no request. The index workflow would fail daily without the secret `MSM_CATALOGUE_SIGNING_KEY`, so nothing was pushed.
- **Open follow-ups of ADR 0137** that touch the catalogue: the re-check of listed plugins against each new app release (D13), Get the plugin rows in search (reserve B869), author signatures (reserve B866).
- **Templates are code today.** An `ElementTemplate` (`packages/plugin-api/src/library.ts`, `@stable`) is a plugin contribution whose `data(context)` is a function; the 334 built-in templates, 99 starters and 319 examples live in the built-in plugins. A user cannot save an element of their own as a template, and nothing shares one. `ContentBundle` (elements with notes and tags, and generated assets) is the data shape the library's examples use.
- **Shared mods** already have homes: the community repository's `examples/` (MSM's own examples, kept in step by `tools/community-repo/sync.ts`, which refuses a project with brought-in files whose licence does not allow sharing) and Publish to Modrinth ([ADR 0152](0152-publish-to-modrinth.md)) for a finished mod.

## Decision

### D1. Hosting: the user's community repository on GitHub, nothing else

The catalogue stays where ADR 0137 put it, and gains templates beside plugins: **the community repository on GitHub, read as plain files**. It costs nothing to run: a public repository, GitHub Actions for its checks and signing (free for public repositories; verify at implementation, KQ1), raw files read over `https:` by the app, plugin packages on their authors' own release pages and template packages, which are small data files, in the repository itself. No server, database, account system or paid service is added, and the app never sends anything but plain file requests.

If the spike finds the raw file host's limits too tight for many readers (KQ2), the same files are also published by GitHub Pages from the same repository, and the facts list both hosts in order; still free and still the user's.

### D2. Opening it: what the user does once

The catalogue opens when the user, as the community repository's owner, does the steps of HANDOFF item 36, unchanged by this ADR:

1. Make the Ed25519 key pair on their own computer with the one-line `node` command in `tools/community-repo/plugins/README.md`.
2. Add the private key as the community repository's Actions secret `MSM_CATALOGUE_SIGNING_KEY`, keep a copy offline, delete the file.
3. Give the main session the public key (44 base64 characters).
4. In the repository's settings: let GitHub Actions create pull requests and push to the default branch, and require the checks (not a review) on pull requests.

The plan's first brief then pushes `community/plugins/` and the new `community/templates/` (D5) with `catalogue-key.pub`, ships the public key in the app (`CATALOGUE_PUBLIC_KEY`), runs the index workflows once and checks Get more against the live index. **One key signs both indexes**; a second key is not needed.

### D3. A template as data: `.msmtemplate`

A shareable template is **data only**, never code: a zip with the extension `.msmtemplate`, entries sorted and timestamps fixed like every MSM archive:

- `template.json` (format 1, sorted keys): `id` (`<author>.<name>`, lower case), `title`, `description` (one sentence), `category`, `version`, `author`, `licence`, `madeWith` (the MSM version), `targets` it was checked on, `editions` (`java`, `bedrock` or both, from ADR 0160's marks), `plugins` it needs (`{ <id>: <range> }`, as a project names them), `elements` (the kinds and counts, for the card), `hasScripts` (true when any element is a script, function or rule).
- `elements/`: one file a element in the project file form (`content/<ns>/<kind folder>/<path>.json`'s body), with the namespace and the template's base name written as **placeholders** (`{{namespace}}`, `{{name}}`), so an element and the references between the template's own elements take the new mod's names when added. References to Minecraft's own content stay as written.
- `assets/`: the pictures, sounds and models the elements use, under the same placeholders in their paths. Only the asset types a mod can hold (PNG, Ogg, the model and animation JSON forms).
- `picture.png`: the card's picture (made by MSM from the first picture or the element's live view still, as `tools/community-repo/picture.ts` does for examples).

A template can hold one element or a group (a block with its item, recipe, loot table and pictures; a mob with its model, animations and spawn egg). It is a `ContentBundle` with placeholders and a manifest, so the library's existing shape carries it.

### D4. Making and keeping templates: My templates

- **Save as a template…** on any element, or on several selected elements, in the element list's menu, the Studio's More, and the palette: MSM gathers the chosen elements, the pictures, sounds and models they reference (by the reference index, ADR 0016), and the other project elements they need (offered with a tick each: "The recipe uses Ruby, which is not in the template: include it?"). It asks for a title, one sentence, a category and a licence (D7), writes placeholders for the namespace and the chosen base name, and checks the result by adding it to an empty project in memory on each target the mod is on.
- **My templates** live in `<msmHome>/templates/<id>/<version>/` (this computer's, for every mod), each recorded with its SHA-256. They appear in the Add dialog in a **My templates** group at the top, with their picture, and in search.
- **Adding** one asks for a name like any template, replaces the placeholders, renames clashing ids the way Add to my open mod does (ADR 0151, ADR 0156's id spaces), and adds everything as **one undo step**. An element that does not fit the open mod's target is not added and is named in one sentence.
- Settings > **Templates** lists yours (made here or got from the catalogue) with **Remove**, **Save as a file…** and **Share it…** (D5).
- A template file from a friend opens by **File > Open a template…** or by dropping it on the window; it goes to My templates after the same card and checks as the catalogue's, headed "Not checked by MCSuperMods".

### D5. Sharing a template in the catalogue, without a token in MSM

- **Share it…** writes the template as a file (`<id>-<version>.zip`, a zip the issue form accepts), then opens the community repository's issue form **Share a template** in the browser with the title, description and licence filled in through the address, and says: "Drag the file MCSuperMods just saved into the form and press Submit." The sharer needs a GitHub account; MSM holds no GitHub token and makes no request for the sharer.
- In the community repository, an Action **Template intake** reads the new issue's attached file (KQ3), runs `tools/community-repo/templates/cli.ts check` (D6), and opens a pull request adding `templates/<id>/<version>.msmtemplate` and the entry in `templates/<id>/template-entry.json`, posting the check's verdict on the issue in plain words. A maker who prefers Git adds the same files by a pull request of their own (`CONTRIBUTING-templates.md`).
- A new version of a template is a new file and a new entry; listed versions never change.
- **Plugins** keep ADR 0137's pull request route: a plugin has code and a source repository, so its maker publishes the package there and adds the entry.

### D6. Checking templates

`tools/community-repo/templates/` (beside `plugins/`, the same command line style and exit codes) checks a template:

- the format, sizes (at most 5 MB a package and 512 KB for the picture; vetoable), the entry list (only `template.json`, `elements/`, `assets/` and `picture.png`; no other file types);
- every element valid on each target it names, by adding it to an empty project with `tools/check-project`'s loader and lowering it on each target, through the same validators as a user's edit;
- the licence one of the list (D7) and the author's tick that the pictures and sounds are their own and not Minecraft's;
- `hasScripts` true when it must be, so the card can say so;
- the needed plugins listed in the plugin catalogue (a template needing an unlisted plugin is refused).

Verdicts as for plugins: **refused** (the reasons in words on the issue), **review** (a maintainer named in `maintainers.json` merges it: every first template from a new author, and any template with scripts), **auto** (merged when the checks pass: a later version from an author with an earlier merged template and no scripts) (vetoable default 2). The index workflow builds `templates/index.json` and signs it as `templates/index.json.sig`; `templates/recalled.json` recalls a version with a reason, as for plugins.

### D7. Licences and credit

A template's licence is one of **CC BY 4.0** (the default: anyone may use it in their mods, crediting the maker), **CC0** (no credit needed) or **MIT**. Adding a CC BY template writes the maker into the mod's Pack settings **Credit** (ADR 0151 D13's list), so Publish to Modrinth and the exports carry it. A template never holds a file the sharer did not make; the tick in D6 and the review are the guard, since a check cannot recognise Minecraft's pictures without having them.

### D8. Get more: plugins and templates

- Settings > Plugins > **Get more** becomes one page with two tabs, **Plugins** and **Templates**, also reached from the Add dialog's **Get more templates…** and Home's search.
- **A template's card**: its picture, title and sentence, **What it adds** (the kinds and counts in words), **Works on** (the Minecraft versions and Java, Bedrock or both), **Needs** (plugins, with **Get it**), who made it and when, the licence in words, and "Has scripts" when true.
- **Everything visible live** (ADR 0119 D1): a template's page downloads the package (small, pinned by the signed index's SHA-256) and shows **See it**: its elements in a read-only project with their live views, the pattern of the Examples detail pane, before anything is added.
- **Add to my mod** puts it in My templates and opens the Add dialog's name question; **Keep it** only puts it in My templates. Updates show **Update ready** with what changed, never by themselves; a recalled version is turned off with its reason, as for plugins.
- Order: newest first, or by name; the filter box uses the app's one matcher. No download counts or popularity (the host gives none and MSM sends nothing back).

### D9. Plugins: what ADR 0137 left open

- **Open**: D2.
- **The re-check on each app release** (ADR 0137 D13): a scheduled workflow in the community repository (weekly, and on demand) runs every listed plugin's newest version and every template against the newest published MSM's kit host and `check-project`, and marks a failing entry in the index ("Does not work with MCSuperMods 1.x yet"), which Get more shows. It reads MSM's published release, never a token.
- **Search** (reserve B869 taken): rows for catalogue plugins and templates from the **cached** index only ("Get: Ruby tools, a template"), never a request while typing.
- **Author signatures** stay reserve B866.

### D10. The AI helper and privacy

The AI helper may name a template from the cached index when the user asks for something a template gives ("There is a template for that: Ruby tools") with **See it**; it never installs or adds one itself (vetoable default 5). The app sends no counts, ids or anything about the user; the requests are the index, its signature, the pictures and a package when the user opens or adds it.

### D11. Left out

- **Sharing whole mods** in the catalogue: a finished mod goes to Modrinth (ADR 0152); MSM's own examples stay in the community repository's `examples/`.
- **Starters and Creator flows as shareable data**: a later step once templates have run for a while.
- **Paid plugins or templates**, accounts, ratings and comments (comments happen on the community repository's issues, linked from a card as **Talk about it**).
- **Code in templates**: a template is data; anything needing code is a plugin.

### D12. Plugin API

The format of `.msmtemplate` and the template entry are the community repository's and the app's, not the plugin API's; no plugin API change is needed. If the spike finds that plugins should contribute templates in the data form too, that is one `@experimental` member in the next free minor (KQ8).

### D13. Findable and explained

Search words ("template", "share a template", "get templates", "my templates", "community", "catalogue", "catalog", "download a plugin", "add-ons for mcsupermods"), golden queries for at least eight; guide pages `templates.md` (make, keep, share, get) and `catalogue-check.md` (the user's check once the catalogue is open), `plugins.md` updated, `CONTRIBUTING-templates.md` in the community repository.

### D14. Budgets

- First paint: at most +1,000 bytes (the element menu's line and the Add dialog's group head); Get more's Templates tab, Save as a template and the template card are lazy chunks.
- Renderer: at most +50 KB. `app.asar`: at most +20 KB (main's template store and the second index).
- Time: Save as a template within 2 s for 20 elements with their pictures; a template's See it within 2 s of its download.
- e2e: one spec file, `templates-path` (made, kept, added, shared as a file, got from a local stub index signed by a test key, recalled).

### D15. What does not change

Plugins from a file or a link, the permission dialog, safe mode, recall, updates, the signed plugin index's format (index 1) and the built-in templates are unchanged. A mod never carries template or plugin code.

## The spike's questions (KQ1 to KQ8)

- **KQ1** GitHub's terms and limits for a public repository's Actions (minutes, storage for template files, a workflow opening pull requests with the default token) as of the plan's date.
- **KQ2** The raw file host's limits for unauthenticated reads (by address, per hour) and whether GitHub Pages from the same repository should be a second host from the start.
- **KQ3** Issue forms: which file types and sizes an attachment may be, whether an Action can download a public repository's issue attachment, and whether the form's fields can be filled through the address.
- **KQ4** How often the plugin and template indexes can be signed by one workflow without the key leaving the secret, and how a template's merge triggers it.
- **KQ5** The size of a typical template (the library's 20 most used templates and five examples saved as templates), to set D6's limits.
- **KQ6** Placeholders: do the reference index and the rename with references (ADR 0016) rewrite every reference inside a template's elements, including text references in functions and lang files.
- **KQ7** See it: can the Examples detail pane's read-only project and live views show a template's elements without the open mod, within the renderer budget.
- **KQ8** Should plugins be able to contribute templates as data, and what would one member cost.

## Risks

- **The key is lost or leaks.** Mitigation: the private key exists only as the repository secret and an offline copy; a new key ships in an app release with the old one refused, and the index is signed again (a short guide line).
- **Someone shares Minecraft's own pictures as a template.** Mitigation: the tick, the review of every first template, recall, and the report link on every card.
- **Nobody reviews.** Mitigation: the user is the only maintainer by default and can name others in `maintainers.json`; `auto` covers later versions without scripts.
- **GitHub changes its terms or limits.** Mitigation: the catalogue is plain signed files; any static host the user owns can serve them by changing the facts in one release.

## Vetoable defaults

1. The catalogue is hosted in the user's community repository on GitHub, as signed plain files; no server (D1).
2. A new author's first template and any template with scripts wait for a maintainer; later versions without scripts merge when the checks pass (D6).
3. Templates are data only and may hold scripts and functions, labelled "Has scripts" (D3, D6).
4. CC BY 4.0 is the default licence, with the credit written into the mod; CC0 and MIT are the other choices (D7).
5. The AI helper may suggest a catalogue template but never adds one (D10).
6. No popularity, download counts or ratings (D8).
7. Sharing goes through an issue form in the browser; MSM holds no GitHub token (D5).

## What the user must provide

No money and no server. As the community repository's owner: the key pair and its secret, the public key for the app, the repository settings in D2's step 4, and the review of first templates and plugins that ask for more (or names of other maintainers). These are HANDOFF item 36's steps plus the Actions setting for pull requests.

## Consequences

- ADR 0137's F9 and follow-ups "the catalogue key", "the re-check" and B869 are closed by this plan; `community/templates/` joins `community/plugins/` in this repository, pushed to the community repository by hand as today.
- `tools/community-repo/` gains `templates/`; the community repository gains the intake and index workflows for templates.
- DESIGN section 7 gains the template catalogue at the close.
