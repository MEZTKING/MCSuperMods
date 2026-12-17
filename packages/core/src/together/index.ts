/**
 * `@msm/core/together` (ADR 0162 D4, D5, D6 and D8, brief B1474): working on a mod together's
 * pure half. The protocol's messages and their checks, changes addressed by id from two states,
 * the host's order and the clash rule, a guest's unanswered changes, text holds, the mod's own
 * files and the limits. Imported by this subpath only, never through `@msm/core`'s index, so
 * none of it is in the app's first paint. Pure: no network, no window, no file system.
 *
 * @packageDocumentation
 */

export * from './address';
export * from './files';
export * from './holds';
export * from './limits';
export * from './messages';
export * from './order';
export * from './pending';
export * from './validate';
