# community-repo/templates

The template catalogue of the [MCSuperMods community repository](https://github.com/MEZTKING/MCSuperMods-Community) (ADR 0161 D5, D6, D9; B1457): the files of `templates/`, the signed index the app reads, the check of a template, the intake of one shared through the issue form, recalls and the weekly re-check. The shapes themselves (`template.json`, `template-entry.json`, `recalled.json`, `index.json`) and the placeholders live in `@msm/core/template` (B1454), read by the app's main and renderer too. The app's side (My templates, Get more's Templates) is B1456 and the briefs after it.

The community repository's own files (the issue form **Share a template**, the four workflows, the pull request template, `CONTRIBUTING-templates.md` and the empty catalogue) are kept in this repository under [`community/templates/`](../../../community/templates/), laid out as at the community repository's root beside [`community/plugins/`](../../../community/plugins/), and pushed there by hand when the catalogue opens (B1465). Nothing here creates or changes anything on GitHub.

```sh
node tools/community-repo/templates/cli.ts index --repo <community checkout> [--check]
node tools/community-repo/templates/cli.ts sign --repo <community checkout>          # key in MSM_CATALOGUE_SIGNING_KEY
node tools/community-repo/templates/cli.ts verify --repo <community checkout> [--public-key <base64>]
node tools/community-repo/templates/cli.ts check --base <dir> --head <dir> (--author <login> [--body <file>] | --pr <pr.json>) [--files-only] [--summary <file>] [--json <file>] [--github-output <file>]
node tools/community-repo/templates/cli.ts describe <package> --changelog <text> [--date <YYYY-MM-DD>] [--picture <file>]
node tools/community-repo/templates/cli.ts recall --repo <community checkout> --id <id> --version <version|*> --reason <text> [--date <YYYY-MM-DD>] [--note <url>]
node tools/community-repo/templates/cli.ts intake-link --event <issue event file> [--github-output <file>]
node tools/community-repo/templates/cli.ts intake --event <issue event file> --repo <community checkout> --out <dir> [--package <file>] [--final-url <url>] [--github-output <file>]
node tools/community-repo/templates/cli.ts recheck --repo <community checkout> --msm <version> [--summary <file>]
node tools/community-repo/templates/cli.ts checked --repo <community checkout>
```

Exit codes, as the plugins' tools: 0 done, 1 refused (or out of date, or not signed), 2 a wrong command line.

## One key

The template index is signed by the **same** Ed25519 key as the plugin index (the secret `MSM_CATALOGUE_SIGNING_KEY`, read only by `plugins-index.yml` and `templates-index.yml`, in their Sign step) and checked against the **same** public key file, `plugins/catalogue-key.pub`; `sign.ts` uses the plugins' own helpers unchanged. The app checks both indexes with its one constant, `CATALOGUE_PUBLIC_KEY`. Setting the key up is the plugins' README's "Setting up the signing key"; then also run "Template index" once by hand. Until the user gives the key, no `catalogue-key.pub` exists under `community/` (a test), and every test makes its keys at run time. A key committed for a fixture lives only under a `test/fixtures/` folder and is listed in [`../test-keys.json`](../test-keys.json) (its base64 and the files that hold it), which the app's guard test (`app/test/catalogue-key.test.ts`) refuses and this folder's test keeps complete.

## The files (format 1)

`templates/<id>/`, one folder a template (its id `<author>.<name>`):

- `template-entry.json`: `formatVersion`, `id`, `title`, `description`, `category`, `author` (the newest version's `template.json` words), `owner` (the GitHub account that first shared it), optional `talk` (the issue where it was shared) and `versions`. Each version: `version`, `file` (`<id>/<version>.msmtemplate`), `sha256`, `size` (at most 5 MB), `date`, `madeWith`, `targets`, `editions`, `plugins`, `elements`, `hasScripts`, `licence` (as its `template.json`), `changelog`, `picture` (the SHA-256 of `<version>.png`). `checked` is written by the re-check only and `bedrock` by the index only, never in an entry.
- `<version>.msmtemplate`: the package, as MCSuperMods saved it.
- `<version>.png`: the card's picture, the package's own `picture.png`.

`templates/recalled.json` (`formatVersion`, `recalled`: `id`, `version` or `*`, `reason`, `date`, optional `note`) is changed by maintainers only, with `recall`; `templates/checked.json` (`formatVersion`, `checked`: `id`, `version`, `msm`, `works`) by the re-check only.

`templates/index.json`, written only by "Template index": `indexVersion` 1; `templates` by id, each the entry without its owner and with its versions newest first, the re-check's optional `checked` mark on the version it names, and each version's optional `bedrock` count (`leftOut` of `total` things, ADR 0163 D9; B1503) from Export for Bedrock's own `plan` over its package in the check's names on the first version it names with Bedrock facts (`bedrock.ts`, through `tools/check-bedrock-addon`'s gather; none where no version it names has Bedrock facts), so a card says "On Bedrock, 1 of its 3 things are left out." without the package; `recalled` by id then version; `updated`, the newest date of a version or recall (`null` when empty; never the clock). Keys sorted, two spaces, a final newline, checked by the app's own `readTemplateIndex` before it is written: the same files always give the same bytes. Building it also checks each listed version's package and picture against the size and SHA-256 its entry names, since the app pins both by them. `templates/index.json.sig` is the base64 of the raw 64-byte Ed25519 signature over those bytes. JSON schemas for editors: `templates/template-entry.schema.json` and `templates/index.schema.json` (a test keeps their fields the readers').

## Sharing through the issue form (the intake)

**Share it…** in MCSuperMods (B1460) writes `<id>-<version>.zip` and opens `https://github.com/MEZTKING/MCSuperMods-Community/issues/new?template=share-a-template.yml&title=…&description=…&licence=…` (the facts' address, B1456). The form's ids and labels are `intake.ts`' `FORM_IDS` and `FORM_LABELS`: `description` "In one sentence" and `licence` "Licence" (text inputs, filled from the address; the licence as `CC-BY-4.0`, `CC0-1.0` or `MIT`, or `CC BY 4.0`, `CC0`), `template` "The template file" (`type: upload`, `accept: ".zip"`, required), `changes` "What changed" and `own` "Your pictures and sounds" (the tick "The pictures and sounds are my own, not Minecraft's", required). The form puts the label `share-a-template` on the issue (the label must exist in the repository; B1465).

"Template intake" (`template-intake.yml`, on `issues` opened or edited with that label) runs in two jobs:

1. **check** (`contents: read`, no saved credentials, no secret): `intake-link` reads only the section under "The template file" and takes the single link matching `^https://github\.com/user-attachments/files/\d+/[A-Za-z0-9._-]+\.zip$`; `curl -L` downloads it (https only, 5 MB at most, the address it ended at written down); `intake` refuses a download that ended off GitHub's attachment hosts (`ATTACHMENT_HOSTS`, verify at implementation), reads the package, refuses a licence on the form that differs from `template.json`'s, writes the entry, the package and the picture under `out/files/templates/<id>/`, runs `checkTemplateChange` on them as the issue's author with the issue's tick, and writes `out/comment.md` (the verdict's words) and `out/pr.md`.
2. **answer** (`contents`, `pull-requests`, `issues` and `actions: write`; runs no MCSuperMods tool): posts the comment, and for `review` and `auto` copies only `templates/<id>/` into a branch `template/<id>-<version>`, pushes it and opens its pull request (whose body carries the tick, `Closes #<issue>` and a marker naming the maker); `review` gets the label `needs-maintainer`, `auto` gets "Template check" started on the branch by `workflow_dispatch` (a pull request opened by the workflow's token starts no check by itself). Whether that run counts as the required check, and whether its `workflow_run` starts "Template merge", is checked when the catalogue opens (B1465; verify at implementation); if not, an `auto` template waits for one maintainer's press (ADR 0161 vetoable default 8).

A maker who prefers Git opens a pull request of their own (`CONTRIBUTING-templates.md`, `?template=template.md`), made with `describe`.

## What the check decides

`check` compares the change's files with its base. A new version's package is read under the limits (5 MB zipped, 2,000 files and 16 MB unpacked, the picture 512 KB), compared with its entry, and, unless `--files-only`, added to an empty project as the mod `community_check` with the name `sample` and checked by `tools/check-project`'s `checkProject` on each target its manifest names that this MCSuperMods knows (the app's session, every validator, both packs and the Fabric mod jar). Nothing a template holds is run. "Template merge" runs `--files-only`: only the files decide `review`, the lowering only refuses or notes.

| Code | Severity | When |
|---|---|---|
| `template.base-invalid` | error | the default branch's templates (or `plugins/maintainers.json`) cannot be read |
| `template.index-by-hand` | error | `index.json` or `index.json.sig` in the change |
| `template.maintainers-only` | error, or review for a maintainer | `recalled.json`, `checked.json` or a schema |
| `template.outside-templates` | review | a file outside `templates/` |
| `template.file-not-allowed` | error | anything in a template's folder but its entry, `<version>.msmtemplate` and `<version>.png` of a listed version |
| `template.entry-invalid` | error | an entry not as the format says, or a `checked` or `bedrock` written in it |
| `template.not-owner` | error | the author is not the template's owner, or names someone else as owner of a new one |
| `template.id-taken` | error | a new template whose `<author>.` another owner listed first |
| `template.owner-changed` | review, or error | the owner moves |
| `template.owner-other`, `template.maintainer-change` | review | a maintainer adds or changes someone else's template |
| `template.new-maker` | review | the first template from an owner the catalogue does not list yet |
| `template.removed` | review | a template leaves the catalogue |
| `template.listing-changed` | review | its title, sentence, category, author or talk address change |
| `template.version-changed` | error | a listed version's entry or files change |
| `template.version-removed` | review | a listed version is taken out (recall it instead) |
| `template.version-order` | error | a new version not newer than the newest listed |
| `template.files-differ` | error | the package or picture is missing, or not the size or SHA-256 the entry says |
| `template.large` | review | a package above 1 MB (vetoable default 9) |
| `template.package-invalid` | error | the package is damaged, too large or not as the format says |
| `template.manifest-differs` | error | the entry's fields differ from its `template.json` |
| `template.no-picture`, `template.picture-differs` | error | no `picture.png`, or not the picture beside the entry |
| `template.has-scripts` | review | a script, a function or a rule |
| `template.plugin-unlisted` | error | a needed plugin not in `plugins/index.json` |
| `template.kind-unknown` | error | a kind no built-in plugin adds, with no plugin named |
| `template.plugin-kinds` | review | things of a plugin's kinds, which this check does not lower |
| `template.check-failed` | error | an error when added and lowered on a target, in the app's words |
| `template.target-unknown` | note, or error | a target this check does not know (an error when it knows none) |
| `template.check-warnings` | note | the warnings the app would show |
| `template.no-tick` | error | a new version without the maker's tick |

The verdict is `refused` with any error, `review` with anything for a maintainer, else `auto` (vetoable default 2: a later template from a maker with an earlier merged one, without scripts). The intake adds its own refusals in words (no link, a link elsewhere, two files, a failed download, a download that ended off GitHub, a licence that differs).

## The re-check

"Plugin re-check" (`community/plugins/.github/workflows/plugins-recheck.yml`, weekly and by hand) has a `templates` job (`contents: read`) that checks MCSuperMods out at the newest release's tag and runs `recheck`: every listed template's newest version that is not recalled added and lowered as `check` does, one line a template in `templates/checked.json` (`id`, `version`, `msm`, `works`), rewritten only when it changes. A release from before these tools keeps the file as it is. The commit job checks it (`checked`), commits it with the plugins' marks and starts "Template index", which folds each line into the version it names. GitHub turns a public repository's schedules off after 60 days without activity; run it by hand to turn it back on.

## Recalling a version (for maintainers)

`recall --repo <checkout> --id ann.ruby-block --version 1.1.0 --reason "Its block drops nothing." --note <issue>` adds the line to `templates/recalled.json`; commit and merge it, and "Template index" rebuilds and signs the index. `--version '*'` recalls every version.

## Files

| File | What it holds |
|---|---|
| `format.ts` | The repository's paths, a package read from its zip under the limits, `checked.json`, the licences in words. |
| `index.ts` | Reading a repository's templates (each listed package and picture checked) and building the byte-stable index. |
| `bedrock.ts` | A version's Bedrock count for the index, from Export for Bedrock's plan. |
| `sign.ts` | Signing and verifying the index with the plugins' key helpers and key file. |
| `check.ts` | The check of a change, the lowering on each target, the summary, `describe`. |
| `intake.ts` | The issue event, the form's answers, the attachment's link, the files and words of the intake. |
| `recheck.ts` | The re-check and `checked.json`. |
| `commands.ts`, `cli.ts` | The command line (`cli.ts` registers the workspace hooks first). |
| `templates.test.ts` | Tests against fixture repositories, without the network or a committed key. |
| `test/fixtures.ts` | The fixture templates, made from code with flat-colour pictures. |
| `test/yaml.ts` | A strict reader of the workflows' YAML, for the tests (no YAML package is a dependency). |
| `test/fixtures/` | `catalogue/` (a community repository with two templates, a recall, marks and its golden `index.json`) and `events/` (an `issues` event in GitHub's documented shape). `UPDATE_GOLDENS=1` writes the catalogue again. |
