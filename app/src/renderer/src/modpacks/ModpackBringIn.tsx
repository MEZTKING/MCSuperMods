/**
 * **Bring in a modpack…** in the Modpack Studio (ADR 0151 R3; B1343): a Modrinth modpack
 * (`.mrpack`) from the picker, a dropped file or a checked download (Find online's chip
 * **Modpacks**) is opened in the bring-in process with its index read, refused in a sentence
 * when it is for another Minecraft or loader, else reviewed under **What this modpack is made
 * of**: Minecraft and the loader in words, the mods found on Modrinth by one batched call with
 * their licences in words, the files from other sites with **Download them**, what is left out
 * and why, the files kept as they are by side, and the packs inside (each becomes a mod of yours
 * by **Bring this in** once the modpack is in). **Bring it in** asks for an empty folder and
 * writes the new modpack there through main, which then opens in the Studio.
 *
 * Test ids: `modpack-bring-in-review` (the review), `modpack-bring-in-opening`,
 * `modpack-bring-in-refused`, `modpack-bring-in-made-for`, `modpack-bring-in-mods`,
 * `modpack-bring-in-mod`, `modpack-bring-in-downloads`, `modpack-bring-in-download`,
 * `modpack-bring-in-download-them`, `modpack-bring-in-left-out`, `modpack-bring-in-kept`,
 * `modpack-bring-in-packs`, `modpack-bring-in-go`, `modpack-bring-in-cancel`,
 * `modpack-bring-in-message`.
 *
 * @packageDocumentation
 */

import type { MrpackIndex, MrpackPlanReady, MrpackTarget } from '@msm/interop';
import { planModpackFromMrpack } from '@msm/interop';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { BringInOpenRequest, BringInPlatform } from '../../../shared/bring-in';
import type {
  ModpackBringInPlatform,
  ModpackDownloadResult,
  ModpackFoundMod,
} from '../../../shared/modpack-bring-in';
import type { ModpackView } from '../../../shared/platform';
import { Button, primaryButtonClass } from '../components/ui/Button';
import {
  MODPACK_REVIEW_TITLE,
  modpackBringInRequest,
  packKindWords,
  reviewModpack,
  sideWords,
} from './bring-in-modpack';
import type { ModpackBringInStart } from './open-bring-in';

/** How many kept files the review names; the rest are counted. */
const KEPT_NAMED = 12;

/** The bring-in calls the review uses. */
export type ModpackBringInOpen = Pick<BringInPlatform, 'open' | 'close'>;

/** Props of {@link ModpackBringIn}. */
export interface ModpackBringInProps {
  start: ModpackBringInStart;
  bringIn: ModpackBringInOpen;
  modpacks: ModpackBringInPlatform;
  /** MSM's targets: a pack comes in on the one whose Minecraft it names. */
  targets: readonly MrpackTarget[];
  /** The new modpack was written and remembered. */
  onDone(view: ModpackView, words: string): void;
  onCancel(): void;
}

type Opened = { handle: string; index: MrpackIndex; plan: MrpackPlanReady };

type Step =
  | { kind: 'opening' }
  | { kind: 'refused'; reason: string }
  | { kind: 'review'; opened: Opened };

/** The open request for where the review starts. */
export function openRequestOf(start: ModpackBringInStart): BringInOpenRequest {
  const source: BringInOpenRequest['source'] =
    start.type === 'pick'
      ? { type: 'pick', what: 'file' }
      : start.type === 'path'
        ? { type: 'path', path: start.path }
        : { type: 'download', sha512: start.sha512, fileName: start.fileName };
  return { source, accept: 'modpack' };
}

/** "1 mod" or "3 mods". */
function countOf(count: number, one: string, many: string): string {
  return count === 1 ? `1 ${one}` : `${count.toLocaleString('en-GB')} ${many}`;
}

