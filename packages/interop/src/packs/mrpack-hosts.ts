/**
 * The hosts a Modrinth modpack's downloads may come from (ADR 0151 R3), in a module of their
 * own so that the app's main process, which downloads them, does not load the modpack reader
 * with them (B1343). `./mrpack` re-exports both.
 *
 * @packageDocumentation
 */

/**
 * The hosts a modpack's downloads may come from. `cdn.modrinth.com`, `github.com` and
 * `raw.githubusercontent.com` are in Modrinth's server configuration
 * (`WHITELISTED_MODPACK_DOMAINS`, read 2026-12-12); `gitlab.com` is in the format page as
 * remembered, which could not be read (verify at implementation).
 */
export const MRPACK_DOWNLOAD_HOSTS: readonly string[] = Object.freeze([
  'cdn.modrinth.com',
  'github.com',
  'raw.githubusercontent.com',
  'gitlab.com',
]);

/** Modrinth's own file host: a mod there becomes a pinned extra mod. */
export const MRPACK_MODRINTH_HOST = 'cdn.modrinth.com';
