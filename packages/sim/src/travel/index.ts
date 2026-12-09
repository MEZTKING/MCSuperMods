/**
 * Portals take you there (ADR 0147 D9 as amended by A8, B1169). The source calls
 * {@link PortalTravel.tick} once a tick with the player; a travel the engine asks for goes to the
 * view through `LocalWorldSource.onTravel`, the view makes the destination's land (a window of
 * it, as My world generation does) and calls {@link PortalTravel.arrive}, which builds the exit
 * or finds the surface and puts the player there.
 *
 * As the runtime does it (`PortalFrame`, `PortalLighting`, `PortalTravel`, `ExitPortals`, MSM's
 * own code) and as B1156 measured on both targets (`portals.json`):
 *
 * - A frame lights by its igniter in the hand ({@link PortalTravel.useIgniter}) or by the
 *   `light_portal` action ({@link lightPortalNear}), filling an inside of 2 by 3 to 21 by 21,
 *   corners optional, fire inside allowed. A refused frame is said in one line, and flint and
 *   steel then lights a fire, its own use. The igniter is not worn down (the hotbar stays
 *   creative-like).
 * - Standing in a portal for the survival wait (the portal's `delay_ticks`, else the game rule
 *   `players_nether_portal_default_delay`, plus 1: the 81st tick by default, counting the tick the
 *   player enters) travels; in creative the game travels at once, which the travel bar says.
 * - The destination window is centred on the position scaled by the portal's `travel.scale`, else
 *   the two dimension types' coordinate scales; the player arrives with a 10-tick portal cooldown
 *   and the same yaw, in a 2 by 3 exit of the frame block (`arrival: "portal"`) or on the surface.
 *
 * About right, and said so: where in the window the exit stands (the runtime searches the whole
 * world, Try it only the area), the destination's land (ADR 0119's preview), and leaving a portal
 * forgets the time stood in it at once.
 */
import { type BlockCatalogue, readJsonFile } from '../blocks/catalogue.js';
import { plainEntityName } from '../entities/catalogue.js';
import type { BlockPos, BlockState, Face, SimLog, Vec3 } from '../types.js';
import type { SimWorld } from '../world/sim-world.js';
import { buildExit, placeInExit, surfaceSpot } from './exit.js';
import {
  entryRectangle,
  findPortalFrame,
  PORTAL_MAX_HEIGHT,
  PORTAL_MAX_WIDTH,
  PORTAL_MIN_HEIGHT,
  PORTAL_MIN_WIDTH,
  type PortalAxis,
  type PortalRectangle,
  portalCells,
  portalStep,
  portalUnlit,
} from './frame.js';
import { NO_CORNER, type WorldCorner } from './keep.js';
import {
  DEFAULT_IGNITER,
  filesTagReader,
  frameRuleOf,
  matchesSpec,
  namespacedId,
  type PortalArrival,
  type PortalDef,
  readPortals,
  type TagReader,
} from './portals.js';

export * from './exit.js';
export * from './frame.js';
export * from './keep.js';
export * from './portals.js';

/**
 * Ticks added to the wait before a player travels: the game travels on the 81st tick the player
 * stands in the portal at the default delay of 80, counting the tick it enters (`sim-parity`'s
 * `portal_travel_after_the_wait`, B1179; B1156's TQ7 read 82 with a count that began a tick early).
 */
export const PORTAL_WAIT_EXTRA = 1;

/** The survival wait the preview uses when the target does not give the game rule's default. */
export const FALLBACK_PORTAL_DELAY = 80;

/** The portal cooldown on arrival when the portal gives none (B1156, both targets). */
export const ARRIVAL_COOLDOWN_TICKS = 10;

/** The dimension an area is in before any travel. */
export const HOME_DIMENSION = 'minecraft:overworld';

/** Where a portal takes the player. */
export interface TravelRequest {
  /** The destination dimension's id. */
  readonly dimension: string;
  /** The dimension travelled from. */
  readonly from: string;
  /** Where in the destination, in world blocks (the position scaled, A8). */
  readonly centre: Vec3;
  /** `portal` builds an exit portal, `surface` puts the player on the surface. */
  readonly arrival: PortalArrival;
  /** The portal block travelled through. */
  readonly portal: string;
  /** Its name in plain words. */
  readonly portalName: string;
  /** The entry portal's axis (an exit is built on it first). */
  readonly axis: PortalAxis;
  /** The block exits are built of; absent for a tag frame without one. */
  readonly frameBlock?: string;
  /** Ticks after arrival before a portal takes the player again. */
  readonly cooldownTicks: number;
  /** What coordinates were multiplied by. */
  readonly factor: number;
}

