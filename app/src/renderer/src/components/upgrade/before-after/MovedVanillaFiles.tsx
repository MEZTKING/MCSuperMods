/**
 * **Minecraft changed these too** for a move's report (ADR 0136 D11, B823's part, wired by
 * B819): the change sets of the move's steps up (`vanillaFileListsOf`), the moved copy's things
 * and their lowered files on the version moved to (`elementFilesOf` over the session's
 * expanded copy and lowering), their hits (`vanillaFileHits`), and Minecraft's own two copies
 * read from the user's game files. Recomputed when the move's report is.
 *
 * Since ADR 0150 D10 (B1230) it also lists the project's own pictures, sidecars and other files at
 * Minecraft's paths, says when the mod changes files the comparison leaves out (structure
 * templates), and offers **Start again from the new one**: Minecraft's newer file is read from the
 * user's own game by the reader of ADR 0150 D2 (never kept) and applied as one undo step through
 * the session's changes view (`SessionSnapshot.minecraftChanges.apply`). Minecraft's two copies
 * are read by the same reader first, then from the previews' cache.
 *
 * @packageDocumentation
 */

import { elementKey } from '@msm/core';
import type { Project } from '@msm/plugin-api';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useUiStore } from '../../../store/ui-store';
import type { MoveReport } from '../../UpgradeTargetDialog';
import { thingName } from '../parts/shared';
import {
  oldChangeBytes,
  StartAgainError,
  startAgainChange,
  startAgainSubject,
} from '../parts/start-again';
import {
  assetFilesOf,
  elementFilesOf,
  hitName,
  leftOutCount,
  type ReadVanillaFile,
  START_AGAIN_FAILED_WORDS,
  type StartedAgain,
  type VanillaFileHit,
  VanillaFiles,
  vanillaFileHits,
  vanillaFileListsOf,
} from '../parts/VanillaFiles';
import type { UpgradeViewsHost } from './host';

/** The words when the change cannot be applied (no changes view: nothing of Minecraft's changed). */
const CANNOT_APPLY = 'This change can no longer be started again: reopen the move.';

/** Reads one of Minecraft's files of a version from the user's own game (ADR 0150 D2), or `null`. */
function minecraftReader(): ReadVanillaFile | null {
  const readFile = (typeof window === 'undefined' ? undefined : (window as Partial<Window>).msm)
    ?.minecraft?.readFile;
  if (readFile === undefined) return null;
  return async (version, path) => {
    try {
      const answer = await readFile(version, path);
      return answer.ok ? answer.bytes : null;
    } catch {
      return null;
    }
  };
}

/** Props of {@link MovedVanillaFiles}. */
export interface MovedVanillaFilesProps {
  readonly host: UpgradeViewsHost;
  /** The project as it is (for the things' names). */
  readonly project: Project;
  readonly move: MoveReport;
}

/** The part; nothing while it works or when no thing is touched. */
export function MovedVanillaFiles({ host, project, move }: MovedVanillaFilesProps) {
  const { from, to } = move.report;
  // The sets the move read (an older version's loaded, B1377c), else each up hop's target's own.
  const lists = useMemo(
    () =>
      vanillaFileListsOf(
        move.changeSets ??
          (move.hops ?? [])
            .filter((hop) => hop.direction === 'up')
            .map((hop) => host.targets.find((target) => target.id === hop.to)?.changes),
      ),
    [move.changeSets, move.hops, host.targets],
  );
  const [hits, setHits] = useState<readonly VanillaFileHit[]>([]);
  const [leftOut, setLeftOut] = useState(0);
  const changes = useUiStore((state) => state.snapshot?.minecraftChanges);
  const reader = useMemo(minecraftReader, []);
  const readVanillaFile = useCallback<ReadVanillaFile>(
    async (version, path) =>
      (await reader?.(version, path)) ?? host.readVanillaAsset(version, path),
    [reader, host],
  );
  const apply = changes?.apply;
  const startAgain = useCallback(
    async (hit: VanillaFileHit): Promise<StartedAgain> => {
      const subject = startAgainSubject(hit);
      if (subject === null || apply === undefined) throw new StartAgainError(CANNOT_APPLY);
      const newer = (await reader?.(to.mcVersion, hit.path)) ?? null;
      if (newer === null) throw new StartAgainError(START_AGAIN_FAILED_WORDS);
      const sidecar =
        'asset' in subject && hit.path.endsWith('.png')
          ? ((await reader?.(to.mcVersion, `${hit.path}.mcmeta`)) ?? null)
          : undefined;
      const old =
        'asset' in subject
          ? await host.readProjectAsset(subject.asset.namespace, subject.asset.path)
          : oldChangeBytes(project, subject);
      const change = startAgainChange(project, subject, newer, hitName(hit), sidecar);
      await apply(change.items, change.label, { writes: change.writes, removes: change.removes });
      return { old, now: newer };
    },
    [apply, reader, host, project, to.mcVersion],
  );
  useEffect(() => {
    if (lists.length === 0) {
      setHits([]);
      setLeftOut(0);
      return;
    }
    let live = true;
    const side = move.moved ?? project;
    const targetId = move.moved === undefined ? from.targetId : to.targetId;
    host
      .loweredElements(side, targetId)
      .then((lowered) =>
        elementFilesOf(
          lowered.expanded,
          (element) =>
            lowered.filesByKey?.get(elementKey(element)) ?? lowered.files.get(element.id),
          (element) => thingName(project, element.id),
        ),
      )
      .then(
        (elements) => {
          if (!live) return;
          const assets = assetFilesOf(side);
          setHits(vanillaFileHits(lists, elements, assets));
          setLeftOut(leftOutCount(lists, elements, assets));
        },
        () => {
          if (live) {
            setHits([]);
            setLeftOut(0);
          }
        },
      );
    return () => {
      live = false;
    };
  }, [host, lists, move.moved, project, from.targetId, to.targetId]);
  return (
    <VanillaFiles
      hits={hits}
      onShow={host.onShow}
      fromVersion={from.mcVersion}
      toVersion={to.mcVersion}
      readVanillaFile={readVanillaFile}
      leftOut={leftOut}
      {...(apply === undefined ? {} : { startAgain })}
    />
  );
}
