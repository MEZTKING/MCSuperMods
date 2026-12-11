/**
 * "Export as a map…" (ADR 0116 D2): pick a world of the managed Play instance (Play my game's
 * `msm-game-<ns>` first) or of a launcher instance, name the map, choose "Keep my player
 * data", then main writes one file: a world `.zip` with the project's data pack in
 * `datapacks/` and its resource pack as `resources.zip`, or, when the project needs the mod
 * jar, a `.mrpack` with the jar and the world under `overrides/saves/`. Loaded on demand (a
 * lazy chunk of its own).
 *
 * The status line of a saved map carries **Open in my launcher** (ADR 0133 D6, B766, B767): a map
 * that plays without mods opens in the Plain instance on a copy of the world it was exported
 * from; a map that needs its mod gets its own instance, `MCSuperMods Map <name> (<mc>)`, with
 * the mod, Fabric's mod library and that world. The offer card shows first when the instance
 * must be made ({@link openMapInLauncher}).
 *
 * @packageDocumentation
 */

import { mrpackIndex } from '@msm/exporters';
import { mapFolderName } from '@msm/interop';
import type { TargetFacts } from '@msm/plugin-api';
import { useEffect, useId, useState } from 'react';
import type {
  InstancePlanRequest,
  InstanceProjectFacts,
  InstancesPlatform,
  MapExportResult,
  MapsPlatform,
  MapWorldSource,
} from '../../../shared/platform';
import type { MapContent } from '../session/project-session';
import {
  type InstanceOfferInput,
  type InstanceOfferOutcome,
  useInstancesStore,
} from '../store/instances-store';
import { type StatusMessage, useUiStore } from '../store/ui-store';
import { LicenceShareLines } from './bring-in/LicenceShareLines';
import { PLAIN_PLAY_WORDS, withCopySentence } from './instances/PlainPlay';
import { fieldClass, Modal } from './NewElementDialog';
import { WorldPickerDialog } from './WorldPickerDialog';

/** The dialog's first line: what it does, in the user's words (ADR 0130 D2). */
export const EXPORT_MAP_DIALOG_INTRO =
  'Saves one of your worlds with your mod in it as one file, so other players can open the same map.';

/** The words of Open in my launcher (B767). */
export const OPEN_MAP_WORDS = {
  button: 'Open in my launcher',
  copying: "Copying the map's world…",
  modCopySentence:
    "It opens a copy of the map's world, as players get it from the .mrpack file. The copy is made again each time.",
  started: 'Minecraft is starting with your mod. It opens a copy of the map by itself.',
} as const;

/** What Open in my launcher needs from the host. */
export interface OpenMapHost {
  instances: Pick<InstancesPlatform, 'plan' | 'openMap'>;
  /** The offer card; defaults to the instances store's `prepare`. */
  prepare?(input: InstanceOfferInput): Promise<InstanceOfferOutcome>;
  notify(message: StatusMessage): void;
}

/** A map just saved, for Open in my launcher. */
export interface SavedMap {
  targetId: string;
  namespace: string;
  /** The map's name (its folder name), the owner of its instance. */
  mapName: string;
  sourceId: string;
  worldDir: string;
  keepPlayerData: boolean;
  /** What the export carried: the packs, or the mod's jar. */
  content: MapContent;
}

/**
 * Open in my launcher (ADR 0133 D6, B767): a map that plays without mods opens in the Plain
 * instance, one that needs its mod in its own instance; the offer card shows first when that
 * instance is not there yet (and the ask setting says so). Every outcome is a status line.
 */
