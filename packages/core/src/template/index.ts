/**
 * `@msm/core/template` (ADR 0161 D3 and D6, brief B1454): a shareable template as data, its
 * placeholders, its limits and the catalogue's entry and index shapes, in one place for main, the
 * renderer and `tools/community-repo/templates/`. Imported by this subpath only, never through
 * `@msm/core`'s index, so none of it is in the app's first paint. Pure: no zip, no file system.
 *
 * @packageDocumentation
 */

export * from './catalogue';
export * from './entries';
export * from './format';
export * from './limits';
export * from './placeholders';