/** What portal travel sees of the player in one tick. */
export interface TravelInput {
  /** The current tick. */
  readonly now: number;
  /** Where the player's feet are. */
  readonly position: Vec3;
  /** The portal block the player stands in, if any. */
  readonly inPortal: string | undefined;
}

/** What portal travel works with (the source's world, catalogue, player and log). */
export interface TravelHost {
  readonly world: SimWorld;
  /** The block catalogue now (it is made again when the project's files change). */
  catalogue(): BlockCatalogue;
  readonly player: { readonly position: Vec3; teleport(position: Vec3): void };
  readonly log: SimLog;
  /** Tags the project's files do not define (vanilla's, from the jar). */
  readonly tags?: TagReader;
  /** The game rule `players_nether_portal_default_delay`'s default, when the target gives it. */
  defaultDelay?(): number | undefined;
  /** A dimension's coordinate scale (its dimension type's `coordinate_scale`), when known. */
  coordinateScale?(dimension: string): number | undefined;
}

/** A player waiting in a portal. */
export interface TravelWaiting {
  readonly portal: string;
  readonly portalName: string;
  /** Ticks stood so far. */
  readonly ticks: number;
  /** Ticks before travel. */
  readonly needed: number;
}

/** What a right click with an igniter did. */
export type IgniterResult =
  | { readonly kind: 'lit'; readonly portal: PortalDef; readonly frame: PortalRectangle }
  | { readonly kind: 'refused'; readonly portal: PortalDef; readonly why: string }
  | { readonly kind: 'none' };

const DIRECTIONS: readonly BlockPos[] = Object.freeze([
  { x: 0, y: -1, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: 0, z: -1 },
  { x: 0, y: 0, z: 1 },
  { x: -1, y: 0, z: 0 },
  { x: 1, y: 0, z: 0 },
]);

const FACE_STEP: Readonly<Record<Face, BlockPos>> = Object.freeze({
  down: { x: 0, y: -1, z: 0 },
  up: { x: 0, y: 1, z: 0 },
  north: { x: 0, y: 0, z: -1 },
  south: { x: 0, y: 0, z: 1 },
  west: { x: -1, y: 0, z: 0 },
  east: { x: 1, y: 0, z: 0 },
});

const add = (a: BlockPos, b: BlockPos): BlockPos => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });

/** A portal block's state on an axis, through the catalogue when it knows the block. */
export function portalState(catalogue: BlockCatalogue, id: string, axis: PortalAxis): BlockState {
  const state = { name: id, properties: { axis } };
  return catalogue.normalise(state) ?? state;
}

/** Fills a frame's inside with its portal. */
export function lightFrame(
  world: SimWorld,
  catalogue: BlockCatalogue,
  portal: PortalDef,
  frame: PortalRectangle,
): void {
  const state = portalState(catalogue, portal.id, frame.axis);
  for (const pos of portalCells(frame)) world.set(pos, state);
}

/** The words of a dimension: `the Nether`, `Sky Realm`. */
export function dimensionWords(id: string): string {
  const named = namespacedId(id);
  if (named === 'minecraft:overworld') return 'the Overworld';
  if (named === 'minecraft:the_nether') return 'the Nether';
  if (named === 'minecraft:the_end') return 'the End';
  return plainEntityName(named);
}

const isPortalOf =
  (portal: PortalDef) =>
  (state: BlockState | null): boolean =>
    state?.name === portal.id;

/**
 * The `light_portal` action (ADR 0077 D3 (b)): lights `portalId`'s empty frame at `at` or, failing
 * that, at the first of its six neighbours that is inside one. `unknown` when the id is not a
 * portal of the project; `none` when no frame lit.
 */
export function lightPortalNear(
  world: SimWorld,
  catalogue: BlockCatalogue,
  portalId: string,
  at: BlockPos,
  tags: TagReader = filesTagReader(catalogue.sourceFiles, catalogue.target.folders.data.tags),
):
  | { readonly kind: 'lit'; readonly portal: PortalDef; readonly frame: PortalRectangle }
  | { readonly kind: 'none'; readonly portal: PortalDef }
  | { readonly kind: 'unknown' } {
  const portal = readPortals(catalogue).find(
    (def) => !def.vanilla && def.id === namespacedId(portalId),
  );
  if (portal === undefined) return { kind: 'unknown' };
  const rule = frameRuleOf(portal, tags);
  for (const pos of [at, ...DIRECTIONS.map((step) => add(at, step))]) {
    const frame = findPortalFrame(world, pos, rule);
    if (frame !== undefined && portalUnlit(world, frame, isPortalOf(portal))) {
      lightFrame(world, catalogue, portal, frame);
      return { kind: 'lit', portal, frame };
    }
  }
  return { kind: 'none', portal };
}

