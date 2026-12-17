# B1450: the plugin and template catalogue, the spike

The spike of [ADR 0161](../../../adr/0161-plugin-and-template-catalogue.md) (the plugin and template catalogue), wave P0 of the catalogue plan (`docs/PLAN-catalogue.md`, folded into the ADR at its close B1464 and deleted), for the fold B1452. It answers KQ1 to KQ13 before any brief past B1451 and B1453 is written in code. Run on 2026-12-17 in a worktree at `491f1896` (1.5.41 with the catalogue plan) on the cloud machine (Ubuntu, x86_64, Node 22.23), from MSM's own code, the library's own examples and templates, and GitHub's public documentation read on the day. **Nothing was created, requested or changed on GitHub**: no issue, pull request, push, workflow run or API call, and no request to `raw.githubusercontent.com`; where only the live repository can tell, the answer says "(verify at implementation)" for B1465. No catalogue key was made: the throwaway Ed25519 pairs of KQ11's scratch test were made at run time in memory and never written. Nothing here is a file of Mojang's: ids, counts, timings and sizes of MSM's own library only.

Files:

- [`results/measured.json`](results/measured.json): KQ5's sizes, KQ6's tables (the namespace rules, the forms the reference index sees and misses by kind, with two samples each written with `<ns>`, the base name's round trip, the 336 element templates), KQ10's timings and KQ11's readings.
- [`results/per-example.json`](results/per-example.json): each of the 324 library entries offered on `mc-26.4` as a template package: elements, assets, raw and zipped bytes, its largest asset and picture, and how it fares on Bedrock.
- `results/first-paint-*.txt`: the first-paint file list at the base and the per-file differences of each scratch build (KQ12, KQ13).
- `spike-src/`: the throwaway code. `templates-harness.test.ts` ran once as `app/test/_b1450-spike.test.ts` (then deleted) with `pnpm exec vitest run --maxWorkers=2`; `core-template-skeleton.ts` is the size skeleton of `@msm/core/template` (esbuild 0.28.2, `--bundle --minify --format=esm`); `kq12-element-menu-radix.patch` with `ElementMenu-radix.tsx` and `ElementMenu-plain.tsx` are the two element menus measured; `kq13-first-paint-touches.patch` the other first-paint touches measured; `fplist.sh`, `fpdiff.py` and `sizes.mjs` list and compare the first-paint set (`tools/check-size`'s `measure`); `ziptime.mjs` times fflate. Not built, linted or shipped. The worktree's `app/src` was restored after each scratch build (`git status` clean but for this folder).

## Sources

GitHub's documentation pages carry no date of their own; each was read on 2026-12-17 and is cited with that date.

| Source | Read | What it gave |
|---|---|---|
| GitHub Docs, "GitHub Actions billing" (`docs.github.com/en/billing/concepts/product-billing/github-actions`) | 2026-12-17 | Standard GitHub-hosted runners are free in public repositories and do not use the included minutes; storage is not said to be free for public repositories |
| GitHub Docs, "Actions limits" (`/en/actions/reference/limits`) | 2026-12-17 | Job 6 h, run 35 days, 20 concurrent jobs on Free, `GITHUB_TOKEN` 1,000 API requests an hour a repository, artifact storage 500 MB and cache 10 GB on Free |
| GitHub Docs, "Managing GitHub Actions settings for a repository" | 2026-12-17 | **Allow GitHub Actions to create and approve pull requests** (Settings > Actions > General > Workflow permissions), off by default in a personal account's repository; `GITHUB_TOKEN` read-only for `contents` and `packages` by default there; first-time contributors' fork workflows wait for approval by default |
| GitHub Docs, "GITHUB_TOKEN" (`/en/actions/concepts/security/github_token`) | 2026-12-17 | Events the token causes start no new run, except `workflow_dispatch` and `repository_dispatch`, and a pull request it opens or updates, whose `pull_request` runs start in an **approval-required** state until someone with write access presses **Approve workflows to run** |
| GitHub Docs, "Events that trigger workflows" | 2026-12-17 | `schedule` may be delayed; "In a public repository, scheduled workflows are automatically disabled when no repository activity has occurred in 60 days"; `issues` runs only from the default branch's workflow file; `workflow_run` chains at most three levels; the `pull_request_target` warning |
| GitHub Docs, "About large files on GitHub" | 2026-12-17 | Git warns above 50 MiB, GitHub blocks above 100 MiB, 25 MiB through the browser; repositories ideally under 1 GB, strongly under 5 GB |
| GitHub Changelog, "Updated rate limits for unauthenticated requests" (`github.blog/changelog/2025-05-08-...`) | 2026-12-17 | Dated 2025-05-08: tighter limits for unauthenticated requests, `raw.githubusercontent.com` downloads among them; **no number given** |
| GitHub Community discussion #159123 | 2026-12-17 | A staff reply of 2025-05-14 (the throttling adjusted); no number from GitHub; users quote 60 an hour, unconfirmed |
| Fluid Project issue FLUID-6626 and GitHub Community discussion #46758 (found by search) | 2026-12-17 | Raw files served behind a cache of about 300 s that ignores the client's cache headers; reports of longer delays. Not GitHub's word |
| GitHub Docs, "GitHub Pages limits" | 2026-12-17 | Site at most 1 GB, soft 100 GB a month, soft 10 builds an hour (not for a custom Actions workflow), 10-minute deployments, 429 when rate limited |
| GitHub Docs, "Syntax for GitHub's form schema" | 2026-12-17 | Field types `markdown`, `textarea`, `input`, `dropdown`, `checkboxes` and **`upload`** (`validations.accept`, a comma-separated extension list; `required` only in public repositories); accepted types and sizes: archives `.zip`, `.gz`, `.tar.gz` 25 MB, images 10 MB, text 25 MB; ids of letters, digits, `-` and `_` |
| GitHub Docs, "Creating an issue" (URL query) | 2026-12-17 | `title`, `body`, `labels`, `milestone`, `assignees`, `projects`, `template`; "custom text fields" of an issue form fill from the address by id; a parameter needing a permission the opener lacks gives 404; too long an address gives 414 (no number) |
| GitHub Docs, "Attaching files" | 2026-12-17 | "For public repositories, uploaded files can be accessed without authentication"; `.zip` among archives; 25 MB for other files |
| Search results on downloading `user-attachments` (codenote.net, 2025-08; tool READMEs) | 2026-12-17 | No API for attachments; tokens do not help on private repositories. Not GitHub's word; the public case is the docs' sentence above |

## The answers

### KQ1 Actions for a public repository

- **Minutes:** free for standard runners in a public repository (billing page). Limits that matter: a job runs at most 6 h, 20 jobs at once on Free, `GITHUB_TOKEN` at most 1,000 API requests an hour a repository (the merge and intake workflows make a handful each).
- **Storage of template files:** Git keeps every listed version for ever (listed versions never change). The library as templates (KQ5) zips to 2.4 KB at the median, 14.5 KB at p95 and 69 KB at most; 1,000 templates of three versions at 50 KB is about 150 MB, far under GitHub's "ideally under 1 GB". One file is blocked only above 100 MiB. A 5 MB package is the risk: 200 of them reach 1 GB. **Recommendation:** keep D6's 5 MB (a sound or a song needs it: a three-minute Ogg at 160 kbit/s is about 3.6 MB) but send any package above **1 MB** to `review`, and say the repository's size in `CONTRIBUTING-templates.md`.
- **Artifacts:** 500 MB of artifact storage on Free, not said to be free for public repositories; the check workflows hand over only a pull request number (`retention-days: 7` as `plugins-check.yml` does). Keep it so.
- **Pull requests from a workflow:** needs **Allow GitHub Actions to create and approve pull requests** (off by default in a personal account's repository; HANDOFF item 36 step 4 already asks for it). **But** a pull request the intake opens with `GITHUB_TOKEN` does not start its `pull_request` checks: they wait in an approval-required state for a maintainer. So **Template check** never runs by itself on an intake pull request, and the `auto` verdict cannot merge one without a person (see KQ4 and the intake below).
- **Permissions each workflow needs** (none but the two index workflows reads the secret; none uses `pull_request_target`):

| Workflow | Trigger | `permissions` | Secret |
|---|---|---|---|
| `templates-check.yml` (**Template check**) | `pull_request` on `templates/**`; `workflow_dispatch` with a ref (for the intake's branch) | `contents: read` | none |
| `templates-merge.yml` | `workflow_run` of Template check | `contents: write`, `pull-requests: write`, `issues: write`, `actions: write` (to dispatch the index) | none |
| `templates-index.yml` | `push` to the default branch on `templates/**`, `workflow_dispatch`, `schedule` | `contents: write` | `MSM_CATALOGUE_SIGNING_KEY`, in the Sign step's `env` only |
| `template-intake.yml` | `issues: [opened, edited]`, only with the form's label | `contents: write` (its branch), `pull-requests: write`, `issues: write`, `actions: write` (to dispatch the check and the index) | none |
| `plugins-recheck.yml` (templates added by B1457) | `schedule` weekly, `workflow_dispatch` | `contents: write` (the bot's `checked.json`), `actions: write` (to dispatch both index workflows) | none |

### KQ2 The raw host and GitHub Pages

- **Limits:** GitHub tightened unauthenticated limits on `raw.githubusercontent.com` on 2025-05-08 and publishes **no number**; users report 60 an hour from one address (unconfirmed). The app sends no token and must not (D5, D10).
- **Caching:** raw files sit behind a cache of about **five minutes** that ignores the client's headers (two non-GitHub reports; verify at implementation). Two consequences: a new index is seen up to about five minutes after its commit, and for that time **`index.json` and `index.json.sig` can come from different generations**, so a correct catalogue reads as "refused". Today's reader (`plugin-catalogue.ts`) then shows `CATALOGUE_WORDS.refused`.
- **What MSM asks:** the index and its signature once a day and at most once a minute on opening Get more, plus a picture a card. Fifty templates' cards are fifty requests; at a reported 60 an hour a school's shared address would see 429s.
- **GitHub Pages:** free for a public repository (verify at implementation), 1 GB a site, soft 100 GB a month, a custom Actions workflow has no build limit, 429 when rate limited. It needs a `pages: write`, `id-token: write` deploy workflow (no secret) and a second set of addresses.
- **Recommendation for D1:** **one host for this plan** (raw), reserve B1467 stays a reserve, and three changes instead: (1) the facts hold an **ordered list of base addresses** (one entry now), so a release can add Pages without a new reader (B1456); (2) a signature that does not match a freshly read index, when a good index is kept, is "The catalogue is being updated; try again in a few minutes" (kept index shown, no "refused"), and a 429 is "offline" with the kept index; (3) pictures are read only for cards on screen and kept by the SHA-256 the index names (a picture's hash joins the template entry; the plugin index has none, so plugins' pictures are kept by address as today). B1465's live check records whether raw answered 429 (verify at implementation).

### KQ3 Issue forms and attachments

- **A form field for the file exists:** `type: upload` with `validations: { required: true, accept: ".zip" }`. `.zip` is the only archive type both the form and attachments take (`.gz`, `.tar.gz` too; no custom extension), 25 MB at most. So **Share it…** writes `<id>-<version>.zip` (D5 holds); `.msmtemplate` stays the name on disk.
- **Download without a token:** "For public repositories, uploaded files can be accessed without authentication" (docs). The workflow fetches the link with plain `curl -L` under a size cap (the template limit, not 25 MB) and an allowed host list (`github.com/user-attachments/files/…` and where it redirects; verify at implementation).
- **Finding the address:** an issue made from a form has the body `### <label>\n\n<value>` a field (verify at implementation for `upload`, whose value is expected to be a Markdown link). The intake reads only the section under the upload field's label and takes the single link matching `^https://github\.com/user-attachments/files/\d+/[A-Za-z0-9._-]+\.zip$`; anything else is refused in words.
- **Filling from the address:** `template=share-a-template.yml&title=…&<id>=…` fills the title and **text fields** (`input`, `textarea`); dropdowns are not documented as fillable. **Recommendation:** the sentence and licence as `input` fields filled by MSM; the licence that counts is `template.json`'s, and the intake refuses a mismatch in words. `labels` in the address needs a permission the sharer lacks (404), so the label comes from the form's own `labels:` key.
- **Length:** GitHub gives no number for 414. The longest address MSM writes (title 80, sentence 200 and a licence, percent-encoded) is under 1,000 characters (verify at implementation).

### KQ4 Signing both indexes, and the intake

- **One secret, two workflows** (D-f holds): `plugins-index.yml` and `templates-index.yml`, each reading `MSM_CATALOGUE_SIGNING_KEY` only in its Sign step's `env`. Signing is cheap (Ed25519 is deterministic; B840 measured 0.28 ms a verify) and has no count limit beyond Actions' own; the run's time is `pnpm install` of MSM for the tools.
- **They must not race:** both push to the default branch. Put both in **one `concurrency` group** (`catalogue-index`, `cancel-in-progress: false`).
- **No stale signature:** (1) `sign` refuses an index that is not what the files give (the plugins' `signRepository` already does; the templates' `sign` does the same); (2) check out the **default branch** (`ref: ${{ github.event.repository.default_branch }}`), not the event's commit, so a re-run of an old run builds today's files; (3) `git push` **without** rebase or force: a run whose base moved is rejected as not fast-forward and fails, and the next trigger signs the newer files.
- **A merged template triggers the index:** a maintainer's merge is a `push` on `templates/**`, which runs `templates-index.yml`; a merge or commit made with `GITHUB_TOKEN` starts no run, so `templates-merge.yml` and the intake dispatch `templates-index.yml` with `workflow_dispatch` (as `plugins-merge.yml` does for plugins). The daily `schedule` catches anything missed; it stops after 60 days without repository activity (then the next merge's push or a press of **Run workflow** starts it again).
- **The intake, given KQ1's approval-required pull requests** (recommendation for D5 and D6): the intake runs the **full template check itself** on the issue event (a template is data; the tools come from MSM's default branch; no secret), posts the verdict on the issue, then:
  - `refused`: the reasons in words on the issue; nothing else.
  - `review`: pushes a branch `template/<id>-<version>`, opens a pull request, labels it `needs-maintainer`; the maintainer presses **Approve workflows to run**, sees **Template check** pass and merges.
  - `auto`: pushes the branch, opens the pull request and dispatches `templates-check.yml` on that branch with `workflow_dispatch` (which always starts a run); whether a dispatched run's check satisfies the required **Template check** on the pull request's head commit, and whether its `workflow_run` then starts `templates-merge.yml`, is **(verify at implementation)** for B1465. If either does not hold, `auto` from the intake becomes "merged by a maintainer's one press" and the user is asked (vetoable default 2 is about review, not about this press).
  - A maker who opens a pull request by hand follows the plugins' path unchanged (its checks run, from a fork after a first-time approval).

### KQ5 Sizes

The library's 324 entries on `mc-26.4` (examples and starters), each written as a template package (`template.json`, `elements/` in the project file form with placeholders, `assets/`, `picture.png` from the first PNG), zipped with `@msm/exporters`' `createZipBytes`:

| | Median | p95 | Max | Total |
|---|---|---|---|---|
| Raw bytes | 3,368 | 40,076 | 609,430 (`survival-games`, 8 elements of structure data) | 5,231,074 |
| Zipped | 2,413 | 14,457 | 68,849 (`example_msm_bronze_fittings`, 112 elements) | 1,487,390 |
| Elements | 2 | 14 | 112 | 1,365 |
| Asset bytes | 0 | 3,295 | 9,860 | 221,088 |
| Largest asset | 0 | 1,196 | 6,692 | |

The 20 kinds the examples use most (`msm:block`, recipes, models, structure templates, `msm:item`, functions, `msm:geo_model`, advancements, `msm:entity`, `msm:animation`, item tags, `msm:area`, lang, loot tables, function tags, `msm:world_setup`, `msm:game`, villager trades, features, placed features; MSM sends no usage counts, so "most added" is measured as "most used in the library") as one-element templates from their first template: 208 to 2,998 bytes raw, 275 to 540 zipped. No library entry has a sound; a user's song is the size driver. Zipping 20 elements and 20 pictures takes about 45 ms, a 5 MB package about 300 ms, and unzipping it 9 ms (`ziptime.mjs`).

**Recommendation for D6's limits:** package **5 MB** (zipped), **512 KB** picture (held: the largest library picture is 6.7 KB, and the card picture is drawn at 128 px, `tools/community-repo/picture.ts`), plus two the ADR lacks: **16 MB unzipped** and **2,000 entries** (the largest example has about 120 files; the structure-heavy games unzip to 0.6 MB). Packages above 1 MB go to `review` (KQ1).

### KQ6 Placeholders

**The reference index does not see enough to write placeholders.** Of the 1,940 strings in the library's elements that hold the project's namespace, the index (schema references and function text references, as the session builds it) sees 1,310; it misses **630** (32 %):

| Form | Strings | Seen as a typed reference | Seen as a text reference | Not seen |
|---|---|---|---|---|
| A whole id (`ns:path`, `#ns:path`) | 1,652 | 1,268 | 0 | 384 |
| A translation or other dotted key (`item.ns.ruby`, `ns.area.x`, team names) | 208 | 0 | 0 | 208 |
| An id inside a short text (a function line, a script line, SNBT) | 70 | 0 | 38 | 32 |
| An id inside a long text | 5 | 0 | 4 | 1 |
| The namespace as a word (`mod_id`, a HUD's `namespace`) | 5 | 0 | 0 | 5 |

Not seen, by kind (the 32 kinds are in `measured.json` with samples): `minecraft:model` texture ids 124; `minecraft:function` dotted names 112 and ids 6; `msm:entity` model, animation and event ids 109; `minecraft:lang` keys 69; `msm:game` 53; `minecraft:structure_template` palette names and SNBT 29; `msm:block` 25 and `msm:item` 21 (event ids, `events` keys); `msm:script` 16 (ids in JavaScript text); `minecraft:advancement`, `msm:vehicle`, `msm:effect`, `msm:rules`, `msm:main_lobby`, `msm:fluid`, `minecraft:recipe` and others a few each. The same gaps mean **Rename with references** (ADR 0016) leaves these strings behind today; a finding for the close, outside this plan.

**So placeholders are written by a textual rule over every string, and the index then checks the result.** Rules compared, by writing `{{namespace}}` into the source bundle built in `spikesrc` and replacing it with `newmod`, against the same entry built in `newmod` (elements only; the pack metadata kinds `msm:mod` and `minecraft:pack_mcmeta` left out, as a template never holds them):

| Rule | Equal (of 324) | With the namespace `ruby` (a word the library also uses) |
|---|---|---|
| `ns:` only | 268 | 266 |
| `ns:` and `ns.` at a token's start | 311 | 308 |
| **`ns:`, `ns.` and `ns/` after anything but a letter, digit, `_` or `-`** | **316** | **313** |
| The namespace as a word | 320 | 304 |
| Every occurrence | 320 | 304 |

The proposed rule (third row) leaves eight differences, none of them a broken reference: four structure sets whose `salt` is a hash of the source id (kept as the source's value: harmless, but two mods with the same template share a spacing grid; B1458 may give a new salt on adding), a HUD's bare `namespace` value, and three starters' `tellraw` sentences naming the namespace as a word (prose, left alone). The word rule is better with an odd namespace but breaks 16 entries when the namespace is an ordinary word (`ruby` replaced inside `polished_ruby`, `ruby_block`, `ruby.chime`), so it is not safe. With `ruby` the proposed rule's three extra misses are a static sound key `ruby.chime` (a real false positive: the template would carry `{{namespace}}.chime` and the added mod gets its own namespace there, still consistent) and two starters (`starter_custom_ore`, `starter_scripted_ore`) whose ore is named after a word the namespace equals. **Assets:** 108 entries differ only in picture bytes (Blockloom seeds from the id); the template carries the source's pictures as they are. Two text assets (`.png.mcmeta` of a trim) hold the namespace, so placeholders go into **text assets** (`.mcmeta`, `.json` models and animations) by the same rule and never into binary ones (PNG, Ogg).

**The base name** (`{{name}}`, ADR 0161 D3): written only inside the project's own ids, keys and asset paths (tokens starting `ns:`, `ns.` or `ns/`), where the base name is a whole part between characters that are not letters or digits. Across the 315 entries with a main thing of a name of three letters or more, replacing it with another name and the namespace with `newmod` kept **every own reference that resolved before resolving after: 315 of 315** (the index rebuilt on the result; references to pictures resolved against the renamed asset paths). `ruby_ore` and `ruby_block` become `{{name}}_ore` and `{{name}}_block` (meant: a template's companions follow its name); `rubyx` does not (10 such tokens); the base name inside Minecraft's own ids (30 cases, as in `minecraft:stone` when the name is `stone`) is never touched. Display names: the 336 element templates of the built-in plugins, made for `spikesrc:ruby_thing` and `newmod:opal_piece`, match after the two placeholders and a third, **`{{Name}}`** (the name in title case, "Ruby Thing"), for **334 of 336** (the other two: a structure set's salt and `msm:mod`). Other prose with the name (814 cases in the library, such as "Block of Ruby") is left as written.

**Recommendation for D3 and B1454:** the rule above for `{{namespace}}`; `{{name}}` inside own tokens and asset paths; `{{Name}}` for the exact title-case display name; text assets included, binary assets not; `msm:mod` and `minecraft:pack_mcmeta` never in a template; and the check (B1458) rebuilds the index on the replaced result and refuses a template whose own references stop resolving. E1's tests take KQ6's cases: a model's texture id, a lang key, a function's `team join ns.x` and `function ns:y`, a script's `"ns:chime"`, an SNBT `LootTable:"ns:z"`, a `.png.mcmeta`, a base name inside `ns:block/name_top` and inside `minecraft:name` (untouched).

### KQ7 See it

The Examples detail pane (`components/ExamplesDialog.tsx`, in the first paint's `index` chunk) has **no live views**: it lists "What it adds" with names and notes and shows a showcase clip for 13 examples. The pieces that do show a bundle live without the open mod already exist and are lazy: `liveviews/BundleLiveView.tsx` (one element's live view over a bundle, "a bundle with no open project", its view choices kept in memory under `BUNDLE_PREFS_KEY`; chunk 1,370 bytes) with `liveviews/LiveThings.tsx`, as Home's My things and the AI review use them, and `components/creator/CreatorPreview.tsx` (chunk 33,936 bytes) with `planCreate` against an empty project, as search's `ResultPreview` (22,979 bytes) builds a template or example in memory. **Recommendation for B1461:** See it = the template's elements with placeholders replaced by a preview namespace and name (`PREVIEW_NAMESPACE` as the Examples pane), `bundlePreviewProject` and `bundleAssetReader` over the package's bytes, `CreatorPreview` for blocks, items and mobs and `BundleLiveView` for the rest; its own new code is a wrapper of a few KB (the existing chunks are shared, not copied). Lowering one library entry takes 0.26 ms at the median and 73 ms at most (KQ10), so the 2 s budget is held.

### KQ8 Plugins giving templates as data

A plugin can already give a template whose `data()` returns literal JSON (an `ElementTemplate`) or an example whose `build()` returns a fixed `ContentBundle`; the data form would be one member such as `templatePackages?: { id, title, description, category, files: ContentBundle-with-placeholders }[]` in `PluginContributions` (types only in `@msm/plugin-api`, about 1 KB of declarations, no runtime bytes there; the host's reader is B1458's model). No plugin needs it today: the catalogue lists no plugin yet and the built-in templates are code. **Recommendation for D12 and D-j:** keep reserve **B1466**; the plugin API stays at **1.56.0** (B1458 needs no member).

### KQ9 The key in tests

Every place a key is made, read or kept today:

| Place | What |
|---|---|
| `app/src/main/platform/plugin-catalogue-facts.ts` | `CATALOGUE_PUBLIC_KEY = ''` since B858 (`65a117d0`, 2026-12-03); `git log -S` shows no commit ever set another value, so **no released app has a key** and none has ever read an index |
| `app/src/main/index.ts` | `publicKey: cataloguePublicKey()` (null), replaced by the e2e seam's key |
| `app/src/main/e2e-hooks.ts` | `MSM_E2E_CATALOGUE`'s `publicKey`, only while `MSM_E2E_PROJECT_DIR` is set |
| `app/e2e/plugins-catalogue-path.spec.ts` | `generateKeyPairSync('ed25519')` at run time |
| `app/test/main-plugin-catalogue.test.ts` | two pairs at run time |
| `tools/community-repo/plugins/sign.ts`, `plugins.test.ts` | `generateSigningKeys()` at run time; `privateKeyFrom`, `publicKeyOf`, `publicKeyBytes`; the README's `node` line for the user |
| **Committed:** `app/test/fixtures/plugin-signature/signing.pub.pem` (used by `main-plugin-packages.test.ts`), the same key in `docs/reference/spikes/b840/spike-src/sign/signing.pub.pem` and as `publicKeyRaw` in `docs/reference/spikes/b840/results/s8.json` | **one Ed25519 test public key** (SHA-256 of its 32 bytes `edf397d5…db7094`); its private key is in no file of the repository |
| `app/e2e/assets/catalogue/key.pem`, `app/test/fixtures/plugin-broker/key.pem` | P-256 TLS keys of the test certificate for `plugin.test`, not Ed25519; not catalogue keys |
| `community/` | no `catalogue-key.pub` (as D-e wants) |

**The guard test** (`app/test/catalogue-key.test.ts`, B1456) checks: `CATALOGUE_PUBLIC_KEY` is `''` or `cataloguePublicKey()` gives 32 bytes; it is none of `tools/community-repo/test-keys.json`'s keys (B1457 lists the B840 key above, from the three places, and any later fixture key, each by its base64 and its file); it is not any PEM public key under `app/test/fixtures/`, `app/e2e/assets/`, `tools/community-repo/**/test/fixtures/` or `docs/reference/spikes/` (the test reads them all, so a new fixture key cannot slip past the list); and no `catalogue-key.pub` exists under `community/` while the constant is `''`, and when it is set the file holds the same 44 characters.

**B1465's steps** (with the user's 44 base64 characters, never the private key):

1. Check the text: `cataloguePublicKey(text)` gives 32 bytes and the guard's lists do not hold it.
2. Write `community/plugins/plugins/catalogue-key.pub` (the text and a line end) and push `community/plugins/` and `community/templates/` to the community repository as its root (the user's access; HANDOFF item 36 step 4's settings in place: Actions may push and create pull requests, **Plugin check** and **Template check** required).
3. Run **Plugin index** and **Template index** once each with **Run workflow** (they sign `plugins/index.json` and `templates/index.json`, both empty, and commit both signatures).
4. Fetch both indexes and signatures (a clone, so no raw cache is involved) and run `cli.ts verify --repo` for plugins and templates against the pushed key file: both must say good.
5. Only then set `CATALOGUE_PUBLIC_KEY` (its comment dated the day the user gave it), run the guard test and the catalogue tests, build, open Get more against the live catalogue (both tabs say the catalogue is empty, state `ok`), and cut the release.

### KQ10 A template's editions and fit

- **Bedrock:** main's `bedrockExport:plan` takes what the window gathered (`gatherRequest`, `components/bedrock-export/gather.ts`): each element's `lowerBedrock`, made by the renderer, and the **project paths** of the pictures and sounds, which main reads from the **open project's folder**. So a plan of an in-memory project works at **Save**, where the template's pictures are the open mod's own files at the same paths; for a received template (not on disk) the plan has no pictures and must not decide `editions` (the manifest's value stands). Gather and plan together, in Node over each library entry: **1.1 ms at the median, 9.7 ms at p95, 42 ms at most** (plus one IPC round trip); 72 of the 324 entries leave nothing out on `mc-26.4`. `editions`: `java` when the mod is Java or Both and every element lowers on its targets; `bedrock` too when the plan leaves nothing out (a Bedrock or Both mod; ADR 0160's marks). Words for the card: **Works on**: "Java" or "Java and Bedrock"; a template that leaves things out on Bedrock: "On Bedrock, 3 of its 12 things are left out." (B1463 for search).
- **Fit on the mod's version, per element** (in order): the kind is registered; the template's own `targets` names the mod's target or the kind's `supports` (examples and templates) allows it; the kind's folder is not newer than the target (`folders.dataSince`, as `ElementForm.tsx`'s `newerOnly`); and lowering the element on that target gives no error (ADR 0158's `convertLowered` refusals are errors). Lowering each library entry with the built-in plugins took 0.26, 0.14 and 0.22 ms at the median, 10.7, 6.1 and 7.6 ms at p95 and 73, 62 and 68 ms at most on `mc-26.4`, `mc-26.3` and `mc-1.21.11`; 0, 1 and 10 entries are not offered or lower with an error there. The check on three targets for 20 elements is well inside E2's 2 s.

### KQ11 The index's mark

Today's readers **refuse** an unknown field anywhere: main's `catalogueIndexSchema` (`app/src/shared/ipc-contract.ts`) is `.strict()` at every level, so `checkIndex` answers `shape` for an extra field in a version entry, a plugin entry or the index (a scratch test with keys made at run time: `{"plain":"ok","versionMark":"shape","pluginMark":"shape","topLevelMark":"shape"}`), and Get more then says the catalogue cannot be trusted; the tools' `format.ts` refuses it too ("is not a field this format knows"). But no released app reads an index (KQ9: every release has an empty key), so **adding an optional field before B1465 breaks no app in anyone's hands**. **Recommendation for D-k:** the mark is an **optional `checked` field of a version entry** (`{ msm: "<version>", works: false }`), added to both readers by B1455 before B1465 ships the key; index format stays **1**; the re-check writes its findings into a bot-kept source file (`plugins/checked.json`, `templates/checked.json`) that the index build folds in, so the mark is signed with the index. After B1465, a new optional field would need a new `indexVersion`, so B1455 should also make both readers keep `.strict()` (a test pins it).

### KQ12 The element list's menu

- **What the list offers today:** a row opens its thing (click) and has **Remove** (a trash button); pictures can be dropped on a row; the list is one Tab stop with a roving focus (`list-keys.ts`, lazy). No rename, duplicate or menu. **Rename…**, **Duplicate**, **Delete** and plugin `element-menu` commands exist only on Home's My things cards (`components/home/MyThings.tsx`, a Radix `DropdownMenu`, with `App.tsx`'s `renameThing` and `duplicateThing`) and the palette's `renameElement`. B1459 reuses those handlers.
- **The Studio has no "More" menu:** its header (`components/EditorArea.tsx`, first paint) has **Edit in Creator**, **Hide preview** or **Show preview** and **Ask about this**. ADR 0161 D4's "the Studio's More" does not exist; **Save as a template…** goes in that header as a quiet button (measured below), or B1459 adds a small header menu.
- **Keys and focus:** Chromium sends `contextmenu` to the focused element for the context menu key and Shift+F10, so one `onContextMenu` on the list covers the mouse and both keys (placing the menu under the row when the event has no pointer position); verify in `templates-path` with Playwright's `keyboard.press('Shift+F10')`. The menu takes the focus to its first item, moves with Up and Down, closes on Escape and Tab and gives the focus back to the row.
- **First-paint cost** (scratch builds from an empty `app/out`, base first paint **5,719,859** bytes in 145 files, renderer **23,816,101**, main 11,821,473):
  - a More button on every row, the list's `onContextMenu` and a **lazy menu body with Radix's `DropdownMenu`**: **+3,432** bytes: `ElementSidebar` +1,432, and the rest because the bundler split Radix's menu code (shared with the first paint's My things) into four new preloaded chunks (`index.html` +319, chunk glue about +1,500, CSS +120); the body's chunk 1,342 bytes;
  - the same with the menu body written **without Radix** (`role="menu"`, its own keys) and the More button drawn without a new icon: **+1,289** (`ElementSidebar` +1,230, CSS +59); the body's chunk **1,856** bytes; renderer +3,145.
  - **Recommendation for D-h and B1459:** the second form; it fits B1459's 1,700 with the header button (below) only just, so B1459 keeps the row's code small.
