/**
 * The dialog's last step over B1246's writer (ADR 0151 D7 and D13): **Bring it in** through
 * `writeNewMod`, **Add to my open mod** through `addToModClashes` and `addToMod`, the pack's files
 * read with `readPackFiles`, and the source record made from what the review knows (Modrinth's
 * credit from **Where did this come from?** or Find online, else the mod's own description, else
 * the file). Loaded only with the dialog's chunk. A Bedrock pack (ADR 0151 R4, B1344) is
 * recorded as one, with its manifest's UUID and version; for **Add to my open mod** its TGA
 * pictures are turned into PNGs here and its animation sidecars made from their text.
 *
 * @packageDocumentation
 */

import type { ElementKindRegistry, Json, ProjectLoader } from '@msm/core';
import { projectEdition } from '@msm/core/edition';
import { LOADERS_SETTING, projectLoaders } from '@msm/core/loaders';
import { readTga, TgaError } from '@msm/interop';
import type { TargetFacts } from '@msm/plugin-api';
import type { BringInPlatform } from '../../../../shared/bring-in';
import {
  type AddChoice,
  type AddClash,
  addToMod,
  addToModClashes,
  type BringInSessionHost,
  type PackFilesRead,
} from '../../bring-in/add-to-mod';
import {
  bedrockProjectSettings,
  planForEdition,
  readPlanFiles,
} from '../../bring-in/bedrock/bring-in-plan';
import {
  readSourceRecord,
  SOURCE_KINDS,
  SOURCE_SETTING,
  type SourceKind,
  type SourceLicence,
  type SourceRecord,
  sourceRecordJson,
} from '../../bring-in/source-record';
import { broughtInLoaders, writeNewMod } from '../../bring-in/write';
import { encodePng } from '../../liveviews/looks/banner/pixels';
import type { OpenOutcome } from '../../session/project-session';
import { modrinthPageUrl } from './ResultCard';
import type { BringInReview, BringItInChoice } from './use-bring-in';
import { nameOf, reviewNameOf } from './use-bring-in';
import type { WhereFromCredit } from './where-from';

/** The most authors a record holds (the record's own limit). */
const MAX_AUTHORS = 64;
/** A manifest's UUID as the record holds it. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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
  const pack =
    opened.bedrock?.packs.find((each) => each.version !== null) ?? opened.bedrock?.packs[0];
  if (pack !== undefined) {
    const bedrock: WhereFromCredit = {
      name: reviewNameOf(review),
      authors: [...new Set(opened.bedrock?.packs.flatMap((each) => each.authors) ?? [])],
      licence: {},
    };
    if (pack.version !== null) bedrock.version = pack.version;
    return bedrock;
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
    name: textOf(given.name) ?? reviewNameOf(review),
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
  const uuid = opened.bedrock?.packs.find(
    (pack) => pack.uuid !== null && UUID.test(pack.uuid),
  )?.uuid;
  if (uuid !== undefined && uuid !== null) record.uuid = uuid.toLowerCase();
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
  /** MSM's versions (`session.availableTargets`): a NeoForge mod comes in for NeoForge where one has it. */
  readonly targets?: readonly Pick<TargetFacts, 'id' | 'neoforge'>[];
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
      ...loadersOf(deps, review),
      ...settingsOf(review),
      handle: review.opened.handle,
      parent: choice.parent,
      keepOriginal: choice.keepOriginal,
    },
  );
  return outcome.ok ? null : outcome.reason;
}

/** A Bedrock pack's new mod is a Bedrock project with the pack's record (ADR 0160 D4). */
function settingsOf(review: Pick<BringInReview, 'bedrock'>): { settings?: Record<string, Json> } {
  const settings = bedrockProjectSettings(review.bedrock);
  return settings === undefined ? {} : { settings };
}

