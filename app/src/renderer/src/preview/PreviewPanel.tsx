/**
 * The Preview dock panel (DESIGN §8, ADR 0010). It is light: deepslate and gl-matrix live in the
 * lazily loaded `PreviewCanvas` chunk, which loads only for a previewable element on a machine
 * with WebGL. Without vanilla assets it still previews models built on MSM's fallback parents
 * and shows a banner that leads to the Minecraft folder settings.
 *
 * Structure templates render in the same WebGL canvas. Dimensions and world presets show the
 * climate map instead, a 2D canvas that needs neither WebGL nor vanilla assets (ADR 0023).
 *
 * A structure template on a target with redstone facts also offers **Run its redstone** (B906,
 * `RedstoneRunView`, lazy): off by default; once on, its redstone runs in the view.
 *
 * Geo models, animation sets and entities render in the app's own WebGL renderer (`geo/`,
 * ADR 0029 D5), a separate lazy chunk that needs no vanilla assets. The subject is resolved
 * here (cheap, no gl-matrix), so a missing model reference shows a message without WebGL.
 */

import type { Element, Project, RedstoneFacts } from '@msm/plugin-api';
import { targetById } from '@msm/targets';
import { lazy, Suspense, useMemo, useState } from 'react';
import { RecipeGridView } from '../components/recipe-grid/RecipeGridView';
import { Button } from '../components/ui/Button';
import { usePluginLiveViews } from '../liveviews/plugin-views';
import { isPluginLiveViewKind } from '../liveviews/registry';
import type { WorldgenSession } from '../terrain/files';
import { ArmourPreviewView } from './ArmourPreviewView';
import { armourPreviewOf } from './armour-preview';
import type { PreviewKind, PreviewSubject } from './asset-source';
import { EntityPreviewOptions } from './geo/EntityPreviewOptions';
import {
  entityPreviewChoices,
  type GeoSceneOptions,
  isGeoPreviewKind,
  resolveGeoScene,
} from './geo/subject';
import {
  createVanillaJsonCache,
  type ResourceFolders,
  type VanillaAssetReader,
} from './model-chain';
import { hasWebGL } from './webgl';

const PreviewCanvas = lazy(() => import('./PreviewCanvas'));
const ClimateMap = lazy(() => import('./ClimateMap'));
const GeoCanvas = lazy(() => import('./geo/GeoCanvas'));
const WorldMap = lazy(() => import('../terrain/WorldMap'));
const BundleLiveView = lazy(() => import('../liveviews/BundleLiveView'));
/** **Run its redstone** (B906): loaded for a structure template on a target with redstone facts. */
const RedstoneRunView = lazy(() => import('./RedstoneRunView'));
// B1159 (ADR 0147 D15): **Use software drawing** under the message, a chunk of its own, so
// first paint carries only this line and the message (the lazy previews import it directly).
const SoftwareDrawingOffer = lazy(() => import('./SoftwareDrawingOffer'));
/** **In Java** and **On Bedrock** (ADR 0155 D12, B1313): for a kind with a Bedrock lowering. */
const OnBedrockTabs = lazy(() => import('../components/bedrock-export/OnBedrockTab'));
const NO_WEBGL = (
  <Suspense
    fallback={
      <p role="status" className="text-sm text-muted">
        Preview unavailable: WebGL is disabled.
      </p>
    }
  >
    <SoftwareDrawingOffer message />
  </Suspense>
);

const PREVIEW_KINDS: readonly string[] = [
  'model',
  'block_definition',
  'item_definition',
  'structure',
  'climate_map',
  'worldgen_map',
  'geo_model',
  'animation',
  'entity',
  'live_view',
];

/** True when the panel can preview an element whose kind declares `previewKind`. */
export function isPreviewKind(previewKind: string | undefined): previewKind is PreviewKind {
  return previewKind !== undefined && PREVIEW_KINDS.includes(previewKind);
}

