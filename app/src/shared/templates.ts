/**
 * My templates and the templates catalogue, as the window sees them (ADR 0161 D4, D8; B1456):
 * what the `templates:*` channels take and answer. Main keeps the store in
 * `<msmHome>/templates/<id>/<version>/` (the package and its `record.json` with the SHA-256),
 * reads, zips and unzips every package, reads the catalogue's signed `templates/index.json` and
 * downloads a package only when the user opens a template's page or adds it. The window never
 * reads the folder; it sends a package as entries (`@msm/core/template`'s `templateEntries`) and
 * gets entries back.
 *
 * @packageDocumentation
 */

import type {
  TemplateEntry,
  TemplateIndex,
  TemplateManifest,
  TemplateRecalledVersion,
} from '@msm/core/template';

/** Where a template in My templates came from. */
export const TEMPLATE_SOURCES = ['made-here', 'file', 'catalogue'] as const;

/** Where a template in My templates came from: saved here, opened from a file, the catalogue. */
export type TemplateSource = (typeof TEMPLATE_SOURCES)[number];

/** The most entries one answer or request carries (the format's own limit). */
export const TEMPLATE_ENTRIES_MAX = 2000;

/** The most bytes of entries one request or answer carries (16 MB unzipped). */
export const TEMPLATE_ENTRIES_MAX_BYTES = 16 * 1024 * 1024;

/** A template in My templates, as its `record.json` says. */
export interface TemplateRecord {
  id: string;
  version: string;
  /** The package's SHA-256, 64 lower-case hex characters. */
  sha256: string;
  /** The package's size in bytes. */
  size: number;
  source: TemplateSource;
  /** The file's name it was opened from, or the catalogue's address; `null` when made here. */
  from: string | null;
  /** When it was kept (ISO 8601). */
  savedAt: string;
  /** Its `template.json`, as checked when it was kept. */
  manifest: TemplateManifest;
  /** Whether the package holds `picture.png`. */
  hasPicture: boolean;
}

/** Why the catalogue turned a version off. */
export interface TemplateRecallInfo {
  reason: string;
  date: string;
  note: string | null;
}

/** One template of My templates in the list. */
export interface TemplateListItem extends TemplateRecord {
  /** The kept catalogue index recalls this version; it is not added again. */
  recall: TemplateRecallInfo | null;
}

/** A package opened from a file or downloaded from the catalogue, before it is kept. */
export interface TemplateOpened {
  /** Names this opening in `keep` and `openedEntries`. */
  handle: string;
  /** The file's own name (or `<id>-<version>.msmtemplate` for the catalogue's). */
  fileName: string;
  sha256: string;
  size: number;
  /** `file` is "Not checked by MCSuperMods"; `catalogue` passed the catalogue's checks. */
  source: 'file' | 'catalogue';
  manifest: TemplateManifest;
  /** `picture.png` as base64, or `null`. */
  picture: string | null;
  /** The same id and version is in My templates already. */
  kept: boolean;
}

/** Why a templates call did not do what it was asked. */
export const TEMPLATE_PROBLEM_CODES = [
  /** The package is not a template, is damaged or over a limit. */
  'refused',
  /** No such template in My templates, or no such opening. */
  'not-found',
  /** That version is in My templates already (save with `replace`). */
  'exists',
  /** The user closed the dialog. */
  'cancelled',
  /** The catalogue is not open yet (no key ships). */
  'not-open',
  /** Offline, or the catalogue's host could not be reached. */
  'offline',
  /** The catalogue turned that version off. */
  'recalled',
  /** The catalogue's re-check found it does not work with the newest MCSuperMods. */
  'does-not-work',
  /** That version is not in the catalogue. */
  'not-listed',
  /** The downloaded file is not the one the catalogue checked. */
  'wrong-file',
] as const;

/** Why a templates call did not do what it was asked. */
export type TemplateProblemCode = (typeof TEMPLATE_PROBLEM_CODES)[number];

/** A refusal, with one plain sentence. */
export interface TemplateProblem {
  ok: false;
  code: TemplateProblemCode;
  message: string;
}

