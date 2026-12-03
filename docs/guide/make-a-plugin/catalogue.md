# The catalogue

MCSuperMods' catalogue lists checked plugins under **Settings → Plugins → Get more**. It is the community repository's `plugins/` folder: one `plugins/<id>/plugin.json` per plugin, and an index the repository's workflow builds and signs. The app reads only that signed index, checks its signature with a key built into the app, and installs a package only when its size and SHA-256 match the index.

**The catalogue is not open yet.** Its signing key has not been made, so the app says "The catalogue of plugins is not open yet." and reads nothing. Until it opens, share your plugin's `.msmplugin` as a file or a link: people add it with **Add a plugin from a file…** or **Add from a link…**, under "Not checked by MCSuperMods".

## What may be listed

- Free plugins whose source is open to read, with an open licence named.
- A package made by `msm-plugin pack`, at most 20 MB, that passes `msm-plugin check` without errors.
- Every call the plugin makes is covered by the permissions it declares, and every kind a player sees or hears has a [live view](live-views.md) (else the listing says "No live preview").

## Adding a plugin

1. Build, check and pack it: `pnpm build`, `pnpm check`, `pnpm run pack`.
2. Publish the package where it will not change, for example as a file of a release of your plugin's repository.
3. In a clone of MCSuperMods, make the version entry from the package: `node tools/community-repo/plugins/cli.ts describe release/<id>-<version>.msmplugin --url <its URL> --changelog "First version." --date <YYYY-MM-DD>`. It reads the size, SHA-256, API range, permissions, capabilities, experimental points and live previews from the package.
4. In a fork of the community repository, add `plugins/<id>/plugin.json` (`formatVersion` 1, `id`, `name`, `sentence`, `author`, `owner`, `source`, `licence`, up to four `pictures` of at most 512 KB, and `versions`) and open a pull request with the plugin template. Never edit the index yourself.

The account that first adds a plugin owns its id and its namespace.

## The review

The check downloads the package, checks its size and hash, reads it as the app does, runs `msm-plugin check`, starts the plugin in the kit's test host and compares the calls it makes with its permissions; it writes a summary in the app's own words for the maintainer. It runs your code with no secrets and no write access. The verdict is:

- **auto**: a new version that asks for the same or less merges by itself once the check passes;
- **review**: a new plugin, a version that asks for more, or a change of its name, sentence, pictures, author, source or licence waits for a maintainer; people who have the plugin are asked again before an update that asks for more;
- **refused**: the check found an error.

Review is done by people and can miss things; the guide says so to users.

## Recalls

If a version turns out to be harmful or broken, a maintainer adds it to `plugins/recalled.json` with a reason. The app turns that version off at its next check and says why; it removes nothing. Ask for a recall by opening an issue in the community repository.
