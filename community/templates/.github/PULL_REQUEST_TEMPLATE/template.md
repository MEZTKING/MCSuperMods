<!--
A template for the MCSuperMods catalogue, added by a pull request of your own. Open this
template with ?template=template.md on the "new pull request" page. Most makers use the issue
form "Share a template" instead: MCSuperMods' Share it... fills it in. See
CONTRIBUTING-templates.md for the whole of it.
-->

## Template

- Id: `<author>.<name>`
- This pull request: a new template / a new version / its words / taking it out

## Checklist

- [ ] The pictures and sounds are my own, not Minecraft's
- [ ] It changes only `templates/<id>/template-entry.json`, `templates/<id>/<version>.msmtemplate`
      and `templates/<id>/<version>.png`.
- [ ] I made the version entry and the picture with
      `node tools/community-repo/templates/cli.ts describe <file> --changelog "..." --picture <version>.png`.
- [ ] The changelog says, in plain words, what changed for the people who use it.

"Template check" reads the template and adds it to an empty mod on each Minecraft version it
names; "Template merge" posts what it found here. A later template from a maker the catalogue
knows, without scripts, merges by itself; a first template, a template with scripts and a
template above 1 MB wait for a maintainer. Tick the first line: a template may hold only
pictures and sounds its maker made.