export async function openMapInLauncher(host: OpenMapHost, map: SavedMap): Promise<void> {
  const { content } = map;
  const jar = content.needsJar ? content.jar : undefined;
  if (content.needsJar && jar === undefined) return;
  const fail = (text: string): void => host.notify({ kind: 'error', text });
  try {
    const project: InstanceProjectFacts =
      jar === undefined
        ? { namespace: map.namespace, modId: null, playsWithoutMods: true }
        : { namespace: map.namespace, modId: jar.modId, playsWithoutMods: false };
    const request: InstancePlanRequest = {
      targetId: map.targetId,
      action: jar === undefined ? { kind: 'plain' } : { kind: 'map', name: map.mapName },
      project,
    };
    const plan = await host.instances.plan(request);
    if (!plan.ok) {
      fail(plan.message);
      return;
    }
    if (plan.launcher === null) {
      fail(PLAIN_PLAY_WORDS.noLauncher);
      return;
    }
    if (plan.existing === null) {
      const prepare = host.prepare ?? useInstancesStore.getState().prepare;
      const outcome = await prepare({
        plan: withCopySentence(
          plan,
          jar === undefined ? PLAIN_PLAY_WORDS.mapCopySentence : OPEN_MAP_WORDS.modCopySentence,
        ),
        request,
        ...(jar === undefined ? {} : { jars: async () => [{ modId: jar.modId, data: jar.data }] }),
      });
      if (outcome.kind === 'failed') {
        fail(outcome.failure.message);
        return;
      }
      if (outcome.kind !== 'made') return;
    }
    host.notify({ kind: 'info', text: OPEN_MAP_WORDS.copying });
    const result = await host.instances.openMap({
      targetId: map.targetId,
      project,
      mapName: map.mapName,
      sourceId: map.sourceId,
      worldDir: map.worldDir,
      jars: jar === undefined ? [] : [{ modId: jar.modId, data: jar.data }],
      keepPlayerData: map.keepPlayerData,
      ...(jar === undefined && content.dataPack !== undefined
        ? { dataPack: content.dataPack }
        : {}),
      ...(jar === undefined && content.resourcePack !== undefined
        ? { resourcePack: content.resourcePack }
        : {}),
    });
    if (!result.ok) {
      fail(result.message);
      return;
    }
    host.notify({
      kind: 'info',
      text: result.launched
        ? jar === undefined
          ? PLAIN_PLAY_WORDS.mapStarted
          : OPEN_MAP_WORDS.started
        : (result.note ?? ''),
    });
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
}

/** The host of Open in my launcher from the preload's services, or `null` without them. */
function openMapHostOf(): OpenMapHost | null {
  const instances = (globalThis as { msm?: { instances?: InstancesPlatform } }).msm?.instances;
  if (instances === undefined) return null;
  return { instances, notify: (message) => useUiStore.getState().setMessage(message) };
}

/** Play my game's world folder (ADR 0116 D1), the natural first pick. */
export function gameWorldOf(namespace: string | null): string | undefined {
  return namespace === null ? undefined : `msm-game-${namespace}`;
}

/** The plain words of a finished export for the status line. */
export function mapExportMessage(result: MapExportResult): string {
  const players = result.leftOut.some((entry) => entry.reason === 'player-data')
    ? ' Player data was left out.'
    : '';
  return result.kind === 'mrpack'
    ? `Saved the map with the mod as ${result.path} (a Modrinth modpack: import it in Prism Launcher or the Modrinth app).${players}`
    : `Saved the map as ${result.path} (unzip it into a saves folder to play it).${players}`;
}

/**
 * The `.mrpack` index of a map: the target's Fabric loader and Fabric API (as a modpack's,
 * ADR 0046 D4) with no other downloads.
 *
 * @throws Error When the target has no Fabric API download on record.
 */
export function mapMrpackIndex(name: string, target: TargetFacts): string {
  const fabric = target.fabric;
  const api = fabric?.apiModrinth;
  if (fabric === undefined || api === undefined) {
    throw new Error(
      `Minecraft ${target.mcVersion} has no Fabric API download on record, so a map with the mod cannot be written.`,
    );
  }
  const index = mrpackIndex({
    name,
    version: '1.0.0',
    summary: 'A map made with MCSuperMods.',
    minecraft: target.mcVersion,
    fabricLoader: fabric.loader,
    downloads: [
      { fileName: api.fileName, url: api.url, sha1: api.sha1, sha512: api.sha512, size: api.size },
    ],
    jars: [],
  });
  return `${JSON.stringify(index, null, 2)}\n`;
}

export interface ExportMapDialogProps {
  maps: MapsPlatform;
  target: TargetFacts;
  /** The project's first namespace, for `msm-game-<ns>`. */
  namespace: string | null;
  projectName: string;
  /** Builds the packs or the jar (`ProjectSession.buildMapContent`). */
  build(): Promise<MapContent>;
  /** Called with the status line once the map is written. */
  onDone(message: string): void;
  onClose(): void;
  /** Open in my launcher's host; the preload's services by default, none when `null`. */
  openMapHost?: OpenMapHost | null;
}

/** The first error of a blocked build, in a sentence. */
function blockedText(content: MapContent): string {
  const errors = content.report.problems.filter((problem) => problem.severity === 'error');
  const first = errors[0]?.message ?? 'Your mod has problems.';
  return `The map was not saved: your mod has ${errors.length} error(s). ${first}`;
}

export default function ExportMapDialog(props: ExportMapDialogProps) {
  const { maps, target } = props;
  const [sources, setSources] = useState<MapWorldSource[] | null>(null);
  const [sourceId, setSourceId] = useState<string>('');
  const [mapName, setMapName] = useState(() => mapFolderName(props.projectName));
  const [keepPlayerData, setKeepPlayerData] = useState(false);
  const [step, setStep] = useState<'options' | 'world'>('options');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sourceFieldId = useId();
  const nameFieldId = useId();
  const keepFieldId = useId();

  useEffect(() => {
    let live = true;
    maps.listWorlds(target.id).then(
      (listed) => {
        if (!live) return;
        setSources(listed);
        const first = listed.find((source) => source.worlds.length > 0) ?? listed[0];
        setSourceId(first?.id ?? '');
      },
      (reason: unknown) => {
        if (!live) return;
        setSources([]);
        setError(reason instanceof Error ? reason.message : String(reason));
      },
    );
    return () => {
      live = false;
    };
  }, [maps, target.id]);

  const source = sources?.find((entry) => entry.id === sourceId);

  const exportWorld = async (worldDir: string): Promise<void> => {
    if (source === undefined) return;
    setBusy(true);
    setError(null);
    try {
      const content = await props.build();
      if (!content.report.ok) {
        setError(blockedText(content));
        return;
      }
      const name = mapFolderName(mapName);
      const base = {
        targetId: target.id,
        sourceId: source.id,
        worldDir,
        keepPlayerData,
        mapName: name,
      };
      let result: MapExportResult | null;
      if (content.needsJar) {
        if (content.jar === undefined) {
          setError(blockedText(content));
          return;
        }
        result = await maps.exportMap({
          ...base,
          mrpack: {
            index: mapMrpackIndex(name, target),
            jars: [{ fileName: `${content.jar.modId}.jar`, data: content.jar.data }],
          },
        });
      } else {
        result = await maps.exportMap({
          ...base,
          ...(content.dataPack === undefined ? {} : { dataPack: content.dataPack }),
          ...(content.resourcePack === undefined ? {} : { resourcePack: content.resourcePack }),
        });
      }
      if (result === null) return;
      await content.recordExport();
      const text = mapExportMessage(result);
      props.onDone(text);
      // The same status line, now with Open in my launcher (B767).
      const host = props.openMapHost === undefined ? openMapHostOf() : props.openMapHost;
      if (host !== null && props.namespace !== null) {
        const saved: SavedMap = {
          targetId: target.id,
          namespace: props.namespace,
          mapName: name,
          sourceId: source.id,
          worldDir,
          keepPlayerData,
          content,
        };
        host.notify({
          kind: 'info',
          text,
          action: {
            label: OPEN_MAP_WORDS.button,
            run: () => void openMapInLauncher(host, saved),
          },
        });
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  if (step === 'world' && source !== undefined) {
    return (
      <WorldPickerDialog
        open
        worlds={source.worlds}
        title={`Export as a map — ${source.name}`}
        submitLabel={busy ? 'Saving…' : 'Export'}
        busy={busy}
        error={error}
        locationName={source.name}
        {...(source.managed
          ? (() => {
              const first = gameWorldOf(props.namespace);
              return first === undefined ? {} : { initialDir: first };
            })()
          : {})}
        onPick={(world) => void exportWorld(world.dir)}
        onClose={() => {
          if (busy) return;
          setError(null);
          setStep('options');
        }}
      />
    );
  }

  const noWorlds = sources !== null && !sources.some((entry) => entry.worlds.length > 0);
  return (
    <Modal
      title="Export as a map"
      error={error}
      size="medium"
      testId="export-map-dialog"
      submitLabel="Choose world…"
      busy={sources === null || source === undefined || source.worlds.length === 0}
      onCancel={props.onClose}
      onSubmit={() => {
        if (mapName.trim() === '') {
          setError('Give the map a name.');
          return;
        }
        setError(null);
        setStep('world');
      }}
    >
      <p className="text-sm" data-testid="export-map-dialog-intro">
        {EXPORT_MAP_DIALOG_INTRO}
      </p>
      {sources === null ? (
        <p className="text-muted text-sm">Looking for worlds…</p>
      ) : noWorlds ? (
        <p className="text-muted text-sm" data-testid="export-map-empty">
          No worlds found. Press Play my game (or Play) first, or make a world in Minecraft.
        </p>
      ) : (
        <>
          <label htmlFor={sourceFieldId}>Worlds from</label>
          <select
            id={sourceFieldId}
            data-testid="export-map-source"
            className={fieldClass}
            value={sourceId}
            onChange={(event) => setSourceId(event.target.value)}
          >
            {sources.map((entry) => (
              <option key={entry.id} value={entry.id} disabled={entry.worlds.length === 0}>
                {entry.managed ? `${entry.name} (Play and Play my game)` : entry.name} ·{' '}
                {entry.worlds.length} world(s)
              </option>
            ))}
          </select>
        </>
      )}
      <label htmlFor={nameFieldId}>Map name</label>
      <input
        id={nameFieldId}
        data-testid="export-map-name"
        className={fieldClass}
        value={mapName}
        maxLength={64}
        onChange={(event) => setMapName(event.target.value)}
      />
      <label className="flex items-center gap-2" htmlFor={keepFieldId}>
        <input
          id={keepFieldId}
          type="checkbox"
          data-testid="export-map-keep-player-data"
          checked={keepPlayerData}
          onChange={(event) => setKeepPlayerData(event.target.checked)}
        />
        Keep my player data
      </label>
      <p className="text-xs text-muted" data-testid="export-map-note">
        The map gets your mod's data pack and resource pack. When your mod needs Fabric (its own
        blocks, items or mobs), the map is saved as a Modrinth modpack (.mrpack) with the mod file
        and the world. Unless you tick Keep my player data, inventories, advancements and statistics
        are left out, so every player starts fresh. The world's settings (cheats, seed) stay as they
        are.
      </p>
      <LicenceShareLines testId="export-map-licence" />
    </Modal>
  );
}
