# Stability and deprecations

The plugin API follows semantic versioning: every 1.x version only adds, so a plugin made for `^1.31.0` keeps working with every later 1.x. Each exported member is marked in its documentation as `@stable` or `@experimental`.

- **Stable** members are not removed or narrowed before 2.0. Everything of plugin API 1.0 to 1.30 (the content points) is stable.
- **Experimental** members may change in any minor version. Today **every app point is experimental** (plugin API 1.31.0 and 1.32.0): a plugin that uses one must list it in its manifest's `experimental`, or it is refused with `plugin.experimental-not-declared`. The catalogue labels plugins that use experimental points. Each becomes stable by its own line in ADR 0137 once the catalogue lists someone else's plugin that uses it and it has gone one app release unchanged.
- **Deprecated** members keep working, are marked `@deprecated` with their replacement, are reported by `msm-plugin check` and the inspector (`plugin.deprecated-api`), and are listed below with the date.
- The view kit (`viewKit`), the manifest (`manifestVersion`) and the catalogue's index carry version numbers of their own; the app reads every older version it ever shipped. Manifest version 1 plugins keep loading unchanged.
- **The one exception** is a security fix, which may break a plugin; the release notes and the catalogue's recall list say so.

`msm-plugin check` notes every experimental member your sources import (`kit.experimental-api`), so you know what may move.

## Deprecations

None yet.

| Member | Deprecated since | Use instead |
|---|---|---|
| (none) | | |
