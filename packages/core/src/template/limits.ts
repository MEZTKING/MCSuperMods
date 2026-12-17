/**
 * The limits of a shareable template (ADR 0161 D3 and D6 as found, B1450 KQ5).
 *
 * @packageDocumentation
 */

/** Limits of a template package, its manifest and its catalogue entry. */
export const TEMPLATE_LIMITS = /* @__PURE__ */ Object.freeze({
  /** Bytes of a package as a zip. Main checks it; the entries never see the zip. */
  packageBytes: 5 * 1024 * 1024,
  /** Bytes of every entry together, unzipped. */
  unpackedBytes: 16 * 1024 * 1024,
  /** Entries in a package. */
  entries: 2000,
  /** Bytes of `picture.png`. */
  pictureBytes: 512 * 1024,
  /** Characters of a title. */
  title: 80,
  /** Characters of the one sentence. */
  description: 200,
  /** Characters of a category. */
  category: 80,
  /** Characters of the maker's name. */
  author: 200,
  /** Characters of a version, a target id, a plugin id or a plugin range. */
  shortText: 64,
  /** Targets a template names. */
  targets: 16,
  /** Plugins a template needs. */
  plugins: 32,
  /** Characters of a version's changelog. */
  changelog: 4000,
  /** Versions a catalogue entry lists. */
  versions: 200,
  /** Characters of a recall's reason. */
  reason: 1000,
  /** Characters of an address. */
  url: 512,
  /** Bytes of `template-entry.json`. */
  entryFileBytes: 256 * 1024,
  /** Templates the index lists. */
  indexTemplates: 10_000,
  /** Recalled versions the index lists. */
  recalled: 10_000,
});

/**
 * A package above this many bytes waits for a maintainer even from a known maker (ADR 0161
 * D6 as found, vetoable default 9). The community tools read it; the app does not.
 */
export const TEMPLATE_REVIEW_BYTES = 1024 * 1024;
