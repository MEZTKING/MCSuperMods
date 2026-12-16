/**
 * What **Bring in a pack or mod…** does between a source and the review (ADR 0151 D1, D2, D4 to
 * D6): it asks main to open the file or folder (B1240's `bringIn:open`, read only in the bring-in
 * process), shows the reading's progress, reads the files that become elements through
 * `bringIn:read` in batches, maps every file with B1242's `mapPack` (checked against MSM's
 * schemas for the version it comes in on) and makes **What this pack is made of**
 * (`madeOfReport`). Cancel lets the reading go and closes what was opened; nothing is written.
 *
 * The pure parts ({@link mappingOf}, {@link packReader}, {@link reviewOf} and the words) are
 * exported for the tests; {@link useBringIn} holds the dialog's step.
 *
 * @packageDocumentation
 */

import type { PackKind } from '@msm/interop';
import type { BedrockAddonFacts, ElementKind, PackHistory, TargetFacts } from '@msm/plugin-api';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BRING_IN_READ_MAX_PATHS,
  type BringInOpened,
  type BringInPlatform,
  type BringInReadAnswer,
  type BringInSource,
} from '../../../../shared/bring-in';
import type { AddChoice, AddClash } from '../../bring-in/add-to-mod';
import {
  BEDROCK_NO_FACTS,
  type BedrockReviewCard,
  bedrockNameOf,
  bedrockReviewParts,
} from '../../bring-in/bedrock/bring-in-plan';
import {
  type BringInPlan,
  mapPack,
  type OpenedPackForMapping,
  type ReadPackFile,
  type ValidateElement,
} from '../../bring-in/map';
import { type MadeOfReport, madeOfReport } from '../../bring-in/report';
import { chooseTarget, formatLayerOf } from '../../bring-in/versions';
import type { MinecraftListing } from '../../minecraft-files/catalogue';

export { BEDROCK_NO_FACTS };

import type { OnlineChosen } from './OnlineSource';
import type { BringInOrigin, WhereFromCredit } from './where-from';

/** What the dialog needs to map a pack: the app's kinds and versions, and D6's check. */
export interface BringInContext {
  /** Every kind the app knows. */
  readonly kinds: readonly ElementKind[];
  /** MSM's versions, newest first. */
  readonly targets: readonly TargetFacts[];
  /** The version a pack that says nothing, or something older, comes in on. */
  readonly defaultTargetId: string;
  /** The newest version's pack history (B1241), or `null` when it cannot be read. */
  loadHistory(): Promise<PackHistory | null>;
  /** D6's check for the version the pack comes in on; `null` (or absent) checks nothing. */
  validatorFor?(targetId: string): Promise<ValidateElement | null>;
  /** A version's Bedrock add-on facts (ADR 0151 R4); absent or `null`: a Bedrock pack is refused. */
  loadBedrockFacts?(targetId: string): Promise<BedrockAddonFacts | null>;
  /**
   * The listing of the user's own Minecraft of a version (ADR 0150), so a Bedrock picture is
   * matched to Java's; absent or `null`: Minecraft is not set up.
   */
  loadListing?(mcVersion: string): Promise<MinecraftListing | null>;
}

/** A Bedrock pack's own review (ADR 0151 R4): B1260's places and the review's groups. */
export type BringInBedrockReview = BedrockReviewCard;

/** An opened pack, mapped, with its report: what the review shows and the writer takes. */
export interface BringInReview {
  readonly opened: BringInOpened;
  readonly plan: BringInPlan;
  readonly report: MadeOfReport;
  /** Where it came from: a file or folder of the computer, the game, or Find online. */
  readonly origin: BringInOrigin;
  /** Find online's project, version and file (the source record's credit, B1246). */
  readonly online?: OnlineChosen;
  /** A Bedrock pack or add-on (ADR 0151 R4): shown by `BedrockReview` in place of `MadeOf`. */
  readonly bedrock?: BringInBedrockReview;
}

/** The origin of an opening by its source. */
export function originOf(source: BringInSource): BringInOrigin {
  return source.type === 'game' ? 'game' : source.type === 'download' ? 'online' : 'file';
}

