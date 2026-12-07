/**
 * The card of **Open in the World designer (nearest)** (ADR 0139 D22; B1038, reserve B935): for
 * a World Type the Make a world flows did not write, the nearest of the World designer's presets
 * is looked for off the main thread (`nearest-world.ts`), then shown before anything changes:
 *
 * - the old world's map and the design's side by side, at the same seed and place (the live view
 *   of D25; `terrain/CompareView.tsx`'s compare slot, each map in a terrain worker of its own);
 * - "About N % of the map stays the same", and first "This will look quite different." below
 *   half; without the Minecraft folder (or a world that cannot be drawn), why the preset was
 *   picked from the world's settings alone;
 * - what changes, in plain words, and the elements the design replaces;
 * - **Open as a design**: one design in their place as one undo step (core
 *   `commands.collapseIntoWorldDesign`, the card's consent in place of the equal-bytes check of
 *   an exact flow world); **Keep my files** changes nothing.
 *
 * Loaded lazily by the banner (`studios/worldgen/MadeByDesign.tsx`), so none of it is in the
 * first paint.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import CompareView, { type CompareAgainst } from '../../terrain/CompareView';
import { hashText, stableKey, TerrainClient, type WorldgenFileMap } from '../../terrain/client';
import { biomeColoursOf } from '../../terrain/colours';
import { factsOf, type ReadVanillaWorldgen, type TerrainFilesState } from '../../terrain/files';
import { standInFiles, standInsNamed } from '../../terrain/stand-ins';
import { type DesignerVanilla, designerVanilla } from './design-files';
import { planNearestWorld } from './flow-world';
import type { FlowWorldChange } from './host';
import {
  type FindNearestInput,
  findNearestWorld,
  keptSentence,
  NEAREST_SEEDS,
  type NearestResult,
} from './nearest-world';

/** Search words of the card's buttons (the findable rule; their copies go in `words.ts`). */
export const NEAREST_CARD_WORDS: Readonly<Record<'open' | 'keep', readonly string[]>> = {
  open: ['open as a design', 'nearest preset', 'world designer', 'world type', 'replace my files'],
  keep: ['keep my files', 'leave my world as it is', 'cancel'],
};

/** The sentence below half the map kept (D22). */
export const QUITE_DIFFERENT_SENTENCE = 'This will look quite different.';

/** Props of {@link NearestWorldCard}. */
export interface NearestWorldCardProps {
  readonly project: Project;
  /** The World Type to open. */
  readonly presetId: string;
  readonly target: Target;
  /** Makes the change (one undo step); throws when the session refuses. */
  readonly onOpen: (change: FlowWorldChange) => void;
  /** **Keep my files**: closes the card. */
  readonly onKeep: () => void;
  /** The search (tests pass their own; default `findNearestWorld`). */
  readonly find?: (input: FindNearestInput) => Promise<NearestResult>;
  /** Vanilla's files (default: the user's Minecraft folder through the bridge). */
  readonly readVanilla?: ReadVanillaWorldgen;
  /** The two maps' clients (default: a terrain worker each, closed with the card). */
  readonly clients?: { readonly old: TerrainClient; readonly design: TerrainClient };
}

/** A view's files as the compare slot reads them (a world of its own, not the project's). */
function stateOf(
  target: Target,
  project: WorldgenFileMap,
  vanilla: DesignerVanilla,
): TerrainFilesState {
  const facts = factsOf(target);
  const standIns = vanilla.files === null ? standInsNamed(project, target) : [];
  const standInMap = standIns.length > 0 ? standInFiles(target) : null;
  const files = standInMap ?? vanilla.files;
  const key = standInMap === null ? vanilla.key : `nearest-stand-ins:${target.id}`;
  return {
    target,
    facts,
    project,
    vanilla: files,
    vanillaKey: key,
    needsSetUp: vanilla.needsSetUp,
    standIns,
    filesHash: hashText(`${key ?? 'none'}|${stableKey(facts)}|${stableKey(project)}`),
    problems: [],
  };
}

type Found = Extract<NearestResult, { ok: true }>;

