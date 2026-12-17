# Sharing a template in the catalogue

The MCSuperMods app lists the templates of this repository under **Get more > Templates**. A
template is data only: things you made in MCSuperMods (a block with its item, recipe, loot table
and pictures; a mob with its model, animations and spawn egg), saved with **Save as a
template…**, which anyone can add to their own mod with their own names. The app reads one file,
`templates/index.json`, signed by this repository's workflow; everything else here is what that
file is made from.

## Sharing one from MCSuperMods (the easy way)

1. In MCSuperMods, open **Settings > Templates**, find the template and press **Share it…**.
2. MCSuperMods saves the template as `<id>-<version>.zip` and opens this repository's form
   **Share a template** in your browser, with the title, the sentence and the licence filled in.
   You need a GitHub account; MCSuperMods holds no GitHub password or token.
3. Drag the file MCSuperMods just saved into the form, tick "The pictures and sounds are my own,
   not Minecraft's", and press Submit.
4. "Template intake" checks it within a few minutes and answers in the issue: refused (with what
   to fix), waiting for a maintainer, or going in by itself. When it can go in, it opens a pull
   request; once that is merged, Get more shows the template within a day.

To share a new version, save the template again with a higher version in MCSuperMods and share
it the same way; say what changed in "What changed". Edit the issue with a new file to try again
after a refusal.

## What may be listed

- Templates saved by MCSuperMods (`.msmtemplate`, or the `.zip` **Share it…** writes): at most
  5 MB, at most 2,000 files and 16 MB unpacked, the card's picture at most 512 KB.
- Only pictures and sounds you made yourself. Nothing copied from Minecraft or from anyone else's
  pack or mod; MCSuperMods cannot recognise Minecraft's pictures, so the tick and the maintainers
  are the guard.
- One of three licences: **CC BY 4.0** (the default: anyone may use it in their mods, and
  MCSuperMods writes your name into their mod's credits), **CC0** (no credit needed) or **MIT**.
  The licence inside the template file is the one that counts; the form's must match it.
- Every plugin the template needs must be listed in this catalogue (`plugins/index.json`).

## What the check does

The check reads the file as the app does, compares it with its entry and adds it to an empty mod
on each Minecraft version it names, through the same checks as an edit in the app (both packs and
the mod jar are built). Nothing in a template is run: scripts, functions and rules are read and
checked, never started.

- **Refused**: the file is damaged or too large, the licence does not match, a picture or entry
  is wrong, a needed plugin is not listed, or the template does not work on a version it names.
  The issue (or pull request) says what to fix, in plain words.
- **Waits for a maintainer**: your first template, any template with scripts (it says "Has
  scripts" in Get more), any template larger than 1 MB, a change to a listed template's words,
  and anything outside a template's own folder.
- **Goes in by itself**: a later template, or a new version, from a maker the catalogue already
  lists, without scripts and at most 1 MB, once its check is green.

## The id is yours

A template's id is `<author>.<name>` in lower case. The account that first shares a template is
its owner; only that account (or a maintainer) may add versions, and nobody else may share a
template whose id starts with the same `<author>.`.

## Adding one by a pull request (for makers who use Git)

1. Make the version entry and the picture from your file (in a checkout of MCSuperMods, after
   `pnpm install`):

   ```sh
   node tools/community-repo/templates/cli.ts describe <id>-<version>.msmtemplate \
     --changelog "First version." --picture <version>.png
   ```

2. Fork this repository and add, in `templates/<id>/`: the file as `<version>.msmtemplate`, the
   picture as `<version>.png`, and `template-entry.json`:

   ```json
   {
     "$schema": "../template-entry.schema.json",
     "author": "Your name, as in the template",
     "category": "As in the template",
     "description": "As in the template.",
     "formatVersion": 1,
     "id": "<id>",
     "owner": "<your GitHub account>",
     "title": "As in the template",
     "versions": [<the entry describe printed>]
   }
   ```

3. Open a pull request with `?template=template.md` and tick its first line. Leave
   `templates/index.json` and `templates/index.json.sig` alone: only the workflow writes them.

A new version is one more entry in `versions`, newer than every listed one; listed entries and
their files never change.

## Recalls, the re-check and the repository's size

- A maintainer recalls a version that turns out to be wrong (`templates/recalled.json`); the app
  turns it off and shows the reason. Nothing is removed from anyone's computer.
- Every week, and by hand after a release, "Plugin re-check" also adds every listed template's
  newest version to an empty mod with MCSuperMods' newest release; one that no longer works says
  "Does not work with MCSuperMods <version> yet" in Get more. GitHub turns a public repository's
  schedules off after 60 days without activity; a merge or **Run workflow** turns them back on.
- Every listed version stays in this repository for good. A thousand templates of three versions
  at 50 KB are about 150 MB, well under GitHub's advice of 1 GB for a repository; that is why a
  template above 1 MB waits for a maintainer.
