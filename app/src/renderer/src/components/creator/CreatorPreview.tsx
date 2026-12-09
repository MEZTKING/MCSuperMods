/**
 * The Creator’s live preview (ADR 0043 D3): tabs over the bundle the flow builds now, read
 * from memory (nothing is applied). Items and Blocks list every piece with its generated
 * texture as a `data:` image and draw the chosen one with the deepslate preview (typed blocks
 * with the models their textures make), and Blocks also shows the whole set as a row of blocks
 * (`SetPreview`, B272); Recipes draws
 * crafting grids; Live (B615, ADR 0120 D7) draws the live view of each thing the flow makes
 * (`liveviews/LiveThings.tsx`, a lazy chunk), one at a time with the others in a strip, over the
 * bundle laid over the project, so mobs, vehicles, particles, liquids, trades and extra drops
 * are seen before anything is made; Map (B587, ADR 0119 D11) draws the world a world or dimension flow makes
 * (and a game flow's `msm:world_setup` World Type, lowered in memory as its Studio does; B557),
 * live as the answers change (`terrain/LiveMap.tsx`, a lazy chunk; from the bundle in memory,
 * never written to disk), with the map's Preview tag and notes; Armour shows the two layer textures and the humanoid armour geometry in the
 * geo renderer, and horse and wolf armour layers as flat textures; Stats puts the numbers in
 * words (weapons, armour, food, consumables with their effects); Card shows paintings on a wall
 * and enchantment cards (ADR 0044 D6); Elements lists what Create will do.
 *
 * deepslate, gl-matrix and the geo renderer load lazily, only when a canvas is shown on a
 * machine with WebGL (as in the Preview panel).
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import type { ContentBundle, Element, TargetFacts } from '@msm/plugin-api';
import { lowerWorldSetup } from '@msm/plugin-games';
import {
  loadWorldDesignLowering,
  type WorldDesignLowering,
  worldDesignLoweringIfLoaded,
} from '@msm/plugin-worldgen';
import { targetById } from '@msm/targets';
import { Tabs } from 'radix-ui';
import { lazy, type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { CreatorPlan } from '../../changeset/creator-sets';
import { liveThings, nothingToPicture, readByPath } from '../../liveviews/live-things';
import {
  bundleAssetBytes,
  bundleAssetReader,
  bundlePreviewProject,
  displayName,
  elementModel,
  pngDataUrl,
} from '../../preview/bundle-source';
import {
  ARMOUR_GEOMETRY_ID,
  type ArmourPiece,
  armourGeometry,
  composeArmourTexture,
} from '../../preview/geo/armour';
import type { GeoScene } from '../../preview/geo/subject';
import type { ResourceFolders, VanillaAssetReader } from '../../preview/model-chain';
import { hasWebGL } from '../../preview/webgl';
import { useUiStore } from '../../store/ui-store';
import { WORLD_SETUP_KIND, type WorldMapPlan, worldMapPlan } from '../../studios/games/games-model';
import { RecipeGridView } from '../recipe-grid/RecipeGridView';
import { tabTriggerClass } from '../ui/Button';
import { CreatorCards } from './CreatorCards';
import { CreatorElements } from './CreatorElements';
import type { EffectRow } from './creator-cards';
import {
  bundleArmour,
  bundleBlocks,
  bundleItems,
  bundleRecipes,
  bundleStats,
  CREATOR_TABS,
  type CreatorTab,
  equipmentTexturePath,
  type VanillaTools,
} from './creator-model';
import { SetPreview } from './SetPreview';
import {
  bundlePieceForItem,
  pieceModels,
  pieceTextureBytes,
  withTypedBlockModels,
} from './set-preview';

// B1159: Use software drawing, a chunk of its own (ADR 0147 D15).
const SoftwareDrawingOffer = lazy(() => import('../../preview/SoftwareDrawingOffer'));

/** The effects of a Stats card as a table. */
function EffectTable(props: { name: string; effects: readonly EffectRow[] }) {
  const targets = props.effects.some((row) => row.target !== null);
  const chances = props.effects.some((row) => row.chance !== null);
  const cell = 'border border-border px-1.5 py-0.5';
  return (
    <table className="mt-1 w-fit border-collapse text-left text-xs" data-testid="creator-effects">
      <caption className="pb-0.5 text-left text-muted">Effects of {props.name}</caption>
      <thead>
        <tr>
          <th scope="col" className={cell}>
            Effect
          </th>
          <th scope="col" className={cell}>
            Level
          </th>
          <th scope="col" className={cell}>
            Duration
          </th>
          {chances && (
            <th scope="col" className={cell}>
              Chance
            </th>
          )}
          {targets && (
            <th scope="col" className={cell}>
              Affects
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {props.effects.map((row, index) => (
          <tr key={`${row.name}-${index}`}>
            <th scope="row" className={`${cell} font-normal`}>
              {row.name}
            </th>
            <td className={cell}>{row.level}</td>
            <td className={cell}>
              {row.seconds} second{row.seconds === 1 ? '' : 's'}
            </td>
            {chances && (
              <td className={cell}>{row.chance === null ? 'Always' : `${row.chance}%`}</td>
            )}
            {targets && <td className={cell}>{row.target ?? 'The user'}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const PreviewCanvas = lazy(() => import('../../preview/PreviewCanvas'));
const LiveMap = lazy(() => import('../../terrain/LiveMap'));

/** The Map tab (B587): shown first for a flow that makes a world preset or a dimension. */
export const CREATOR_MAP_TAB = { id: 'map', label: 'Map' } as const;

/** The kinds a world or dimension flow makes, in the order the Map tab looks for them. */
const WORLD_KINDS = ['minecraft:worldgen/world_preset', 'minecraft:dimension'] as const;

/** The world design kind (ADR 0139 D1): the Make a world flows write one since B924. */
const WORLD_DESIGN_KIND = 'msm:world_design';

/** The world type of a `msm:world_setup`'s data (`world.type`), or `''`. */
function worldSetupType(data: unknown): string {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return '';
  const world = (data as { world?: unknown }).world;
  if (typeof world !== 'object' || world === null || Array.isArray(world)) return '';
  const type = (world as { type?: unknown }).type;
  return typeof type === 'string' ? type : '';
}

/**
 * The world a bundle makes: its first world preset, else its first dimension, else its first
 * world design (a Make a world flow's, B924), else its first `msm:world_setup` whose world is not
 * the game's own ("As normal"; a game flow's World Type, B557), or `null`.
 */
export function bundleWorld(bundle: ContentBundle): { kind: string; id: string } | null {
  for (const kind of [...WORLD_KINDS, WORLD_DESIGN_KIND]) {
    const entry = bundle.elements.find((element) => element.kind === kind);
    if (entry !== undefined) return { kind, id: entry.id };
  }
  const setup = bundle.elements.find(
    (element) => element.kind === WORLD_SETUP_KIND && worldSetupType(element.data) !== 'vanilla',
  );
  return setup === undefined ? null : { kind: WORLD_SETUP_KIND, id: setup.id };
}

/**
 * What the Map tab draws for `element` of `preview` (the bundle laid over the project): a world
 * preset or dimension as it is; a `msm:world_setup` by its World Type, lowered in memory and laid
 * over the project, as the World Setup Studio's map does (B557); a world design (B924) the same
 * way, by its own lowering's World Type (`lowerDesign`, the lazily loaded `lowerWorldDesign`;
 * B1034b: a world design without it cannot be drawn yet).
 */
export function creatorWorldPlan(
  preview: Project,
  element: Element,
  target: TargetFacts,
  lowerDesign: WorldDesignLowering | undefined = worldDesignLoweringIfLoaded(),
): WorldMapPlan {
  if (element.kind !== WORLD_SETUP_KIND && element.kind !== WORLD_DESIGN_KIND) {
    return { draw: true, project: preview, preset: element };
  }
  let lowered: ReturnType<typeof lowerWorldSetup> | Error;
  try {
    if (element.kind === WORLD_DESIGN_KIND && lowerDesign === undefined) {
      throw new Error('The world design lowering has not loaded yet.');
    }
    lowered =
      element.kind === WORLD_DESIGN_KIND && lowerDesign !== undefined
        ? lowerDesign(element, target)
        : lowerWorldSetup(element, target);
  } catch (error) {
    lowered = error instanceof Error ? error : new Error(String(error));
  }
  return worldMapPlan({
    project: preview,
    element,
    lowered,
    folders: target.worldgen.terrainPreview?.dataFolders ?? [],
    bundled: bundlePreviewProject,
  });
}

/** The Map tab: the world the flow makes, drawn from the bundle laid over the project. */
function WorldTab(props: {
  bundle: ContentBundle;
  project: Project;
  world: { kind: string; id: string };
  vanillaReady: boolean;
}) {
  const root = useUiStore((state) => state.snapshot?.root ?? null);
  const preview = useMemo(
    () => bundlePreviewProject(props.project, props.bundle),
    [props.project, props.bundle],
  );
  const element = useMemo((): Element | null => {
    for (const namespace of preview.namespaces) {
      for (const entry of namespace.elements) {
        if (entry.kind === props.world.kind && entry.id === props.world.id) return entry;
      }
    }
    return null;
  }, [preview, props.world.kind, props.world.id]);
  const targetId = props.project.targets[0];
  const target = targetId === undefined ? undefined : targetById(targetId)?.target;
  // A world design's lowering loads by `import()` (B1034b), only when this tab draws one.
  const isDesign = element?.kind === WORLD_DESIGN_KIND;
  const [lowerDesign, setLowerDesign] = useState(worldDesignLoweringIfLoaded);
  useEffect(() => {
    if (!isDesign || lowerDesign !== undefined) return;
    let live = true;
    loadWorldDesignLowering().then(
      (lower) => {
        if (live) setLowerDesign(() => lower);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [isDesign, lowerDesign]);
  const plan = useMemo(
    (): WorldMapPlan | null =>
      element === null || target === undefined || (isDesign && lowerDesign === undefined)
        ? null
        : creatorWorldPlan(preview, element, target, lowerDesign),
    [preview, element, target, isDesign, lowerDesign],
  );
  if (isDesign && lowerDesign === undefined && target !== undefined) {
    return <Empty>Loading the map…</Empty>;
  }
  if (plan === null || target === undefined) {
    return <Empty>This flow's world cannot be drawn here.</Empty>;
  }
  if (!plan.draw) return <Empty>{plan.why}</Empty>;
  return (
    <div className="flex flex-col gap-2" data-testid="creator-map">
      <p className="text-xs text-muted">
        The world your answers make, drawn before anything is made. It changes as you answer.
      </p>
      <Suspense fallback={<Empty>Loading the map…</Empty>}>
        <LiveMap
          owner="creator"
          project={plan.project}
          target={target}
          element={plan.preset}
          mode="element"
          root={root}
          vanillaReady={props.vanillaReady}
          onSetup={() =>
            useUiStore.getState().setMessage({
              kind: 'info',
              text: 'Set up your Minecraft folder in Settings, under Game locations, to see this world here.',
            })
          }
          testId="creator-map-view"
        />
      </Suspense>
    </div>
  );
}
const GeoCanvas = lazy(() => import('../../preview/geo/GeoCanvas'));
const LiveThings = lazy(() => import('../../liveviews/LiveThings'));

/**
 * The Live tab (B615): the live view of each thing the flow makes that has one, over the bundle
 * laid over the project; a line when there is nothing to picture. Looking applies nothing.
 */
function LiveTab(props: {
  bundle: ContentBundle;
  project: Project;
  folders: ResourceFolders;
  readProjectAsset: CreatorPreviewProps['readProjectAsset'];
  vanilla: VanillaAssetReader | null;
}) {
  const { bundle, project, folders } = props;
  const root = useUiStore((state) => state.snapshot?.root ?? null);
  const preview = useMemo(() => bundlePreviewProject(project, bundle), [project, bundle]);
  const things = useMemo(
    () =>
      liveThings(
        preview,
        bundle.elements.map((entry) => entry.id),
      ),
    [preview, bundle],
  );
  const readProject = useMemo(
    () => readByPath(bundleAssetReader(bundle, props.readProjectAsset)),
    [bundle, props.readProjectAsset],
  );
  const targetId = project.targets[0];
  const mcVersion =
    targetId === undefined ? null : (targetById(targetId)?.target.mcVersion ?? null);
  if (things.length === 0) {
    return (
      <p className="text-sm text-muted" data-testid="creator-live-empty">
        {nothingToPicture(bundle.elements.length)}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2" data-testid="creator-live">
      <p className="text-xs text-muted">
        What your answers make, drawn before anything is made. It changes as you answer.
      </p>
      <Suspense fallback={<Empty>Loading the view…</Empty>}>
        <LiveThings
          project={preview}
          things={things}
          testId="creator-live"
          vanillaAssets={props.vanilla}
          mcVersion={mcVersion}
          projectRoot={root}
          readProject={readProject}
          picture={(thing) => {
            const piece = bundle.elements.find((entry) => entry.id === thing.element.id);
            return piece === undefined || (piece.kind !== 'msm:item' && piece.kind !== 'msm:block')
              ? undefined
              : pieceTextureBytes(bundle, piece, folders);
          }}
          onSetup={() =>
            useUiStore.getState().setMessage({
              kind: 'info',
              text: 'Set up your Minecraft folder in Settings, under Game locations, to see Minecraft’s own parts here.',
            })
          }
        />
      </Suspense>
    </div>
  );
}

/** Props of {@link CreatorPreview}. */
export interface CreatorPreviewProps {
  bundle: ContentBundle;
  /** Increases on every rebuild, so canvases reload their textures. */
  revision: number;
  plan: CreatorPlan | null;
  project: Project;
  folders: ResourceFolders;
  readProjectAsset(namespace: string, path: string): Promise<Uint8Array | null>;
  vanilla: VanillaAssetReader | null;
  /** Keys of kept entries the user chose to overwrite. */
  overwrite: ReadonlySet<string>;
  onOverwriteChange(key: string, overwrite: boolean): void;
  tab: CreatorTab;
  onTabChange(tab: CreatorTab): void;
  /** The target's vanilla tool numbers for the Stats tab (ADR 0050). */
  vanillaTools?: VanillaTools | undefined;
  /** Test hook: overrides WebGL detection. */
  webgl?: boolean;
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>;
}

/** A grid of pieces (items or blocks) with their textures; the chosen one is drawn in 3D. */
function PieceGallery(props: {
  type: 'item' | 'block';
  bundle: ContentBundle;
  revision: number;
  project: Project;
  folders: ResourceFolders;
  readProjectAsset: CreatorPreviewProps['readProjectAsset'];
  vanilla: VanillaAssetReader | null;
  webgl: boolean;
}) {
  const { folders, type } = props;
  // Typed blocks (stairs, slabs, crops, ...) draw the models their textures make (B272).
  const bundle = useMemo(
    () => (type === 'block' ? withTypedBlockModels(props.bundle) : props.bundle),
    [type, props.bundle],
  );
  const pieces = type === 'item' ? bundleItems(bundle) : bundleBlocks(bundle);
  const [chosen, setChosen] = useState<string | null>(null);
  const current = pieces.find((piece) => piece.id === chosen) ?? pieces[0];
  const previewProject = useMemo(
    () => bundlePreviewProject(props.project, bundle),
    [props.project, bundle],
  );
  const reader = useMemo(
    () => bundleAssetReader(bundle, props.readProjectAsset),
    [bundle, props.readProjectAsset],
  );
  const modelId =
    current === undefined
      ? undefined
      : type === 'block'
        ? pieceModels(current)?.model
        : elementModel(current.data);
  const model = bundle.elements.find(
    (entry) => entry.kind === 'minecraft:model' && entry.id === modelId,
  );
  if (pieces.length === 0) {
    return (
      <Empty>{type === 'item' ? 'This flow makes no items.' : 'This flow makes no blocks.'}</Empty>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <ul
        className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1.5 p-0"
        aria-label={type === 'item' ? 'Items' : 'Blocks'}
      >
        {pieces.map((piece) => {
          const bytes = pieceTextureBytes(bundle, piece, folders);
          const name = displayName(bundle, piece.id, type) ?? piece.id;
          const selected = piece.id === current?.id;
          return (
            <li key={piece.id}>
              <button
                type="button"
                data-testid={`creator-${type}-${piece.id}`}
                aria-pressed={selected}
                onClick={() => setChosen(piece.id)}
                className={
                  'flex w-full cursor-pointer flex-col items-center gap-1 rounded border p-1.5 text-xs ' +
                  (selected ? 'border-accent bg-bg' : 'border-border')
                }
              >
                {bytes === undefined ? (
                  <span className="size-10" aria-hidden />
                ) : (
                  <img
                    alt=""
                    src={pngDataUrl(bytes)}
                    className="size-10 [image-rendering:pixelated]"
                  />
                )}
                <span className="text-center [overflow-wrap:anywhere]">{name}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {model === undefined || current === undefined ? null : !props.webgl ? (
        <div className="flex flex-col items-start gap-1">
          <p role="status" className="text-xs text-muted">
            3D preview unavailable: WebGL is disabled.
          </p>
          <Suspense fallback={null}>
            <SoftwareDrawingOffer />
          </Suspense>
        </div>
      ) : (
        <div className="w-56 max-w-full" data-testid={`creator-${type}-canvas`}>
          <Suspense fallback={<Empty>Loading preview…</Empty>}>
            <PreviewCanvas
              key={`${model.id}-${props.revision}`}
              project={previewProject}
              folders={folders}
              subject={{ previewKind: 'model', id: model.id, data: model.data }}
              readProjectAsset={reader}
              vanilla={props.vanilla}
            />
          </Suspense>
        </div>
      )}
    </div>
  );
}

function ArmourTab(props: {
  bundle: ContentBundle;
  revision: number;
  folders: ResourceFolders;
  webgl: boolean;
}) {
  const { bundle, folders } = props;
  const info = bundleArmour(bundle);
  const textures = folders.textures;
  const layer = (id: string | null, name: Parameters<typeof equipmentTexturePath>[1]) => {
    if (id === null) return null;
    const { namespace, path } = equipmentTexturePath(id, name, textures);
    return bundleAssetBytes(bundle, namespace, path) ?? null;
  };
  const layer1 = info === null ? null : layer(info.layer1, 'humanoid');
  const layer2 = info === null ? null : layer(info.layer2, 'humanoid_leggings');
  const pieces = info?.pieces.join(',') ?? '';
  const scene = useMemo<Extract<GeoScene, { ok: true }>>(
    () => ({
      ok: true,
      modelId: ARMOUR_GEOMETRY_ID,
      model: armourGeometry(pieces === '' ? [] : (pieces.split(',') as ArmourPiece[])),
      textureId: `msm:creator/armour_${props.revision}`,
      animations: null,
      initialAnimation: null,
      scale: 1,
      notices: [],
    }),
    [pieces, props.revision],
  );
  if (info === null) return <Empty>This flow makes no armour.</Empty>;
  const bodyLayers = info.bodyLayers.map((entry) => ({
    ...entry,
    bytes: layer(entry.texture, entry.layer),
  }));
  const humanoid = info.pieces.length > 0;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted">
        {humanoid ? `Worn pieces: ${info.pieces.join(', ')}. ` : ''}Drawn by {info.equipmentId}.
      </p>
      {bodyLayers.length > 0 && (
        <div className="flex flex-wrap gap-3" data-testid="creator-armour-body">
          {bodyLayers.map((entry) =>
            entry.bytes === null ? (
              <p key={entry.layer} className="text-xs text-muted">
                {entry.label}: no texture in this set ({entry.texture}).
              </p>
            ) : (
              <figure key={entry.layer} className="m-0 flex flex-col gap-1 text-xs text-muted">
                <img
                  alt={`${entry.label} layer`}
                  data-testid={`creator-armour-${entry.layer}`}
                  src={pngDataUrl(entry.bytes)}
                  className="h-auto w-32 border border-border [image-rendering:pixelated]"
                />
                <figcaption>
                  {entry.label} ({entry.layer} layer)
                </figcaption>
              </figure>
            ),
          )}
        </div>
      )}
      {humanoid && (
        <div className="flex flex-wrap gap-3">
          {[
            { bytes: layer1, label: 'Layer 1 (helmet, chestplate and boots)', id: 'layer-1' },
            { bytes: layer2, label: 'Layer 2 (leggings)', id: 'layer-2' },
          ].map((entry) =>
            entry.bytes === null ? null : (
              <figure key={entry.id} className="m-0 flex flex-col gap-1 text-xs text-muted">
                <img
                  alt={entry.label}
                  data-testid={`creator-armour-${entry.id}`}
                  src={pngDataUrl(entry.bytes)}
                  className="h-16 w-32 border border-border [image-rendering:pixelated]"
                />
                <figcaption>{entry.label}</figcaption>
              </figure>
            ),
          )}
        </div>
      )}
      {!humanoid ? null : !props.webgl ? (
        <div className="flex flex-col items-start gap-1">
          <p role="status" className="text-xs text-muted">
            3D preview unavailable: WebGL is disabled.
          </p>
          <Suspense fallback={null}>
            <SoftwareDrawingOffer />
          </Suspense>
        </div>
      ) : (
        <div className="w-72 max-w-full" data-testid="creator-armour-canvas">
          <Suspense fallback={<Empty>Loading preview…</Empty>}>
            <GeoCanvas
              scene={scene}
              subjectId="Armour"
              folders={folders}
              readProjectAsset={() => composeArmourTexture(layer1, layer2)}
            />
          </Suspense>
        </div>
      )}
    </div>
  );
}

/** The preview tabs. */
export function CreatorPreview(props: CreatorPreviewProps) {
  const { bundle } = props;
  const webgl = props.webgl ?? hasWebGL();
  // A recipe names items: a block's item may have its own id (seeds planting a crop, ADR 0068
  // D2), so an id is resolved to the bundle piece whose item it is.
  const icon = (id: string): string | undefined => {
    const piece = bundlePieceForItem(bundle, id);
    if (piece === undefined) return undefined;
    const bytes = pieceTextureBytes(bundle, piece, props.folders);
    return bytes === undefined ? undefined : pngDataUrl(bytes);
  };
  const name = (id: string): string | undefined => {
    const own = displayName(bundle, id, 'item') ?? displayName(bundle, id, 'block');
    if (own !== undefined) return own;
    const piece = bundlePieceForItem(bundle, id);
    return piece === undefined || piece.kind !== 'msm:block' || piece.id === id
      ? undefined
      : displayName(bundle, piece.id, 'block');
  };
  const recipes = bundleRecipes(bundle);
  const stats = bundleStats(bundle, props.vanillaTools);
  // A world or dimension flow opens on its Map (once per world it makes).
  const world = bundleWorld(bundle);
  const worldKey = world === null ? null : `${world.kind} ${world.id}`;
  const mapShown = useRef<string | null>(null);
  const { onTabChange } = props;
  useEffect(() => {
    if (worldKey === null || mapShown.current === worldKey) return;
    mapShown.current = worldKey;
    // The dialog keeps the tab as it is given; the Map tab is this preview's own.
    onTabChange(CREATOR_MAP_TAB.id as unknown as CreatorTab);
  }, [worldKey, onTabChange]);
  const tabs: readonly { id: string; label: string }[] =
    world === null ? CREATOR_TABS : [CREATOR_MAP_TAB, ...CREATOR_TABS];
  const tab: string = world === null && (props.tab as string) === 'map' ? 'elements' : props.tab;
  return (
    <Tabs.Root
      value={tab}
      onValueChange={(value) => props.onTabChange(value as CreatorTab)}
      className="flex min-h-0 min-w-0 flex-1 flex-col"
    >
      <Tabs.List aria-label="Preview" className="flex flex-wrap border-b border-border">
        {tabs.map((entry) => (
          <Tabs.Trigger
            key={entry.id}
            value={entry.id}
            className={tabTriggerClass}
            data-testid={`creator-tab-${entry.id}`}
          >
            {entry.label}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      <div className="min-h-0 flex-1 overflow-auto p-2">
        {world !== null && (
          <Tabs.Content value={CREATOR_MAP_TAB.id}>
            <WorldTab
              bundle={bundle}
              project={props.project}
              world={world}
              vanillaReady={props.vanilla !== null}
            />
          </Tabs.Content>
        )}
        <Tabs.Content value="live">
          <LiveTab
            bundle={bundle}
            project={props.project}
            folders={props.folders}
            readProjectAsset={props.readProjectAsset}
            vanilla={props.vanilla}
          />
        </Tabs.Content>
        <Tabs.Content value="items">
          <PieceGallery type="item" {...props} webgl={webgl} />
        </Tabs.Content>
        <Tabs.Content value="blocks">
          <div className="flex flex-col gap-3">
            <SetPreview
              bundle={bundle}
              revision={props.revision}
              project={props.project}
              folders={props.folders}
              readProjectAsset={props.readProjectAsset}
              vanilla={props.vanilla}
              webgl={webgl}
            />
            <PieceGallery type="block" {...props} webgl={webgl} />
          </div>
        </Tabs.Content>
        <Tabs.Content value="recipes">
          {recipes.length === 0 ? (
            <Empty>This flow makes no recipes.</Empty>
          ) : (
            <div className="flex flex-wrap gap-2" data-testid="creator-recipes">
              {recipes.map((recipe) => (
                <RecipeGridView
                  key={recipe.id}
                  label={recipe.id}
                  recipe={recipe.data}
                  icon={icon}
                  name={name}
                />
              ))}
            </div>
          )}
        </Tabs.Content>
        <Tabs.Content value="armour">
          <ArmourTab
            bundle={bundle}
            revision={props.revision}
            folders={props.folders}
            webgl={webgl}
          />
        </Tabs.Content>
        <Tabs.Content value="stats">
          {stats.length === 0 ? (
            <Empty>No numbers to show for this flow.</Empty>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0" data-testid="creator-stats">
              {stats.map((card) => (
                <li key={card.id} data-testid={`creator-stats-${card.id}`}>
                  <p className="font-medium text-sm">
                    {name(card.id) ?? card.id}{' '}
                    <code className="font-mono text-xs text-muted">{card.id}</code>
                  </p>
                  <ul className="m-0 list-disc pl-5 text-sm">
                    {card.lines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  {card.effects !== undefined && card.effects.length > 0 && (
                    <EffectTable name={name(card.id) ?? card.id} effects={card.effects} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Tabs.Content>
        <Tabs.Content value="card">
          <CreatorCards
            bundle={bundle}
            folders={props.folders}
            readProjectAsset={props.readProjectAsset}
          />
        </Tabs.Content>
        <Tabs.Content value="elements">
          {props.plan === null ? (
            <Empty>Fix the highlighted fields to see what will be created.</Empty>
          ) : (
            <CreatorElements
              plan={props.plan}
              overwrite={props.overwrite}
              onOverwriteChange={props.onOverwriteChange}
            />
          )}
        </Tabs.Content>
      </div>
    </Tabs.Root>
  );
}
