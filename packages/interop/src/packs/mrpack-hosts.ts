/**
 * The hosts a Modrinth modpack's downloads may come from (ADR 0151 R3), in a module of their
 * own so that the app's main process, which downloads them, does not load the modpack reader
 * with them (B1343). `./mrpack` re-exports both.
 *
 * @packageDocumentation
 */

/**
 * The hosts a modpack's downloads may come from: Modrinth's server configuration,
 * `WHITELISTED_MODPACK_DOMAINS` in `apps/labrinth/src/env/mod.rs` and `apps/labrinth/.env.local`
 * of `github.com/modrinth/code` (read 2026-12-15): `["cdn.modrinth.com", "github.com",
 * "raw.githubusercontent.com"]`. `gitlab.com` was here as remembered from the format page; no
 * Modrinth source lists it (the server's list above; docs.modrinth.com has no format page; the
 * support page refused an automated read), so it was taken out on 2026-12-15 (FX8) and a file
 * from it is left out like a file from any other host.
 */
export const MRPACK_DOWNLOAD_HOSTS: readonly string[] = Object.freeze([
  'cdn.modrinth.com',
  'github.com',
  'raw.githubusercontent.com',
]);

/** Modrinth's own file host: a mod there becomes a pinned extra mod. */
export const MRPACK_MODRINTH_HOST = 'cdn.modrinth.com';
