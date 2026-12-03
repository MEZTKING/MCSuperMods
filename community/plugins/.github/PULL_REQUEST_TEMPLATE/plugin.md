<!--
A plugin for the MCSuperMods catalogue. Open this template with ?template=plugin.md on the
"new pull request" page. See CONTRIBUTING-plugins.md for the whole of it.
-->

## Plugin

- Id: `<your.plugin-id>`
- This pull request: a new plugin / a new version / its words or pictures / taking it out

## Checklist

- [ ] It changes only `plugins/<id>/plugin.json` and pictures in `plugins/<id>/pictures/`.
- [ ] The package is a release file at an `https:` URL that will not change, and I made the
      version entry with `node tools/community-repo/plugins/cli.ts describe <package> ...`.
- [ ] `msm-plugin check` passes on the plugin's built folder.
- [ ] Its source is open at the `source` link, under the licence named.
- [ ] The changelog says, in plain words, what changed for the people who use it.
- [ ] If it asks for more than the version before, the changelog says why.

The "Plugin check" will download the package, check it and start it, and the "Plugin merge" job
will post what it found here. A version that asks for the same or less merges by itself; a new
plugin, or a version that asks for more, waits for a maintainer.
