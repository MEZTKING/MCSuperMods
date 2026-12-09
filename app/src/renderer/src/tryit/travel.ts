/**
 * Portal travel in the view (ADR 0147 D9 as amended by A8, B1169). The simulation lights frames
 * and counts the wait in a portal (`@msm/sim` `travel/`); this module does the view's half:
 *
 * - {@link followTravel} gives the source's portal travel its host (the world, the catalogue,
 *   vanilla's block tags, the game rule's default wait and the dimensions' coordinate scales from
 *   the project's files and the jar's), and says which dimension the area is a window of.
 * - A travel makes the destination's land as My world generation makes it, centred on the
 *   position scaled by the coordinate scales: a project dimension, a design's or preset's
 *   dimension, vanilla's Nether and End when the jar is set up. Then the player arrives in an exit
 *   portal or on the surface. A destination with no land to make says why.
 * - The area left is kept once (its blocks, their own data and where the player stood); **Back**,
 *   or a portal back to that dimension, gives the same blocks back. Mobs are not kept.
 *
 * Part of the lazy Try it chunk.
 */
import type { Json } from '@msm/plugin-api';
import {
  ARRIVAL_COOLDOWN_TICKS,
  dimensionWords,
  type GroundKind,
  type KeptBlocks,
  keepBlocks,
  NO_CORNER,
  namespacedId,
  restoreBlocks,
  type TravelRequest,
  type Vec3,
  type WorldCorner,
} from '@msm/sim';
import { createVanillaDataReader, type VanillaLookup } from '../liveviews/vanilla-data';
import type { TerrainSource } from '../terrain/client';
import type { GeneratedSourceChoice } from './grounds';
import type { TryItArea } from './session-source';

/** The view's My world generation, for making a destination's land (`useGeneratedGround`). */
export interface TravelLand {
  /** The worlds the picker offers. */
  readonly sources: readonly GeneratedSourceChoice[];
  /** The seed as typed in the picker. */
  readonly seed: string;
  apply(
    choice: {
      readonly kind: 'generated';
      readonly world: GeneratedSourceChoice;
      readonly seed: string;
      readonly centre: { readonly x: number; readonly z: number };
    },
    progress: (text: string) => void,
  ): Promise<void>;
}

/** Options of {@link followTravel}. */
export interface FollowTravelOptions {
  /**
   * The view's land maker, when it has one. Without it a travel uses the terrain link the area's
   * own generated ground last used (`TryItArea.requestGeneratedWindow`).
   */
  readonly land?: () => TravelLand | null;
  /** Vanilla's data files (tests); default: the jar's cache through the preload bridge. */
  readonly vanilla?: VanillaLookup | null;
  /** How long a destination's land may take, in milliseconds (default 60 s). */
  readonly landTimeoutMs?: number;
}

/** What the travel bar shows. */
export interface TravelBarState {
  /** `going` while a destination's land is made, `back` while the area left comes back. */
  readonly status: 'idle' | 'going' | 'back';
  /** A line to show: what is being made, or why a travel did not happen. */
  readonly line: string | null;
  /** The dimension the area is a window of now. */
  readonly dimension: string;
  /** The dimension of the area kept to come back to, while away. */
  readonly keptDimension: string | null;
}

/** The area left, kept once. */
interface KeptArea {
  readonly dimension: string;
  readonly kind: GroundKind;
  readonly description: string;
  readonly blocks: KeptBlocks;
  /** Where the player stood (in the entry portal). */
  readonly standAt: Vec3;
  /** The generated land it was a window of, to make again. */
  readonly generated: {
    readonly source: TerrainSource;
    readonly seed: string;
    readonly label: string;
    readonly elementId: string;
  } | null;
}

type JsonRecord = Record<string, unknown>;
const isObject = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** "the Nether" as "The Nether", for the start of a line. */
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const sameSource = (a: TerrainSource, b: TerrainSource): boolean =>
  a.dimension === b.dimension &&
  ('preset' in a ? a.preset : null) === ('preset' in b ? b.preset : null);

const VANILLA_PRESET = 'minecraft:normal';