/** What **Bring it in** was given: the new mod's name, where it goes and the original's copy. */
export interface BringItInChoice {
  /** The new mod's name, as typed. */
  readonly name: string;
  /** The folder the new mod's folder is made in. */
  readonly parent: string;
  /** The new mod's folder name (the name, trimmed). */
  readonly folderName: string;
  /** **Keep a copy of the original** (ADR 0151 D7). */
  readonly keepOriginal: boolean;
  /** What **Where did this come from?** found on Modrinth, for the source record (D13). */
  readonly credit?: WhereFromCredit;
}

/**
 * Writes the new mod (B1246's writer) and opens it; resolves with `null` when done, else with the
 * sentence to show.
 */
export type BringItIn = (review: BringInReview, choice: BringItInChoice) => Promise<string | null>;

/**
 * **Add to my open mod** (B1246: one undo step, with **Keep mine**, **Use the pack's** and **Keep
 * both** for clashes).
 */
export interface AddToMyMod {
  /** The things of the pack that meet the open mod's own (B1246's `addToModClashes`). */
  clashes(review: BringInReview): readonly AddClash[];
  /**
   * Whether to offer **Add NeoForge to <mod> first** (ADR 0159 D7): a NeoForge mod going into a
   * mod made for Fabric only; absent: never offered.
   */
  offersNeoForge?(review: BringInReview): boolean;
  /**
   * Adds them, each clash as chosen, with NeoForge added to the mod's loaders first when
   * `addNeoForge`; resolves with `null` when done, else the sentence to show.
   */
  add(
    review: BringInReview,
    choices: ReadonlyMap<string, AddChoice>,
    credit: WhereFromCredit | undefined,
    addNeoForge?: boolean,
  ): Promise<string | null>;
}

/** The dialog's step. */
export type BringInStep =
  | { readonly step: 'sources' }
  | {
      readonly step: 'reading';
      /** Reading the file to check it, or looking at the files that become things. */
      readonly phase: 'opening' | 'looking';
      /** The file's or folder's name, once main has opened it. */
      readonly name: string | null;
      /** Bytes (opening) or files (looking) done, and in all (0 while not known). */
      readonly done: number;
      readonly total: number;
    }
  | {
      readonly step: 'refused';
      readonly reason: string;
      /** What main found it to be, when it said (a modpack is handed to the Modpack Studio). */
      readonly kind: PackKind | null;
      /** The file's path: main's for a modpack (B1353), else the window's (a drop). */
      readonly path: string | null;
    }
  | { readonly step: 'review'; readonly review: BringInReview };

/** The opened pack as `mapPack` reads it. */
export function mappingOf(opened: BringInOpened): OpenedPackForMapping {
  const own = (opened.mod?.meta ?? []).map((meta) => meta.id).filter((id) => id !== '');
  return {
    kind: opened.identity.kind,
    hasData: opened.identity.hasData,
    hasAssets: opened.identity.hasAssets,
    meta: opened.packMeta?.ok === true ? opened.packMeta.meta : null,
    entries: opened.entries,
    junk: opened.junk,
    outside: opened.outside,
    ...(own.length > 0 ? { ownNamespaces: own } : {}),
  };
}

/**
 * How many of the opened pack's files `mapPack` reads at most: its JSON files and functions
 * (`pack.mcmeta` comes read with the opening; a JSON file no kind places is not read).
 */
export function filesToRead(opened: BringInOpened): number {
  return opened.entries.filter(
    (entry) =>
      !entry.nested && !entry.tooLarge && (entry.kind === 'json' || entry.kind === 'function'),
  ).length;
}

/** The most times one file is asked for again because an answer was full. */
const MOST_ASKS = 1000;

/** One part asked of `bringIn:read`, waiting for its batch. */
interface Asked {
  readonly path: string;
  readonly from: number;
  resolve(answer: BringInReadAnswer): void;
  reject(problem: unknown): void;
}