/** Why a frame around `inside` did not light, in plain words (the axis that got furthest). */
export function frameProblem(
  world: SimWorld,
  inside: BlockPos,
  portal: PortalDef,
  tags: TagReader,
): string {
  const rule = frameRuleOf(portal, tags);
  const sizes = `it must be ${PORTAL_MIN_WIDTH} to ${PORTAL_MAX_WIDTH} wide and ${PORTAL_MIN_HEIGHT} to ${PORTAL_MAX_HEIGHT} high inside`;
  if (!rule.isEmpty(world.get(inside))) return 'something stands where the portal would be';
  let best: { stage: number; why: string } = {
    stage: -1,
    why: `the frame is not closed (${sizes})`,
  };
  for (const axis of ['x', 'z'] as const) {
    const found = diagnose(world, inside, axis, rule.isFrame, rule.isEmpty, sizes);
    if (found.stage > best.stage) best = found;
  }
  return best.why;
}

/** The furthest step of the frame search on one axis and what stopped it. */
function diagnose(
  world: SimWorld,
  inside: BlockPos,
  axis: PortalAxis,
  isFrame: (state: BlockState | null) => boolean,
  isEmpty: (state: BlockState | null) => boolean,
  sizes: string,
): { stage: number; why: string } {
  const at = (pos: BlockPos): BlockState | null => world.get(pos);
  let down = 1;
  while (isEmpty(at({ ...inside, y: inside.y - down })) && down < PORTAL_MAX_HEIGHT) down += 1;
  if (!isFrame(at({ ...inside, y: inside.y - down }))) {
    return { stage: 0, why: `the frame has no bottom under the inside (${sizes})` };
  }
  const bottom = { ...inside, y: inside.y - down + 1 };
  let back = 0;
  while (isEmpty(at(portalStep(bottom, axis, -(back + 1)))) && back < PORTAL_MAX_WIDTH) back += 1;
  if (!isFrame(at(portalStep(bottom, axis, -(back + 1))))) {
    return back >= PORTAL_MAX_WIDTH
      ? { stage: 2, why: `the inside is wider than ${PORTAL_MAX_WIDTH} blocks` }
      : { stage: 1, why: `a side of the frame is missing (${sizes})` };
  }
  const min = portalStep(bottom, axis, -back);
  let width = 1;
  while (isEmpty(at(portalStep(min, axis, width))) && width <= PORTAL_MAX_WIDTH) width += 1;
  if (width > PORTAL_MAX_WIDTH) {
    return { stage: 2, why: `the inside is wider than ${PORTAL_MAX_WIDTH} blocks` };
  }
  if (!isFrame(at(portalStep(min, axis, width)))) {
    return { stage: 1, why: `a side of the frame is missing (${sizes})` };
  }
  if (width < PORTAL_MIN_WIDTH) {
    return { stage: 3, why: `the inside is narrower than ${PORTAL_MIN_WIDTH} blocks` };
  }
  for (let i = 0; i < width; i += 1) {
    if (!isFrame(at(portalStep(min, axis, i, -1)))) {
      return { stage: 3, why: 'the bottom of the frame has a gap' };
    }
  }
  for (let height = 0; ; height += 1) {
    const row = portalStep(min, axis, 0, height);
    let full = true;
    for (let i = 0; i < width; i += 1) if (!isFrame(at(portalStep(row, axis, i)))) full = false;
    if (full) {
      return height < PORTAL_MIN_HEIGHT
        ? { stage: 4, why: `the inside is lower than ${PORTAL_MIN_HEIGHT} blocks` }
        : { stage: 4, why: `the frame is not closed (${sizes})` };
    }
    if (height >= PORTAL_MAX_HEIGHT) {
      return { stage: 4, why: `the inside is higher than ${PORTAL_MAX_HEIGHT} blocks` };
    }
    if (!isFrame(at(portalStep(row, axis, -1))) || !isFrame(at(portalStep(row, axis, width)))) {
      return { stage: 4, why: 'a side of the frame has a gap' };
    }
    for (let i = 0; i < width; i += 1) {
      if (!isEmpty(at(portalStep(row, axis, i)))) {
        return { stage: 4, why: 'a block stands inside the frame' };
      }
    }
  }
}

