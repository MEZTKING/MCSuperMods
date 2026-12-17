# Adding a plugin to the catalogue

The MCSuperMods app lists the plugins of this repository under **Settings > Plugins > Get more**.
The app reads one file, `plugins/index.json`, signed by this repository's workflow; everything
else here is what that file is made from. A plugin enters by pull request.

## What may be listed

- Free plugins whose source is open to read, with an open licence named (an SPDX id such as
  `MIT` or `GPL-3.0-or-later`; any other licence waits for a maintainer to check it).
- A package (`.msmplugin`) made by `msm-plugin pack` from `@msm/plugin-kit`, at most 20 MB, that
  passes `msm-plugin check` without errors.
- Every call the plugin makes is covered by the permissions it declares; every kind a player
  sees or hears has a live view, or the listing says `livePreview: false` and the app labels it.

## Adding a plugin

1. Build and check it: `msm-plugin build`, then `msm-plugin check dist` (fix every error).
2. Pack it: `msm-plugin pack dist --out release` writes `<id>-<version>.msmplugin` and its
   `.sha256`.
3. Publish the package where it will not change, for example as a file of a GitHub release of
   your plugin's repository, and copy its `https:` URL.
4. Make the version entry from the package (in a checkout of MCSuperMods, after `pnpm install`):

   ```sh
   node tools/community-repo/plugins/cli.ts describe release/<id>-<version>.msmplugin \
     --url <the package's URL> --changelog "First version." --date 2026-12-03
   ```

   It prints the version's fields: the URL, the SHA-256 and size, the API range, what it may do
   (`permissions`), what it adds (`capabilities`), the experimental points and `livePreview`, all
   read from the package. The check compares each of them with the package.
5. Fork this repository and add `plugins/<id>/plugin.json` (the folder is named after the id):

   ```json
   {
     "$schema": "../plugin.schema.json",
     "author": "Your name",
     "formatVersion": 1,
     "id": "<id>",
     "licence": "MIT",
     "name": "A short name",
     "owner": "<your GitHub account>",
     "pictures": ["pictures/card.png"],
     "sentence": "One plain sentence about what it does.",
     "source": "https://github.com/<you>/<repository>",
     "versions": [<the entry describe printed>]
   }
   ```

   Pictures are PNGs of at most 512 KB in `plugins/<id>/pictures/`, at most four. Nothing else
   goes in the folder.
6. Open a pull request with the plugin template (`?template=plugin.md`). Leave
   `plugins/index.json` and `plugins/index.json.sig` alone: only the workflow writes them.

## The id is yours

The account that first adds a plugin is its owner (`owner`); only that account may change it,
and nobody else may add a plugin in its namespace (the part of the id before the first dot).
A maintainer can move a plugin to another owner on request.

## A new version

Add its entry to `versions` (the earlier entries never change: a listed version is pinned to
its hash). The version must be newer than every listed one.

- **Asks for the same or less** (no new permission, no new site for `network`): it merges by
  itself once "Plugin check" passes.
- **Asks for more**: it waits for a maintainer, and people who have the plugin are asked again
  before the update installs. Say in the changelog why it needs more.

Changing the name, sentence, pictures, author, source or licence also waits for a maintainer.

## What the check does

"Plugin check" downloads each new version's package, checks its size and SHA-256, reads it as the
app does, runs `msm-plugin check`, starts the plugin in the plugin kit's test host and compares
the calls it makes with its permissions. It writes a summary for the maintainer: what the plugin
adds, what it may do, what changed since the version before, and whether it asks for more. The
check runs your plugin's code with no secrets and no write access.

## The weekly re-check

"Plugin re-check" runs every listed plugin's newest version against the newest MCSuperMods
release each week (and by hand after a release). A version that no longer passes is marked in
the index, and the app says "Does not work with MCSuperMods <version> yet." and offers no
install for it until you list a version that works. The mark lives in `plugins/checked.json`,
which only the workflow writes. GitHub turns a public repository's schedules off after 60 days
without activity; a maintainer runs it by hand to turn it back on.

## Recalls

If a version turns out to be harmful or broken, a maintainer adds it to `plugins/recalled.json`
with a reason (and, best, a link to an issue that says more); the app turns that version off at
its next check and tells people why. It removes nothing from their computers. `"version": "*"`
recalls every version of a plugin. To ask for a recall, open an issue.