/** The card; see the module comment. */
export default function NearestWorldCard(props: NearestWorldCardProps) {
  const { project, presetId, target } = props;
  const find = props.find ?? findNearestWorld;
  const [vanilla, setVanilla] = useState<DesignerVanilla | null>(null);
  const [result, setResult] = useState<NearestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [mode, setMode] = useState<'biomes' | 'height'>('biomes');
  const clients = useMemo(
    () => props.clients ?? { old: new TerrainClient(), design: new TerrainClient() },
    [props.clients],
  );
  const own = props.clients === undefined;
  useEffect(
    () => () => {
      if (!own) return;
      clients.old.dispose();
      clients.design.dispose();
    },
    [clients, own],
  );

  useEffect(() => {
    let live = true;
    setResult(null);
    setError(null);
    (async () => {
      const files = await designerVanilla(target, props.readVanilla);
      if (!live) return;
      setVanilla(files);
      const found = await find({ project, presetId, target, vanilla: files });
      if (live) setResult(found);
    })().catch((reason: unknown) => {
      if (live) setError(reason instanceof Error ? reason.message : String(reason));
    });
    return () => {
      live = false;
    };
  }, [project, presetId, target, find, props.readVanilla]);

  const colours = useMemo(() => biomeColoursOf(project), [project]);
  const found: Found | null = result?.ok === true ? result : null;
  const chosen = found === null ? null : (found.candidates[found.nearest] ?? null);
  const maps = useMemo(() => {
    if (found === null || chosen === null || vanilla === null) return null;
    const source = { preset: presetId, dimension: 'minecraft:overworld' };
    const old: CompareAgainst = {
      label: 'Your world now',
      spec: { extra: {}, source },
      note: 'Your world as its files make it now.',
    };
    const design: CompareAgainst = {
      label: `As a design: ${chosen.title}`,
      spec: { extra: {}, source },
      note: `The design at the nearest preset, ${chosen.title}, as the World designer would make it.`,
    };
    return {
      old,
      design,
      oldState: stateOf(target, found.oldFiles, vanilla),
      designState: stateOf(target, chosen.files as WorldgenFileMap, vanilla),
    };
  }, [found, chosen, vanilla, presetId, target]);

  const open = () => {
    if (found === null || chosen === null) return;
    setProblem(null);
    const plan = planNearestWorld(project, {
      presetId,
      design: chosen.design,
      title: chosen.title,
      replaces: found.replaces,
      shared: found.shared,
    });
    if (!plan.ok) {
      setProblem(plan.reason);
      return;
    }
    try {
      props.onOpen(plan.change);
    } catch (reason) {
      setProblem(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const view = { x: 0, z: 0, zoom: 4 as const, seed: NEAREST_SEEDS[0] as string };

  return (
    <section
      aria-label={`Open ${presetId} at the nearest preset`}
      className="flex flex-col gap-2 rounded border border-border bg-surface p-3 text-sm"
      data-testid="nearest-world-card"
      data-world={presetId}
      data-state={error !== null ? 'error' : result === null ? 'looking' : 'found'}
      data-preset={chosen?.preset ?? ''}
      data-share={found?.share === null || found === null ? '' : String(found.share)}
      data-drawn={found === null ? '' : found.drawn ? 'yes' : 'no'}
    >
      {error !== null ? (
        <p role="alert" className="text-error" data-testid="nearest-world-error">
          The nearest preset could not be found: {error}
        </p>
      ) : result === null ? (
        <p role="status" data-testid="nearest-world-looking">
          Looking for the nearest preset: drawing your world and each preset at three seeds…
        </p>
      ) : !result.ok ? (
        <p role="status" data-testid="nearest-world-refused">
          {result.refusal.reason}
        </p>
      ) : (
        <>
          {found !== null && found.share !== null && found.share < 0.5 ? (
            <p className="font-medium text-warning" data-testid="nearest-world-different">
              {QUITE_DIFFERENT_SENTENCE}
            </p>
          ) : null}
          <p data-testid="nearest-world-summary">
            The nearest preset is <strong>{chosen?.title}</strong>.{' '}
            {found?.share === null || found === null ? found?.why : keptSentence(found.share)}
          </p>
          {maps === null ? null : (
            <>
              <fieldset className="flex gap-2">
                <legend className="sr-only">What the maps show</legend>
                <Button
                  aria-pressed={mode === 'biomes'}
                  data-testid="nearest-world-mode-biomes"
                  onClick={() => setMode('biomes')}
                >
                  Biomes
                </Button>
                <Button
                  aria-pressed={mode === 'height'}
                  data-testid="nearest-world-mode-height"
                  onClick={() => setMode('height')}
                >
                  Height
                </Button>
              </fieldset>
              <div
                className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                data-testid="nearest-world-maps"
              >
                <CompareView
                  client={clients.old}
                  state={maps.oldState}
                  dimension={null}
                  end={false}
                  mode={mode}
                  view={view}
                  colours={colours}
                  against={maps.old}
                />
                <CompareView
                  client={clients.design}
                  state={maps.designState}
                  dimension={null}
                  end={false}
                  mode={mode}
                  view={view}
                  colours={colours}
                  against={maps.design}
                />
              </div>
            </>
          )}
          <h4 className="font-medium">What changes</h4>
          <ul className="list-disc pl-5" data-testid="nearest-world-changes">
            {found?.changes.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <h4 className="font-medium">What it replaces</h4>
          <ul className="list-disc pl-5 text-xs" data-testid="nearest-world-replaces">
            {found?.replaces.map((entry) => (
              <li key={`${entry.kind} ${entry.id}`}>
                <code>{entry.id}</code>
              </li>
            ))}
          </ul>
          <p className="text-muted text-xs">
            Open as a design is one step: Undo puts your files back as they were.
          </p>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {found === null ? null : (
          <Button
            data-testid="nearest-world-open"
            title={NEAREST_CARD_WORDS.open.join(', ')}
            onClick={open}
          >
            Open as a design
          </Button>
        )}
        <Button
          data-testid="nearest-world-keep"
          title={NEAREST_CARD_WORDS.keep.join(', ')}
          onClick={props.onKeep}
        >
          Keep my files
        </Button>
      </div>
      {problem === null ? null : (
        <p role="alert" className="text-error" data-testid="nearest-world-problem">
          {problem}
        </p>
      )}
    </section>
  );
}