/** Portal travel: lighting frames, the wait in a portal, and arriving. */
export class PortalTravel {
  private host: TravelHost | undefined;
  private hereNow = HOME_DIMENSION;
  private cornerNow: WorldCorner = NO_CORNER;
  private standing: { portal: PortalDef; ticks: number; needed: number } | null = null;
  private cooldownLeft = 0;
  private outside: Vec3 | undefined;
  private versionNow = 0;
  private readonly listeners = new Set<() => void>();
  private readonly said = new Set<string>();
  private cache: {
    readonly catalogue: BlockCatalogue;
    readonly portals: readonly PortalDef[];
    readonly tags: TagReader;
  } | null = null;

  /** Gives travel the source's world, catalogue, player and log; without them nothing travels. */
  attach(host: TravelHost | undefined): void {
    this.host = host;
    this.cache = null;
    this.changed();
  }

  /** Whether a host is attached. */
  get attached(): boolean {
    return this.host !== undefined;
  }

  /** The dimension the area is a window of. */
  get dimension(): string {
    return this.hereNow;
  }

  /** Where the area's (0, 0, 0) lies in that dimension. */
  get corner(): WorldCorner {
    return this.cornerNow;
  }

  /** Says which dimension the area is in now, and where its corner lies (the view, after a ground). */
  setPlace(dimension: string, corner: WorldCorner = NO_CORNER): void {
    this.hereNow = namespacedId(dimension);
    this.cornerNow = corner;
    this.changed();
  }

  /** The player waiting in a portal, or `null`. */
  get waiting(): TravelWaiting | null {
    const standing = this.standing;
    return standing === null
      ? null
      : {
          portal: standing.portal.id,
          portalName: standing.portal.displayName,
          ticks: standing.ticks,
          needed: standing.needed,
        };
  }

  /** Where the player last stood outside a portal (feet), if known. */
  get lastOutside(): Vec3 | undefined {
    return this.outside;
  }

  /** Ticks before a portal takes the player again. */
  get cooldown(): number {
    return this.cooldownLeft;
  }

  /** Sets the portal cooldown (after **Back**, as after an arrival). */
  setCooldown(ticks: number): void {
    this.cooldownLeft = Math.max(0, Math.floor(ticks));
  }

  /** Counts every change the travel bar shows. */
  get version(): number {
    return this.versionNow;
  }

  /** Listens for changes the travel bar shows; returns a function that stops it. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private changed(): void {
    this.versionNow += 1;
    for (const listener of [...this.listeners]) listener();
  }

  /** The portals of the files now, project ones first, then vanilla's Nether portal. */
  portals(): readonly PortalDef[] {
    return this.known()?.portals ?? [];
  }

  private known(): { portals: readonly PortalDef[]; tags: TagReader } | null {
    const host = this.host;
    if (host === undefined) return null;
    const catalogue = host.catalogue();
    if (this.cache?.catalogue !== catalogue) {
      this.cache = {
        catalogue,
        portals: readPortals(catalogue),
        tags: filesTagReader(catalogue.sourceFiles, catalogue.target.folders.data.tags, host.tags),
      };
    }
    return this.cache;
  }

  /** One tick; returns a travel to make now, or `undefined`. */
  tick(input: TravelInput): TravelRequest | undefined {
    if (this.cooldownLeft > 0) this.cooldownLeft -= 1;
    const known = this.known();
    const host = this.host;
    if (known === null || host === undefined) return undefined;
    const portal =
      input.inPortal === undefined
        ? undefined
        : known.portals.find((def) => def.id === input.inPortal);
    if (portal === undefined) {
      this.outside = input.position;
      if (this.standing !== null) {
        this.standing = null;
        this.changed();
      }
      return undefined;
    }
    // As vanilla's `setAsInsidePortal`: on cooldown, standing in a portal sets the cooldown again,
    // so a player who arrived in the exit steps out before it counts.
    if (this.cooldownLeft > 0) {
      this.cooldownLeft = ARRIVAL_COOLDOWN_TICKS;
      return undefined;
    }
    if (this.standing?.portal.id !== portal.id) {
      this.standing = { portal, ticks: 0, needed: this.waitOf(portal) + PORTAL_WAIT_EXTRA };
      this.changed();
    }
    const standing = this.standing;
    standing.ticks += 1;
    if (standing.ticks < standing.needed) return undefined;
    this.standing = null;
    this.changed();
    return this.requestFor(portal, input.position, known.tags);
  }