/**
 * A {@link ReadPackFile} over `bringIn:read`: the files asked for at once go in batches of at most
 * {@link BRING_IN_READ_MAX_PATHS}, a file larger than one answer comes in parts, and one the
 * answer had no room for (`later`) is asked for again. A file that cannot be read rejects with
 * main's sentence (`mapPack` keeps it as is).
 */
export function packReader(platform: Pick<BringInPlatform, 'read'>, handle: string): ReadPackFile {
  const waiting: Asked[] = [];
  let scheduled = false;

  const flush = (): void => {
    scheduled = false;
    const batch = waiting.splice(0, BRING_IN_READ_MAX_PATHS);
    if (waiting.length > 0) schedule();
    if (batch.length === 0) return;
    platform
      .read({
        handle,
        files: batch.map((asked) => (asked.from === 0 ? { path: asked.path } : asked)),
      })
      .then(
        (answers) => {
          const left = [...answers];
          for (const asked of batch) {
            const at = left.findIndex((answer) => answer.path === asked.path);
            if (at < 0) {
              asked.resolve({
                path: asked.path,
                ok: false,
                reason: 'later',
                message: 'Not answered yet.',
              });
              continue;
            }
            const [answer] = left.splice(at, 1);
            asked.resolve(answer as BringInReadAnswer);
          }
        },
        (problem: unknown) => {
          for (const asked of batch) asked.reject(problem);
        },
      );
  };

  function schedule(): void {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(flush);
  }

  const ask = (path: string, from: number): Promise<BringInReadAnswer> =>
    new Promise((resolve, reject) => {
      waiting.push({ path, from, resolve, reject });
      schedule();
    });

  return async (path) => {
    const parts: Uint8Array[] = [];
    let from = 0;
    for (let asks = 0; asks < MOST_ASKS; asks += 1) {
      const answer = await ask(path, from);
      if (!answer.ok) {
        if (answer.reason === 'later') continue;
        throw new Error(answer.message);
      }
      parts.push(answer.bytes);
      from = answer.from + answer.bytes.byteLength;
      if (from >= answer.size || answer.bytes.byteLength === 0) return joined(parts);
    }
    throw new Error('This file could not be read.');
  };
}

/** The parts of a file as one array. */
function joined(parts: readonly Uint8Array[]): Uint8Array {
  if (parts.length === 1) return parts[0] as Uint8Array;
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.byteLength, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.byteLength;
  }
  return out;
}

/**
 * Maps an opened pack (D4 to D6) and makes its report: the version it comes in on is chosen
 * first, so the elements are checked against that version's schemas. `onRead` counts the files
 * read.
 */
export async function reviewOf(
  opened: BringInOpened,
  read: ReadPackFile,
  context: BringInContext,
  onRead?: () => void,
  from: Pick<BringInReview, 'origin' | 'online'> = { origin: 'file' },
): Promise<BringInReview> {
  const mapping = mappingOf(opened);
  const history = await context.loadHistory().catch(() => null);
  const choice = chooseTarget({
    meta: mapping.meta,
    layer: formatLayerOf(mapping.hasData, mapping.hasAssets),
    targets: context.targets,
    defaultTargetId: context.defaultTargetId,
    history,
  });
  const validate = (await context.validatorFor?.(choice.targetId).catch(() => null)) ?? null;
  const counted: ReadPackFile =
    onRead === undefined
      ? read
      : async (path) => {
          try {
            return await read(path);
          } finally {
            onRead();
          }
        };
  const plan = await mapPack(mapping, counted, {
    kinds: context.kinds,
    targets: context.targets,
    defaultTargetId: context.defaultTargetId,
    history,
    ...(validate === null ? {} : { validate }),
  });
  return { opened, plan, report: madeOfReport(plan), ...from };
}

/**
 * A Bedrock pack's review (ADR 0151 R4): `bedrockReviewParts`' plan and card with the dialog's
 * report of the plan.
 *
 * @throws Error With {@link BEDROCK_NO_FACTS} when the version has no Bedrock facts.
 */
