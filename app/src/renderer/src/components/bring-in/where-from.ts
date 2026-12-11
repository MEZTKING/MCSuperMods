/**
 * **Where did this come from?** (ADR 0151 D3 and D13; B1245): on the user's press, a file brought
 * in from the computer or the game is looked up on Modrinth by its SHA-1
 * (`onlinePacks:byHash`, Modrinth's `/v2/version_file/{sha1}`), then its project
 * (`onlinePacks:project`) for the name, the team, the page and the licence, which fill the
 * credit of the source record (`bring-in/source-record.ts`). Only the hash and then the project's
 * id are sent; nothing is sent before the press, and nothing about the user's mod.
 *
 * Pure but for the two calls: the review (B1244) shows the button and the sentence.
 *
 * @packageDocumentation
 */

import type { ModrinthProjectDetails, ModrinthVersion } from '@msm/interop';
import type { OnlinePacksPlatform } from '../../../../shared/bring-in';
import type { SourceLicence, SourceRecord } from '../../bring-in/source-record';

/** Where the opened thing came from, as the dialog knows it. */
export type BringInOrigin = 'file' | 'game' | 'online';

/** The credit Modrinth gave, in the source record's fields. */
export type WhereFromCredit = Pick<SourceRecord, 'name' | 'authors' | 'licence'> &
  Pick<Partial<SourceRecord>, 'link' | 'version'>;

/** What the look-up found. */
export type WhereFromResult =
  | {
      state: 'found';
      credit: WhereFromCredit;
      project: ModrinthProjectDetails;
      version: ModrinthVersion;
      sentence: string;
    }
  | { state: 'not-found'; sentence: string }
  | { state: 'failed'; sentence: string };

/** The sentence when Modrinth does not know the file. */
export const NOT_FOUND_SENTENCE =
  'Modrinth does not know this file, so its credit stays as the file gives it.';

/** The sentence for a folder: only a file has a hash to look up. */
export const FOLDER_SENTENCE = 'Only a file can be looked up on Modrinth, not a folder.';

const SHA1 = /^[0-9a-f]{40}$/;

/**
 * Whether **Where did this come from?** is offered: for a file (not a folder) brought in from the
 * computer or the game. A download from Find online already knows where it came from.
 */
export function whereFromOffered(origin: BringInOrigin, sha1: string | null): boolean {
  return origin !== 'online' && sha1 !== null && SHA1.test(sha1);
}

/** Names in words: "Ann", "Ann and Bo", "Ann, Bo and Cy". */
export function namesInWords(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The credit of a project and one of its versions, in the source record's fields (pure). */
export function creditOf(
  project: ModrinthProjectDetails,
  version: ModrinthVersion,
): WhereFromCredit {
  const licence: SourceLicence = {};
  if (project.licence.id !== '') licence.id = project.licence.id;
  if (project.licence.name !== '') licence.name = project.licence.name;
  if (project.licence.url !== null) licence.url = project.licence.url;
  const credit: WhereFromCredit = {
    name: project.title,
    authors: project.members.slice(0, 64),
    licence,
    link: project.pageUrl,
  };
  if (version.versionNumber !== '') credit.version = version.versionNumber;
  return credit;
}

/** The sentence for a file Modrinth knows. */
export function foundSentence(credit: WhereFromCredit): string {
  const version = credit.version === undefined ? '' : ` ${credit.version}`;
  const by = credit.authors.length === 0 ? '' : ` by ${namesInWords(credit.authors)}`;
  return `Modrinth knows this file: ${credit.name}${version}${by}. Its credit and licence are filled in.`;
}

/**
 * Looks the file up on Modrinth by its SHA-1, then its project. Never throws: a failure is a
 * sentence (Modrinth's own words where it gave them).
 *
 * @param sha1 - The opened file's SHA-1 (`BringInOpened.sha1`); `null` for a folder.
 */
export async function whereFrom(
  platform: Pick<OnlinePacksPlatform, 'byHash' | 'project'>,
  sha1: string | null,
): Promise<WhereFromResult> {
  if (sha1 === null || !SHA1.test(sha1)) return { state: 'failed', sentence: FOLDER_SENTENCE };
  const unreachable = 'Modrinth could not be reached. Check the internet connection and try again.';
  try {
    const found = await platform.byHash({ sha1 });
    if (!found.ok) return { state: 'failed', sentence: found.message };
    if (found.version === null) return { state: 'not-found', sentence: NOT_FOUND_SENTENCE };
    const version = found.version;
    const details = await platform.project({ id: version.projectId });
    if (!details.ok) return { state: 'failed', sentence: details.message };
    if (details.project === null) return { state: 'not-found', sentence: NOT_FOUND_SENTENCE };
    const credit = creditOf(details.project, version);
    return {
      state: 'found',
      credit,
      project: details.project,
      version,
      sentence: foundSentence(credit),
    };
  } catch {
    return { state: 'failed', sentence: unreachable };
  }
}
