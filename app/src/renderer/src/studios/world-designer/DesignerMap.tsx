/**
 * The World designer's live map (ADR 0139 D7, D12, D14; B926): the design's World Type drawn
 * large beside the controls, redrawn as they move.
 *
 * - **Its own worker.** The designer lowers the design itself (its kind's `lower`) and makes the
 *   world in a terrain worker of its own, so a drag never waits for the project's 150 ms
 *   debounce. While it is open it lends that worker to the preview panel's map of the design
 *   (B1039, ADR 0139 D24's F8; `terrain/client.ts` `lendMapWorker`): the panel asks through a
 *   client of its own there, with its own world (one world a client), so one worker samples for
 *   both maps and the panel's world never pushes the designer's out.
 * - **Drag and release** (`map-requests.ts`): while a control is held, a coarse picture at most
 *   every 100 ms (the Height at step 32; on Minecraft's land the biomes only, shaded by the last
 *   full Height); on release the Height at step 16, then the full pass.
 * - **Biomes, Height, Side cut**: Biomes is each biome's colour shaded by the land's relief, the
 *   sea tinted (`paint.ts`); Height the live map's colours; Side cut the live map's own cut.
 * - **Walk in it** opens Try it on this World Type at the map's seed and place; **Compare with
 *   vanilla** draws vanilla's overworld of the same seed beside it (`terrain/CompareView.tsx`).
 * - **Honest:** the Preview tag; the notes say what the map leaves out (the live map's own lines,
 *   the target's approximate parts, the engine's unsupported parts) and the designer's own, and
 *   when a design of its own was drawn with MCSuperMods' stand-ins for the seven Minecraft ids it
 *   names because the Minecraft folder is not set up (`terrain/stand-ins.ts`, B937); the Side cut
 *   says why nothing is carved when the carver files its biomes name are missing (B1048).
 * - **The project's own carvers** (B1048): the project's lowered files (the preview panel's,
 *   `terrainSessionFor` over the host's `worldgenSession`) give the biome, carver and carver tag
 *   files the design reaches, laid under its own (`design-files.ts`); a change to them redraws.
 * - Seed, place and zoom are the project's view (`terrain/view-store.ts`), shared with the
 *   preview panel and Try it; a design's `more.preview_seed` replaces the seed when set.
 * - **Overworld, The Nether, The End** (ADR 0139 D18; B1035) above the tabs: the map draws that
 *   dimension of the World Type (the screen opens its group in the control column), redrawing
 *   as its controls are dragged as on the overworld; Compare with vanilla puts vanilla's
 *   Nether or End beside it, and **Walk in it** walks in it when it is the design's own (Try it
 *   lists only those). The MCSuperMods Nether draws without the Minecraft folder; Minecraft's
 *   Nether (with or without own biomes) and the End need it, and the set-up banner says so.
 */

import type { Element, Json, Project, Target } from '@msm/plugin-api';
import {
  type PointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type WheelEvent,
} from 'react';
import { Button } from '../../components/ui/Button';
import { useUiStore } from '../../store/ui-store';
import CompareView, { compareClientFor } from '../../terrain/CompareView';
import {
  hashText,
  lendMapWorker,
  stableKey,
  TerrainClient,
  type WorldSummary,
} from '../../terrain/client';
import { biomeColoursOf } from '../../terrain/colours';
import {
  mapKeyHandler,
  nextZoom,
  PositionControls,
  PreviewTag,
  SeedControls,
  SetUpBanner,
  TerrainNotes,
} from '../../terrain/controls';
import { factsOf, type ReadVanillaWorldgen, type TerrainFilesState } from '../../terrain/files';
import {
  DESIGN_DIMENSIONS,
  DESIGN_STEMS,
  type DesignDimension,
  designHostKey,
  ownDesignDimensions,
  withNamespace,
} from '../../terrain/hosts';
import { carvingCheck, designReachableFolders } from '../../terrain/reach';
import SideCut from '../../terrain/SideCut';
import { STAND_IN_NOTE } from '../../terrain/stand-in-note';
import { type TerrainView, useTerrainView } from '../../terrain/view-store';
import {
  hoverAt,
  MAP_PIXELS,
  type MapLayer,
  missesVanillaFile,
  notesFor,
  terrainSessionFor,
  viewportOf,
} from '../../terrain/WorldMap';
import { viewKeyOf, walkIn } from '../../terrain/walk-in';
import {
  type DesignerVanilla,
  type DesignKindLike,
  designDimension,
  designerVanilla,
  type PreparedDesign,
  prepareDesign,
} from './design-files';
import { DIMENSION_LABELS, endKind, landOf, netherKind, valueAt } from './design-model';
import { useWorldDesignerHost } from './host';
import {
  type DesignerClock,
  type DesignerLayer,
  DesignerMapDriver,
  type DesignerMode,
  type DesignerPhase,
  type DesignerWorld,
  fullHeightStep,
  keepLayers,
} from './map-requests';
import { mapLayerOf, paintDesigner } from './paint';
import {
  BUTTON_WORDS,
  DESIGNER_NOTES,
  DIMENSION_NOTES,
  DIMENSION_WORDS,
  MINECRAFT_DRAG_NOTE,
} from './words';