export async function bedrockReviewOf(
  opened: BringInOpened,
  read: ReadPackFile,
  context: BringInContext,
  onRead?: () => void,
  from: Pick<BringInReview, 'origin' | 'online'> = { origin: 'file' },
): Promise<BringInReview> {
  const parts = await bedrockReviewParts(opened, read, context, onRead);
  return {
    opened,
    plan: parts.plan,
    report: madeOfReport(parts.plan),
    bedrock: parts.bedrock,
    ...from,
  };
}

/** `bytes` in words: `640 bytes`, `12 KB`, `3.4 MB`, `1.2 GB`. */
export function bytesWords(bytes: number): string {
  if (bytes < 1024) return `${bytes} ${bytes === 1 ? 'byte' : 'bytes'}`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const shown = value >= 10 ? Math.round(value).toString() : value.toFixed(1).replace(/\.0$/, '');
  return `${shown} ${units[unit]}`;
}

/** What the opened thing is, in words. */
export function whatItIs(opened: BringInOpened): string {
  switch (opened.identity.kind) {
    case 'datapack':
      return 'A data pack';
    case 'resourcepack':
      return 'A resource pack';
    case 'datapack-and-resourcepack':
      return 'A data pack and a resource pack in one';
    case 'fabric-mod':
      return 'A Fabric mod';
    case 'quilt-mod':
      return 'A Quilt mod';
    case 'forge-mod':
      return 'A Forge mod';
    case 'neoforge-mod':
      return 'A NeoForge mod';
    case 'bedrock-pack':
      return opened.bedrock?.addon === true ? 'A Bedrock add-on' : 'A Bedrock pack';
    default:
      return 'A pack';
  }
}

/** Whether the opened thing is a mod (a jar with a mod's own description). */
export function isMod(opened: BringInOpened): boolean {
  return opened.identity.kind.endsWith('-mod');
}

/** The name to show and to start the new mod's name from: the mod's own, else the file's. */
export function nameOf(opened: BringInOpened): string {
  const own = opened.mod?.meta.find((meta) => (meta.name ?? '').trim() !== '')?.name?.trim();
  if (own !== undefined) return own;
  const bare = opened.name.replace(/\.(zip|jar|mcpack|mcaddon)$/i, '').trim();
  return bare === '' ? opened.name : bare;
}

/** The name the review shows and the new mod starts from: a Bedrock pack's own words first. */
export function reviewNameOf(review: Pick<BringInReview, 'opened' | 'bedrock'>): string {
  if (review.opened.bedrock === undefined) return nameOf(review.opened);
  return review.bedrock?.plan.packName?.trim() || bedrockNameOf(review.opened);
}

/** The first line of the pack's or mod's own description, or `null`. */
export function descriptionOf(
  opened: BringInOpened,
  bedrock?: BringInBedrockReview,
): string | null {
  const text =
    bedrock?.plan.packDescription ??
    opened.mod?.meta.find((meta) => (meta.description ?? '').trim() !== '')?.description ??
    (opened.packMeta?.ok === true ? opened.packMeta.meta.descriptionText : '');
  const line = text
    .split(/\r?\n/)
    .map((each) => each.trim())
    .find((each) => each !== '');
  return line ?? null;
}