/** A NeoForge mod's loaders for the new mod (ADR 0159 D7), as `writeNewMod`'s input takes them. */
function loadersOf(
  deps: Pick<WriteStepDeps, 'targets'>,
  review: Pick<BringInReview, 'opened' | 'plan'>,
): { loaders?: ProjectLoader[] } {
  const target = deps.targets?.find((each) => each.id === review.plan.target.targetId);
  const loaders = broughtInLoaders(
    review.opened.identity.kind,
    deps.targets === undefined ? undefined : (target ?? {}),
  );
  return loaders === undefined ? {} : { loaders };
}

/** The things of the pack that meet the open mod's own (D7), or none with no mod open. */
export function clashesWith(deps: Pick<WriteStepDeps, 'host'>, review: BringInReview): AddClash[] {
  const project = deps.host.snapshot.project;
  if (project === null) return [];
  return addToModClashes(review.plan, project, (kind) => deps.host.registry.idSpacesFor(kind));
}

/**
 * The open mod's loaders with NeoForge added, when a NeoForge mod's files go into a mod made for
 * Fabric only on a version with NeoForge (ADR 0159 D7: **Add NeoForge to <mod> first**); `null`
 * otherwise (no mod open, not a NeoForge mod, the mod has NeoForge, or its version has none).
 */
export function neoforgeOffer(
  deps: Pick<WriteStepDeps, 'host' | 'targets'>,
  review: Pick<BringInReview, 'opened'>,
): ProjectLoader[] | null {
  const project = deps.host.snapshot.project;
  if (project === null || review.opened.identity.kind !== 'neoforge-mod') return null;
  const loaders = projectLoaders(project.settings);
  if (loaders.includes('neoforge')) return null;
  const target = deps.targets?.find((each) => each.id === project.targets[0]);
  if (deps.targets !== undefined && target?.neoforge === undefined) return null;
  return [...loaders, 'neoforge'];
}

/**
 * **Add to my open mod** over `addToMod`: one undo step; `null` when done, else the sentence.
 * With `addNeoForge`, NeoForge joins the mod's loaders in the same step ({@link neoforgeOffer}).
 */
export async function addToModWith(
  deps: WriteStepDeps,
  review: BringInReview,
  choices: ReadonlyMap<string, AddChoice>,
  credit: WhereFromCredit | undefined,
  addNeoForge = false,
): Promise<string | null> {
  if (deps.host.snapshot.project === null) return 'Open a mod first.';
  const loaders = addNeoForge ? neoforgeOffer(deps, review) : null;
  const edition = projectEdition(deps.host.snapshot.project.settings);
  await addToMod(deps.host, {
    // A Java mod keeps R-h: a Bedrock pack's files taken whole are listed, not brought in.
    plan: review.bedrock === undefined ? review.plan : planForEdition(review.plan, edition),
    packName: reviewNameOf(review),
    read: (paths) => readReviewFiles(deps.bringIn, review, paths),
    choices,
    source: sourceRecordOf(review, credit),
    ...(loaders === null ? {} : { settings: { [LOADERS_SETTING]: loaders } }),
  });
  return null;
}

/** A TGA picture's bytes as a PNG's, in the window (`@msm/interop`'s reader). */
function tgaToPng(bytes: Uint8Array): Uint8Array {
  try {
    const picture = readTga(bytes);
    return encodePng({
      width: picture.width,
      height: picture.height,
      data: new Uint8ClampedArray(picture.pixels),
    });
  } catch (error) {
    throw new Error(
      error instanceof TgaError ? error.message : 'MSM could not read this TGA picture.',
    );
  }
}

/**
 * The files **Add to my open mod** takes, by their paths in the plan (`readPlanFiles`): a Bedrock
 * TGA picture turned into a PNG here and a sidecar MSM made given from its text (ADR 0151 R4).
 */
export function readReviewFiles(
  bringIn: Pick<BringInPlatform, 'read'>,
  review: Pick<BringInReview, 'opened' | 'plan'>,
  paths: readonly string[],
): Promise<PackFilesRead> {
  return readPlanFiles(bringIn, review.opened.handle, review.plan, paths, tgaToPng);
}
