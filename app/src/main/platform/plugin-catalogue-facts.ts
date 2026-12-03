/**
 * The facts of the plugin catalogue (ADR 0137 D8, D9; B857, B858) in one place: where its signed
 * index lives, the hosts main may read it from, its public key and its limits. Nothing else in
 * the app names the community repository's addresses.
 *
 * @packageDocumentation
 */

/** The community repository that holds the catalogue (verify at implementation). */
export const CATALOGUE_REPOSITORY = 'MEZTKING/MCSuperMods-Community';

/** Its default branch (the index workflow runs on pushes to `main`; verify at implementation). */
export const CATALOGUE_BRANCH = 'main';

/** The catalogue's folder: the index, its signature and the plugins' pictures, relative to it. */
export const CATALOGUE_BASE_URL = `https://raw.githubusercontent.com/${CATALOGUE_REPOSITORY}/${CATALOGUE_BRANCH}/plugins/`;

/** `plugins/index.json`. */
export const CATALOGUE_INDEX_URL = `${CATALOGUE_BASE_URL}index.json`;

/** `plugins/index.json.sig`: base64 of the raw 64-byte Ed25519 signature over the index. */
export const CATALOGUE_SIGNATURE_URL = `${CATALOGUE_BASE_URL}index.json.sig`;

/**
 * The hosts main reads the index, its signature and the pictures from (verify at
 * implementation). Packages are pinned by the signed index's SHA-256 instead, so they may come
 * from any public `https:` host the index names (a release on GitHub redirects to another host).
 */
export const CATALOGUE_HOSTS: readonly string[] = Object.freeze(['raw.githubusercontent.com']);

/**
 * The catalogue's Ed25519 public key: base64 of its 32 raw bytes (44 characters), as
 * `tools/community-repo` prints it with `public-key`.
 *
 * (verify at implementation): set from HANDOFF 36. The user has not made the key pair yet, so it
 * is empty: Get more then says the catalogue is not open yet, and no index is ever accepted
 * without a signature.
 */
export const CATALOGUE_PUBLIC_KEY = '';

/** The index version this app reads (B857's `INDEX_VERSION`). */
export const CATALOGUE_INDEX_VERSION = 1;

/** How often the app looks for updates by itself, at most (ADR 0137 D9: once a day). */
export const CATALOGUE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Opening Get more reads the index again, but not more often than this. */
export const CATALOGUE_OPEN_REFRESH_MS = 60 * 1000;

/** The largest index main reads, in bytes. */
export const CATALOGUE_INDEX_MAX_BYTES = 4 * 1024 * 1024;

/** The largest signature file main reads, in bytes (88 base64 characters and a line end). */
export const CATALOGUE_SIGNATURE_MAX_BYTES = 1024;

/** The largest picture of a listed plugin, in bytes (B857's `ENTRY_LIMITS.pictureBytes`). */
export const CATALOGUE_PICTURE_MAX_BYTES = 512 * 1024;

/** How long reading the index or a picture may take. */
export const CATALOGUE_TIMEOUT_MS = 30_000;

/** How long downloading a package may take. */
export const PACKAGE_DOWNLOAD_TIMEOUT_MS = 120_000;

/** The user agent of the catalogue's requests (they send nothing else about the user). */
export const CATALOGUE_USER_AGENT = 'MCSuperMods';

/**
 * The public key's 32 bytes, or `null` while none ships (an empty or malformed text).
 *
 * @param text - Base64 of 32 bytes.
 */
export function cataloguePublicKey(text: string = CATALOGUE_PUBLIC_KEY): Uint8Array | null {
  const trimmed = text.trim();
  if (!/^[A-Za-z0-9+/]{43}=$/.test(trimmed)) return null;
  const bytes = Buffer.from(trimmed, 'base64');
  return bytes.byteLength === 32 ? new Uint8Array(bytes) : null;
}
