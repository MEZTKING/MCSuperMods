/**
 * The brought-in licences before a publish (ADR 0152 D12, ADR 0151 D13; B1267): for each source
 * record of the mod (`settings['msm.source']`), by its licence's family:
 *
 * - may not be shared (all rights reserved, no licence, the author's own terms, no
 *   derivatives): a blocking check with a tick box, **I have <author>'s permission to share
 *   this**; ticked, it no longer keeps **Publish** off (`publishBlocked`'s `answered`);
 * - asks for credit, the same licence or no money: said, with ADR 0151's sharing sentence and
 *   that **Fill it in for me** adds the credit line to the description;
 * - public domain or an open licence: nothing.
 *
 * Exports are never blocked by this (ADR 0151 D13's warning stays a warning): only publishing.
 * The words reuse `bring-in/licences.ts`. Pure.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import { type LicenceFamily, licenceFamily } from '@msm/interop';
import {
  licenceAsksOnShare,
  licenceName,
  licenceShareSentence,
  NO_AUTHOR,
  sourceRecordsIn,
} from '../bring-in/licences';
import type { SourceRecord } from '../bring-in/source-record';
import type { PublishCheck } from './checks';

/** The families whose files may not be shared without the author's permission (D12). */
export const NEEDS_PERMISSION: ReadonlySet<LicenceFamily> = new Set([
  'all-rights-reserved',
  'none',
  'own-terms',
  'no-derivatives',
]);

/** Names in words: "Ann", "Ann and Bo", "Ann, Bo and Cy". */
function namesInWords(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** D12's sentence for a source that may not be shared. */
export function permissionSentence(record: SourceRecord): string {
  const family = licenceFamily(record.licence.id);
  const authors = namesInWords(record.authors);
  const by = authors === '' ? '' : ` by ${authors}`;
  const name = licenceName(family, record.licence.id, record.licence.name);
  return `This mod holds files from ${record.name}${by} (${name}). Modrinth’s rules say you must have the right to share everything you upload.`;
}

/** The tick box's words: "I have Ann's permission to share this". */
export function permissionTick(record: SourceRecord): string {
  const author = record.authors[0]?.trim() || NO_AUTHOR;
  return `I have ${author}’s permission to share this`;
}

/** The line said after a credit licence's sentence. */
export const CREDIT_IN_DESCRIPTION =
  'Fill it in for me adds a credit line to your description; keep it there.';

/**
 * The licence checks of the mod's brought-in files, one per source (two records of the same
 * file count once), in the order the records are kept.
 */
export function licenceChecks(project: Pick<Project, 'settings'> | null): PublishCheck[] {
  if (project === null) return [];
  const out: PublishCheck[] = [];
  const seen = new Set<string>();
  for (const record of sourceRecordsIn(project.settings)) {
    if (seen.has(record.sha512)) continue;
    seen.add(record.sha512);
    const family = licenceFamily(record.licence.id);
    if (!licenceAsksOnShare(family)) continue;
    const id = `licence.${record.sha512.slice(0, 16)}`;
    if (NEEDS_PERMISSION.has(family)) {
      out.push({
        id,
        level: 'blocks',
        sentence: permissionSentence(record),
        confirm: permissionTick(record),
      });
      continue;
    }
    const said = licenceShareSentence(record);
    if (said !== null) {
      out.push({ id, level: 'says', sentence: `${said} ${CREDIT_IN_DESCRIPTION}` });
    }
  }
  return out;
}