/** What the screen calls on the map. */
export interface DesignerMapApi {
  /** Hands on a change of the design (`drag` while a control is held). */
  push(data: Json, phase: DesignerPhase): void;
}

/** Test hooks of the map. */
export interface DesignerMapHooks {
  /** The map's worker client (default: one of its own). */
  readonly client?: TerrainClient;
  /** The worker client of Compare with vanilla. */
  readonly compareClient?: TerrainClient;
  /** Reads vanilla's files (default: the preload bridge). */
  readonly readVanilla?: ReadVanillaWorldgen;
  /** The throttle's clock. */
  readonly clock?: DesignerClock;
  /**
   * The project's lowered worldgen files (default: the session's, `terrainSessionFor` over the
   * World designer host's `worldgenSession`; none without a host).
   */
  readonly projectFiles?: ProjectFilesLink;
}

/** Where the map reads the project's lowered worldgen files (B1048). */
export interface ProjectFilesLink {
  subscribe(listener: () => void): () => void;
  getSnapshot(): { readonly state: TerrainFilesState | null };
}

const NO_PROJECT_FILES = { state: null } as const;
const noProjectFiles = (): (() => void) => () => undefined;

/** Props of {@link DesignerMap}. */
export interface DesignerMapProps {
  readonly project: Project;
  /** The design as saved (the map follows it while no control is held). */
  readonly element: Element;
  readonly kind: DesignKindLike;
  readonly target: Target;
  /** True while a control is held (the screen pushes its changes itself then). */
  readonly held: boolean;
  readonly apiRef: RefObject<DesignerMapApi | null>;
  readonly hooks?: DesignerMapHooks;
  /** The dimension of the World Type shown (the overworld when left out). */
  readonly dimension?: DesignDimension;
  /** The map's Overworld, The Nether and The End (the screen opens that dimension's group). */
  readonly onDimension?: (dimension: DesignDimension) => void;
}

const MODE_LABELS: Readonly<Record<DesignerMode, string>> = {
  biomes: 'Biomes',
  height: 'Height',
  side_cut: 'Side cut',
};

const MODES: readonly DesignerMode[] = ['biomes', 'height', 'side_cut'];

/** The mode the map shows for a stored view mode (the designer has no Climate tab). */
function designerMode(mode: TerrainView['mode'] | undefined): DesignerMode {
  return mode === 'height' || mode === 'side_cut' ? mode : 'biomes';
}

/**
 * The dimension JSON Compare with vanilla reads: the shown one, but for the Nether vanilla's
 * Nether land by id, so a Nether of its own is compared with vanilla's Nether (not its overworld).
 */
export function compareDimensionOf(
  dimension: DesignDimension,
  json: Record<string, unknown> | null,
): Record<string, unknown> | null {
  if (dimension !== 'nether') return json;
  return { generator: { type: 'minecraft:noise', settings: 'minecraft:nether' } };
}

/**
 * The notes the designer adds for the dimension shown (ADR 0139 D18, L11, L12, L16, L17): what
 * Minecraft's own Nether or End is, the Nether's biomes, the End's middle and, on a version
 * whose biome layout is about right, the End's outer biomes.
 */