/** The review of a modpack before it comes in. */
export function ModpackBringIn(props: ModpackBringInProps) {
  const [step, setStep] = useState<Step>({ kind: 'opening' });
  const [found, setFound] = useState<readonly ModpackFoundMod[] | null>(null);
  const [lookup, setLookup] = useState<'looking' | 'done' | { failed: string }>('looking');
  const [downloads, setDownloads] = useState<ReadonlyMap<string, ModpackDownloadResult>>(new Map());
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const handle = useRef<string | null>(null);
  const live = useRef(true);
  const titleId = useId();
  // The host's services and callbacks, read when used: a new object each render changes nothing.
  const callbacks = useRef(props);
  callbacks.current = props;
  const modpacks = props.modpacks;

  // Opens the file once; closes it when the review goes away.
  const [start] = useState(props.start);
  useEffect(() => {
    live.current = true;
    const { bringIn, targets } = callbacks.current;
    void (async () => {
      const answer = await bringIn.open(openRequestOf(start)).catch((error: unknown) => ({
        ok: false as const,
        cancelled: false,
        reason: error instanceof Error ? error.message : 'MSM could not open it.',
        kind: null,
      }));
      if (!live.current) {
        if (answer.ok) void bringIn.close({ handle: answer.opened.handle });
        return;
      }
      if (!answer.ok) {
        if (answer.cancelled) callbacks.current.onCancel();
        else setStep({ kind: 'refused', reason: answer.reason });
        return;
      }
      handle.current = answer.opened.handle;
      const index = answer.opened.modpack;
      if (index === undefined) {
        setStep({ kind: 'refused', reason: 'This is not a Modrinth modpack (.mrpack).' });
        return;
      }
      const plan = planModpackFromMrpack(index, targets);
      if (!plan.ok) {
        setStep({ kind: 'refused', reason: plan.sentence });
        return;
      }
      setStep({ kind: 'review', opened: { handle: answer.opened.handle, index, plan } });
    })();
    return () => {
      live.current = false;
      const open = handle.current;
      handle.current = null;
      if (open !== null) void bringIn.close({ handle: open }).catch(() => undefined);
    };
  }, [start]);

  // The mods on Modrinth's host, found by SHA-512 in one batched call.
  const opened = step.kind === 'review' ? step.opened : null;
  const findAgain = useRef(0);
  const [findRound, setFindRound] = useState(0);
  useEffect(() => {
    if (opened === null) return;
    const hashes = [...new Set(opened.plan.modrinthMods.map((entry) => entry.file.sha512))];
    if (hashes.length === 0) {
      setFound([]);
      setLookup('done');
      return;
    }
    const round = ++findAgain.current;
    setLookup('looking');
    callbacks.current.modpacks.findMods(hashes).then(
      (answer) => {
        if (!live.current || round !== findAgain.current) return;
        if (answer.ok) {
          setFound(answer.found);
          setLookup('done');
        } else {
          setFound(null);
          setLookup({ failed: answer.message });
        }
      },
      () => {
        if (!live.current || round !== findAgain.current) return;
        setLookup({
          failed: 'Modrinth could not be reached. Check the internet connection and try again.',
        });
      },
    );
  }, [opened, findRound]);

  const review = useMemo(
    () => (opened === null ? null : reviewModpack(opened.index, opened.plan, found)),
    [opened, found],
  );

  const downloaded = useMemo(
    () => new Set([...downloads.values()].filter((entry) => entry.ok).map((entry) => entry.sha512)),
    [downloads],
  );

  const downloadThem = async (): Promise<void> => {
    if (review === null) return;
    const wanted = review.downloads.filter((entry) => !downloaded.has(entry.file.sha512));
    if (wanted.length === 0) return;
    setBusy('Downloading…');
    setMessage(null);
    try {
      const results = await modpacks.downloadFiles(wanted.map((entry) => entry.file));
      if (!live.current) return;
      setDownloads((all) => {
        const next = new Map(all);
        for (const result of results) next.set(result.sha512, result);
        return next;
      });
    } catch {
      if (live.current) setMessage('The files could not be downloaded. Try again.');
    } finally {
      if (live.current) setBusy(null);
    }
  };

  const bringItIn = async (): Promise<void> => {
    if (review === null || opened === null) return;
    setBusy('Bringing it in…');
    setMessage(null);
    try {
      const answer = await modpacks.bringIn(
        modpackBringInRequest(review, opened.handle, downloaded),
      );
      if (!live.current) return;
      if (answer.ok) {
        callbacks.current.onDone(
          answer.view,
          `Brought in ${review.name}: ${countOf(answer.view.modpack.mods.length, 'mod from Modrinth', 'mods from Modrinth')} and ${countOf(answer.files, 'file', 'files')} kept as they are.`,
        );
      } else if (!answer.cancelled) {
        setMessage(answer.reason);
      }
    } catch (error) {
      if (live.current) setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      if (live.current) setBusy(null);
    }
  };

  if (step.kind === 'opening') {
    return (
      <p className="text-muted text-sm" role="status" data-testid="modpack-bring-in-opening">
        Opening the modpack…
      </p>
    );
  }
  if (step.kind === 'refused') {
    return (
      <section className="flex flex-col gap-2" data-testid="modpack-bring-in-refused">
        <p className="text-sm" role="alert">
          {step.reason}
        </p>
        <div>
          <Button data-testid="modpack-bring-in-cancel" onClick={() => props.onCancel()}>
            Close
          </Button>
        </div>
      </section>
    );
  }
  if (review === null) return null;
  const notDownloaded = review.downloads.filter((entry) => !downloaded.has(entry.file.sha512));
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-card border border-border bg-panel p-3"
      data-testid="modpack-bring-in-review"
    >
      <h3 id={titleId} className="font-semibold text-base">
        {MODPACK_REVIEW_TITLE}
      </h3>
      <p className="text-sm">
        <span className="font-medium">{review.name}</span>
        {review.summary === null ? '' : `: ${review.summary}`}
      </p>
      <p className="text-sm" data-testid="modpack-bring-in-made-for">
        {review.madeFor}
      </p>

      <section className="flex flex-col gap-1">
        <h4 className="font-semibold text-sm">Mods from Modrinth</h4>
        {lookup === 'looking' && (
          <p className="text-muted text-sm" role="status">
            Looking them up on Modrinth…
          </p>
        )}
        {typeof lookup === 'object' && (
          <p className="text-sm" role="alert">
            {lookup.failed}{' '}
            <Button onClick={() => setFindRound((count) => count + 1)}>Look again</Button>
          </p>
        )}
        {lookup === 'done' && review.mods.length === 0 && (
          <p className="text-muted text-sm">None.</p>
        )}
        {review.mods.length > 0 && (
          <ul className="flex flex-col gap-1" data-testid="modpack-bring-in-mods">
            {review.mods.map((entry) => (
              <li key={entry.mod.sha512} className="text-sm" data-testid="modpack-bring-in-mod">
                <span className="font-medium">{entry.mod.title}</span>
                {entry.versionNumber === '' ? '' : ` ${entry.versionNumber}`}
                {entry.sideWords === null ? '' : ` (${entry.sideWords})`}
                <span className="block text-muted">
                  {entry.licence === null
                    ? 'Modrinth names no licence for it.'
                    : `${entry.licence.name}. ${entry.licence.sentence}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {review.downloads.length > 0 && (
        <section className="flex flex-col gap-1" data-testid="modpack-bring-in-downloads">
          <h4 className="font-semibold text-sm">Files from other sites</h4>
          <p className="text-muted text-sm">
            MCSuperMods downloads these only when you press Download them, checks each one and keeps
            it with the modpack. Files not downloaded are left out.
          </p>
          <ul className="flex flex-col gap-1">
            {review.downloads.map((entry) => {
              const result = downloads.get(entry.file.sha512);
              return (
                <li
                  key={`${entry.side}:${entry.path}`}
                  className="text-sm"
                  data-testid="modpack-bring-in-download"
                >
                  <span className="font-medium">{entry.name}</span> from {entry.hosts.join(', ')}
                  {entry.side === 'both' ? '' : `, ${sideWords(entry.side)}`}
                  <span className="block text-muted">
                    {result === undefined
                      ? 'Not downloaded yet.'
                      : result.ok
                        ? 'Downloaded and checked.'
                        : result.message}
                  </span>
                </li>
              );
            })}
          </ul>
          {notDownloaded.length > 0 && (
            <div>
              <Button
                data-testid="modpack-bring-in-download-them"
                disabled={busy !== null}
                onClick={() => void downloadThem()}
              >
                Download them
              </Button>
            </div>
          )}
        </section>
      )}

      {review.leftOut.length > 0 && (
        <section className="flex flex-col gap-1" data-testid="modpack-bring-in-left-out">
          <h4 className="font-semibold text-sm">Left out</h4>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
            {review.leftOut.map((entry, at) => (
              <li key={`${entry.name}:${at}`}>{entry.sentence}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-1" data-testid="modpack-bring-in-kept">
        <h4 className="font-semibold text-sm">Kept as they are</h4>
        {review.kept.length === 0 ? (
          <p className="text-muted text-sm">None.</p>
        ) : (
          <>
            <p className="text-sm">
              {countOf(review.kept.length, 'file', 'files')} of settings and extras:{' '}
              {review.keptBySide.both} for both, {review.keptBySide.client} for players’ games,{' '}
              {review.keptBySide.server} for the server. They go into the modpack’s own instance and
              back into the file when you export it.
            </p>
            <ul className="text-muted text-sm">
              {review.kept.slice(0, KEPT_NAMED).map((file) => (
                <li key={`${file.side}:${file.path}`}>
                  {file.path}
                  {file.side === 'both' ? '' : ` (${sideWords(file.side)})`}
                </li>
              ))}
              {review.kept.length > KEPT_NAMED && (
                <li>and {(review.kept.length - KEPT_NAMED).toLocaleString('en-GB')} more</li>
              )}
            </ul>
          </>
        )}
      </section>

      {review.packs.length > 0 && (
        <section className="flex flex-col gap-1" data-testid="modpack-bring-in-packs">
          <h4 className="font-semibold text-sm">Packs inside</h4>
          <p className="text-muted text-sm">
            Each is kept as it is. Once the modpack is in, Bring this in makes one a mod of yours.
          </p>
          <ul className="text-sm">
            {review.packs.map((pack) => (
              <li key={`${pack.side}:${pack.path}`}>
                {packKindWords(pack.kind)}: {pack.path.slice(pack.path.lastIndexOf('/') + 1)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {message !== null && (
        <p className="text-sm text-error" role="alert" data-testid="modpack-bring-in-message">
          {message}
        </p>
      )}
      {busy !== null && (
        <p className="text-muted text-sm" role="status">
          {busy}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={primaryButtonClass}
          data-testid="modpack-bring-in-go"
          disabled={busy !== null || lookup === 'looking'}
          onClick={() => void bringItIn()}
        >
          Bring it in
        </button>
        <Button data-testid="modpack-bring-in-cancel" onClick={() => props.onCancel()}>
          Cancel
        </Button>
      </div>
    </section>
  );
}
