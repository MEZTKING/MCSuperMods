/**
 * The facts of the plugin catalogue (ADR 0137 D8, D9; B857, B858) and the templates catalogue
 * (ADR 0161; B1456) in one place: where their signed indexes live, the hosts main may read them
 * from, the one public key that checks both (D-d), their limits and the issue form templates are
 * shared through. Nothing else in the app names the community repository's addresses.
 *
 * @packageDocumentation
 */

/** The community repository that holds the catalogue (verify at implementation). */
export const CATALOGUE_REPOSITORY = 'MEZTKING/MCSuperMods-Community';

/** Its default branch (the index workflow runs on pushes to `main`; verify at implementation). */
export const CATALOGUE_BRANCH = 'main';

/**
 * The community repository's root as each host serves it, in the order main reads them (ADR
 * 0161 D1 as found, D-m): one host now, raw; a release may add GitHub Pages (reserve B1467)
 * without a new reader. A host that cannot be reached, or asks to wait (429), is passed over for
 * the next.
 */
export const CATALOGUE_ROOT_URLS: readonly string[] = Object.freeze([
  `https://raw.githubusercontent.com/${CATALOGUE_REPOSITORY}/${CATALOGUE_BRANCH}/`,
]);

/** The plugins' folder on each host, in order: the index, its signature and the pictures. */
export const CATALOGUE_BASE_URLS: readonly string[] = Object.freeze(
  CATALOGUE_ROOT_URLS.map((root) => `${root}plugins/`),
);

/** The catalogue's folder: the index, its signature and the plugins' pictures, relative to it. */
export const CATALOGUE_BASE_URL = CATALOGUE_BASE_URLS[0] as string;

/** `plugins/index.json` on the first host. */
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

// --- Templates (ADR 0161 D3, D5, D8; B1456) ---------------------------------------------------

/**
 * The templates' folder on each host, in order: `index.json`, its signature (the same key as the
 * plugins', D-d), `recalled.json`, and each template's `<id>/<version>.msmtemplate` and
 * `<id>/<version>.png`.
 */
export const TEMPLATE_CATALOGUE_BASE_URLS: readonly string[] = Object.freeze(
  CATALOGUE_ROOT_URLS.map((root) => `${root}templates/`),
);

/** The largest templates index main reads, in bytes. */
export const TEMPLATE_INDEX_MAX_BYTES = 4 * 1024 * 1024;

/**
 * A template package's limits (ADR 0161 D3 as found, KQ5): 5 MB zipped, 16 MB unzipped, 2,000
 * entries, 512 KB the picture. The same numbers as `@msm/core/template`'s `TEMPLATE_LIMITS`
 * (a test holds them equal), written here so main's first chunk does not load the format.
 */
export const TEMPLATE_PACKAGE_MAX_BYTES = 5 * 1024 * 1024;
export const TEMPLATE_UNPACKED_MAX_BYTES = 16 * 1024 * 1024;
export const TEMPLATE_ENTRIES_MAX = 2000;
export const TEMPLATE_PICTURE_MAX_BYTES = 512 * 1024;

/**
 * The community repository's issue form **Share a template** (ADR 0161 D5 as found, KQ3):
 * `issues/new?template=share-a-template.yml&title=…&description=…&licence=…`. Only the title and
 * the form's text fields fill from the address; the label comes from the form itself.
 * (verify at implementation): the field ids are the form's (B1457).
 */
export const TEMPLATE_SHARE_FORM_URL = `https://github.com/${CATALOGUE_REPOSITORY}/issues/new`;
export const TEMPLATE_SHARE_FORM = 'share-a-template.yml';
export const TEMPLATE_SHARE_FIELDS = Object.freeze({ sentence: 'description', licence: 'licence' });

/**
 * The address of **Share a template** filled with a template's title, sentence and licence.
 * Nothing is sent: it is opened in the user's browser.
 */
export function templateShareAddress(template: {
  title: string;
  description: string;
  licence: string;
}): string {
  const query = new URLSearchParams([
    ['template', TEMPLATE_SHARE_FORM],
    ['title', template.title],
    [TEMPLATE_SHARE_FIELDS.sentence, template.description],
    [TEMPLATE_SHARE_FIELDS.licence, template.licence],
  ]);
  return `${TEMPLATE_SHARE_FORM_URL}?${query.toString()}`;
}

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