/** Props of {@link PreviewPanel}. */
export interface PreviewPanelProps {
  project: Project;
  /** The selected element, or `null`. */
  element: Element | null;
  /** The selected element's `ElementKind.previewKind`. */
  previewKind: string | undefined;
  /** `target.folders.resource` of the project's target. */
  folders: ResourceFolders;
  /** Reads a project asset (`path` relative to `assets/<namespace>/`), or `null` when absent. */
  readProjectAsset(namespace: string, path: string): Promise<Uint8Array | null>;
  /**
   * The extracted vanilla cache for the project's Minecraft version (for example
   * `platform.minecraft.readAsset` bound to the version), or `null` when it is not set up.
   */
  vanilla: VanillaAssetReader | null;
  /** Opens the Minecraft folder settings. */
  onSetup(): void;
  /** Test hook: overrides WebGL detection. */
  webgl?: boolean;
  /** Moves the form to a field (RFC 6901 pointer), for the armour parts list. */
  onJumpTo?(pointer: string): void;
  /** The project session, for the live world map (`worldgen_map`, ADR 0119). */
  terrainSession?: WorldgenSession;
  /** The project's folder (the world map's view is kept per project), or `null`. */
  projectRoot?: string | null;
}

/**
 * Whether a template's palette names a block of the target's redstone parts (B906): a quick,
 * coarse check made before loading the Redstone section or **Run its redstone**, whose own check
 * (`redstone-model.ts` `hasRedstone`) is exact. Keeps the signal engine's chunk from loading for a
 * building without redstone.
 */
export function holdsRedstoneBlock(data: unknown, facts: RedstoneFacts | undefined): boolean {
  if (facts === undefined) return false;
  const palette =
    typeof data === 'object' && data !== null && !Array.isArray(data)
      ? (data as { palette?: unknown }).palette
      : undefined;
  if (!Array.isArray(palette)) return false;
  const blocks = new Set<string>();
  for (const part of Object.values(facts.parts)) for (const id of part.blocks) blocks.add(id);
  return palette.some((entry) => {
    if (typeof entry !== 'string') return false;
    const name = entry.split('[')[0]?.trim() ?? '';
    const bare = name.startsWith('minecraft:') ? name.slice('minecraft:'.length) : name;
    return !bare.includes(':') && blocks.has(bare);
  });
}

/** Kinds whose `model` field the panel previews (custom items and blocks, ADR 0047 D4). */
const MODEL_FIELD_KINDS: ReadonlySet<string> = new Set(['msm:item', 'msm:block']);

/**
 * The model a custom item or block shows: the project's model element of that id, or a stand-in
 * whose parent is the (vanilla) model, previewed under the element's own id.
 */
export function modelFieldSubject(element: Element, project: Project): PreviewSubject | null {
  if (!MODEL_FIELD_KINDS.has(element.kind)) return null;
  const data = element.data;
  const model =
    typeof data === 'object' && data !== null && !Array.isArray(data) ? data.model : undefined;
  if (typeof model !== 'string' || model === '') return null;
  const own = project.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((entry) => entry.kind === 'minecraft:model' && entry.id === model);
  return own === undefined
    ? { previewKind: 'model', id: element.id, data: { parent: model } }
    : { previewKind: 'model', id: own.id, data: own.data };
}

/**
 * The preview, with the tab **On Bedrock** beside it for a kind with a Bedrock lowering when the
 * window has Export for Bedrock's channels (ADR 0155 D12).
 */
export function PreviewPanel(props: PreviewPanelProps) {
  const java = <JavaPreview {...props} />;
  const { element } = props;
  return element &&
    (props.terrainSession?.registry.get(element.kind) as { lowerBedrock?: unknown } | undefined)
      ?.lowerBedrock &&
    (window as { msm?: { bedrockExport?: unknown } }).msm?.bedrockExport ? (
    <Suspense fallback={java}>
      <OnBedrockTabs {...props} java={java} />
    </Suspense>
  ) : (
    java
  );
}

