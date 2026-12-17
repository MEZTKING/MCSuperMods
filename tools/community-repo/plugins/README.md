# community-repo/plugins

The plugin catalogue of the [MCSuperMods community repository](https://github.com/MEZTKING/MCSuperMods-Community) (ADR 0137 D8, D9; B857): its file format, the index the app reads and its signature, and the review of a pull request that adds or changes a plugin. The app's side (Get more, updates, recall) is B858.

The community repository's own files (its workflows, the pull request template, `CONTRIBUTING-plugins.md`, the `CODEOWNERS` lines and the empty catalogue) are kept in this repository under [`community/plugins/`](../../../community/plugins/), laid out as at the community repository's root, and pushed there by hand.

```sh
node tools/community-repo/plugins/cli.ts index --repo <community checkout> [--check]
node tools/community-repo/plugins/cli.ts sign --repo <community checkout>          # key in MSM_CATALOGUE_SIGNING_KEY
node tools/community-repo/plugins/cli.ts verify --repo <community checkout> [--public-key <base64>]
node tools/community-repo/plugins/cli.ts check --base <dir> --head <dir> --author <login> [--download] [--summary <file>] [--json <file>] [--github-output <file>]
node tools/community-repo/plugins/cli.ts describe <package> --url <url> --date <YYYY-MM-DD> --changelog <text>
node tools/community-repo/plugins/cli.ts public-key                               # key in MSM_CATALOGUE_SIGNING_KEY
node tools/community-repo/plugins/cli.ts recheck-release --out <dir> [--github-output <file>]
node tools/community-repo/plugins/cli.ts recheck --repo <community checkout> --kit <installed kit folder> --msm <version> [--summary <file>]
node tools/community-repo/plugins/cli.ts checked --repo <community checkout>
```

Exit codes: 0 done, 1 refused (or out of date, or not signed), 2 a wrong command line.

## Adding a plugin (for plugin makers)

1. `msm-plugin build`, `msm-plugin check dist` (no errors), `msm-plugin pack dist --out release`.
2. Publish the `.msmplugin` where it will not change (a GitHub release file of the plugin's repository).
3. `node tools/community-repo/plugins/cli.ts describe release/<id>-<version>.msmplugin --url <its URL> --changelog "<what changed>" --date <today>` prints the version entry, read from the package.
4. In a fork of the community repository, add `plugins/<id>/plugin.json` (the format below) with that entry in `versions`, and any pictures in `plugins/<id>/pictures/`. Open a pull request with `?template=plugin.md`.
5. "Plugin check" downloads and checks the package; "Plugin merge" posts the review and merges a version that asks for no more, or labels the pull request `needs-maintainer`.

A new version is one more entry in `versions`; listed entries never change. `CONTRIBUTING-plugins.md` in the community repository says the same for plugin makers.

## Recalling a version (for maintainers)

Add a line to `plugins/recalled.json` in a pull request of your own and merge it:

```json
{
  "formatVersion": 1,
  "recalled": [
    {
      "date": "2026-12-03",
      "id": "ann.glow",
      "note": "https://github.com/MEZTKING/MCSuperMods-Community/issues/12",
      "reason": "It deletes the mod's pictures when you export.",
      "version": "1.2.0"
    }
  ]
}
```

`"version": "*"` recalls every version. The merge starts "Plugin index", which rebuilds and signs the index; at its next check the app turns the version off, shows the reason and links the note (B858). Nothing is removed from anyone's disk. A recall stays in the list; a plugin can also leave the catalogue (its folder removed by its owner or a maintainer), which does not recall it.

## The re-check (ADR 0161 D9, B1455)

"Plugin re-check" (`plugins-recheck.yml`, weekly on Mondays and by hand after a release) runs every listed plugin's newest version that is not recalled against MCSuperMods' newest published release:

1. `recheck-release` reads the release from GitHub's public address (`api.github.com/repos/MEZTKING/MCSuperMods/releases/latest`, no token; an unauthenticated runner may make 60 such requests an hour) and downloads its `msm-plugin-api-<v>.tgz` and `msm-plugin-kit-<v>.tgz`; a missing release or tarball stops the run and changes nothing.
2. The workflow installs both with `npm install --ignore-scripts` in a folder of their own.
3. `recheck` downloads each package (size and SHA-256 checked), reads it with main's package reader, runs the release's `msm-plugin check` and starts it in the release's test host, exactly as `check` does, and writes `plugins/checked.json`: one line a plugin (`id`, `version`, `msm`, `works`), by id, rewritten only when it changes. A package that cannot be downloaded keeps the line it had. This job runs plugins, so it holds no secret and cannot write.
4. A second job checks the file again (`checked`: its format, and every line names a listed version), commits it straight to the default branch (a pull request opened by the workflow's token would wait for a maintainer to approve its checks) and starts "Plugin index", since its own push starts no run. It needs `contents: write` and `actions: write`, and shares the concurrency group `catalogue-index` with the index workflows.

The index folds each line into the version it names as `"checked": { "msm": "1.5.41", "works": false }`, so the mark is signed with the index; the app says "Does not work with MCSuperMods 1.5.41 yet." and offers no install for that version. A mark that names a version no longer listed is left out. `checked.json` is written only by the workflow; a pull request that changes it is refused (`catalogue.maintainers-only`), or waits for a maintainer when a maintainer opens it.

GitHub turns a public repository's schedules off after 60 days without activity; run "Plugin re-check" by hand to turn it back on.

## Setting up the signing key (once, for the maintainer)

The index is signed with Ed25519; the app checks it with the 32-byte public key it ships.

1. Make the key pair on your own computer (Node 24, no package needed). This writes the private key to `catalogue-key.pem` and prints the public key:

   ```sh
   node -e "const c=require('node:crypto');const k=c.generateKeyPairSync('ed25519');require('node:fs').writeFileSync('catalogue-key.pem',k.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600});console.log(k.publicKey.export({type:'spki',format:'der'}).subarray(12).toString('base64'))"
   ```

2. Add the whole PEM text as the community repository's Actions secret **`MSM_CATALOGUE_SIGNING_KEY`** (Settings > Secrets and variables > Actions, or `gh secret set MSM_CATALOGUE_SIGNING_KEY < catalogue-key.pem`). Keep a copy offline and delete `catalogue-key.pem`.
3. Commit the printed public key (44 characters of base64) as `plugins/catalogue-key.pub` in the community repository. `sign` refuses a key whose public half is not this file, and `verify` checks against it.
4. Give the same public key to the app: B858 puts its 32 bytes in the app (main passes them to `verifyIndexSignature` in `app/src/main/platform/plugin-packages.ts`).
5. Run "Plugin index" once by hand (Actions > Plugin index > Run workflow) to sign the empty index.

A new key means a new app release with the new public key; until people update, their app refuses the newly signed index and keeps its cached one.

## The format (version 1)

Every file names its version; a reader refuses one it does not know. JSON schemas for editors are `plugins/plugin.schema.json` and `plugins/index.schema.json` in the community repository (`format.ts` is the reader; a test keeps their fields the same).

`plugins/<id>/plugin.json`, written by the plugin's maker:

| Field | What it holds |
|---|---|
| `formatVersion` | `1` |
| `id` | the plugin's id (its manifest's), the name of its folder; not in `msm.` or `minecraft.` |
| `name`, `sentence`, `author` | its name, one plain sentence, who made it |
| `owner` | the GitHub account that first added it; only it (or a maintainer) may change the plugin |
| `source`, `licence` | its source repository (`https:`) and an SPDX licence id |
| `pictures` | up to four `pictures/<name>.png` of at most 512 KB, beside it |
| `versions` | each: `version`, `url` (`https:`), `sha256`, `size` (at most 20 MB), `api` (the manifest's `apiVersion`), `permissions`, `capabilities`, `experimental`, `livePreview`, `changelog`, `date` (`YYYY-MM-DD`) |
| `$schema` | optional, ignored |

`plugins/recalled.json` (`formatVersion`, `recalled`: `id`, `version` or `*`, `reason`, `date`, optional `note`) and `plugins/maintainers.json` (`formatVersion`, `maintainers`: GitHub accounts) are changed by maintainers only; `plugins/checked.json` (`formatVersion`, `checked`: `id`, `version`, `msm`, `works`) by the re-check only.

`plugins/index.json`, written only by the workflow: `indexVersion` 1; `plugins` by id, each with `id`, `name`, `sentence`, `author`, `source`, `licence`, `pictures` (paths beside the index, `<id>/pictures/<name>.png`) and `versions` newest first (permissions in the order of `PLUGIN_PERMISSION_CODES`, network hosts sorted; the re-check's optional `checked` mark on the version it ran); `recalled` by id then version; `updated`, the newest date of a version or recall (`null` when empty; never the clock). Keys sorted, two spaces, a final newline: the same files always give the same bytes. `plugins/index.json.sig` is the base64 of the raw 64-byte Ed25519 signature over those exact bytes (88 characters, no line ending).

## What the check decides

`check` compares the pull request's files with its base. Each finding is an error (the pull request is refused), for a maintainer (`review`), or a note. With `--download` (CI only) each new version's package is also downloaded (stopped past its stated size), its size and SHA-256 compared, read by main's own `readPluginPackage`, checked by the kit's `checkPlugin` (`msm-plugin check`) in a folder of its own, and started in the kit's `createTestHost`; the version before is read too, to list the files and contributions that changed. The package stage only refuses or notes, so "Plugin merge", which never downloads or runs a plugin, decides from the files alone after "Plugin check" passed.

| Code | Severity | When |
|---|---|---|
| `catalogue.base-invalid` | error | the base branch's catalogue cannot be read |
| `catalogue.index-by-hand` | error | `index.json` or `index.json.sig` in the pull request |
| `catalogue.maintainers-only` | error, or review for a maintainer | another file of `plugins/` (recalls, maintainers, the public key, the schemas) |
| `catalogue.outside-plugins` | review | a file outside `plugins/` (a workflow change is never automatic) |
| `catalogue.file-not-allowed` | error | anything in a plugin's folder but `plugin.json` and its pictures |
| `catalogue.entry-invalid` | error | `plugin.json` (or a maintainer's file) is not as the format says |
| `catalogue.not-owner` | error | the author is not the plugin's owner, or names someone else as owner of a new plugin (a stolen id) |
| `catalogue.id-taken` | error | a new plugin in a namespace another owner listed first |
| `catalogue.owner-changed` | review, or error | the owner moves |
| `catalogue.owner-other`, `catalogue.maintainer-change` | review | a maintainer adds or changes someone else's plugin |
| `catalogue.new-plugin` | review | each new plugin |
| `catalogue.plugin-removed` | review | a plugin leaves the catalogue |
| `catalogue.listing-changed` | review | its name, sentence, author, source, licence or pictures change |
| `catalogue.licence-unknown` | review | a licence not in `OPEN_LICENCES` |
| `catalogue.picture-invalid` | error | a picture missing, not PNG or over 512 KB |
| `catalogue.version-changed` | error | a listed version's entry changes |
| `catalogue.version-removed` | review | a listed version is taken out (recall it instead) |
| `catalogue.version-order` | error | a new version not newer than the newest listed |
| `catalogue.permissions-grown` | review | a version asks for a permission (or a `network` host) the version before did not |
| `catalogue.package-too-large` | error | a stated size over 20 MB (refused before downloading) |
| `catalogue.download-failed` | error | the URL is not `https:`, answers an error, or redirects to plain `http:` |
| `catalogue.size-differs`, `catalogue.hash-differs` | error | the package is not the size or SHA-256 its entry says |
| `catalogue.package-invalid` | error | main's package reader or the manifest check refuses it |
| `catalogue.manifest-differs` | error | the id, version, API range, permissions, capabilities, experimental points or licence differ from the package's manifest |
| `catalogue.live-preview-differs` | error | `livePreview` is not what the check found |
| `catalogue.kit-check` | error, or note | an error of `msm-plugin check` (its warnings and notes are notes) |
| `catalogue.permission-undeclared` | error | the bundle makes a call its permissions do not cover, or one was refused while it started |
| `catalogue.load-failed` | error | it did not start in the kit's host |
| `catalogue.previous-unread` | note | the version before could not be read to compare |
| `catalogue.words` | note | a name or sentence that reads like an id |

The verdict is `refused` with any error, `review` with anything for a maintainer, else `auto` (ADR 0137 question 1's default: a version from its owner that asks for the same or fewer permissions merges by itself).

## Files

| File | What it holds |
|---|---|
| `format.ts` | The format: types, versions, limits, readers, canonical JSON, versions and permissions compared. |
| `index.ts` | Reading a repository's catalogue and building the byte-stable index. |
| `sign.ts` | The key, the signature and checking an index as the app will. |
| `check.ts` | The pull request's review: the data stage, the download (a function taking a fetcher), the package stage and the summary. |
| `recheck.ts` | The re-check: the newest release's kit found and loaded, each listed plugin's newest version run in it, `checked.json` written and checked. |
| `commands.ts`, `cli.ts` | The command line (`cli.ts` registers the workspace hooks first). |
| `plugins.test.ts` | Tests against fixture repositories, without the network. |
| `test/fixtures/` | `sources/` (five fixture plugins), `packages/` (them packed by the kit), `catalogue/` (a community repository with two plugins and its golden `index.json`). `UPDATE_GOLDENS=1` packs and writes them again. |