/** "By Ann and Bo", or `null` when the mod names no author. */
export function authorsOf(opened: BringInOpened): string | null {
  const names = [
    ...new Set([
      ...(opened.mod?.meta ?? []).flatMap((meta) => meta.authors),
      ...(opened.bedrock?.packs ?? []).flatMap((pack) => pack.authors),
    ]),
  ].filter((name) => name.trim() !== '');
  if (names.length === 0) return null;
  if (names.length === 1) return `By ${names[0]}`;
  return `By ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The size line: `12 files, 34 KB`. */
export function sizeLine(opened: BringInOpened): string {
  const files = opened.entries.length;
  return `${files.toLocaleString('en-GB')} ${files === 1 ? 'file' : 'files'}, ${bytesWords(opened.totalBytes)}`;
}

/** Why a copy of the original cannot be kept, or `null` when it can (ADR 0151 D7). */
export function noCopyReason(opened: BringInOpened): string | null {
  if (opened.originalKeepable) return null;
  if (opened.source === 'folder')
    return 'A folder is copied file by file, so there is no single file to keep.';
  return 'It is larger than 256 MB, so no copy is kept.';
}

/** The sentence of a job that failed without one of main's. */
const READ_FAILED = 'This could not be read. Try it again, or choose another file.';

/** The dialog's step and what moves it: open a source, cancel the reading, go back. */
export function useBringIn(
  platform: BringInPlatform,
  context: BringInContext,
): {
  readonly state: BringInStep;
  /** Opens `source`; `online` is Find online's choice it came from. */
  open(source: BringInSource, online?: OnlineChosen): void;
  cancel(): void;
  back(): void;
} {
  const [state, setState] = useState<BringInStep>({ step: 'sources' });
  const run = useRef(0);
  const handle = useRef<string | null>(null);
  const contextRef = useRef(context);
  contextRef.current = context;

  const closeHandle = useCallback((): void => {
    const held = handle.current;
    handle.current = null;
    if (held !== null) platform.close({ handle: held }).catch(() => undefined);
  }, [platform]);

  // Whatever was opened is closed when the dialog goes. A moment later, so that React's
  // development check (an unmount and a mount at once) does not let a reading go.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      setTimeout(() => {
        if (mounted.current) return;
        run.current += 1;
        closeHandle();
      }, 0);
    };
  }, [closeHandle]);

  const open = useCallback(
    (source: BringInSource, online?: OnlineChosen): void => {
      closeHandle();
      run.current += 1;
      const mine = run.current;
      const progressId = `bring-in-${mine}`;
      const live = (): boolean => run.current === mine;
      setState({ step: 'reading', phase: 'opening', name: null, done: 0, total: 0 });
      const stop = platform.onProgress((progress) => {
        if (progress.id !== progressId || !live()) return;
        setState((now) =>
          now.step === 'reading' && now.phase === 'opening'
            ? { ...now, done: progress.done, total: progress.total }
            : now,
        );
      });
      void (async () => {
        try {
          const answer = await platform.open({ source, progressId });
          stop();
          if (!live()) {
            if (answer.ok) platform.close({ handle: answer.opened.handle }).catch(() => undefined);
            return;
          }
          if (!answer.ok) {
            setState(
              answer.cancelled
                ? { step: 'sources' }
                : {
                    step: 'refused',
                    reason: answer.reason,
                    kind: answer.kind,
                    // Main's path for a modpack chosen in its picker (B1353), else the drop's.
                    path: answer.path ?? (source.type === 'path' ? source.path : null),
                  },
            );
            return;
          }
          const { opened } = answer;
          handle.current = opened.handle;
          const bedrock = opened.bedrock !== undefined;
          const total = bedrock ? 0 : filesToRead(opened);
          let done = 0;
          setState({ step: 'reading', phase: 'looking', name: opened.name, done, total });
          const counted = (): void => {
            done += 1;
            if (live()) {
              setState({
                step: 'reading',
                phase: 'looking',
                name: opened.name,
                done: total === 0 ? done : Math.min(done, total),
                total,
              });
            }
          };
          const from = { origin: originOf(source), ...(online === undefined ? {} : { online }) };
          const read = packReader(platform, opened.handle);
          const review = bedrock
            ? await bedrockReviewOf(opened, read, contextRef.current, counted, from)
            : await reviewOf(opened, read, contextRef.current, counted, from);
          if (live()) setState({ step: 'review', review });
        } catch (problem) {
          // Main words every refusal in its answer; a failed call or mapping has no sentence of
          // its own the user could act on (a Bedrock pack without its facts has one).
          stop();
          if (!live()) return;
          closeHandle();
          const reason =
            problem instanceof Error && problem.message === BEDROCK_NO_FACTS
              ? BEDROCK_NO_FACTS
              : READ_FAILED;
          setState({ step: 'refused', reason, kind: null, path: null });
        }
      })();
    },
    [platform, closeHandle],
  );

  const cancel = useCallback((): void => {
    run.current += 1;
    closeHandle();
    setState({ step: 'sources' });
  }, [closeHandle]);

  return { state, open, cancel, back: cancel };
}