export function dimensionNotes(
  dimension: DesignDimension,
  data: unknown,
  approximate: readonly string[],
): string[] {
  if (dimension === 'nether') {
    if (netherKind(data) === 'minecraft') return [DIMENSION_NOTES.minecraft.nether];
    return [];
  }
  if (dimension === 'end') {
    if (endKind(data) === 'minecraft') return [DIMENSION_NOTES.minecraft.end];
    return approximate.includes('biome_layout') ? [DIMENSION_NOTES.endOuterAboutRight] : [];
  }
  return [];
}

/** The median of a list of numbers, or `null`. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] as number)
    : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

/** The design's map; see the module comment. */
export default function DesignerMap(props: DesignerMapProps) {
  const { project, element, target, hooks } = props;
  const dimension = props.dimension ?? 'overworld';
  const root = useUiStore((state) => state.snapshot?.root ?? null);
  const vanillaReady = useUiStore((state) => state.minecraft.status?.cache != null);
  const viewKey = viewKeyOf(root, project);
  const stored = useTerrainView((state) => state.views.get(viewKey));
  useEffect(() => {
    useTerrainView.getState().viewFor(viewKey);
  }, [viewKey]);
  const setView = useCallback(
    (patch: Partial<TerrainView>) => useTerrainView.getState().setView(viewKey, patch),
    [viewKey],
  );
  const mode = designerMode(stored?.mode);
  const previewSeed = valueAt(element.data, ['more', 'preview_seed']);
  const seed =
    typeof previewSeed === 'number' && Number.isSafeInteger(previewSeed)
      ? String(previewSeed)
      : (stored?.seed ?? null);

  // The worker clients: the map's own and Compare with vanilla's.
  const [own] = useState(() => (hooks?.client === undefined ? new TerrainClient() : null));
  const client = hooks?.client ?? (own as TerrainClient);
  useEffect(() => () => own?.dispose(), [own]);
  // The preview panel's map of this design asks on this worker while the designer is open (B1039).
  const designId = element.id;
  useEffect(() => lendMapWorker(designId, client), [designId, client]);
  const compareClient = hooks?.compareClient ?? compareClientFor(client);

  // Vanilla's files, read once a version (and again once the Minecraft folder is set up).
  const [vanilla, setVanilla] = useState<DesignerVanilla | null>(null);
  const vanillaAsk = useRef<Promise<DesignerVanilla> | null>(null);
  const readVanilla = hooks?.readVanilla;
  useEffect(() => {
    let live = true;
    const ask = designerVanilla(target, readVanilla);
    vanillaAsk.current = ask;
    void ask.then((answer) => {
      if (live) setVanilla(answer);
    });
    return () => {
      live = false;
    };
  }, [target, readVanilla, vanillaReady]);

  // The project's own lowered worldgen files (the preview panel's, B1048): the biomes, carvers and
  // carver tags the design reaches are drawn under its files.
  const host = useWorldDesignerHost();
  const session = host?.worldgenSession;
  const filesLink = useMemo<ProjectFilesLink | null>(
    () => hooks?.projectFiles ?? (session === undefined ? null : terrainSessionFor(session)),
    [hooks?.projectFiles, session],
  );
  const projectSnapshot = useSyncExternalStore(
    filesLink?.subscribe ?? noProjectFiles,
    filesLink?.getSnapshot ?? (() => NO_PROJECT_FILES),
  );
  const projectFiles = projectSnapshot.state?.project ?? null;
  const designKey = withNamespace(element.id);
  const projectKey = useMemo(
    () => hashText(stableKey(designReachableFolders(projectFiles ?? {}, designKey))),
    [projectFiles, designKey],
  );

  // What the driver reads when it prepares a round.
  const viewSeed = stored?.seed ?? null;
  const latest = useRef({ element, kind: props.kind, target, viewSeed, projectFiles });
  latest.current = { element, kind: props.kind, target, viewSeed, projectFiles };
  const [world, setWorld] = useState<DesignerWorld | null>(null);
  const [prepared, setPrepared] = useState<PreparedDesign | null>(null);
  const [raw, setRaw] = useState<readonly DesignerLayer[]>([]);
  const [drawing, setDrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState(false);
  const [coarse, setCoarse] = useState<{ last: number | null; drags: number[] }>({
    last: null,
    drags: [],
  });
  const [lastPhase, setLastPhase] = useState<DesignerPhase>('release');

  const [driver] = useState(
    () =>
      new DesignerMapDriver(
        {
          client,
          ...(hooks?.clock === undefined ? {} : { clock: hooks.clock }),
          async prepare(data, shown) {
            const now = latest.current;
            // The values being drawn name their own seed (More options), else the project view's.
            const own = valueAt(data, ['more', 'preview_seed']);
            const drawSeed =
              typeof own === 'number' && Number.isSafeInteger(own) ? String(own) : now.viewSeed;
            if (drawSeed === null) throw new Error('The map has no seed yet.');
            const answer = await (vanillaAsk.current ?? designerVanilla(now.target, readVanilla));
            const made = await prepareDesign({
              element: now.element,
              data,
              kind: now.kind,
              target: now.target,
              vanilla: answer,
              seed: drawSeed,
              dimension: shown,
              projectFiles: now.projectFiles,
            });
            setPrepared(made);
            return made;
          },
          canDraw(summary: WorldSummary) {
            const cannot = missesVanillaFile(summary);
            setBanner(cannot);
            return !cannot;
          },
          onWorld: setWorld,
          onLayer: (layer) => setRaw((before) => keepLayers(before, layer)),
          onDrawing: setDrawing,
          onCoarse: (ms, phase) => {
            setLastPhase(phase);
            setCoarse((before) => ({
              last: Math.round(ms),
              drags: phase === 'drag' ? [...before.drags.slice(-49), Math.round(ms)] : before.drags,
            }));
          },
          onError: setError,
        },
        {
          x: stored?.x ?? 0,
          z: stored?.z ?? 0,
          zoom: stored?.zoom ?? 4,
          mode,
          dimension,
        },
      ),
  );
  useEffect(() => () => driver.dispose(), [driver]);

  // The screen's own changes.
  useImperativeHandle(props.apiRef, () => ({
    push: (data, phase) => {
      if (phase === 'drag') setLastPhase('drag');
      driver.push(data, phase);
    },
  }));

  // The saved design when it changes by anything but the screen's controls (undo, a raw edit),
  // and on open. Only a new saved design pushes: letting go of a control pushes its own values
  // before the save comes back, so the old saved values are never drawn again in between.
  const savedKey = stableKey(element.data);
  const heldRef = useRef(props.held);
  heldRef.current = props.held;
  const savedData = useRef(element.data);
  savedData.current = element.data;
  const seenSaved = useRef<string | null>(null);
  useEffect(() => {
    if (viewSeed === null || seenSaved.current === savedKey) return;
    seenSaved.current = savedKey;
    if (heldRef.current) return;
    if (driver.last !== undefined && stableKey(driver.last) === savedKey) return;
    driver.push(savedData.current as Json, 'release');
  }, [driver, savedKey, viewSeed]);

  // A new place, zoom, mode, seed or vanilla's files: draw the last design again there.
  const viewX = stored?.x ?? 0;
  const viewZ = stored?.z ?? 0;
  const zoom = stored?.zoom ?? 4;
  useEffect(() => {
    driver.setView({ x: viewX, z: viewZ, zoom, mode, dimension });
  }, [driver, viewX, viewZ, zoom, mode, dimension]);
  // Another dimension: its own picture, never the last one's under its name.
  const shownDimension = useRef(dimension);
  useEffect(() => {
    if (shownDimension.current === dimension) return;
    shownDimension.current = dimension;
    setRaw([]);
    setWorld(null);
  }, [dimension]);
  const drawnWith = useRef<string | null>(null);
  const vanillaKey = vanilla?.key ?? null;
  useEffect(() => {
    if (viewSeed === null) return;
    // The project's biome, carver and carver tag files too (B1048).
    const key = `${viewSeed}|${vanillaKey ?? ''}|${projectKey}`;
    if (drawnWith.current !== null && drawnWith.current !== key) driver.redraw();
    drawnWith.current = key;
  }, [driver, viewSeed, vanillaKey, projectKey]);

  // Painting.
  const colours = useMemo(() => biomeColoursOf(project), [project]);
  const summary = world?.summary ?? null;
  const layers = useMemo<MapLayer[]>(
    () => (summary === null ? [] : raw.map((layer) => mapLayerOf(layer, colours, summary))),
    [raw, colours, summary],
  );
  const [drag, setDrag] = useState<{
    startX: number;
    startY: number;
    dx: number;
    dy: number;
  } | null>(null);
  const shown = useMemo(
    () =>
      stored === undefined
        ? null
        : {
            x: stored.x - Math.round((drag?.dx ?? 0) * stored.zoom),
            z: stored.z - Math.round((drag?.dy ?? 0) * stored.zoom),
            zoom: stored.zoom,
          },
    [stored, drag],
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (shown === null || mode === 'side_cut') return;
    const context = canvasRef.current?.getContext('2d') ?? null;
    if (context === null) return;
    const pixels = paintDesigner(layers, viewportOf(shown), mode, summary);
    const image = context.createImageData(MAP_PIXELS, MAP_PIXELS);
    image.data.set(pixels);
    context.putImageData(image, 0, 0);
  }, [layers, shown, mode, summary]);

  const [hover, setHover] = useState<{ x: number; z: number } | null>(null);
  const hovered = hover === null ? null : hoverAt(layers, hover.x, hover.z);
  const blockAt = (event: PointerEvent<HTMLElement>): { x: number; z: number } | null => {
    if (shown === null) return null;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const viewport = viewportOf(shown);
    return {
      x: Math.floor(
        viewport.left + ((event.clientX - rect.left) / rect.width) * MAP_PIXELS * shown.zoom,
      ),
      z: Math.floor(
        viewport.top + ((event.clientY - rect.top) / rect.height) * MAP_PIXELS * shown.zoom,
      ),
    };
  };

  // Compare with vanilla: vanilla's files in a state of their own (the design's files left out,
  // so a drag does not make vanilla's world again).
  const [compareOn, setCompareOn] = useState(false);
  const compareState = useMemo<TerrainFilesState | null>(
    () =>
      vanilla?.files == null
        ? null
        : {
            target,
            facts: factsOf(target),
            project: {},
            vanilla: vanilla.files,
            vanillaKey: vanilla.key,
            needsSetUp: false,
            standIns: [],
            filesHash: hashText(`designer-compare|${vanilla.key ?? ''}`),
            problems: [],
          },
    [vanilla, target],
  );
  const compareDimension = useMemo(
    () =>
      prepared === null
        ? null
        : compareDimensionOf(dimension, designDimension(prepared.files, element.id, dimension)),
    [prepared, element.id, dimension],
  );

  const land = landOf(element.data);
  const facts = factsOf(target);
  const overworld = dimension === 'overworld';
  // The stand-ins are for the overworld's land files (B937); the Nether and End name none.
  const standInsUsed = overworld && !banner && (prepared?.standIns.length ?? 0) > 0;
  const vanillaLand = !overworld && prepared?.land === 'minecraft';
  const notes = [
    ...notesFor({
      facts,
      summary,
      end: dimension === 'end',
      climate: dimension !== 'end',
      mode,
      heightStep: mode === 'height' ? fullHeightStep(zoom) : null,
      problems: [],
      litCondition: false,
    }),
    ...(overworld && land === 'minecraft' ? [MINECRAFT_DRAG_NOTE] : []),
    ...(vanillaLand ? [DIMENSION_NOTES.drag] : []),
    ...dimensionNotes(dimension, element.data, facts.approximate),
    // Drawn with MCSuperMods' stand-ins for Minecraft's own files (B937).
    ...(standInsUsed ? [STAND_IN_NOTE] : []),
    ...DESIGNER_NOTES,
  ];
  // The carvers the shown dimension's biomes name, for the Side cut's line (B1048).
  const carving = useMemo(
    () =>
      prepared === null
        ? null
        : carvingCheck(designDimension(prepared.files, element.id, dimension), {
            project: prepared.files,
            vanilla: prepared.spec.files.vanilla,
          }),
    [prepared, element.id, dimension],
  );
  // Walk in it: the overworld, or a Nether or End of the design's own (Try it lists only those).
  const walkable = overworld || ownDesignDimensions(element.data).includes(dimension);
  const dragMedian = median(coarse.drags);

  if (target.worldgen.designer === undefined) return null;
  return (
    <div className="flex min-w-0 flex-col gap-2" data-testid="designer-map">
      <div
        role="tablist"
        aria-label="Dimension"
        className="flex flex-wrap gap-1"
        data-testid="designer-dimensions"
      >
        {DESIGN_DIMENSIONS.map((entry) => (
          <button
            key={entry}
            type="button"
            role="tab"
            aria-selected={entry === dimension}
            data-testid={`designer-dimension-${entry}`}
            title={DIMENSION_WORDS[entry].words.join(', ')}
            className={`min-h-[28px] rounded-control border px-2 font-medium text-sm ${
              entry === dimension ? 'border-accent text-text' : 'border-border text-muted'
            }`}
            onClick={() => props.onDimension?.(entry)}
          >
            {DIMENSION_LABELS[entry]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Map" className="flex flex-wrap gap-1">
          {MODES.map((entry) => (
            <button
              key={entry}
              type="button"
              role="tab"
              aria-selected={entry === mode}
              data-testid={`designer-mode-${entry}`}
              className={`min-h-[28px] rounded-control border px-2 text-sm ${
                entry === mode ? 'border-accent text-text' : 'border-border text-muted'
              }`}
              onClick={() => setView({ mode: entry })}
            >
              {MODE_LABELS[entry]}
            </button>
          ))}
        </div>
        <PreviewTag />
        {drawing && !banner ? (
          <span role="status" className="text-muted text-xs" data-testid="designer-drawing">
            Drawing…
          </span>
        ) : null}
      </div>
      {stored === undefined ? (
        <p role="status" className="text-muted text-sm">
          Reading the world's files…
        </p>
      ) : (
        <>
          <SeedControls
            seed={seed ?? stored.seed}
            seedNumber={summary?.seed ?? null}
            onSeed={(next) => setView({ seed: next })}
          />
          <PositionControls view={stored} onChange={setView} />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              data-testid="designer-walk-in"
              title={BUTTON_WORDS.walk_in?.words.join(', ')}
              disabled={!walkable}
              onClick={() =>
                walkIn(root, project, designHostKey(element.id, DESIGN_STEMS[dimension]))
              }
            >
              {BUTTON_WORDS.walk_in?.label ?? 'Walk in it'}
            </Button>
            <span className="text-muted text-xs" data-testid="designer-walk-in-line">
              {walkable
                ? `Opens Try it on ${
                    overworld
                      ? 'this world type'
                      : `${DIMENSION_LABELS[dimension]} of this world type`
                  }, at this seed and place (as saved).`
                : DIMENSION_NOTES.walkOwnOnly[dimension === 'end' ? 'end' : 'nether']}
            </span>
          </div>
          {banner ? (
            <SetUpBanner
              onSetup={() =>
                useUiStore.getState().setMessage({
                  kind: 'info',
                  text: 'Set up your Minecraft folder in Settings, under Game locations, to see this world here.',
                })
              }
            />
          ) : error !== null ? (
            <p role="status" className="text-error text-sm" data-testid="designer-map-error">
              {`The map could not be drawn: ${error}`}
            </p>
          ) : mode === 'side_cut' ? (
            <SideCut
              client={client}
              world={world}
              view={stored}
              onChange={setView}
              carving={carving}
            />
          ) : (
            <>
              <div className="relative aspect-square w-full overflow-hidden rounded border border-border">
                <canvas
                  ref={canvasRef}
                  data-testid="designer-map-canvas"
                  width={MAP_PIXELS}
                  height={MAP_PIXELS}
                  tabIndex={0}
                  role="img"
                  aria-label={`${MODE_LABELS[mode]} map of ${
                    overworld
                      ? 'this world type'
                      : `${DIMENSION_LABELS[dimension]} of this world type`
                  } around X ${stored.x}, Z ${stored.z}, ${stored.zoom} blocks a pixel. Drag or use the arrow keys to move, + and - to zoom.`}
                  className="block size-full cursor-grab touch-none [image-rendering:pixelated] focus-visible:outline focus-visible:outline-accent"
                  onKeyDown={mapKeyHandler(stored, setView)}
                  onPointerDown={(event: PointerEvent<HTMLCanvasElement>) => {
                    if (event.button !== 0) return;
                    event.currentTarget.setPointerCapture?.(event.pointerId);
                    setDrag({ startX: event.clientX, startY: event.clientY, dx: 0, dy: 0 });
                  }}
                  onPointerMove={(event: PointerEvent<HTMLCanvasElement>) => {
                    if (drag !== null) {
                      const rect = event.currentTarget.getBoundingClientRect();
                      const scale = rect.width === 0 ? 1 : MAP_PIXELS / rect.width;
                      setDrag({
                        ...drag,
                        dx: (event.clientX - drag.startX) * scale,
                        dy: (event.clientY - drag.startY) * scale,
                      });
                      return;
                    }
                    setHover(blockAt(event));
                  }}
                  onPointerUp={() => {
                    if (drag === null || shown === null) return;
                    setDrag(null);
                    if (drag.dx !== 0 || drag.dy !== 0) setView({ x: shown.x, z: shown.z });
                  }}
                  onPointerLeave={() => setHover(null)}
                  onWheel={(event: WheelEvent<HTMLCanvasElement>) => {
                    if (event.deltaY === 0) return;
                    const next = nextZoom(stored.zoom, event.deltaY < 0 ? -1 : 1);
                    if (next !== stored.zoom) setView({ zoom: next });
                  }}
                />
              </div>
              <p
                aria-live="polite"
                className="min-h-5 text-muted text-xs [overflow-wrap:anywhere]"
                data-testid="designer-hover"
              >
                {hover === null
                  ? 'Hover the map to see the biome and the height there.'
                  : `X ${hover.x}, Z ${hover.z}${hovered?.biome === undefined ? '' : `: ${hovered.biome}`}${
                      hovered?.height === undefined ? '' : `, land at y ${hovered.height}`
                    }`}
              </p>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-[24px] shrink-0"
                  data-testid="designer-compare"
                  checked={compareOn && compareState !== null}
                  disabled={compareState === null}
                  onChange={(event) => setCompareOn(event.target.checked)}
                />
                {BUTTON_WORDS.compare?.label ?? 'Compare with vanilla'}
              </label>
              {compareState === null ? (
                vanilla?.needsSetUp === true ? (
                  <p className="text-muted text-xs" data-testid="designer-compare-set-up">
                    Compare with vanilla needs Minecraft's own land files: set up your Minecraft
                    folder in Settings.
                  </p>
                ) : null
              ) : compareOn ? (
                <CompareView
                  client={compareClient}
                  state={compareState}
                  dimension={compareDimension}
                  end={dimension === 'end'}
                  mode={mode === 'height' ? 'height' : 'biomes'}
                  view={{ ...stored, seed: seed ?? stored.seed }}
                  colours={colours}
                />
              ) : null}
            </>
          )}
          <TerrainNotes lines={notes} />
        </>
      )}
      <output
        className="sr-only"
        data-testid="designer-map-state"
        data-world={world?.hash ?? ''}
        data-drawing={drawing ? 'yes' : 'no'}
        data-banner={banner ? 'yes' : 'no'}
        data-stand-ins={standInsUsed ? 'yes' : 'no'}
        data-dimension={dimension}
        data-phase={lastPhase}
        data-coarse-ms={coarse.last ?? ''}
        data-coarse-drag-median={dragMedian === null ? '' : Math.round(dragMedian)}
        data-coarse-drags={coarse.drags.length}
        data-layers={raw.map((layer) => `${layer.kind}:${layer.region.step}`).join(',')}
      >
        {`${DIMENSION_LABELS[dimension]}, ${MODE_LABELS[mode]}; ${drawing ? 'drawing' : 'drawn'}`}
      </output>
    </div>
  );
}
