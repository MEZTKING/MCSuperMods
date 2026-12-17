/**
 * Try it's view (ADR 0085 D4, D7, D12, D13; B390): the strip "Preview, not the real game." with
 * the Play button, the first-run card, the test area's picture with a crosshair and the hotbar,
 * the picker, the tools (Grow, Power, Clear the area), the clock, the log with its "Only in
 * Minecraft:" lines, the keys list and the hidden state readout.
 *
 * B398 adds the "What happened" panel with its links and "Run every time" (`WhatHappened.tsx`),
 * the items `give_item` gave ("Your items"), chips and sound captions over the picture
 * (`Chips.tsx`, `effects.ts`), using a mob (its `on_interact`) and the mock-up screens of
 * containers and machines (`MockScreen.tsx`).
 *
 * B405 adds the grounds (ADR 0087): "Start on" in the first-run card and the side panel's
 * "Ground" with "Change ground…" open the picker (`GroundPicker.tsx`); the view makes or reads
 * the ground, reads Minecraft's block states for it when the client jar is set up, and loads it
 * into the area. Without the jar, a hint says Minecraft's terrain and wood are MSM's own drawn pictures and other
 * blocks plain coloured cubes.
 *
 * The view lowers the open project through {@link SessionFiles} while it is shown and keeps one
 * {@link TryItArea} in the Try it store, so the area survives a trip to a Studio and back. Every
 * mouse action has a key (`input.ts`). The labels are the same words in every mode (ADR 0083 D7:
 * "picture", "mob", seconds).
 *
 * B483 adds batch 2 of vanilla parity (ADR 0101 D5): a trader mob's merchant mock-up
 * (`traders/MerchantScreen.tsx`), fluid buckets in the hotbar and the fluids drawn
 * (`fluids/`), and the side panel's "Sky" (a project dimension type's sky colour, `render/sky.ts`).
 *
 * B584 adds the ground My world generation (ADR 0119 D8; `GroundPicker.tsx`
 * `useGeneratedGround`): the picker's choice, the side panel's Move up, Move down, Make the land
 * around me and Show on the map, and the strip's Preview line while it is in.
 *
 * B540 adds vanilla parity 3, batch 2 (ADR 0112 D5): fish buckets, fluid bottles, gift items and
 * the vanilla buckets, glass bottle and cauldron they need in the hotbar (`batch2/things.ts`),
 * the merchant mock-up's changed prices, and project boats drawn as boxes (`vehicles/`).
 *
 * This module is a lazy chunk: the shell imports it with `lazy()`.
 */

