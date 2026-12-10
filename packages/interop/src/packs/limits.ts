/**
 * The reader's limits (ADR 0151 D2) and the one error it throws. Each limit is refused in one
 * plain sentence the app can show as it is. The numbers are the ADR's; the census (B1237, its
 * C6) may move them once it has measured the largest real packs (verify at implementation).
 *
 * @packageDocumentation
 */

/** How much the reader takes from one pack or mod. */
export interface PackLimits {
  /** The largest file opened, in bytes. */
  maxFileBytes: number;
  /** The most entries listed. */
  maxEntries: number;
  /** The largest inflated size of one entry read, in bytes. */
  maxEntryBytes: number;
  /** The largest inflated size of every entry together, in bytes. */
  maxTotalBytes: number;
}

const MB = 1024 * 1024;

/** ADR 0151 D2's numbers: 1 GB a file, 100,000 entries, 64 MB a file inflated, 4 GB in all. */
export const PACK_LIMITS: Readonly<PackLimits> = Object.freeze({
  maxFileBytes: 1024 * MB,
  maxEntries: 100_000,
  maxEntryBytes: 64 * MB,
  maxTotalBytes: 4096 * MB,
});

/** The limits with any given ones in place of the defaults. */
export function packLimits(overrides: Partial<PackLimits> = {}): PackLimits {
  return { ...PACK_LIMITS, ...overrides };
}

/** Why a pack, a mod or one of its files could not be read. */
export type PackReadErrorCode =
  /** The file is larger than {@link PackLimits.maxFileBytes}. */
  | 'file-too-large'
  /** More entries than {@link PackLimits.maxEntries}. */
  | 'too-many-entries'
  /** One entry inflates to more than {@link PackLimits.maxEntryBytes}. */
  | 'entry-too-large'
  /** Every entry together inflates to more than {@link PackLimits.maxTotalBytes}. */
  | 'too-large-in-all'
  /** A path that points outside the pack (`..`, an absolute path, a link leading out). */
  | 'path-outside'
  /** An archive inside the pack, which the reader lists but never opens. */
  | 'nested-archive'
  /** Not a zip or jar, or a kind of zip MSM does not read (encrypted, split over several files). */
  | 'not-a-zip'
  /** The file or folder is damaged or changed while it was read. */
  | 'damaged'
  /** No such entry in the pack. */
  | 'not-found';

/** A pack, mod or entry the reader refused; `message` is one plain sentence. */
export class PackReadError extends Error {
  readonly code: PackReadErrorCode;

  constructor(code: PackReadErrorCode, message: string) {
    super(message);
    this.name = 'PackReadError';
    this.code = code;
  }
}

/** A size in words: `12 KB`, `3.4 MB`, `1 GB`. */
export function sizeInWords(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * MB) return `${roundTo(bytes / MB)} MB`;
  return `${roundTo(bytes / (1024 * MB))} GB`;
}

function roundTo(value: number): string {
  return value >= 10 ? String(Math.round(value)) : String(Math.round(value * 10) / 10);
}

/** The refusal of a file over {@link PackLimits.maxFileBytes}. */
export function fileTooLarge(limits: PackLimits): PackReadError {
  return new PackReadError(
    'file-too-large',
    `This file is larger than ${sizeInWords(limits.maxFileBytes)}, which is more than MSM reads.`,
  );
}

/** The refusal of a pack with more than {@link PackLimits.maxEntries} entries. */
export function tooManyEntries(limits: PackLimits): PackReadError {
  return new PackReadError(
    'too-many-entries',
    `This pack holds more than ${limits.maxEntries.toLocaleString('en-GB')} files, which is more than MSM reads.`,
  );
}

/** The refusal of a pack over {@link PackLimits.maxTotalBytes} unpacked. */
export function tooLargeInAll(limits: PackLimits): PackReadError {
  return new PackReadError(
    'too-large-in-all',
    `This pack unpacks to more than ${sizeInWords(limits.maxTotalBytes)}, which is more than MSM reads.`,
  );
}

/** The refusal of one entry over {@link PackLimits.maxEntryBytes}. */
export function entryTooLarge(path: string, limits: PackLimits): PackReadError {
  return new PackReadError(
    'entry-too-large',
    `The file ${baseName(path)} is larger than ${sizeInWords(limits.maxEntryBytes)}, so MSM leaves it out.`,
  );
}

/** The refusal of a pack with a path leading outside it. */
export function pathOutside(): PackReadError {
  return new PackReadError(
    'path-outside',
    'This file has paths that point outside it, so MSM will not read it.',
  );
}

/** The refusal to open an archive inside the pack. */
export function nestedArchive(path: string): PackReadError {
  return new PackReadError(
    'nested-archive',
    `The file ${baseName(path)} is an archive inside the pack; MSM lists it but does not open it.`,
  );
}

/** The last part of a path inside a pack, so a message names a file, never a folder path. */
export function baseName(path: string): string {
  const at = path.lastIndexOf('/');
  return at === -1 ? path : path.slice(at + 1);
}