  /** The survival wait of a portal: its `delay_ticks`, else the game rule's default. */
  private waitOf(portal: PortalDef): number {
    if (portal.delayTicks !== undefined) return portal.delayTicks;
    const delay = this.host?.defaultDelay?.();
    if (delay !== undefined) return delay;
    this.sayOnce(
      'wait',
      `The portal wait is not known for this version; the preview waits ${FALLBACK_PORTAL_DELAY + PORTAL_WAIT_EXTRA} ticks.`,
    );
    return FALLBACK_PORTAL_DELAY;
  }

  private sayOnce(key: string, line: string): void {
    if (this.said.has(key)) return;
    this.said.add(key);
    this.host?.log.info(line);
  }

  /** The travel through `portal` from where the player stands. */
  private requestFor(portal: PortalDef, position: Vec3, tags: TagReader): TravelRequest {
    const host = this.host as TravelHost;
    const from = this.hereNow;
    const to = from === portal.destination ? portal.returnTo : portal.destination;
    const factor = this.factor(portal, from, to);
    const corner = this.cornerNow;
    const feet = {
      x: Math.floor(position.x),
      y: Math.floor(position.y),
      z: Math.floor(position.z),
    };
    const entry = entryRectangle(host.world, feet, frameRuleOf(portal, tags), isPortalOf(portal));
    return Object.freeze({
      dimension: to,
      from,
      centre: {
        x: Math.floor((position.x + corner.x) * factor),
        y: Math.floor(position.y + corner.y),
        z: Math.floor((position.z + corner.z) * factor),
      },
      arrival: portal.arrival,
      portal: portal.id,
      portalName: portal.displayName,
      axis: entry.axis,
      ...(portal.frameBlock === undefined ? {} : { frameBlock: portal.frameBlock }),
      cooldownTicks: portal.cooldownTicks ?? ARRIVAL_COOLDOWN_TICKS,
      factor,
    });
  }

  /**
   * What coordinates are multiplied by (the runtime's `PortalTravel.factor`): with
   * `travel.scale`, `1 / scale` from `return_to` to `destination` and `scale` back; otherwise the
   * two dimension types' coordinate scales, from over to.
   */
  factor(portal: PortalDef, from: string, to: string): number {
    if (portal.scale !== undefined) {
      if (from === portal.returnTo && to === portal.destination) return 1 / portal.scale;
      if (from === portal.destination && to === portal.returnTo) return portal.scale;
    }
    const fromScale = this.host?.coordinateScale?.(from);
    const toScale = this.host?.coordinateScale?.(to);
    if (fromScale === undefined || toScale === undefined || toScale <= 0) {
      this.sayOnce(
        `scale ${from} ${to}`,
        `How far ${dimensionWords(to)} lies from ${dimensionWords(from)} is not known here; the window is not scaled.`,
      );
      return 1;
    }
    return fromScale / toScale;
  }

  /** Forgets the time stood in a portal (a new ground). */
  clear(): void {
    if (this.standing === null) return;
    this.standing = null;
    this.changed();
  }

  /**
   * A right click with `item` against the face `face` of the block at `pos` (the runtime's igniter
   * callback): lights the first portal whose igniter it is and whose empty, unlit frame holds the
   * block beside the face. A refused frame is said in one line; then flint and steel lights a fire
   * there, its own use. Returns `true` when the click was taken (a frame lit, or a fire).
   */
  useIgniter(use: { readonly pos: BlockPos; readonly face: Face; readonly item: string }): boolean {
    const result = this.ignite(use);
    if (result.kind === 'lit') return true;
    const item = namespacedId(use.item);
    if (item !== DEFAULT_IGNITER || this.host === undefined) return false;
    // Flint and steel's own use: a fire on the block beside the face.
    const host = this.host;
    const inside = add(use.pos, FACE_STEP[use.face]);
    if (host.world.inBounds(inside) && host.world.get(inside) === null) {
      const catalogue = host.catalogue();
      const fire = { name: 'minecraft:fire', properties: {} };
      host.world.set(inside, catalogue.normalise(fire) ?? fire);
    }
    return true;
  }

