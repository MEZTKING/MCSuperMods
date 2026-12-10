/**
 * A Modrinth file downloaded and checked (ADR 0151 D2, D3): refused before the download when
 * Modrinth lists it over the cap, refused when the bytes are over it, and its SHA-512 compared
 * with Modrinth's. A file whose hash differs is an error, and its bytes are not handed back.
 *
 * @packageDocumentation
 */

import { webCryptoSha512 } from '../fabric/download';
import type { Downloader, Sha512 } from '../fabric/types';
import { type ModrinthApi, ModrinthError, modrinthAddressAllowed, stubBaseOf } from './api';
import type { ModrinthVersionFile } from './projects';

/** The largest file Bring in a pack or mod takes (ADR 0151 D2: 1 GB a file). */
export const MODRINTH_MAX_FILE_BYTES = 1024 * 1024 * 1024;

/** Options of {@link downloadChecked}. */
export interface DownloadCheckedOptions {
  /** The cap in bytes; {@link MODRINTH_MAX_FILE_BYTES} when left out. */
  maxBytes?: number;
  /** The hasher; Web Crypto's SHA-512 when left out. */
  sha512?: Sha512;
  /** The API the file was listed by: its stub base allows the stub's file addresses. */
  api?: Pick<ModrinthApi, 'base'>;
}

/** A downloaded file whose SHA-512 is Modrinth's. */
export interface CheckedDownload {
  bytes: Uint8Array;
  /** Lower-case hex, equal to the listed one. */
  sha512: string;
}

/** A cap in words: whole gigabytes or megabytes. */
function sizeWords(bytes: number): string {
  const mb = 1024 * 1024;
  if (bytes >= 1024 * mb && bytes % (1024 * mb) === 0) return `${bytes / (1024 * mb)} GB`;
  return `${Math.max(1, Math.floor(bytes / mb))} MB`;
}

function tooLarge(maxBytes: number): ModrinthError {
  return new ModrinthError(
    'too-large',
    `This file is larger than MCSuperMods brings in (${sizeWords(maxBytes)}), so it was not kept.`,
  );
}

/**
 * Downloads `file` with `download` and checks it against Modrinth's SHA-512.
 *
 * @throws ModrinthError `refused-address` for an address not on Modrinth, `bad-answer` for a file
 *   with no SHA-512 listed, `too-large` over the cap (before the download when the listed size
 *   says so), `unreachable` when the download failed, `hash-mismatch` when the bytes are not the
 *   file Modrinth lists (nothing is handed back).
 */
export async function downloadChecked(
  download: Downloader,
  file: Pick<ModrinthVersionFile, 'url' | 'size' | 'sha512'>,
  options: DownloadCheckedOptions = {},
): Promise<CheckedDownload> {
  const maxBytes = options.maxBytes ?? MODRINTH_MAX_FILE_BYTES;
  if (!modrinthAddressAllowed(file.url, stubBaseOf(options.api ?? {}))) {
    throw new ModrinthError('refused-address', 'MCSuperMods only fetches files from Modrinth.');
  }
  const expected = file.sha512.toLowerCase();
  if (!/^[0-9a-f]{128}$/.test(expected)) {
    throw new ModrinthError(
      'bad-answer',
      'Modrinth did not say how to check this file, so it was not downloaded.',
    );
  }
  if (file.size > maxBytes) throw tooLarge(maxBytes);
  let bytes: Uint8Array;
  try {
    bytes = await download(file.url);
  } catch {
    throw new ModrinthError(
      'unreachable',
      'The file could not be downloaded from Modrinth. Check the internet connection and try again.',
    );
  }
  if (bytes.byteLength > maxBytes) throw tooLarge(maxBytes);
  const actual = (await (options.sha512 ?? webCryptoSha512)(bytes)).toLowerCase();
  if (actual !== expected) {
    throw new ModrinthError(
      'hash-mismatch',
      'The downloaded file is not the one Modrinth lists, so MCSuperMods did not keep it.',
    );
  }
  return { bytes, sha512: actual };
}
