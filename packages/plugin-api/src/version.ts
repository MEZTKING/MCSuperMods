/**
 * The plugin API version.
 *
 * @packageDocumentation
 */

/**
 * The semver version of this plugin API. A plugin's {@link Plugin.apiVersion} range must
 * include it for the plugin to load. From 1.0.0 the API follows semver: 1.x releases only add
 * optional fields and new contribution points, anything that removes or narrows a member is a
 * major release with a migration note in `CHANGELOG.md`. Since 1.31.0 (ADR 0137 D13) every
 * exported declaration is `@stable` or `@experimental`: a stable member is not removed or
 * narrowed before 2.0, an experimental one may change in any minor, and a deprecated member keeps
 * working, marked `@deprecated` with its replacement. Plugins declare a caret range such as
 * `^1.0.0`.
 *
 * @stable
 */
export const API_VERSION = '1.33.0' as const;