import type { Project, ResourceLocation } from '@msm/core';
import { editionHasBedrock, projectEdition } from '@msm/core/edition';
import { SCRIPT_API } from '@msm/plugin-scripting';
import {
  assembledGround,
  type BlockState,
  blockIdOf,
  type GamesGroundMade,
  type GamesProject,
  type GroundBlocks,
  type GroundExtras,
  type GroundKind,
  type PointedAt,
  pick as pickBlock,
  type QuickWorldOptions,
  SIM_TOOLS,
  type SimLogLine,
} from '@msm/sim';
import {
  Box,
  Camera,
  Car,
  Egg,
  FlaskConical,
  Hand,
  Pause,
  Play,
  Puzzle,
  StepForward,
  X,
  Zap,
} from 'lucide-react';
import {
  type KeyboardEvent,
  lazy,
  type MouseEvent,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { TryItWorldsPlatform } from '../../../shared/platform';
import { Button, iconButtonClass } from '../components/ui/Button';
import type { ResourceFolders, VanillaAssetReader } from '../preview/model-chain';
import { useUiStore } from '../store/ui-store';
import { batch2Things } from './batch2/things';
import { Blocks2Overlay, Blocks2Panel, type ChatState } from './blocks2/Blocks2Overlay';
import { bagThings } from './blocks2/things';
import { Chips } from './Chips';
import { CommandBlockChip } from './command-blocks/CommandBlockChip';
import { commandBlockChip, templateDataOf, thingsOutline } from './command-blocks/command-blocks';
import { webAudioOut } from './effects';
import { fluidLooks } from './fluids/fluid-pass';
import { bucketThings } from './fluids/things';
import { type GeneratedGroundOutput, GroundPicker, useGeneratedGround } from './GroundPicker';
import {
  assembledGamesGround,
  describeGround,
  GROUND_CHOICES,
  type GroundChoice,
  gamesGroundFor,
  gamesProjectOf,
  groundBlocksFor,
  jigsawStructures,
  projectHasGames,
  readWorldGround,
  withAreaOutline,
} from './grounds';
import {
  blockTexture,
  hotbarSlots,
  projectThings,
  propIds,
  propThing,
  slotThing,
  type TryItThing,
  texturePath,
} from './hotbar';
import { gameKeyName, gameMouseName, projectKey, projectKeyLines, takenKeyLine } from './hud/keys';
import { TryItHud } from './hud/TryItHud';
import {
  commandForButton,
  commandForKey,
  frameAction,
  inputFromHeld,
  isDoubleTap,
  MOUSE_DEGREES_PER_PIXEL,
  MOVEMENT_CODES,
  SWAP_HANDS_CODE,
  TRYIT_KEYS,
  type TryItCommand,
  turnLook,
} from './input';
import { MockScreen, screenItemsOf } from './MockScreen';
import { withChangedName } from './minecraft-changes';
import { LightPanel } from './panels/LightPanel';
import { SoundsPanel } from './panels/SoundsPanel';
import { TravelBar } from './panels/TravelBar';
import { WornSlots } from './panels/WornSlots';
import { usePlayRequest } from './play-request';
import {
  type TryItPluginTool,
  type TryItToolHost,
  TryItToolUser,
  useTryItPluginTools,
} from './plugin-tools';
import { RedstoneBar, TrappedChestScreen } from './redstone/RedstoneBar';
import {
  frameOutline,
  isRedstoneThing,
  REDSTONE_GROUP_NOTE,
  REDSTONE_GROUP_TITLE,
  redstoneThing,
  redstoneThings,
  STEP_ONE_TICK_LABEL,
} from './redstone/redstone-things';
import { projectSkies } from './render/sky';
import { TryItScene } from './render/TryItScene';
import {
  assembleForGround,
  type LoweringSession,
  missingListsLine,
  ruleBooksOf,
  SessionFiles,
  type TranspileOutcome,
  TryItArea,
  type TryItScripts,
  vanillaReadersFor,
} from './session-source';
import { StateReadout, type TryItReadout } from './state-readout';
import {
  bridgePictureFiles,
  type PictureFiles,
  TAKE_PICTURE_CODE,
  TAKE_PICTURE_LABEL,
  useTakePicture,
} from './take-picture';
import { MerchantScreen } from './traders/MerchantScreen';
import { followTravel } from './travel';
import { treeGrowerFor } from './trees';
import { useTryItStore } from './tryit-store';

/** The games looks (B558): a lazy chunk, loaded only for a project with games. */
const GamesPanel = lazy(() => import('./games/GamesPanel'));

import { driverCamera } from './vehicles/camera';
import { VEHICLE_KEYS, vehicleKey } from './vehicles/keys';
import { vehicleThings } from './vehicles/things';
import { VehiclePanel } from './vehicles/VehiclePanel';
import { WhatHappened } from './WhatHappened';

/** The strip's words (ADR 0085 D7); it cannot be closed. */
export const STRIP_TEXT = 'Preview, not the real game.';

/**
 * The block picker is a side sheet over the scene's left edge, 360 px at most (ADR 0143 D17,
 * D26), so the scene stays in view behind it; its rows and close button are at least 28 px.
 */
const PICKER_SHEET_CLASS = 'w-[360px] max-w-full';
const PICKER_ROW_CLASS =
  'flex min-h-[28px] w-full cursor-pointer items-center gap-2 rounded px-1.5 py-0.5 text-left hover:bg-bg';
/** The Play button's label in the strip, and the label when Play is not available. */
export const PLAY_LABEL = 'Play in Minecraft';
export const TEST_LABEL = 'Test in Minecraft…';
/** The guide page's limits list (made by the guide brief). */
export const TRYIT_GUIDE_URL = 'https://meztking.github.io/MCSuperMods/try-it#limits';
/** The first-run card's three lines (ADR 0085 D7). */
export const CARD_LINES = [
  'Real here: how your blocks and mobs look, their states, and which rule runs.',
  'Rough here: walking and flying, and mobs, which only wander.',
  'Commands run here: your functions (with your load and tick functions and Run a function) and most of the game’s own commands, typed in the chat box. /spreadplayers and the forms Try it does not know run only in the game; What happened says which.',
  'Redstone runs here as in Minecraft, tick for tick: Choose… > Redstone for levers, dust, torches, repeaters, comparators, observers, pistons, lamps and doors.',
  'Not here: survival (health, hunger, drops). Play in Minecraft for those.',
] as const;
/** The clock speeds offered. */
export const CLOCK_SPEEDS = [0.25, 0.5, 1, 2, 4, 8] as const;
/** The tools' hints (the Water and Explode tools, B463). */
const TOOL_TITLES: Readonly<Record<string, string>> = {
  grow: 'Grow the plant you point at as one bone meal would (a crop, sapling or stem one stage)',
  power: 'Turn the powered or lit picture of the block you point at on or off',
  water: 'Put water into the block you point at, or take it out, when it can hold water',
  explode: 'Set off an explosion at the block you point at (your explosion rules hear it)',
  lightning:
    'Strike the block you point at with lightning: blocks that age go back a stage, as copper does',
};
/**
 * How many vanilla props the picker lists before anything is typed in its search box; a search
 * looks through every vanilla block (B1174, ADR 0147 D14).
 */
const PROP_LIST_LIMIT = 60;

/** The look each area was left with when the view closed (a visit to a Studio, B1174). */
const keptLooks = new WeakMap<object, { yaw: number; pitch: number }>();

/** The look the view starts with on an area: as it was left, else the area's player's. */
function lookOf(area: TryItArea | null): { yaw: number; pitch: number } {
  if (area === null) return { yaw: 0, pitch: 0 };
  return keptLooks.get(area) ?? { yaw: area.source.player.yaw, pitch: area.source.player.pitch };
}

/** Props of {@link TryItView}. */
export interface TryItViewProps {
  /** The open project's session. */
  session: LoweringSession;
  /** The project root; a new root makes a new area. */
  root: string | null;
  /** The extracted vanilla cache, or `null` (vanilla props are then left out, D12). */
  vanilla: VanillaAssetReader | null;
  /** Reads a project asset (a texture) the lowered files do not hold. */
  readProjectAsset(namespace: string, path: string): Promise<Uint8Array | null>;
  /** A small picture of a project texture (`assets/...png`), for the hotbar. */
  picture?(assetPath: string): Promise<Uint8Array>;
  /** Grows when a project picture changes, so the area reads its pictures again. */
  assetRevision?: number;
  /** The vanilla block ids of the target (the registry), for the picker's props. */
  vanillaBlockIds?(): Promise<readonly string[]>;
  /** Whether Play (ADR 0084) is connected; else the strip offers "Test in Minecraft…". */
  playAvailable: boolean;
  onPlay(): void;
  onTestInMinecraft(): void;
  /** Opens Settings to set up the Minecraft folder (vanilla looks). */
  onSetUpVanilla?(): void;
  /**
   * Opens an element at a field (a "What happened" link). Default: leaves Try it and selects
   * the element on the Form tab with the field focused.
   */
  onOpenElement?(elementId: string, pointer: string | null): void;
  /**
   * Reads the user's worlds for "From my world" (ADR 0087 D7). Default: the preload's
   * `window.msm.tryItWorlds`; `null` turns the choice off.
   */
  worlds?: TryItWorldsPlatform | null;
  /**
   * The scripting service that transpiles scripts for the area (B400). Default: the preload's
   * `window.msm.scripting`; `null` leaves scripts to the game (they are said out loud).
   */
  scripting?: ScriptTranspiler | null;
  /** Test hook: overrides WebGL detection. */
  webgl?: boolean;
  /** The plugin registry, for the plugins' Try it tools (B856); absent: none. */
  pluginTools?: TryItToolHost | null;
  /**
   * Where **Take a picture** saves (ADR 0152 D7, B1262). Default: the preload's project files
   * and shell; `null` turns saving off (the button says why).
   */
  pictures?: PictureFiles | null;
}

/** The part of the scripting service Try it uses (ADR 0031 D2). */
export interface ScriptTranspiler {
  transpile(source: string, name: string): Promise<TranspileOutcome>;
}

/** The preload's scripting service, when there is one. */
function defaultScripting(): ScriptTranspiler | null {
  const bridge = (globalThis as { msm?: { scripting?: ScriptTranspiler } }).msm;
  return bridge?.scripting ?? null;
}

/** How an area runs scripts with `scripting`, or `undefined` without it. */
function areaScripts(scripting: ScriptTranspiler | null): TryItScripts | undefined {
  if (scripting === null) return undefined;
  return { transpile: (source, name) => scripting.transpile(source, name), api: SCRIPT_API };
}

/** The preload's world reader, when there is one. */
function defaultWorlds(): TryItWorldsPlatform | null {
  const bridge = (globalThis as { msm?: { tryItWorlds?: TryItWorldsPlatform } }).msm;
  return bridge?.tryItWorlds ?? null;
}

/** The hint beside the ground without the client jar. */
export const NO_VANILLA_GROUND_TEXT =
  'Without your Minecraft folder, its terrain and wood show as MSM’s own drawn pictures and other blocks as plain coloured cubes. Set up your Minecraft folder to see Minecraft’s pictures.';

/** The default of {@link TryItViewProps.onOpenElement}. */
function openElement(elementId: string, pointer: string | null): void {
  useTryItStore.getState().close();
  useUiStore.getState().navigateTo(elementId as ResourceLocation, pointer);
}

/** The heading of the items `give_item` gave. */
export const YOUR_ITEMS_TITLE = 'Your items';

/** The sound player of every area (one `AudioContext` for the app). */
let sharedAudio: ReturnType<typeof webAudioOut> | undefined;
const audioOut = () => {
  sharedAudio ??= webAudioOut();
  return sharedAudio;
};

/** Whether the WebGL renderer is software (SwiftShader): Smaller picture is then on by default. */
export function softwareRenderer(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl');
    if (gl === null) return false;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(
      gl.getParameter(info === null ? gl.RENDERER : info.UNMASKED_RENDERER_WEBGL) ?? '',
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader/i.test(name);
  } catch {
    return false;
  }
}

const pictureCache = new Map<string, Promise<string | null>>();

/** A PNG as a `data:` URL (the Content Security Policy allows `data:` pictures, not `blob:`). */
export function pngDataUrl(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return `data:image/png;base64,${btoa(text)}`;
}

/** A slot's picture as a `data:` URL, or `null` (the slot shows its icon). */
function usePicture(
  thing: TryItThing | null,
  folders: ResourceFolders | null,
  vanilla: VanillaAssetReader | null,
  picture: ((assetPath: string) => Promise<Uint8Array>) | undefined,
  revision: number,
): string | null {
  const [url, setUrl] = useState<string | null>(null);
  const texture = thing?.texture;
  useEffect(() => {
    setUrl(null);
    if (texture === undefined || folders === null) return;
    const path = texturePath(folders, texture);
    const vanillaPicture = path.startsWith('assets/minecraft/');
    const key = `${path}@${vanillaPicture ? 0 : revision}`;
    let promise = pictureCache.get(key);
    if (promise === undefined) {
      const read = vanillaPicture
        ? (vanilla?.readAsset(path) ?? Promise.resolve(null))
        : (picture?.(path) ?? Promise.resolve(null));
      promise = read.then(
        (bytes) => (bytes === null || bytes.length === 0 ? null : pngDataUrl(bytes)),
        () => null,
      );
      pictureCache.set(key, promise);
    }
    let live = true;
    void promise.then((found) => {
      if (live) setUrl(found);
    });
    return () => {
      live = false;
    };
  }, [texture, folders, vanilla, picture, revision]);
  return url;
}

function ThingIcon(props: {
  thing: TryItThing | null;
  folders: ResourceFolders | null;
  vanilla: VanillaAssetReader | null;
  picture: ((assetPath: string) => Promise<Uint8Array>) | undefined;
  revision: number;
}) {
  const url = usePicture(props.thing, props.folders, props.vanilla, props.picture, props.revision);
  if (props.thing === null) return <span className="size-6" aria-hidden />;
  if (url !== null) {
    return (
      <img
        src={url}
        alt=""
        className="size-6"
        style={{ imageRendering: 'pixelated' }}
        data-testid="tryit-thing-picture"
      />
    );
  }
  if (props.thing.kind === 'vehicle') return <Car size={20} aria-hidden />;
  if (props.thing.kind === 'item') return <FlaskConical size={20} aria-hidden />;
  if (props.thing.kind === 'redstone') return <Zap size={20} aria-hidden className="text-error" />;
  return props.thing.kind === 'egg' ? (
    <Egg size={20} aria-hidden data-testid="tryit-egg-icon" />
  ) : (
    <Box size={20} aria-hidden className={props.thing.kind === 'prop' ? 'text-muted' : ''} />
  );
}

/** One log line as the panel shows it. */
export function logLineText(line: SimLogLine): string {
  return line.onlyInMinecraft ? `Only in Minecraft: ${line.text}` : line.text;
}

/** The pointed thing for the readout and the outline. */
function readoutPointed(
  pointed: PointedAt,
  state: (pos: { x: number; y: number; z: number }) => BlockState | null,
): TryItReadout['pointed'] {
  if (pointed === null) return undefined;
  if (pointed.kind === 'entity' || pointed.kind === 'vehicle') return undefined;
  if (pointed.block.pos.y < 0) return { kind: 'floor' };
  const found = state(pointed.block.pos);
  return found === null ? undefined : { kind: 'block', state: found };
}

/**
 * Try it's one line on an older version (ADR 0158 D11): it shows the version's blocks, items and
 * mobs, and what it measures on the game waits for that version.
 */
export function olderVersionLine(mcVersion: string): string {
  return `Minecraft ${mcVersion} is an older version: Try it shows its blocks, items and mobs, but not the block shapes, light and redstone it measures on the newer versions.`;
}

/**
 * Try it's line in a Bedrock or Both project (ADR 0160 D5; B1437): the preview stays Java's.
 */
export const BEDROCK_LINE =
  "Try it shows Java's behaviour; Bedrock can look and act a little differently.";

/** Try it's view; see the module comment. */
export default function TryItView(props: TryItViewProps) {
  const { session, root, vanilla } = props;
  const area = useTryItStore((state) => (state.areaRoot === root ? state.area : null));
  const slotsChosen = useTryItStore((state) => state.slots);
  const selected = useTryItStore((state) => state.selected);
  const cardSeen = useTryItStore((state) => state.cardSeen);
  const signalStrength = useTryItStore((state) => state.signalStrength);
  const smallerChoice = useTryItStore((state) => state.smaller);
  const light = useTryItStore((state) => state.light);
  const [error, setError] = useState<string | null>(null);
  const olderVersion = session.target.support === 'older' ? session.target.mcVersion : null;
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  // My world generation's land maker, set once `useGeneratedGround` below has run: a portal's
  // destination is made with it (B1169).
  const generatedRef = useRef<GeneratedGroundOutput | null>(null);
  // B1160's seams: portal travel (B1169) and the tree grower (B1172) follow the area.
  useEffect(() => {
    if (area === null) return;
    // B1172's grower reads Minecraft's block states before a tree is placed, through the ref so
    // the latest loader is used.
    area.source.setTreeGrower(
      treeGrowerFor(area, { beforePlace: (ids) => loadVanillaStatesRef.current(ids) }),
    );
    return followTravel(area, {
      land: () => {
        const g = generatedRef.current;
        return g === null || g.picker === null
          ? null
          : { sources: g.picker.sources, seed: g.picker.seed, apply: g.apply };
      },
    });
  }, [area]);
  // The plugins' Try it tools (B856): one use at a time.
  const pluginToolList = useTryItPluginTools(props.pluginTools);
  const pluginToolHost = props.pluginTools ?? null;
  const pluginToolUser = useMemo(
    () => (pluginToolHost === null ? null : new TryItToolUser(pluginToolHost)),
    [pluginToolHost],
  );
  const [pluginToolBusy, setPluginToolBusy] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [propList, setPropList] = useState<readonly string[]>([]);
  const [vanillaStates, setVanillaStates] = useState<ReadonlyMap<string, string>>(new Map());
  // Vanilla block ids, so a screen slot shows a block's picture or an item's (B1174).
  const vanillaBlockSet = useMemo(() => new Set(propList), [propList]);
  const [autoSmaller] = useState(() => (props.webgl === false ? false : softwareRenderer()));
  const smaller = smallerChoice ?? autoSmaller;
  const wrapperRef = useRef<HTMLDivElement>(null);
  // Take a picture (ADR 0152 D7, B1262): the next drawn frame, saved in `.msm/pictures/`.
  const pictureFiles = useMemo(
    () => (props.pictures === undefined ? bridgePictureFiles() : props.pictures),
    [props.pictures],
  );
  const picture = useTakePicture({ root, host: wrapperRef, pictures: pictureFiles });
  const held = useRef(new Set<string>());
  // The look stays as it was after a visit to a Studio (B1174): kept with the area, which
  // outlives the view.
  const look = useRef(lookOf(area));
  const lookArea = useRef(area);
  if (lookArea.current !== area) {
    lookArea.current = area;
    look.current = lookOf(area);
  }
  useEffect(() => {
    if (area === null) return;
    return () => {
      keptLooks.set(area, look.current);
    };
  }, [area]);
  const lastSpace = useRef<number | null>(null);
  const keysSaid = useRef(new Set<string>());
  const flyPending = useRef(false);
  const vanillaStatesRef = useRef(vanillaStates);
  // The latest loader of Minecraft's block states, for the tree grower (B1172, B1174).
  const loadVanillaStatesRef = useRef<(ids: Iterable<string>) => Promise<void>>(async () => {});
  vanillaStatesRef.current = vanillaStates;
  const [groundsOpen, setGroundsOpen] = useState<GroundKind | null>(null);
  // A Studio's Walk in it (B587): open the picker on My world generation, on its world.
  const groundRequest = useTryItStore((state) => state.groundRequest);
  const [requestedSource, setRequestedSource] = useState<string | null>(null);
  // B642: the assembly view's Walk in it: the building at once, or the picker on it first when
  // the area has something to lose.
  const [requestedBuilding, setRequestedBuilding] = useState<string | undefined>(undefined);
  const applyRef = useRef<((choice: GroundChoice, games?: GamesProject) => Promise<void>) | null>(
    null,
  );
  useEffect(() => {
    if (groundRequest === null || area === null) return;
    useTryItStore.getState().clearGroundRequest();
    if (groundRequest.kind === 'generated') {
      setRequestedSource(groundRequest.sourceKey);
      setGroundsOpen(groundRequest.kind);
      return;
    }
    // B911: a plain building (the showroom's See it in Try it, or a contraption's own building
    // while its example is shown, which is loaded at once: the example is already on show).
    const building = groundRequest.kind === 'building';
    if (area.hasChanges && !(building && groundRequest.games !== undefined)) {
      setRequestedBuilding(
        building ? groundRequest.structure : `jigsaw:${groundRequest.structure}`,
      );
      setGroundsOpen('structure');
      return;
    }
    const choice: GroundChoice = building
      ? { kind: 'structure', structure: groundRequest.structure }
      : {
          kind: 'structure',
          structure: groundRequest.structure,
          jigsaw: true,
          seed: groundRequest.seed,
        };
    applyRef
      .current?.(choice, building ? groundRequest.games : undefined)
      .catch((failure: unknown) =>
        setError(failure instanceof Error ? failure.message : String(failure)),
      );
  }, [groundRequest, area]);
  // The chat box (B463): closed, or open with its first line.
  const [chat, setChat] = useState<ChatState>(null);
  const [lastQuick, setLastQuick] = useState<QuickWorldOptions | undefined>(undefined);
  // The sky (B483): MSM's own (''), or a project dimension's id whose own type gives the colour.
  const [skyChoice, setSkyChoice] = useState('');
  const worlds = props.worlds === undefined ? defaultWorlds() : props.worlds;
  const scripting = props.scripting === undefined ? defaultScripting() : props.scripting;

  // Lower the project while the view is shown; the first files make the area.
  const filesRef = useRef<SessionFiles | null>(null);
  useEffect(() => {
    const scriptsFor = areaScripts(scripting);
    const files = new SessionFiles(session, {
      onFiles: ({ files: next, target }) => {
        const store = useTryItStore.getState();
        const ruleBooks = ruleBooksOf(session.snapshot.project);
        // B890: an example is shown in the mod's place; the mod's files wait for Back to my mod.
        if (store.example !== null && store.area !== null && store.areaRoot === root) return;
        if (store.area !== null && store.areaRoot === root) {
          store.area.setFiles(next, target, vanillaStatesRef.current);
          store.area.setRuleBooks(ruleBooks);
        } else {
          store.setArea(
            new TryItArea({
              files: next,
              target,
              vanillaBlockstates: vanillaStatesRef.current,
              readProjectAsset: props.readProjectAsset,
              audio: audioOut(),
              ruleBooks,
              ...(scriptsFor === undefined ? {} : { scripts: scriptsFor }),
              takesFunctionRuns: true,
            }),
            root,
          );
        }
        setError(null);
      },
      onError: (failure) => setError(failure instanceof Error ? failure.message : String(failure)),
    });
    filesRef.current = files;
    void files.lowerNow();
    return () => {
      files.dispose();
      filesRef.current = null;
    };
    // `readProjectAsset` is read once per area; the session's own reader does not change.
  }, [session, root]);

  // The project as the links read it, followed while the view is shown.
  const [project, setProject] = useState<Project | null>(session.snapshot.project);
  useEffect(() => {
    setProject(session.snapshot.project);
    return session.subscribe((snapshot) => setProject(snapshot.project));
  }, [session]);
  // B742: a Studio's Play from here, or a game's round to watch (`play-request.ts`).
  usePlayRequest(area, project, rerender);
  // B890: a game type's example shown in the mod's place, until Back to my mod.
  const example = useTryItStore((state) => state.example);
  const showedExample = useRef(false);
  useEffect(() => {
    if (example !== null) {
      showedExample.current = true;
      return;
    }
    if (!showedExample.current || area === null) return;
    showedExample.current = false;
    const mine = filesRef.current?.files;
    if (mine !== undefined && mine !== null) {
      area.setFiles(mine.files, mine.target, vanillaStatesRef.current);
    }
    area.source.games.setProject(gamesProjectOf(project));
    rerender();
  }, [example, area]);

  // The rule books name plain rules by key (B396); a renamed rule may not change the files.
  useEffect(() => {
    area?.setRuleBooks(ruleBooksOf(project));
  }, [area, project]);

  // A changed project picture: the area reads its pictures again.
  const revision = props.assetRevision ?? 0;
  const firstRevision = useRef(revision);
  useEffect(() => {
    if (revision !== firstRevision.current) filesRef.current?.bump();
  }, [revision]);

  // The view starts with the keys working.
  useEffect(() => {
    wrapperRef.current?.focus({ preventScroll: true });
  }, []);

  // Re-render on the area's changes (throttled by the area itself).
  const subscribe = useCallback(
    (listener: () => void) => (area === null ? () => {} : area.subscribe(listener)),
    [area],
  );
  useSyncExternalStore(subscribe, () => area?.version ?? -1);

  // Vanilla props for the picker (D12: only with the client jar).
  const { vanillaBlockIds } = props;
  useEffect(() => {
    if (vanilla === null || vanillaBlockIds === undefined) {
      setPropList([]);
      return;
    }
    let live = true;
    vanillaBlockIds().then(
      (ids) => {
        if (live) setPropList(propIds(ids));
      },
      () => {
        if (live) setPropList([]);
      },
    );
    return () => {
      live = false;
    };
  }, [vanilla, vanillaBlockIds]);

  const folders = area?.target.folders.resource ?? null;
  const things = useMemo(
    () =>
      area === null || folders === null
        ? []
        : [
            // A fluid's own block is placed only from its bucket (B483).
            ...projectThings(area.source.catalogue, area.source.mobs, area.files, folders).filter(
              (thing) => !area.source.fluids.isFluid(thing.id),
            ),
            ...bucketThings(area.source.fluids.catalogue.all(), area.files, folders),
            ...vehicleThings(area.source.vehicles.types, area.files, folders),
            ...bagThings(
              area.source.parity2.bagItems,
              (id) => area.source.itemName(id),
              area.files,
              folders,
            ),
            // Fish buckets, bottles, gifts and the vanilla tools they need (B540).
            ...batch2Things(
              {
                fluids: area.source.fluids.catalogue.all(),
                mobs: area.source.mobs,
                traders: area.source.traders.specs,
                vehicles: area.source.vehicles.types,
                nameOf: (id) => area.source.itemName(id),
              },
              area.files,
              folders,
            ),
          ],
    // The catalogues change with the files.
    [area, folders, area?.files],
  );
  // B904: the vanilla redstone parts the engine runs, with or without the jar (F7).
  const redstoneFacts = area?.target.redstone;
  const redstoneList = useMemo(() => redstoneThings(redstoneFacts), [redstoneFacts]);
  // B1228: a vanilla thing's name follows the project's change of Minecraft's words.
  const areaFiles = area?.files;
  const langFolder = folders?.lang;
  const named = useCallback(
    <T extends { readonly id: string; readonly name: string }>(thing: T): T =>
      areaFiles === undefined || langFolder === undefined
        ? thing
        : withChangedName(thing, areaFiles, langFolder),
    [areaFiles, langFolder],
  );
  const chosenProps = useMemo(
    () =>
      Object.values(slotsChosen)
        .filter((id) => id.startsWith('minecraft:'))
        .map((id) => named(isRedstoneThing(redstoneFacts, id) ? redstoneThing(id) : propThing(id))),
    [slotsChosen, redstoneFacts, named],
  );
  const slots = useMemo(
    () => hotbarSlots(things, slotsChosen, chosenProps),
    [things, slotsChosen, chosenProps],
  );
  const held1 = slots[selected] ?? null;
  // The hotbar's main hand reaches the simulation when it changes, so a weapon chosen a tick
  // before a swing restarts the attack cooldown as in the game (B1179).
  const heldId = held1?.id;
  useEffect(() => {
    area?.source.held.select(heldId);
  }, [area, heldId]);
  // The fluids the picture draws, and the skies the project's dimension types give (B483).
  const fluids = useMemo(
    () => (area === null ? new Map() : fluidLooks(area.source.fluids.catalogue.all())),
    // The catalogue changes with the files.
    [area, area?.files],
  );
  const skies = useMemo(() => projectSkies(project), [project]);
  // The games grounds' buildings and start (B558), read only while the ground picker is open.
  const pickerGames = useMemo(
    () => (groundsOpen === null ? null : gamesProjectOf(project)),
    [groundsOpen, project],
  );
  // B642: the project's jigsaw structures, assembled, under One of my buildings.
  const pickerJigsaws = useMemo(
    () => (groundsOpen === null ? [] : jigsawStructures(project)),
    [groundsOpen, project],
  );
  const sky = skies.find((one) => one.dimension === skyChoice) ?? null;
  const blockIds = useMemo(
    () =>
      slots
        .filter(
          (thing) =>
            thing !== null &&
            (thing.kind === 'block' || thing.kind === 'prop' || thing.kind === 'redstone'),
        )
        .map((t) => t?.id ?? ''),
    [slots],
  );

  const log = (text: string): void => area?.source.log.info(text);

  const pointed = (): PointedAt =>
    area === null
      ? null
      : area.source.pointedAt({
          alpha: area.clock.alpha,
          yaw: look.current.yaw,
          pitch: look.current.pitch,
        });

  const run = (command: TryItCommand): void => {
    if (area === null) return;
    switch (command.type) {
      case 'slot':
        useTryItStore.getState().select(command.index);
        return;
      case 'picker':
        setPickerOpen((open) => !open);
        return;
      case 'toggleFly':
        flyPending.current = true;
        return;
      case 'turn':
        look.current = turnLook(look.current, command.yaw, command.pitch);
        sendMove();
        rerender();
        return;
      case 'pause':
        if (area.clock.paused) area.clock.resume();
        else area.clock.pause();
        rerender();
        return;
      case 'step':
        sendMove();
        area.clock.step();
        return;
      case 'break': {
        const at = pointed();
        area.source.setClickLook(look.current);
        if (at?.kind === 'entity') area.act({ type: 'hit', entity: at.entity.id });
        else if (at?.kind === 'frame') area.act(frameAction('break', at.frame, held1?.id));
        else if (at?.kind === 'vehicle') area.act({ type: 'hitVehicle', vehicle: at.vehicle.id });
        else if (at?.kind === 'block' && at.block.pos.y >= 0) {
          area.act({ type: 'break', pos: at.block.pos });
        }
        return;
      }
      case 'use': {
        const at = pointed();
        if (at === null && (held1?.kind === 'bag' || held1?.kind === 'item')) {
          // A bag opens from the hand, pointed at nothing too (B463); a bottle is drunk and a
          // glass bottle fills from a liquid in sight (B540).
          area.source.setHeldSlot(selected);
          area.source.useItem(held1.id);
          rerender();
          return;
        }
        if (at === null) {
          log('Nothing is in reach: point at a block or the floor.');
          return;
        }
        if (at.kind === 'vehicle') {
          area.act({
            type: 'useVehicle',
            vehicle: at.vehicle.id,
            ...(held1 === null ? {} : { item: held1.id }),
          });
          return;
        }
        if (at.kind === 'entity') {
          area.act({
            type: 'interact',
            entity: at.entity.id,
            ...(held1 === null ? {} : { item: held1.id }),
          });
          return;
        }
        // An item frame is used with the held thing (B1091).
        if (at.kind === 'frame') {
          area.act(frameAction('use', at.frame, held1?.id));
          return;
        }
        area.source.setHeldSlot(selected);
        // The block faces the way you looked in the frame you clicked in (B1174).
        area.source.setClickLook(look.current);
        area.act({
          type: 'use',
          pos: at.block.pos,
          face: at.block.face,
          hit: at.block.hit,
          ...(held1 === null ? {} : { item: held1.id }),
        });
        return;
      }
      case 'tool':
        useTool(command.tool);
        return;
    }
  };

  const useTool = (tool: string): void => {
    if (area === null) return;
    const at = pointed();
    if (at?.kind !== 'block' || at.block.pos.y < 0) {
      log('Point at a block to use the tool on it.');
      return;
    }
    area.source.setClickLook(look.current);
    area.act({ type: 'tool', tool, pos: at.block.pos });
  };

  const applyPluginTool = (tool: TryItPluginTool): void => {
    if (area === null || pluginToolUser === null) return;
    const used = area;
    setPluginToolBusy(tool.id);
    void pluginToolUser
      .use({
        tool,
        at: pointed(),
        source: () => (useTryItStore.getState().area === used ? used.source : null),
        context: { target: session.target, settings: {}, language: 'en-GB' },
      })
      .finally(() => {
        setPluginToolBusy(null);
        rerender();
      });
  };

  const sendMove = (): void => {
    if (area === null) return;
    area.act({
      type: 'move',
      ...inputFromHeld(held.current, look.current, flyPending.current),
    });
    flyPending.current = false;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    // The project's key binds hear every key of the picture first (B429).
    const own =
      area === null || event.target !== event.currentTarget || event.ctrlKey || event.metaKey
        ? null
        : projectKey(
            area.source.controls.keys,
            gameKeyName(area.target, event.code),
            true,
            event.repeat,
          );
    if (area !== null && vehicleKey(event, true, area.source.vehicles)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target !== event.currentTarget) return;
    if ((event.code === 'KeyT' || event.code === 'Slash') && !event.repeat) {
      // The chat box, as the game's T and / (B463).
      event.preventDefault();
      held.current.clear();
      area?.source.controls.keys.releaseAll();
      setChat({ start: event.code === 'Slash' ? '/' : '' });
      return;
    }
    if (MOVEMENT_CODES.has(event.code)) {
      event.preventDefault();
      if (event.code === 'Space' && !event.repeat) {
        const now = performance.now();
        if (isDoubleTap(lastSpace.current, now)) {
          flyPending.current = true;
          lastSpace.current = null;
        } else {
          lastSpace.current = now;
        }
      }
      held.current.add(event.code);
      return;
    }
    if (event.code === TAKE_PICTURE_CODE && own === null) {
      // K takes a picture of the view (B1262; the game's own key, F2, renames here).
      event.preventDefault();
      if (!event.repeat) picture.take();
      return;
    }
    if (event.code === SWAP_HANDS_CODE && own === null && area !== null) {
      // F swaps the main hand and the off hand, as in the game (B1166).
      event.preventDefault();
      if (!event.repeat) {
        area.source.held.swapHands();
        rerender();
      }
      return;
    }
    const command = commandForKey(event.code);
    if (command === null) return;
    event.preventDefault();
    if (own !== null && area !== null) {
      // A project key takes one of Try it's own keys; said once per key.
      if (!keysSaid.current.has(own)) {
        keysSaid.current.add(own);
        const bind = area.source.controls.keys.binds.onKey(own)[0];
        area.source.log.info(takenKeyLine(own, bind?.displayName ?? own, command));
      }
      return;
    }
    if (event.repeat && command.type !== 'turn') return;
    run(command);
  };

  const onKeyUp = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (area !== null) {
      projectKey(area.source.controls.keys, gameKeyName(area.target, event.code), false);
    }
    if (area !== null && vehicleKey(event, false, area.source.vehicles)) return;
    held.current.delete(event.code);
  };

  const onMouseDown = (event: MouseEvent<HTMLDivElement>): void => {
    const wrapper = wrapperRef.current;
    if (wrapper === null) return;
    wrapper.focus({ preventScroll: true });
    if (document.pointerLockElement !== wrapper) {
      // The first click takes the mouse; Esc gives it back.
      try {
        const request = wrapper.requestPointerLock?.() as Promise<void> | undefined;
        void request?.catch?.(() => {});
      } catch {
        // No pointer lock here: the keys still work.
      }
      return;
    }
    const own =
      area === null
        ? null
        : projectKey(area.source.controls.keys, gameMouseName(area.target, event.button), true);
    const command = commandForButton(event.button);
    if (command !== null) {
      event.preventDefault();
      if (own === null) run(command);
    }
  };

  const onMouseUp = (event: MouseEvent<HTMLDivElement>): void => {
    if (area === null) return;
    projectKey(area.source.controls.keys, gameMouseName(area.target, event.button), false);
  };

  const onMouseMove = (event: MouseEvent<HTMLDivElement>): void => {
    if (document.pointerLockElement !== wrapperRef.current) return;
    look.current = turnLook(
      look.current,
      event.movementX * MOUSE_DEGREES_PER_PIXEL,
      event.movementY * MOUSE_DEGREES_PER_PIXEL,
    );
  };

  /**
   * Reads Minecraft's block state definitions of `ids` from the client jar (once each), so the
   * catalogue gives their props real properties, and hands them to the area.
   */
  const loadVanillaStates = async (ids: Iterable<string>): Promise<void> => {
    if (vanilla === null || area === null) return;
    const before = vanillaStatesRef.current;
    const wanted = [...new Set(ids)].filter((id) => id.startsWith('minecraft:') && !before.has(id));
    if (wanted.length === 0) return;
    const folder = area.target.folders.resource.block_definition;
    const read = await Promise.all(
      wanted.map((id) =>
        vanilla
          .readAsset(`assets/minecraft/${folder}/${id.slice('minecraft:'.length)}.json`)
          .catch(() => null),
      ),
    );
    const next = new Map(vanillaStatesRef.current);
    wanted.forEach((id, index) => {
      const bytes = read[index];
      if (bytes !== null && bytes !== undefined) next.set(id, new TextDecoder().decode(bytes));
    });
    if (next.size === vanillaStatesRef.current.size) return;
    vanillaStatesRef.current = next;
    setVanillaStates(next);
    area.setFiles(area.files, area.target, next);
  };
  loadVanillaStatesRef.current = loadVanillaStates;

  // My world generation (B584).
  const generated = useGeneratedGround({
    session,
    root,
    project,
    area,
    beforeFill: (palette) => loadVanillaStates(palette.map(blockIdOf)),
    openElement: (elementId) => (props.onOpenElement ?? openElement)(elementId, null),
    ...(props.onSetUpVanilla === undefined ? {} : { onSetUp: props.onSetUpVanilla }),
  });
  generatedRef.current = generated;

  /**
   * A jigsaw structure's assembly as the ground (B642, ADR 0122 D8): assembled in the structures
   * worker, each member with its own processors, flattened and cut around the start piece.
   */
  const assembledChoice = async (
    choice: Extract<GroundChoice, { kind: 'structure' }>,
    progress: (text: string) => void,
  ): Promise<GamesGroundMade | string> => {
    if (area === null) return 'The test area is not ready yet.';
    const element = project?.namespaces
      .flatMap((namespace) => namespace.elements)
      .find((one) => one.id === choice.structure && one.kind === 'minecraft:worldgen/structure');
    if (project === null || element === undefined) {
      return 'That structure is no longer in your project. Choose another.';
    }
    progress('Putting the building together…');
    const readers = vanillaReadersFor(area.target.mcVersion);
    const started = performance.now();
    const assembly = await assembleForGround({
      project,
      structureJson: element.data,
      origin: [0, 0, 0],
      seed: choice.seed ?? '0',
      vanilla: readers.data,
      pieces: readers.pieces,
    });
    if (assembly === null) {
      return 'That structure is not put together from pools, so it cannot be the ground.';
    }
    const ground = assembledGround(assembly.pieces);
    const made = assembledGamesGround(choice.structure, ground, {
      stoppedAtLimit: assembly.stoppedAtLimit,
    });
    const extra: string[] = [];
    const missing = missingListsLine(assembly.missingLists);
    if (missing !== null) extra.push(missing);
    if (assembly.vanillaNotSetUp) {
      extra.push(
        "It names Minecraft's own pieces: set up the Minecraft folder to see them (they are left out here).",
      );
    }
    extra.push(`Put together in ${Math.round(performance.now() - started)} ms.`);
    return { ...made, plan: { ...made.plan, lines: [...made.plan.lines, ...extra] } };
  };

  /** Makes or reads a ground and loads it into the area (the picker's "Use this ground"). */
  const applyGround = async (
    choice: GroundChoice,
    progress: (text: string) => void = () => {},
    // B911: an example's games side (a contraption shown in the mod's place); else the mod's.
    gamesOverride?: GamesProject,
  ): Promise<void> => {
    if (area === null) throw new Error('The test area is not ready yet.');
    if (choice.kind === 'generated') {
      await generated.apply(choice, progress);
      look.current = { yaw: look.current.yaw, pitch: 0 };
      wrapperRef.current?.focus({ preventScroll: true });
      return;
    }
    let ground: GroundBlocks | undefined;
    // A save's block entities, frames and mobs (B1170).
    let extras: GroundExtras | undefined;
    const lines: string[] = [];
    if (choice.kind === 'void' || choice.kind === 'structure') {
      // The games grounds (B558): the plan sets the area's corner and the mock first join.
      progress('Making the ground…');
      const games = gamesOverride ?? gamesProjectOf(project);
      const made =
        choice.kind === 'structure' && choice.jigsaw === true
          ? await assembledChoice(choice, progress)
          : gamesGroundFor(choice, games);
      if (typeof made === 'string') throw new Error(made);
      area.source.games.setProject(games);
      // B744: a placed template brings its block entities (a command block's command).
      area.source.setTemplateData(templateDataOf(project));
      area.source.games.prepare(made.plan);
      ground = made.ground.ground;
      lines.push(...made.plan.lines);
    } else if (choice.kind === 'world') {
      if (worlds === null) throw new Error('Your worlds cannot be read in this window.');
      progress(`Reading the area of ${choice.worldName}…`);
      const read = await readWorldGround(worlds, choice);
      ground = read.ground;
      extras = read.extras;
      lines.push(...read.lines);
    } else {
      progress('Making the ground…');
      ground = groundBlocksFor(choice);
    }
    if (ground !== undefined) {
      progress('Reading Minecraft’s blocks…');
      await loadVanillaStates(ground.palette.map(blockIdOf));
    }
    progress('Filling the area…');
    // Let the words show before the fill takes the thread.
    await new Promise((done) => setTimeout(done, 0));
    // A save's ground names its dimension: the travel follower tells the light whether it has
    // sky light (B1181).
    const dimension =
      choice.kind === 'world' ? (choice.dimension ?? 'minecraft:overworld') : undefined;
    area.loadGround(choice.kind, ground, describeGround(choice), lines, extras, dimension);
    if (choice.kind === 'quick') setLastQuick(choice.options);
    look.current = { yaw: look.current.yaw, pitch: 0 };
    wrapperRef.current?.focus({ preventScroll: true });
  };

  applyRef.current = (choice, games) => applyGround(choice, undefined, games);

  const choose = async (thing: TryItThing): Promise<void> => {
    // While a working screen is open the picker supplies a full stack to the cursor (B1165).
    if (area !== null && area.source.screenItems.view() !== null) {
      area.source.screenItems.supply(thing.id);
      setPickerOpen(false);
      rerender();
      return;
    }
    if (thing.kind === 'prop' || thing.kind === 'redstone') await loadVanillaStates([thing.id]);
    useTryItStore.getState().setSlot(selected, thing.id);
    setPickerOpen(false);
    wrapperRef.current?.focus({ preventScroll: true });
  };

  // B904: the redstone part pointed at, in words (the readout and the Redstone box).
  const pointedPart = (() => {
    if (area === null) return undefined;
    const at = pointed();
    return at?.kind === 'block' && at.block.pos.y >= 0
      ? area.redstone.wordsAt(at.block.pos)
      : undefined;
  })();
  const heldRedstone = held1?.kind === 'redstone';
  // The readout, read at render time (the area re-renders the view every few ticks).
  const readout: TryItReadout | null =
    area === null
      ? null
      : (() => {
          const at = pointed();
          const pointedState = readoutPointed(at, (pos) => area.source.world.get(pos));
          const entityType =
            at?.kind === 'entity' ? area.source.entities.entity(at.entity.id)?.kind.id : undefined;
          const last = area.lines.at(-1);
          return {
            position: area.source.player.position,
            ground: area.ground,
            flying: area.source.player.flying,
            blocks: area.source.world.count,
            entities: area.source.entities.count,
            particles: area.particles.size,
            tick: area.clock.tick,
            paused: area.clock.paused,
            speed: area.clock.speed,
            ...(held1 === null ? {} : { selected: { id: held1.id, name: held1.name } }),
            ...(entityType !== undefined
              ? { pointed: { kind: 'entity' as const, type: entityType } }
              : pointedState === undefined
                ? {}
                : { pointed: pointedState }),
            ...(last === undefined ? {} : { lastLine: last }),
            ...(pointedPart === undefined ? {} : { part: pointedPart }),
          };
        })();

  const playButton = (testId: string): ReactNode => (
    <Button
      type="button"
      data-testid={testId}
      onClick={props.playAvailable ? props.onPlay : props.onTestInMinecraft}
    >
      <Play size={14} aria-hidden />
      {props.playAvailable ? PLAY_LABEL : TEST_LABEL}
    </Button>
  );

  const pictureProps = {
    folders,
    vanilla,
    picture: props.picture,
    revision,
  };
  /** A slot's picture in the item screens (B1174): vanilla block, vanilla item or the project's. */
  const slotIcon = (id: string): ReactNode =>
    area === null || folders === null ? null : (
      <ThingIcon
        thing={named(slotThing(area.files, folders, id, area.source.itemName(id), vanillaBlockSet))}
        {...pictureProps}
      />
    );

  const screenOpen = area?.source.screen ?? null;
  const closeScreen = (): void => {
    area?.closeScreen();
    wrapperRef.current?.focus({ preventScroll: true });
  };
  const inventory =
    area === null
      ? []
      : area.source.inventory.slots.flatMap((stack, index) =>
          stack === null
            ? []
            : [
                {
                  index,
                  count: stack.count,
                  thing: {
                    id: stack.id,
                    name: area.source.itemName(stack.id),
                    kind: 'block' as const,
                    ...(() => {
                      const texture =
                        folders === null ? undefined : blockTexture(area.files, folders, stack.id);
                      return texture === undefined ? {} : { texture };
                    })(),
                  },
                },
              ],
        );
  const filterText = filter.trim().toLowerCase();
  const matches = (thing: TryItThing) =>
    filterText === '' ||
    thing.name.toLowerCase().includes(filterText) ||
    thing.id.toLowerCase().includes(filterText);
  const redstoneMatches = redstoneList.filter(matches);
  // Every vanilla block is searched; with nothing typed the list shows the first ones (B1174).
  const propAll = propList
    .filter((id) => !isRedstoneThing(redstoneFacts, id))
    .map((id) => named(propThing(id)))
    .filter(matches);
  const propMatches = filterText === '' ? propAll.slice(0, PROP_LIST_LIMIT) : propAll;
  const propsHidden = propAll.length - propMatches.length;

  return (
    <section aria-label="Try it" data-testid="tryit-view" className="flex min-h-0 min-w-0 flex-col">
      <div
        role="note"
        data-testid="tryit-strip"
        className="flex flex-wrap items-center gap-2 border-b border-warning bg-panel px-3 py-1.5 text-sm"
      >
        <strong>{STRIP_TEXT}</strong>
        <span className="text-muted">
          Looks and states are real; movement and mobs are rough. Check it in the game.
        </span>
        {generated.stripLine !== null && (
          <span className="text-muted" data-testid="tryit-generated-strip">
            {generated.stripLine}
          </span>
        )}
        <span className="ml-auto" />
        {playButton('tryit-play')}
      </div>
      {example !== null && (
        <div
          role="status"
          data-testid="tryit-example"
          className="flex flex-wrap items-center gap-2 border-b border-border bg-note px-3 py-1.5 text-sm"
        >
          <strong data-testid="tryit-example-name">{example.name}</strong>
          <span data-testid="tryit-example-words">
            {example.words ?? (
              <>
                This is the example. <b>Make this</b> to change it.
              </>
            )}
          </span>
          <span className="ml-auto" />
          <Button
            data-testid="tryit-example-leave"
            onClick={() => useTryItStore.getState().leaveExample()}
          >
            Back to my mod
          </Button>
        </div>
      )}
      {error !== null && (
        <p role="alert" data-testid="tryit-error" className="px-3 py-1 text-sm text-error">
          Try it could not read the project: {error}
        </p>
      )}
      {project !== null && editionHasBedrock(projectEdition(project.settings ?? {})) && (
        <p data-testid="tryit-bedrock-line" className="px-3 py-1 text-xs text-muted">
          {BEDROCK_LINE}
        </p>
      )}
      {olderVersion !== null && (
        <p data-testid="tryit-older-version" className="px-3 py-1 text-xs text-muted">
          {olderVersionLine(olderVersion)}
        </p>
      )}
      <div className="relative grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_240px] min-[1400px]:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex min-h-0 min-w-0 flex-col">
          <div
            ref={wrapperRef}
            // biome-ignore lint/a11y/noNoninteractiveTabindex: the picture must take the keys.
            tabIndex={0}
            role="application"
            aria-label="The test area. Use the keys listed beside it."
            data-testid="tryit-canvas"
            className="relative min-h-64 flex-1 outline-none focus-visible:outline-2 focus-visible:outline-accent"
            onKeyDown={onKeyDown}
            onKeyUp={onKeyUp}
            onBlur={() => {
              held.current.clear();
              // The game's client lets go of held keys when the window loses focus.
              area?.source.controls.keys.releaseAll();
            }}
            onMouseDown={onMouseDown}
            onMouseUp={onMouseUp}
            onMouseMove={onMouseMove}
            onContextMenu={(event) => event.preventDefault()}
          >
            {area === null || folders === null ? (
              <p className="grid size-full place-items-center">
                <span className="rounded-control bg-scrim px-3 py-1.5 text-sm text-text">
                  Loading the test area…
                </span>
              </p>
            ) : (
              <TryItScene
                grid={area.source.world}
                camera={() =>
                  driverCamera(
                    area.source.vehicles,
                    area.clock.alpha,
                    look.current,
                    (origin, direction, distance) =>
                      pickBlock(
                        (x, y, z) => area.source.world.get({ x, y, z }),
                        area.source.catalogue,
                        origin,
                        direction,
                        distance,
                      )?.distance ?? distance,
                  ) ?? {
                    eye: area.source.player.eyePosition(area.clock.alpha),
                    yaw: look.current.yaw,
                    pitch: look.current.pitch,
                  }
                }
                picked={() => {
                  // The games areas' boxes are drawn with the picked block's outline (B558),
                  // and so are the displays, interactions and falling blocks commands summon
                  // (B744).
                  const areas = withAreaOutline(
                    area.source.games.outline(),
                    thingsOutline(area.source.things),
                  );
                  const at = pointed();
                  // A pointed item frame is outlined by its own box (B1091).
                  const frameBox = area.source.stateFacts.facts?.frames?.box;
                  if (at?.kind === 'frame' && frameBox !== undefined) {
                    return withAreaOutline(frameOutline(at.frame, frameBox), areas);
                  }
                  if (at?.kind !== 'block') return withAreaOutline(null, areas);
                  if (at.block.pos.y < 0) {
                    return withAreaOutline(
                      { pos: at.block.pos, boxes: [[0, 1, 0, 1, 1, 1]] },
                      areas,
                    );
                  }
                  const state = area.source.world.get(at.block.pos);
                  return withAreaOutline(
                    state === null
                      ? null
                      : { pos: at.block.pos, boxes: area.source.catalogue.outline(state) },
                    areas,
                  );
                }}
                blockIds={blockIds}
                files={area.files}
                folders={folders}
                vanilla={vanilla}
                readProjectAsset={props.readProjectAsset}
                particles={area.particles}
                fluids={fluids}
                sky={sky?.rgb ?? null}
                mobs={area.mobField}
                vehicles={{
                  snapshots: () => area.source.vehicles.snapshots(),
                  kind: (type) => area.source.vehicles.types.get(type),
                  log: area.source.log,
                }}
                pistons={
                  area.target.redstone === undefined
                    ? null
                    : {
                        pistons: () => area.source.redstone.movingPistons?.() ?? [],
                        get: (pos) => area.source.world.get(pos),
                        ticks: area.target.redstone.timing.pistonMove,
                        frames: () => area.source.redstone.frames?.() ?? [],
                        things: () => area.source.redstone.thingViews?.() ?? [],
                        // A frame's item is drawn as its picture (B1091).
                        pictures: {
                          files: area.files,
                          folders,
                          vanilla,
                          ...(props.readProjectAsset === undefined
                            ? {}
                            : { readProjectAsset: props.readProjectAsset }),
                        },
                      }
                }
                signals={
                  signalStrength
                    ? () =>
                        area.redstone.count === 0
                          ? []
                          : area.redstone.labels(area.source.player.eyePosition(area.clock.alpha))
                    : null
                }
                partialTick={() => area.clock.alpha}
                onFrameDrawn={picture.onFrameDrawn}
                smaller={smaller}
                light={light}
                onFrame={(elapsed) => {
                  // The look turns with a surface vehicle's hull, as a passenger's does.
                  const turn = area.source.vehicles.takeLookTurn();
                  if (turn !== 0) look.current = turnLook(look.current, turn, 0);
                  sendMove();
                  area.clock.advance(elapsed);
                }}
                label="The test area"
                {...(props.webgl === undefined ? {} : { webgl: props.webgl })}
              >
                {playButton('tryit-play-no-webgl')}
              </TryItScene>
            )}
            {!cardSeen && (
              <div
                role="dialog"
                aria-label="About Try it"
                data-testid="tryit-card"
                className="absolute top-2 left-2 z-20 flex max-w-md flex-col gap-1 rounded border border-border bg-panel p-2 text-sm shadow-lg"
                onMouseDown={(event) => event.stopPropagation()}
              >
                {CARD_LINES.map((line) => (
                  <p key={line}>{line}</p>
                ))}
                <div className="flex flex-wrap items-center gap-1" data-testid="tryit-card-grounds">
                  <span>Start on:</span>
                  {GROUND_CHOICES.map((entry) => (
                    <Button
                      key={entry.kind}
                      data-testid={`tryit-card-ground-${entry.kind}`}
                      aria-pressed={area?.ground === entry.kind}
                      disabled={area === null}
                      onClick={() => {
                        if (entry.kind === 'grid' || entry.kind === 'flat') {
                          if (area?.hasChanges === true) setGroundsOpen(entry.kind);
                          else void applyGround({ kind: entry.kind });
                        } else {
                          setGroundsOpen(entry.kind);
                        }
                      }}
                    >
                      {entry.label}
                      {entry.kind === 'grid' || entry.kind === 'flat' ? '' : '…'}
                    </Button>
                  ))}
                </div>
                <p className="text-muted">
                  The full list is in the guide:{' '}
                  <a
                    href={TRYIT_GUIDE_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="text-accent underline"
                    data-testid="tryit-card-guide"
                  >
                    What Try it cannot show
                  </a>
                  .
                </p>
                <div>
                  <Button
                    type="button"
                    data-testid="tryit-card-close"
                    onClick={() => {
                      useTryItStore.getState().seeCard();
                      wrapperRef.current?.focus({ preventScroll: true });
                    }}
                  >
                    Got it
                  </Button>
                </div>
              </div>
            )}
            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-lg text-white mix-blend-difference"
            >
              +
            </span>
            {area !== null &&
              (() => {
                // B744: the command block pointed at, with what it did this tick.
                const at = pointed();
                const status =
                  at?.kind === 'block' ? area.source.commandBlockAt(at.block.pos) : undefined;
                return status === undefined ? null : (
                  <CommandBlockChip chip={commandBlockChip(status, area.source.ticksRun)} />
                );
              })()}
            {area !== null && (
              <Chips
                chips={area.effects.chips}
                captions={area.effects.captions}
                mobName={(entity) => area.source.entities.entity(entity)?.kind.displayName}
                mobs={area.mobField}
                partialTick={() => area.clock.alpha}
              />
            )}
            {area !== null && (
              <TryItHud
                frame={() => area.source.controls.hud.frame()}
                dashboard={() => area.source.controls.dashboard()}
                files={area.files}
                target={area.target}
              />
            )}
            {area !== null && projectHasGames(project) && (
              <Suspense fallback={null}>
                <GamesPanel
                  source={area.source}
                  project={project}
                  onChanged={() => {
                    rerender();
                    wrapperRef.current?.focus({ preventScroll: true });
                  }}
                />
              </Suspense>
            )}
            {screenOpen !== null && (
              <MockScreen
                screen={screenOpen}
                onClose={closeScreen}
                project={project}
                target={area?.target}
                vanilla={vanilla}
                readProjectAsset={props.readProjectAsset}
                items={screenItemsOf(area?.source.world.blockEntity(screenOpen.pos))}
                view={area?.source.screenItems.view() ?? null}
                onClick={(click) => {
                  area?.act({ type: 'screen', click });
                  rerender();
                }}
                nameOf={(id) => area?.source.itemName(id) ?? id}
                iconOf={slotIcon}
              />
            )}
            {area?.redstone.openChest != null && (
              <TrappedChestScreen
                signal={area.redstone.engine.strengthOf(area.redstone.openChest)}
                onClose={() => {
                  area.closeTrappedChest();
                  wrapperRef.current?.focus({ preventScroll: true });
                }}
              />
            )}
            {area?.source.traders.open != null && (
              <MerchantScreen
                key={area.source.traders.open.mobId}
                open={area.source.traders.open}
                nameOf={(id) => area.source.itemName(id)}
                onTrade={(index, all) => {
                  area.source.traders.trade(index, all, (id) => area.source.itemName(id));
                  rerender();
                }}
                onClose={() => {
                  area.source.traders.close();
                  rerender();
                  wrapperRef.current?.focus({ preventScroll: true });
                }}
              />
            )}
            {area !== null && (
              <Blocks2Overlay
                area={area}
                pointed={(() => {
                  const at = pointed();
                  return at?.kind === 'block' && at.block.pos.y >= 0 ? at.block.pos : null;
                })()}
                heldSlot={selected}
                chat={chat}
                iconOf={slotIcon}
                onCloseChat={() => setChat(null)}
                onChanged={rerender}
                onFocusBack={() => wrapperRef.current?.focus({ preventScroll: true })}
              />
            )}
            {pickerOpen && (
              <div
                role="dialog"
                aria-label="Choose what to hold"
                data-testid="tryit-picker"
                className={`absolute inset-y-0 left-0 z-30 flex ${PICKER_SHEET_CLASS} flex-col gap-2 overflow-hidden border-r border-border bg-panel p-2 text-sm shadow-lg`}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === 'Escape') {
                    setPickerOpen(false);
                    wrapperRef.current?.focus({ preventScroll: true });
                  }
                }}
                onMouseDown={(event) => event.stopPropagation()}
              >
                <div className="flex items-center gap-2">
                  <input
                    // biome-ignore lint/a11y/noAutofocus: the picker opens to be typed into.
                    autoFocus
                    aria-label="Find"
                    data-testid="tryit-picker-filter"
                    placeholder="Find a block, a spawn egg or a vehicle"
                    className="min-h-[28px] min-w-0 flex-1 rounded border border-border bg-bg px-2 py-1"
                    value={filter}
                    onChange={(event) => setFilter(event.target.value)}
                  />
                  <button
                    type="button"
                    aria-label="Close"
                    data-testid="tryit-picker-close"
                    className={iconButtonClass}
                    onClick={() => {
                      setPickerOpen(false);
                      wrapperRef.current?.focus({ preventScroll: true });
                    }}
                  >
                    <X size={16} aria-hidden />
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-auto">
                  <h3 className="font-medium">Your blocks, spawn eggs and vehicles</h3>
                  {things.filter(matches).length === 0 && (
                    <p className="text-muted">Nothing found. Make a block or a mob first.</p>
                  )}
                  <ul className="flex flex-col gap-0.5">
                    {things.filter(matches).map((thing) => (
                      <li key={thing.id}>
                        <button
                          type="button"
                          data-testid={`tryit-picker-item-${thing.id}`}
                          className={PICKER_ROW_CLASS}
                          onClick={() => void choose(thing)}
                        >
                          <ThingIcon thing={thing} {...pictureProps} />
                          <span className="truncate" title={thing.name}>
                            {thing.name}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {redstoneList.length > 0 && (
                    <section
                      aria-label={REDSTONE_GROUP_TITLE}
                      data-testid="tryit-picker-redstone"
                      className="mt-2"
                    >
                      <h3 className="font-medium">{REDSTONE_GROUP_TITLE}</h3>
                      <p className="text-muted">{REDSTONE_GROUP_NOTE}</p>
                      {redstoneMatches.length === 0 ? (
                        <p className="text-muted">Nothing found.</p>
                      ) : (
                        <ul className="flex flex-col gap-0.5">
                          {redstoneMatches.map((thing) => (
                            <li key={thing.id}>
                              <button
                                type="button"
                                data-testid={`tryit-picker-item-${thing.id}`}
                                className={PICKER_ROW_CLASS}
                                onClick={() => void choose(thing)}
                              >
                                <ThingIcon thing={thing} {...pictureProps} />
                                <span className="truncate" title={thing.name}>
                                  {thing.name}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  )}
                  <h3 className="mt-2 font-medium">Minecraft blocks, for looks only</h3>
                  {vanilla === null ? (
                    <p className="text-muted" data-testid="tryit-picker-no-vanilla">
                      Set up your Minecraft folder to place Minecraft's own blocks as props.{' '}
                      {props.onSetUpVanilla !== undefined && (
                        <button
                          type="button"
                          className="cursor-pointer text-accent underline"
                          onClick={props.onSetUpVanilla}
                        >
                          Set it up
                        </button>
                      )}
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-0.5">
                      {propMatches.map((thing) => (
                        <li key={thing.id}>
                          <button
                            type="button"
                            data-testid={`tryit-picker-item-${thing.id}`}
                            className={PICKER_ROW_CLASS}
                            onClick={() => void choose(thing)}
                          >
                            <ThingIcon thing={thing} {...pictureProps} />
                            <span className="truncate" title={thing.name}>
                              {thing.name}
                            </span>
                          </button>
                        </li>
                      ))}
                      {propsHidden > 0 && (
                        <li className="text-muted" data-testid="tryit-picker-more-props">
                          {propsHidden} more Minecraft blocks: type in the box above to find any of
                          them.
                        </li>
                      )}
                    </ul>
                  )}
                </div>
              </div>
            )}
            {/* The worn slots stand in one column above the hotbar, so the two never overlap
                at any width (B1181). */}
            <div
              data-testid="tryit-hand-row"
              className="absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-1"
            >
              {area !== null && <WornSlots area={area} onChanged={rerender} held={held1} />}
              <ol
                aria-label="Hotbar"
                data-testid="tryit-hotbar"
                className="flex gap-1 rounded bg-panel/90 p-1"
              >
                {slots.map((thing, index) => (
                  <li key={`${index}-${thing?.id ?? ''}`}>
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-pressed={index === selected}
                      aria-label={`Slot ${index + 1}: ${thing?.name ?? 'empty'}`}
                      title={thing === null ? `Slot ${index + 1}: empty` : thing.name}
                      data-testid={`tryit-slot-${index + 1}`}
                      data-thing={thing?.id ?? ''}
                      className={`grid size-10 cursor-pointer place-items-center rounded border ${index === selected ? 'border-accent' : 'border-border'} bg-bg`}
                      onMouseDown={(event) => event.stopPropagation()}
                      onClick={() => {
                        useTryItStore.getState().select(index);
                        wrapperRef.current?.focus({ preventScroll: true });
                      }}
                    >
                      <ThingIcon thing={thing} {...pictureProps} />
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </div>
          <p className="truncate border-t border-border px-2 py-1 text-xs text-muted" aria-hidden>
            Holding {held1?.name ?? 'nothing'}
            {held1?.kind === 'prop' ? ' (for looks only)' : ''}
            {heldRedstone ? ' (works as in Minecraft)' : ''}. Click the picture to look with the
            mouse; Esc frees it.
          </p>
        </div>
        <aside
          aria-label="Try it tools"
          className="flex min-h-0 min-w-0 flex-col gap-2 overflow-y-auto overflow-x-hidden break-words border-l border-border p-2 text-sm"
        >
          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              data-testid="tryit-picker-open"
              onClick={() => setPickerOpen(true)}
            >
              <Hand size={14} aria-hidden />
              Choose…
            </Button>
            {SIM_TOOLS.map((tool) => (
              <Button
                key={tool.id}
                type="button"
                data-testid={`tryit-tool-${tool.id}`}
                title={TOOL_TITLES[tool.id]}
                onClick={() => useTool(tool.id)}
              >
                {tool.label}
              </Button>
            ))}
            {pluginToolList.map((tool) => (
              <Button
                key={`plugin:${tool.id}`}
                type="button"
                data-testid={`tryit-plugin-tool-${tool.id}`}
                data-plugin={tool.pluginId}
                title={`${tool.name}, from ${tool.pluginName}`}
                aria-label={`${tool.name}, from ${tool.pluginName}`}
                disabled={pluginToolBusy !== null}
                onClick={() => applyPluginTool(tool)}
              >
                {tool.picture === undefined ? (
                  <Puzzle size={14} aria-hidden data-testid="tryit-plugin-tool-standin" />
                ) : (
                  <img
                    src={tool.picture}
                    alt=""
                    width={14}
                    height={14}
                    style={{ imageRendering: 'pixelated' }}
                  />
                )}
                {tool.name}
              </Button>
            ))}
            <Button
              type="button"
              data-testid="tryit-take-picture"
              title="Save the view as a picture for your Modrinth page (K)"
              disabled={area === null || picture.busy}
              onClick={() => picture.take()}
            >
              <Camera size={14} aria-hidden />
              {TAKE_PICTURE_LABEL}
            </Button>
            <Button
              type="button"
              data-testid="tryit-clear"
              onClick={() => area?.act({ type: 'clear' })}
            >
              Clear the area
            </Button>
          </div>
          {area !== null && (
            <Blocks2Panel
              area={area}
              onOpenChat={() => setChat({ start: '/' })}
              onChanged={rerender}
            />
          )}
          <fieldset className="flex flex-col gap-1 rounded border border-border p-1">
            <legend className="px-1 text-xs text-muted">Ground</legend>
            <span data-testid="tryit-ground-current" data-ground={area?.ground ?? 'grid'}>
              {area?.groundDescription ?? 'Grid'}
            </span>
            <div>
              <Button
                data-testid="tryit-ground-change"
                disabled={area === null}
                onClick={() => setGroundsOpen(area?.ground ?? 'grid')}
              >
                Change ground…
              </Button>
            </div>
            {generated.panel}
            {area !== null && <TravelBar area={area} onChanged={rerender} />}
            {vanilla === null && area !== null && area.ground !== 'grid' && (
              <p className="text-xs text-muted" data-testid="tryit-ground-no-vanilla">
                {NO_VANILLA_GROUND_TEXT}{' '}
                {props.onSetUpVanilla !== undefined && (
                  <button
                    type="button"
                    className="cursor-pointer text-accent underline"
                    onClick={props.onSetUpVanilla}
                  >
                    Set it up
                  </button>
                )}
              </p>
            )}
          </fieldset>
          {area !== null && (area.redstone.count > 0 || heldRedstone) && (
            <RedstoneBar
              parts={area.redstone.count}
              signalStrength={signalStrength}
              onSignalStrength={(on) => useTryItStore.getState().setSignalStrength(on)}
              pointed={pointedPart}
            />
          )}
          <fieldset className="flex flex-wrap items-center gap-1 rounded border border-border p-1">
            <legend className="px-1 text-xs text-muted">Clock</legend>
            <Button
              type="button"
              data-testid="tryit-clock-pause"
              aria-pressed={area?.clock.paused ?? false}
              onClick={() => run({ type: 'pause' })}
            >
              {area?.clock.paused === true ? (
                <Play size={14} aria-hidden />
              ) : (
                <Pause size={14} aria-hidden />
              )}
              {area?.clock.paused === true ? 'Go on' : 'Pause'}
            </Button>
            <Button
              type="button"
              data-testid="tryit-clock-step"
              disabled={area?.clock.paused !== true}
              title="Move the paused clock on by one game tick (a twentieth of a second)"
              onClick={() => run({ type: 'step' })}
            >
              <StepForward size={14} aria-hidden />
              {STEP_ONE_TICK_LABEL}
            </Button>
            <label className="flex items-center gap-1">
              Speed
              <select
                data-testid="tryit-clock-speed"
                className="min-h-[28px] rounded border border-border bg-bg px-1"
                value={area?.clock.speed ?? 1}
                onChange={(event) => {
                  area?.clock.setSpeed(Number(event.target.value));
                  rerender();
                }}
              >
                {CLOCK_SPEEDS.map((speed) => (
                  <option key={speed} value={speed}>
                    {speed === 1 ? 'Normal' : `${speed}×`}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>
          {skies.length > 0 && (
            <label
              className="flex items-center gap-1"
              title="The sky colour and light of a dimension type of yours: its ambient light, and no sky light where it has none; no sun, moon or clouds in the preview"
            >
              Sky
              <select
                data-testid="tryit-sky"
                data-sky={sky?.hex ?? ''}
                className="min-h-[28px] min-w-0 flex-1 rounded border border-border bg-bg px-1"
                value={sky === null ? '' : sky.dimension}
                onChange={(event) => setSkyChoice(event.target.value)}
              >
                <option value="">The preview's own</option>
                {skies.map((one) => (
                  <option key={one.dimension} value={one.dimension}>
                    {one.name}'s sky
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              className="size-[24px] shrink-0"
              data-testid="tryit-smaller"
              checked={smaller}
              onChange={(event) => useTryItStore.getState().setSmaller(event.target.checked)}
            />
            Smaller picture (faster)
          </label>
          {area !== null && <LightPanel area={area} onChanged={rerender} />}
          {area !== null && <SoundsPanel area={area} onChanged={rerender} />}
          {area !== null && (
            <VehiclePanel
              vehicles={area.source.vehicles}
              pointed={(() => {
                const at = pointed();
                return at?.kind === 'vehicle' ? at.vehicle.id : null;
              })()}
              onGetIn={(id) => {
                area.source.vehicles.getIn(id);
                rerender();
                wrapperRef.current?.focus({ preventScroll: true });
              }}
              onGetOut={() => {
                area.source.vehicles.getOut();
                rerender();
                wrapperRef.current?.focus({ preventScroll: true });
              }}
              onFillTank={(id) => {
                area.source.vehicles.fillTank(id);
                rerender();
              }}
              onRepair={(id) => {
                area.source.vehicles.repairFully(id);
                rerender();
              }}
            />
          )}
          <section aria-label={YOUR_ITEMS_TITLE} className="flex flex-col gap-1">
            <h3 className="font-medium">{YOUR_ITEMS_TITLE}</h3>
            {inventory.length === 0 ? (
              <p data-testid="tryit-inventory-empty" className="text-xs text-muted">
                Nothing yet. Rules that give you items fill this row.
              </p>
            ) : (
              <ol data-testid="tryit-inventory" className="flex flex-wrap gap-1">
                {inventory.map((slot) => (
                  <li
                    key={slot.index}
                    data-testid="tryit-inventory-slot"
                    data-item={slot.thing.id}
                    data-count={slot.count}
                    title={`${slot.count} ${slot.thing.name}`}
                    className="relative grid size-9 place-items-center rounded border border-border bg-bg"
                  >
                    <ThingIcon thing={slot.thing} {...pictureProps} />
                    <span className="sr-only">{`${slot.count} ${slot.thing.name}`}</span>
                    <span
                      aria-hidden
                      className="absolute right-0.5 bottom-0 text-xs font-medium text-text"
                    >
                      {slot.count}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <WhatHappened
            entries={area?.whatHappened ?? []}
            project={project}
            onOpen={props.onOpenElement ?? openElement}
            runEveryTime={area?.runEveryTime ?? false}
            onRunEveryTime={(on) => area?.setRunEveryTime(on)}
          />
          <details data-testid="tryit-keys" open>
            <summary className="flex min-h-[28px] cursor-pointer items-center font-medium">
              Keys
            </summary>
            <dl className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-xs">
              {[
                ...TRYIT_KEYS,
                ...(area !== null && area.source.vehicles.types.ids().length > 0
                  ? VEHICLE_KEYS
                  : []),
                ...(area === null ? [] : projectKeyLines(area.source.controls.keys.binds)),
              ].map((entry) => (
                <div key={`${entry.keys}|${entry.does}`} className="contents">
                  <dt className="font-mono break-words">{entry.keys}</dt>
                  <dd>{entry.does}</dd>
                </div>
              ))}
            </dl>
          </details>
        </aside>
        {/* The ground picker covers the picture and the tools: beside the tools the picture alone
            can be very narrow (B405's picker inside it was squeezed to a sliver at 900 px). */}
        {groundsOpen !== null && area !== null && (
          <GroundPicker
            initial={groundsOpen}
            {...(lastQuick === undefined ? {} : { quick: lastQuick })}
            hasChanges={area.hasChanges}
            worlds={worlds}
            {...(props.vanillaBlockIds === undefined ? {} : { blockIds: props.vanillaBlockIds })}
            pictures={
              vanilla === null
                ? null
                : { vanilla: (path: string) => vanilla.readAsset(path).catch(() => null) }
            }
            texturesFolder={area.target.folders.resource.textures}
            generated={
              generated.picker === null || requestedSource === null
                ? generated.picker
                : {
                    ...generated.picker,
                    initial:
                      generated.picker.sources.find((source) => source.key === requestedSource) ??
                      generated.picker.initial,
                  }
            }
            games={pickerGames}
            jigsaws={pickerJigsaws}
            {...(requestedBuilding === undefined ? {} : { initialBuilding: requestedBuilding })}
            onApply={applyGround}
            onClose={() => {
              setGroundsOpen(null);
              setRequestedSource(null);
              setRequestedBuilding(undefined);
              wrapperRef.current?.focus({ preventScroll: true });
            }}
          />
        )}
      </div>
      {readout !== null && <StateReadout readout={readout} />}
    </section>
  );
}