  /** {@link useIgniter} without flint and steel's own use. */
  ignite(use: {
    readonly pos: BlockPos;
    readonly face: Face;
    readonly item: string;
  }): IgniterResult {
    const known = this.known();
    const host = this.host;
    if (known === null || host === undefined) return { kind: 'none' };
    const world = host.world;
    const catalogue = host.catalogue();
    const inside = add(use.pos, FACE_STEP[use.face]);
    const item = namespacedId(use.item);
    for (const portal of known.portals) {
      if (portal.igniter === null) continue;
      if (matchesSpec(portal.igniter, item, 'item', known.tags) !== true) continue;
      const rule = frameRuleOf(portal, known.tags);
      const frame = findPortalFrame(world, inside, rule);
      if (frame === undefined || !portalUnlit(world, frame, isPortalOf(portal))) continue;
      lightFrame(world, catalogue, portal, frame);
      host.log.info(`You lit ${portal.displayName} (${frame.width} by ${frame.height}).`);
      return { kind: 'lit', portal, frame };
    }
    // Nothing lit: say why when the click was on a portal's frame (the one the item lights first).
    const clicked = world.get(use.pos);
    const lights = (portal: PortalDef): boolean =>
      portal.igniter !== null && matchesSpec(portal.igniter, item, 'item', known.tags) === true;
    const framed = known.portals.filter((portal) =>
      frameRuleOf(portal, known.tags).isFrame(clicked),
    );
    const portal = framed.find(lights) ?? framed[0];
    if (portal === undefined) return { kind: 'none' };
    const why = lights(portal)
      ? frameProblem(world, inside, portal, known.tags)
      : portal.igniter === null
        ? 'it is lit only by its light_portal action'
        : `it is lit with ${this.itemWords(portal.igniter, catalogue)}`;
    host.log.info(`${portal.displayName} did not light: ${why}.`);
    return { kind: 'refused', portal, why };
  }

  private itemWords(spec: string, catalogue: BlockCatalogue): string {
    if (spec.startsWith('#')) return `an item of ${spec}`;
    const named = namespacedId(spec);
    const colon = named.indexOf(':');
    const namespace = named.slice(0, colon);
    const lang = readJsonFile(
      catalogue.sourceFiles,
      `assets/${namespace}/${catalogue.target.folders.resource.lang}/en_us.json`,
    );
    const name =
      typeof lang === 'object' && lang !== null && !Array.isArray(lang)
        ? lang[`item.${namespace}.${named.slice(colon + 1).replaceAll('/', '.')}`]
        : undefined;
    return typeof name === 'string' && name !== '' ? name : plainEntityName(named);
  }

  /**
   * Puts the player into the destination once its land is in the area, a window whose corner is
   * `corner`: the surface of the target's column for `arrival: "surface"` (or a portal without a
   * frame block), else a new exit portal of the frame block. Starts the portal cooldown. Returns
   * where the player now stands, or `undefined` without a host.
   */
  arrive(request: TravelRequest, corner: WorldCorner): Vec3 | undefined {
    const host = this.host;
    if (host === undefined) return undefined;
    const world = host.world;
    const catalogue = host.catalogue();
    this.hereNow = namespacedId(request.dimension);
    this.cornerNow = corner;
    const clamp = (value: number, max: number): number => Math.max(0, Math.min(max, value));
    const target = {
      x: clamp(Math.floor(request.centre.x - corner.x), world.sizeX - 1),
      y: clamp(Math.floor(request.centre.y - corner.y), world.sizeY - 1),
      z: clamp(Math.floor(request.centre.z - corner.z), world.sizeZ - 1),
    };
    const frameBlock = request.frameBlock;
    let at: Vec3 | undefined;
    if (request.arrival === 'surface' || frameBlock === undefined) {
      at = surfaceSpot(world, catalogue, target.x, target.z);
    }
    let built: PortalRectangle | undefined;
    if (at === undefined && frameBlock !== undefined) {
      const frame = { name: frameBlock, properties: {} };
      built = buildExit(world, catalogue, target, request.axis, {
        frame: catalogue.normalise(frame) ?? frame,
        portal: (axis) => portalState(catalogue, request.portal, axis),
      });
      at = placeInExit(built);
    }
    at ??= { x: target.x + 0.5, y: target.y, z: target.z + 0.5 };
    host.player.teleport(at);
    this.cooldownLeft = request.cooldownTicks;
    this.standing = null;
    this.outside = undefined;
    host.log.info(
      built === undefined
        ? `You travelled through ${request.portalName} to ${dimensionWords(request.dimension)} and stand on its ground.`
        : `You travelled through ${request.portalName} to ${dimensionWords(request.dimension)}; its exit portal was built where you arrived.`,
    );
    this.changed();
    return at;
  }
}