- **Plugin `element-menu` commands** join as the menu's items through `elementMenuCommands(pluginCommandList.commands, kind)` (`commands/plugin-commands.ts`), as My things does, closing ADR 0137 F2.

### KQ13 Sizes against the shares

| Piece | Measured | Share (section 3) |
|---|---|---|
| Element list: More button, `onContextMenu`, lazy body (KQ12, without Radix) | first paint +1,289; body chunk 1,856 | B1459 1,700 |
| Studio header **Save as a template…** with **File > Open a template…**'s door and the `.msmtemplate` drop in `App.tsx`, and a lazy card | first paint +785 (all in `index`; the header button about 300 of it) | B1459 (header) and B1460 (door, drop) |
| Add dialog's **My templates** group head and a lazy group | `NewElementDialog` (a first-paint chunk) +265 | B1460 1,700 |
| Four palette commands with their words (no handlers yet) | first paint +770 | B1463 800 |
| `@msm/core/template` (skeleton of 240 lines: manifest, entries, placeholders, limits, the index's shapes) | 6,078 bytes minified, 2,521 gzipped; expect 8 to 10 KB written whole | B1458 18 KB (renderer), B1456 32 KB (main) |
| See it | a wrapper over `CreatorPreview` (33,936) and `BundleLiveView` (1,370), both existing chunks | B1461 24 KB |
| Save dialog, Get more's tab and card | not built; analogues: `ExportBedrockDialog` 12,240, `InstallQuestion` 5,251, `UpdateQuestion` 4,104, `GetMore` 8,793 | B1459 14 KB, B1461 24 KB |

`app.asar` was not measured (no `dist:dir`; the spike ships nothing). **Recommendation for D14:** the totals hold (first paint +5,000, renderer +80 KB, `app.asar` +120 KB), with two moves inside them: B1463's first paint 800 → **1,100** (the four commands alone take 770 before their handlers) and B1460's 1,700 → **1,400** (measured 265 and about 500); B1459 keeps 1,700 with the plain menu. Every new lazy piece imports `@msm/core/template` from its subpath, never through `@msm/core`'s index (which is in the first paint).

## Recommendations for ADR 0161 and the plan

- **D1:** one host (raw) as planned; reserve B1467 stays; the facts as an ordered list of base addresses; a mismatched signature with a kept good index read as "being updated, try again in a few minutes"; 429 as offline; pictures read for cards on screen and kept by SHA-256 (KQ2).
- **D3:** the placeholder rule of KQ6 (`{{namespace}}` at `ns:`, `ns.` and `ns/`; `{{name}}` inside own tokens and asset paths; `{{Name}}` for the title-case display name); text assets get placeholders, binary ones not; `msm:mod` and `minecraft:pack_mcmeta` never in a template; limits 5 MB zipped, 16 MB unzipped, 2,000 entries, 512 KB picture.
- **D5:** the form's file field is `type: upload` with `accept: ".zip"` and `required: true`; the sentence and licence are `input` fields filled from the address; `template.json`'s licence is the one that counts; the intake downloads without a token.
- **D6:** the intake runs the whole check on the issue (KQ4); `refused` on the issue, `review` as a pull request for a maintainer, `auto` as a pull request whose check is dispatched (verify at implementation; else one maintainer press); packages above 1 MB go to `review`; both index workflows in one concurrency group, checking out the default branch and pushing without rebase.
- **D12 / D-j:** reserve B1466; plugin API 1.56.0.
- **D14:** totals hold; B1463 1,100 and B1460 1,400 of first paint; the plain element menu.
- **D-k:** an optional `checked` field of a version entry, index format 1, both readers changed by B1455 before B1465.
- **New for the plan:** a template file named `.zip` dropped on the window or opened by Bring in goes to **Bring in** today (`isBringInFile` takes `.zip`); B1456 or B1460 makes Bring in's reader hand a zip with a root `template.json` to **Open a template…**, and the drop handler takes `.msmtemplate` before Bring in.

## Briefs the answers move

- **B1454:** the placeholder rule, `{{Name}}`, text assets, the two left-out kinds, the limits above and KQ6's cases as E1's tests; the salt left as the source's.
- **B1455:** KQ11's optional `checked` field in both readers, `checked.json` folded into the index, the strict readers pinned; the re-check's schedule stops after 60 quiet days (a line in the re-check's README and `CONTRIBUTING-*`).
- **B1456:** the ordered base addresses, the "being updated" reading of a mismatched signature, pictures by SHA-256, the guard test of KQ9, and the `.zip` hand-over from Bring in's reader if B1460 does not take it.
- **B1457:** the five workflows' permissions (KQ1), the intake of KQ4 with the `upload` field, the shared concurrency group, default-branch checkout and no rebase, `test-keys.json` with the B840 key's three places, packages above 1 MB to `review`, the 16 MB and 2,000 limits.
- **B1458:** placeholders written by rule and checked by rebuilding the index (not written from the index); `editions` only at Save, from `gatherRequest` and `bedrockExport:plan` over the template's elements with the open mod's paths; fit by the four steps of KQ10.
- **B1459:** the element menu without Radix and the More button without a new icon; **Save as a template…** in `EditorArea`'s header (no Studio More menu exists); `renameThing` and `duplicateThing` reused; Shift+F10 and the context menu key through `contextmenu`.
- **B1460:** the `.msmtemplate` drop before Bring in's `.zip`; first paint 1,400.
- **B1461:** See it over `BundleLiveView`, `LiveThings` and `CreatorPreview`, not the Examples pane.
- **B1463:** first paint 1,100; the words "Works on", "Java and Bedrock" and "On Bedrock, … are left out." for search.
- **B1465:** the five steps of KQ9; the live answers to KQ2's cache and 429s and KQ4's dispatched check recorded.