/** Shows a 3D preview of the selected model, blockstate or item definition. */
function JavaPreview(props: PreviewPanelProps) {
  const { project, element, previewKind, folders, vanilla, onSetup } = props;
  const [webglLost, setWebglLost] = useState(false);
  // The live views read the project's own files by path (`assets/<ns>/...`), as the Creator and
  // the AI review give them, so a project's pictures and fonts draw in the panel too.
  const readProject = useMemo(
    () =>
      async (path: string): Promise<Uint8Array | null> => {
        const match = /^assets\/([^/]+)\/(.+)$/.exec(path);
        if (match === null) return null;
        return await props
          .readProjectAsset(match[1] as string, match[2] as string)
          .catch(() => null);
      },
    [props.readProjectAsset],
  );
  // The entity preview's variant and baby choice, kept per element (B297).
  const [entityOptions, setEntityOptions] = useState<{ id: string; options: GeoSceneOptions }>({
    id: '',
    options: {},
  });
  const webgl = (props.webgl ?? hasWebGL()) && !webglLost;
  const vanillaJson = useMemo(
    () => (vanilla === null ? null : createVanillaJsonCache(vanilla)),
    [vanilla],
  );
  // The redstone facts of the mod's first target, for **Run its redstone** (B906).
  const redstoneFacts = useMemo<RedstoneFacts | undefined>(() => {
    const id = project.targets?.[0] ?? props.terrainSession?.target.id;
    return id === undefined ? undefined : targetById(id)?.target.redstone;
  }, [project.targets, props.terrainSession]);
  // A plugin's kind without a preview of its own is shown through its live view (ADR 0137 D12).
  usePluginLiveViews();
  const kind = isPreviewKind(previewKind)
    ? previewKind
    : element !== null && isPluginLiveViewKind(element.kind)
      ? 'live_view'
      : null;
  const subject = useMemo<PreviewSubject | null>(
    () =>
      element === null
        ? null
        : kind === null
          ? modelFieldSubject(element, project)
          : kind === 'climate_map' || kind === 'worldgen_map' || kind === 'live_view'
            ? null
            : { data: element.data, id: element.id, previewKind: kind },
    [element, kind, project],
  );
  const armour = useMemo(
    () => (element === null ? null : armourPreviewOf(element, project)),
    [element, project],
  );
  const extras =
    element === null ? null : (
      <>
        {armour !== null && (
          <ArmourPreviewView
            preview={armour}
            folders={folders}
            readProjectAsset={props.readProjectAsset}
            vanilla={vanilla}
            webgl={webgl}
            {...(props.onJumpTo === undefined ? {} : { onJumpTo: props.onJumpTo })}
          />
        )}
        {element.kind === 'minecraft:recipe' && (
          <div data-testid="preview-recipe">
            <RecipeGridView recipe={element.data} label={element.id} />
          </div>
        )}
      </>
    );

  if (subject !== null && isGeoPreviewKind(subject.previewKind)) {
    const options = entityOptions.id === subject.id ? entityOptions.options : {};
    const scene = resolveGeoScene(
      project,
      { previewKind: subject.previewKind, id: subject.id, data: subject.data },
      options,
    );
    return (
      <section aria-label="Preview" className="flex flex-col gap-3">
        {subject.previewKind === 'entity' && (
          <EntityPreviewOptions
            choices={entityPreviewChoices(subject.data)}
            value={options}
            onChange={(next) => setEntityOptions({ id: subject.id, options: next })}
          />
        )}
        {!scene.ok ? (
          <p role="status" data-testid="preview-geo-message" className="text-sm text-muted">
            {scene.message}
          </p>
        ) : !webgl ? (
          NO_WEBGL
        ) : (
          <Suspense fallback={<p className="text-sm text-muted">Loading preview…</p>}>
            <GeoCanvas
              scene={scene}
              subjectId={subject.id}
              folders={folders}
              readProjectAsset={props.readProjectAsset}
              onWebGLUnavailable={() => setWebglLost(true)}
            />
          </Suspense>
        )}
      </section>
    );
  }

  if (element !== null && kind === 'climate_map') {
    return (
      <section aria-label="Preview" className="flex flex-col gap-3">
        <Suspense fallback={<p className="text-sm text-muted">Loading climate map…</p>}>
          <ClimateMap project={project} id={element.id} data={element.data} />
        </Suspense>
      </section>
    );
  }

  if (element !== null && kind === 'worldgen_map') {
    return (
      <section aria-label="Preview" className="flex flex-col gap-3">
        {props.terrainSession === undefined ? (
          <p role="status" className="text-sm text-muted">
            The world map needs an open project.
          </p>
        ) : (
          <Suspense fallback={<p className="text-sm text-muted">Loading world map…</p>}>
            <WorldMap
              key={`${element.kind} ${element.id}`}
              session={props.terrainSession}
              root={props.projectRoot ?? null}
              project={project}
              element={element}
              vanillaReady={vanilla !== null}
              onSetup={onSetup}
            />
          </Suspense>
        )}
      </section>
    );
  }

  if (element !== null && kind === 'live_view') {
    return (
      <section aria-label="Preview" className="flex flex-col gap-3">
        <Suspense fallback={<p className="text-sm text-muted">Loading view…</p>}>
          <BundleLiveView
            key={`${element.kind} ${element.id}`}
            project={project}
            element={element}
            vanillaAssets={vanilla}
            mcVersion={props.terrainSession?.target.mcVersion ?? null}
            projectRoot={props.projectRoot ?? null}
            readProject={readProject}
            onSetup={onSetup}
          />
        </Suspense>
      </section>
    );
  }

  const canvas = (shown: PreviewSubject) =>
    !webgl ? (
      NO_WEBGL
    ) : (
      <Suspense fallback={<p className="text-sm text-muted">Loading preview…</p>}>
        <PreviewCanvas
          project={project}
          folders={folders}
          subject={shown}
          readProjectAsset={props.readProjectAsset}
          vanilla={vanilla}
          vanillaJson={vanillaJson}
          onWebGLUnavailable={() => setWebglLost(true)}
        />
      </Suspense>
    );

  // Nothing to show (ADR 0143 D22): one sentence in a block at most 320 px wide, centred; the
  // editor keeps the pane that narrow (`data-preview-empty`, D19). No Minecraft folder is needed
  // for it, so its warning waits for something to draw.
  if (subject === null && armour === null && element?.kind !== 'minecraft:recipe') {
    return (
      <section
        aria-label="Preview"
        data-preview-empty=""
        data-testid="preview-empty"
        className="grid h-full min-h-28 place-items-center"
      >
        {previewKind === 'vehicle' ? (
          <p
            className="max-w-80 text-center text-base text-muted"
            data-testid="preview-vehicle-note"
          >
            Vehicles are shown in the Vehicle Studio's own Preview section, where the turret follows
            the mouse and the wheels turn.
          </p>
        ) : (
          <p className="max-w-80 text-center text-base text-muted">
            Pick something with a picture to see it here.
          </p>
        )}
      </section>
    );
  }

  return (
    <section aria-label="Preview" className="flex flex-col gap-3">
      {vanilla === null ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 rounded border border-warning px-3 py-2 text-sm"
        >
          <span>Vanilla assets not found — set your Minecraft folder.</span>
          <Button onClick={onSetup}>Set up Minecraft folder</Button>
        </div>
      ) : null}
      {subject === null ? null : element !== null &&
        subject.previewKind === 'structure' &&
        redstoneFacts !== undefined &&
        holdsRedstoneBlock(element.data, redstoneFacts) ? (
        <Suspense fallback={canvas(subject)}>
          <RedstoneRunView
            key={element.id}
            project={project}
            element={element}
            facts={redstoneFacts}
            still={canvas(subject)}
            webgl={webgl}
            folders={folders}
            readProjectAsset={props.readProjectAsset}
            vanilla={vanilla}
            vanillaJson={vanillaJson}
          />
        </Suspense>
      ) : (
        canvas(subject)
      )}
      {extras}
    </section>
  );
}
