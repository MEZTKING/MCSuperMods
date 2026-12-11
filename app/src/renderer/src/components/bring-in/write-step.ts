/**
 * The dialog's last step over B1246's writer (ADR 0151 D7 and D13): **Bring it in** through
 * `writeNewMod`, **Add to my open mod** through `addToModClashes` and `addToMod`, the pack's files
 * read with `readPackFiles`, and the source record made from what the review knows (Modrinth's
 * credit from **Where did this come from?** or Find online, else the mod's own description, else
 * the file). Loaded only with the dialog's chunk.
 *
 * @packageDocumentation
 */

import type { ElementKindRegistry } from '@msm/core';
import type { BringInPlatform } from '../../../../shared/bring-in';
import {
  type AddChoice,
  type AddClash,
  addToMod,
  addToModClashes,
  type BringInSessionHost,
  readPackFiles,
} from '../../bring-in/add-to-mod';
import {
  readSourceRecord,
  SOURCE_KINDS,
  SOURCE_SETTING,
  type SourceKind,
  type SourceLicence,
  type SourceRecord,
  sourceRecordJson,
} from '../../bring-in/source-record';
import { writeNewMod } from '../../bring-in/write';
import type { OpenOutcome } from '../../session/project-session';
import { modrinthPageUrl } from './ResultCard';
import type { BringInReview, BringItInChoice } from './use-bring-in';
import { nameOf } from './use-bring-in';
import type { WhereFromCredit } from './where-from';

/** The most authors a record holds (the record's own limit). */
const MAX_AUTHORS = 64;
/** The longest text a record holds. */
const MAX_TEXT = 256;
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are taken out.
const CONTROL = /[\u0000-\u001f\u007f]/g;

/** A text field as the record holds it, or `undefined` when nothing is left. */
function textOf(value: string | null | undefined): string | undefined {
  const text = (value ?? '').replace(CONTROL, ' ').trim().slice(0, MAX_TEXT).trim();
  return text === '' ? undefined : text;
}

/** A web page link the record holds (`http:` or `https:`), or `undefined`. */
function linkOf(value: string | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? value : undefined;
  } catch {
    return undefined;
  }
}

function authorsOf(names: readonly string[]): string[] {
  return names.flatMap((name) => textOf(name) ?? []).slice(0, MAX_AUTHORS);
}

function licenceOf(licence: SourceLicence): SourceLicence {
  const out: SourceLicence = {};
  const id = textOf(licence.id);
  const name = textOf(licence.name);
  const url = linkOf(licence.url);
  if (id !== undefined) out.id = id;
  if (name !== undefined) out.name = name;
  if (url !== undefined) out.url = url;
  return out;
}

/** What the review knows of who made it: Modrinth's credit first, then the mod's own words. */
function creditOf(review: BringInReview, credit: WhereFromCredit | undefined): WhereFromCredit {
  if (credit !== undefined) return credit;
  const { online, opened } = review;
  if (online !== undefined) {
    const found: WhereFromCredit = {
      name: online.hit.title,
      authors: online.hit.author === '' ? [] : [online.hit.author],
      licence: online.hit.licenceId === '' ? {} : { id: online.hit.licenceId },
      link: modrinthPageUrl(online.hit, online.hit.types[0] ?? 'project'),
    };
    if (online.version.versionNumber !== '') found.version = online.version.versionNumber;
    return found;
  }
  const meta = opened.mod?.meta[0];
  const own: WhereFromCredit = {
    name: nameOf(opened),
    authors: opened.mod?.meta.flatMap((each) => each.authors) ?? [],
    licence: meta?.licences[0] === undefined ? {} : { id: meta.licences[0] },
  };
  const link = meta?.contact.homepage ?? meta?.contact.sources;
  if (link !== undefined) own.link = link;
  if ((meta?.version ?? null) !== null) own.version = meta?.version as string;
  return own;
}

/**
 * The source record of a brought-in pack or mod (D13), or `null` when it cannot have one (a
 * folder has no SHA-512; a refused kind). A field that would not read back is left out rather
 * than stopping the write.
 */
export function sourceRecordOf(
  review: BringInReview,
  credit: WhereFromCredit | undefined,
  now: () => string = () => new Date().toISOString(),
): SourceRecord | null {
  const { opened } = review;
  const kind = opened.identity.kind as SourceKind;
  if (opened.sha512 === null || !SOURCE_KINDS.includes(kind)) return null;
  const given = creditOf(review, credit);
  const record: SourceRecord = {
    name: textOf(given.name) ?? nameOf(opened),
    authors: authorsOf(given.authors),
    licence: licenceOf(given.licence),
    sha512: opened.sha512,
    fileName: opened.name,
    kind,
    broughtIn: now(),
  };
  const link = linkOf(given.link);
  const version = textOf(given.version);
  if (link !== undefined) record.link = link;
  if (version !== undefined) record.version = version;
  try {
    const read = readSourceRecord({ [SOURCE_SETTING]: sourceRecordJson(record) });
    return read.state === 'ok' ? record : null;
  } catch {
    return null;
  }
}

/** What the last step needs of the window. */
export interface WriteStepDeps {
  readonly bringIn: Pick<BringInPlatform, 'read' | 'writeProject'>;
  /** The session's kinds, for each kind's folder. */
  readonly registry: ElementKindRegistry;
  /** The plugins a new mod lists (those with kinds, as a new mod lists them). */
  readonly plugins: readonly string[];
  /** Opens the written mod (`session.openPath`). */
  open(root: string): Promise<OpenOutcome>;
  /** Shows the opened mod's **What this mod does** (B1248); without it, Home's My things. */
  show?(root: string): void;
  /** The open mod, for Add to my open mod (the session). */
  readonly host: BringInSessionHost;
}

/** **Bring it in** over `writeNewMod`: `null` when written and opened, else the sentence to show. */
export async function bringItInWith(
  deps: WriteStepDeps,
  review: BringInReview,
  choice: BringItInChoice,
): Promise<string | null> {
  const outcome = await writeNewMod(
    {
      bringIn: deps.bringIn,
      open: (root) => deps.open(root),
      ...(deps.show === undefined ? {} : { show: deps.show }),
    },
    {
      plan: review.plan,
      name: choice.name,
      folderName: choice.folderName,
      registry: deps.registry,
      plugins: deps.plugins,
      source: sourceRecordOf(review, choice.credit),
      handle: review.opened.handle,
      parent: choice.parent,
      keepOriginal: choice.keepOriginal,
    },
  );
  return outcome.ok ? null : outcome.reason;
}

/** The things of the pack that meet the open mod's own (D7), or none with no mod open. */
export function clashesWith(deps: Pick<WriteStepDeps, 'host'>, review: BringInReview): AddClash[] {
  const project = deps.host.snapshot.project;
  if (project === null) return [];
  return addToModClashes(review.plan, project, (kind) => deps.host.registry.idSpacesFor(kind));
}

/** **Add to my open mod** over `addToMod`: one undo step; `null` when done, else the sentence. */
export async function addToModWith(
  deps: WriteStepDeps,
  review: BringInReview,
  choices: ReadonlyMap<string, AddChoice>,
  credit: WhereFromCredit | undefined,
): Promise<string | null> {
  if (deps.host.snapshot.project === null) return 'Open a mod first.';
  await addToMod(deps.host, {
    plan: review.plan,
    packName: nameOf(review.opened),
    read: (paths) => readPackFiles(deps.bringIn, review.opened.handle, paths),
    choices,
    source: sourceRecordOf(review, credit),
  });
  return null;
}