/**
 * Vanilla's dimension types without sky light (`has_skylight` false), read by name when the jar's
 * files are not there (B1181); the jar's own type wins when it is.
 */
const NO_SKYLIGHT_TYPES: ReadonlySet<string> = new Set([
  'minecraft:the_nether',
  'minecraft:the_end',
]);

/** One area's travel: the host, the area kept and the bar's state. */
class AreaTravel {
  private statusNow: TravelBarState['status'] = 'idle';
  private lineNow: string | null = null;
  private kept: KeptArea | null = null;
  private vanilla: VanillaLookup | null;
  private seen: { kind: GroundKind; window: unknown; dimension: string | null } | null = null;
  private stateNow: TravelBarState | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly stops: (() => void)[] = [];
  private readonly area: TryItArea;
  private readonly options: FollowTravelOptions;

  constructor(area: TryItArea, options: FollowTravelOptions) {
    this.area = area;
    this.options = options;
    this.vanilla = options.vanilla ?? null;
    this.attach();
    this.stops.push(area.source.onTravel((request) => void this.go(request)));
    this.stops.push(area.subscribe(() => this.groundChanged()));
    this.stops.push(
      area.source.travel.onChange(() => {
        this.tellSkylight();
        this.changed();
      }),
    );
    this.groundChanged();
    if (options.vanilla === undefined) this.readVanilla();
  }

  stop(): void {
    for (const stop of this.stops.splice(0)) stop();
    this.area.source.travel.attach(undefined);
    this.listeners.clear();
  }