/** `{ ok: true, …T }` or a {@link TemplateProblem}. */
export type TemplateAnswer<T> = ({ ok: true } & T) | TemplateProblem;

/** One template version named by id and version. */
export interface TemplateRef {
  id: string;
  version: string;
}

/**
 * What main knows of the templates catalogue: `not-open` (no key ships yet), `ok` (a checked
 * index), `offline` (or the host asked to wait), `refused` (the index did not pass its check),
 * `not-checked` (none read yet) or `updating` (a fresh index's signature did not match while a
 * good one is kept: the host's cache is between two versions; the kept one is shown).
 */
export type TemplateCatalogueState =
  | 'not-open'
  | 'ok'
  | 'offline'
  | 'refused'
  | 'not-checked'
  | 'updating';

/** A newer listed version of a template in My templates, offered, never added by itself. */
export interface TemplateUpdate {
  id: string;
  /** The newest version in My templates. */
  from: string;
  /** The newest version the catalogue offers. */
  to: string;
  /** What changed, the listed version's own words. */
  changelog: string;
}

/** The templates catalogue as Get more's Templates tab shows it. */
export interface TemplateCatalogueView {
  /** Whether the app carries the catalogue's key (the catalogue is open). */
  open: boolean;
  state: TemplateCatalogueState;
  /** A plain sentence for every state but `ok`; otherwise `null`. */
  message: string | null;
  /** When the index kept was read (ISO 8601), `null` before the first. */
  checkedAt: string | null;
  /** The checked index kept (even when offline or updating), `null` when there is none. */
  index: TemplateIndex | null;
  /** Updates of My templates the index offers. */
  updates: TemplateUpdate[];
}

/** The templates part of the platform (`window.msm.templates`). */
export interface TemplatesPlatform {
  /** My templates, newest first. */
  list(): Promise<TemplateListItem[]>;
  /** A kept template's `picture.png` as base64, or `null`. */
  picture(request: TemplateRef): Promise<string | null>;
  /** A kept template's entries, its SHA-256 checked against its record. */
  read(
    request: TemplateRef,
  ): Promise<TemplateAnswer<{ record: TemplateRecord; entries: TemplateEntry[] }>>;
  /** Zips entries made by Save as a template… and keeps them as made here. */
  save(request: {
    entries: TemplateEntry[];
    replace?: boolean;
  }): Promise<TemplateAnswer<{ record: TemplateRecord }>>;
  /** Takes a template out of My templates. */
  remove(request: TemplateRef): Promise<void>;
  /** Writes a kept template where the user chooses, as `<id>-<version>.msmtemplate`. */
  saveAsFile(request: TemplateRef): Promise<TemplateAnswer<{ path: string }>>;
  /**
   * Share it…: writes `<id>-<version>.zip` where the user chooses and opens the community
   * repository's form **Share a template** with the title, sentence and licence in the address.
   * No request is made and no token is held.
   */
  share(request: TemplateRef): Promise<TemplateAnswer<{ path: string; address: string }>>;
  /** Opens a `.msmtemplate` or template `.zip` (asks for one when no path is given). */
  openFile(request: { path?: string }): Promise<TemplateAnswer<{ opened: TemplateOpened }>>;
  /** An opened package's entries, for See it. */
  openedEntries(request: { handle: string }): Promise<TemplateAnswer<{ entries: TemplateEntry[] }>>;
  /** Puts an opened package in My templates. */
  keep(request: { handle: string }): Promise<TemplateAnswer<{ record: TemplateRecord }>>;
  /** The catalogue's checked index, read again when `refresh` says it is due. */
  catalogue(request: { refresh: 'never' | 'auto' | 'open' }): Promise<TemplateCatalogueView>;
  /** A listed version's card picture as base64, kept by the SHA-256 its entry names. */
  cataloguePicture(request: TemplateRef): Promise<string | null>;
  /** Downloads a listed version, checks it against the signed index and opens it. */
  fromCatalogue(request: TemplateRef): Promise<TemplateAnswer<{ opened: TemplateOpened }>>;
}

/** A recall line as the index lists it. */
export type { TemplateRecalledVersion };