  get state(): TravelBarState {
    this.stateNow ??= {
      status: this.statusNow,
      line: this.lineNow,
      dimension: this.area.source.travel.dimension,
      keptDimension: this.kept?.dimension ?? null,
    };
    return this.stateNow;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private changed(): void {
    this.stateNow = null;
    for (const listener of [...this.listeners]) listener();
  }

  private set(status: TravelBarState['status'], line: string | null): void {
    this.statusNow = status;
    this.lineNow = line;
    this.changed();
  }

  /** Gives the source's portal travel its host (again after vanilla's files arrive). */
  private attach(): void {
    const { area } = this;
    const source = area.source;
    source.travel.attach({
      world: source.world,
      catalogue: () => source.catalogue,
      player: source.player,
      log: source.log,
      tags: (registry, id) => this.vanillaTag(registry, id, new Set()),
      defaultDelay: () => {
        const value = area.target.gameRules?.defaults?.players_nether_portal_default_delay;
        return typeof value === 'number' ? value : undefined;
      },
      coordinateScale: (dimension) => this.scaleOf(dimension),
    });
  }

  /** Reads vanilla's dimension types, world presets and block and item tags from the jar's cache. */
  private readVanilla(): void {
    if ((globalThis as { msm?: unknown }).msm === undefined) return;
    const data = this.area.target.folders.data;
    const reader = createVanillaDataReader({ mcVersion: this.area.target.mcVersion });
    reader
      .lookup([
        data.dimension_type,
        `${data.worldgen}/world_preset`,
        `${data.tags}/block`,
        `${data.tags}/item`,
      ])
      .then(
        (answer) => {
          if (answer.status !== 'ready') return;
          this.vanilla = answer.lookup;
          this.attach();
          this.tellSkylight();
        },
        () => {
          // Without the jar's files the project's own tags and scales are used.
        },
      );
  }

  /** A vanilla tag's members, tags inside it opened. */
  private vanillaTag(
    registry: 'block' | 'item',
    id: string,
    seen: Set<string>,
  ): readonly string[] | undefined {
    const named = namespacedId(id.replace(/^#/, ''));
    if (this.vanilla === null || seen.has(named)) return undefined;
    seen.add(named);
    const json = this.vanilla(`${this.area.target.folders.data.tags}/${registry}`, named);
    if (!isObject(json) || !Array.isArray(json.values)) return undefined;
    const out: string[] = [];
    for (const value of json.values) {
      const entry =
        typeof value === 'string' ? value : isObject(value) ? String(value.id ?? '') : '';
      if (entry.startsWith('#')) out.push(...(this.vanillaTag(registry, entry, seen) ?? []));
      else if (entry !== '') out.push(namespacedId(entry));
    }
    return out;
  }

  /** A project file's JSON by registry folder and id, or `undefined`. */
  private projectJson(folder: string, id: string): unknown {
    const colon = id.indexOf(':');
    const raw = this.area.files.get(
      `data/${id.slice(0, colon)}/${folder}/${id.slice(colon + 1)}.json`,
    );
    if (raw === undefined) return undefined;
    try {
      return JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)) as Json;
    } catch {
      return undefined;
    }
  }

  /** The world presets of the project, sorted by id. */
  private projectPresets(): string[] {
    const folder = `${this.area.target.folders.data.worldgen}/world_preset`;
    const out: string[] = [];
    for (const path of this.area.files.keys()) {
      const match = /^data\/([^/]+)\/(.+)\.json$/.exec(path);
      if (match === null || !match[2]?.startsWith(`${folder}/`)) continue;
      out.push(`${match[1]}:${match[2].slice(folder.length + 1)}`);
    }
    return out.sort();
  }

  /** A preset's dimension entry: the project's preset, else vanilla's. */
  private presetDimension(preset: string, dimension: string): unknown {
    const folder = `${this.area.target.folders.data.worldgen}/world_preset`;
    const json = this.projectJson(folder, preset) ?? this.vanilla?.(folder, preset);
    return isObject(json) && isObject(json.dimensions) ? json.dimensions[dimension] : undefined;
  }

  /** The land a dimension is made from, or a line saying why there is none. */
  private destination(dimension: string): TerrainSource | string {
    const id = namespacedId(dimension);
    const current = this.area.generated?.spec.source;
    // Inside a design's or preset's world, its own dimension of that name first.
    if (current !== undefined && 'preset' in current) {
      if (this.presetDimension(current.preset, id) !== undefined) {
        return { preset: current.preset, dimension: id };
      }
    }
    if (this.projectJson(this.area.target.folders.data.dimension, id) !== undefined) {
      return { dimension: id };
    }
    for (const preset of this.projectPresets()) {
      if (this.presetDimension(preset, id) !== undefined) return { preset, dimension: id };
    }
    if (id.startsWith('minecraft:')) {
      // Vanilla's: the jar's preset (its land needs the Minecraft folder set up).
      if (this.vanilla === null || this.presetDimension(VANILLA_PRESET, id) !== undefined) {
        return { preset: VANILLA_PRESET, dimension: id };
      }
    }
    return `${capital(dimensionWords(id))} is not a dimension of the project or of Minecraft, so there is no land to travel to.`;
  }

  /** A dimension's coordinate scale (its dimension type's `coordinate_scale`), when known. */
  private scaleOf(dimension: string): number | undefined {
    const id = namespacedId(dimension);
    const where = this.destination(id);
    if (typeof where === 'string') return undefined;
    const json =
      'preset' in where
        ? this.presetDimension(where.preset, id)
        : this.projectJson(this.area.target.folders.data.dimension, id);
    if (!isObject(json)) return undefined;
    let type: unknown = json.type;
    if (typeof type === 'string') {
      const typeId = namespacedId(type);
      const folder = this.area.target.folders.data.dimension_type;
      type = this.projectJson(folder, typeId) ?? this.vanilla?.(folder, typeId);
    }
    if (!isObject(type)) return undefined;
    const scale = type.coordinate_scale;
    return typeof scale === 'number' && scale > 0 ? scale : undefined;
  }

  /**
   * Whether a dimension has sky light (B1181): its dimension type's `has_skylight`, from the
   * project's files or the jar's; without them, vanilla's own types by name (the Nether's and the
   * End's have none). True when nothing says.
   */
  skylightOf(dimension: string): boolean {
    const id = namespacedId(dimension);
    const where = this.destination(id);
    const json =
      typeof where === 'string'
        ? undefined
        : 'preset' in where
          ? this.presetDimension(where.preset, id)
          : this.projectJson(this.area.target.folders.data.dimension, id);
    // A dimension nobody describes (vanilla's without the jar) is taken to use its own-named type.
    let type: unknown = isObject(json) ? json.type : id;
    let typeId: string | null = null;
    if (typeof type === 'string') {
      typeId = namespacedId(type);
      const folder = this.area.target.folders.data.dimension_type;
      type = this.projectJson(folder, typeId) ?? this.vanilla?.(folder, typeId);
    }
    if (isObject(type)) return type.has_skylight !== false;
    return typeId === null || !NO_SKYLIGHT_TYPES.has(typeId);
  }

  /** Tells the area whether the dimension it is a window of now has sky light (B1181). */
  private tellSkylight(): void {
    this.area.setGroundSkylight(this.skylightOf(this.area.source.travel.dimension));
  }

  /** After a ground the user chose: which dimension the area is a window of, and its corner. */
  private groundChanged(): void {
    const { area } = this;
    const window = area.generatedWindow;
    if (this.statusNow !== 'idle') return;
    const dimension = area.groundDimension;
    if (
      this.seen !== null &&
      this.seen.kind === area.ground &&
      this.seen.window === window &&
      this.seen.dimension === dimension
    ) {
      return;
    }
    this.seen = { kind: area.ground, window, dimension };
    const controller = area.generated;
    area.source.travel.setPlace(
      controller !== null ? controller.spec.source.dimension : (dimension ?? 'minecraft:overworld'),
      window === null ? NO_CORNER : { x: window.x0, y: window.y0, z: window.z0 },
    );
  }

  /** Remembers the ground now as the one travel put in, so it is not taken for the user's. */
  private markSeen(): void {
    this.seen = {
      kind: this.area.ground,
      window: this.area.generatedWindow,
      dimension: this.area.groundDimension,
    };
  }

  /** The window's corner now. */
  private cornerNow(): WorldCorner {
    const window = this.area.generatedWindow;
    return window === null ? NO_CORNER : { x: window.x0, y: window.y0, z: window.z0 };
  }

  /** Makes a world's land the ground and waits for all of it. */
  private async makeLand(
    source: TerrainSource,
    centre: { readonly x: number; readonly z: number },
    seed: string | undefined,
    about: { readonly label: string; readonly elementId: string },
  ): Promise<void> {
    const land = this.options.land?.() ?? null;
    const seedNow = seed ?? this.area.generated?.seed ?? land?.seed ?? '0';
    const at = { x: Math.floor(centre.x), z: Math.floor(centre.z) };
    if (land !== null) {
      const world = land.sources.find((one) => sameSource(one.source, source)) ?? {
        key: `travel:${'preset' in source ? source.preset : ''}:${source.dimension}`,
        label: about.label,
        ids: source.dimension,
        elementId: about.elementId,
        source,
      };
      await land.apply({ kind: 'generated', world, seed: seedNow, centre: at }, () => {});
    } else {
      await this.area.requestGeneratedWindow(source, at, { ...about, seed: seedNow });
    }
    await this.landReady();
  }

  /** Resolves when the generated land has every stage in; rejects with its error. */
  private landReady(): Promise<void> {
    const { area } = this;
    return new Promise((resolve, reject) => {
      let stop = (): void => {};
      const timer = setTimeout(() => {
        stop();
        reject(new Error('The land took too long to make.'));
      }, this.options.landTimeoutMs ?? 60_000);
      const check = (): void => {
        const state = area.generated?.state;
        if (state !== undefined && state.status !== 'ready') {
          if (state.status !== 'error' && state.status !== 'needsSetUp') return;
          reject(new Error(state.error ?? 'The land could not be made.'));
        } else {
          resolve();
        }
        clearTimeout(timer);
        stop();
      };
      stop = area.subscribe(check);
      check();
    });
  }

  /** A portal's travel: keep the area once, make the destination's land, arrive. */
  private async go(request: TravelRequest): Promise<void> {
    if (this.statusNow !== 'idle') return;
    const { area } = this;
    const travel = area.source.travel;
    const dimension = namespacedId(request.dimension);
    if (this.kept !== null && dimension === this.kept.dimension) {
      await this.back();
      return;
    }
    const words = dimensionWords(dimension);
    const where = this.destination(dimension);
    if (typeof where === 'string') {
      travel.setCooldown(ARRIVAL_COOLDOWN_TICKS);
      this.set('idle', where);
      return;
    }
    const controller = area.generated;
    const kept: KeptArea = this.kept ?? {
      dimension: travel.dimension,
      kind: area.ground,
      description: area.groundDescription,
      blocks: keepBlocks(area.source.world, travel.corner),
      standAt: area.source.player.position,
      generated:
        controller === null
          ? null
          : {
              source: controller.spec.source,
              seed: controller.seed,
              label: controller.spec.label,
              elementId: controller.spec.elementId,
            },
    };
    const before = { kind: area.ground, window: area.generatedWindow };
    this.set('going', `Making ${words}'s land…`);
    try {
      await this.makeLand(where, request.centre, undefined, {
        label: capital(words),
        elementId: '',
      });
      this.kept = kept;
      const corner = this.cornerNow();
      const empty = area.source.world.blocks()[Symbol.iterator]().next().done === true;
      travel.arrive(request, corner);
      this.markSeen();
      this.set(
        'idle',
        empty
          ? `${capital(words)} has no ground around x ${Math.floor(request.centre.x)}, z ${Math.floor(request.centre.z)}: its land is empty there, so you stand on the area's floor.`
          : null,
      );
    } catch (error) {
      // The land may have come in before it failed: the area left stays kept for Back.
      if (area.ground !== before.kind || area.generatedWindow !== before.window) this.kept = kept;
      this.markSeen();
      travel.setCooldown(ARRIVAL_COOLDOWN_TICKS);
      const why = error instanceof Error ? error.message : String(error);
      const hint =
        this.options.land === undefined
          ? ' Choose My world generation as the ground once; portals then make their land the same way.'
          : '';
      this.set('idle', `Could not travel to ${words}: ${why}${hint}`);
    }
  }

  /** **Back**: the area left comes back with the same blocks, the player where they stood. */
  async back(): Promise<void> {
    const kept = this.kept;
    if (kept === null || this.statusNow !== 'idle') return;
    const { area } = this;
    const words = dimensionWords(kept.dimension);
    this.set('back', `Going back to ${words}…`);
    try {
      if (kept.generated === null) {
        area.loadGround(
          kept.kind,
          kept.blocks.ground,
          kept.description,
          [],
          undefined,
          kept.kind === 'world' ? kept.dimension : undefined,
        );
      } else {
        const { corner, ground } = kept.blocks;
        await this.makeLand(
          kept.generated.source,
          {
            x: corner.x + Math.floor(ground.size.x / 2),
            z: corner.z + Math.floor(ground.size.z / 2),
          },
          kept.generated.seed,
          kept.generated,
        );
      }
      const corner = this.cornerNow();
      const source = area.source;
      restoreBlocks(source.world, kept.blocks, corner, (state) =>
        source.catalogue.normalise(state),
      );
      const from = kept.blocks.corner;
      source.player.teleport({
        x: kept.standAt.x + from.x - corner.x,
        y: kept.standAt.y + from.y - corner.y,
        z: kept.standAt.z + from.z - corner.z,
      });
      source.travel.setPlace(kept.dimension, corner);
      source.travel.setCooldown(ARRIVAL_COOLDOWN_TICKS);
      source.log.info(`You came back to ${words}, its blocks as you left them.`);
      this.kept = null;
      this.markSeen();
      this.set('idle', null);
    } catch (error) {
      this.markSeen();
      const why = error instanceof Error ? error.message : String(error);
      this.set('idle', `Could not go back to ${words}: ${why}`);
    }
  }
}

const follows = new WeakMap<TryItArea, AreaTravel>();

/** The travel the view follows in an area, for the travel bar; `undefined` when not followed. */
export function travelOf(
  area: TryItArea,
): Pick<AreaTravel, 'state' | 'subscribe' | 'back'> | undefined {
  return follows.get(area);
}

/** Follows the area's portal travel; returns a function that stops it. */
export function followTravel(area: TryItArea, options: FollowTravelOptions = {}): () => void {
  follows.get(area)?.stop();
  const travel = new AreaTravel(area, options);
  follows.set(area, travel);
  return () => {
    travel.stop();
    if (follows.get(area) === travel) follows.delete(area);
  };
}
