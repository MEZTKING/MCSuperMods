/**
 * The project's portals as Try it reads them (ADR 0077 D1, ADR 0147 D9): every `msm:block` of
 * type `portal` in the lowered files, with its frame (a block or a `#tag`), the block its exits
 * are built of, its igniter (an item, a `#tag`, or none), where it leads and how it travels; and
 * vanilla's Nether portal of obsidian, lit by flint and steel, after them (the runtime's igniter
 * callback answers before vanilla's fire does).
 *
 * Tags are read from the project's own files (a tag inside a tag too); a tag only Minecraft
 * defines is asked of the host's reader when there is one (vanilla's tags from the jar).
 */
import type { Json, JsonObject } from '@msm/plugin-api';
import type { BlockCatalogue } from '../blocks/catalogue.js';
import { readJsonFile } from '../blocks/catalogue.js';
import type { BlockState, SimFiles } from '../types.js';
import type { FrameRule } from './frame.js';

/** How a portal puts its travellers (ADR 0077 D6). */
export type PortalArrival = 'portal' | 'surface';

/** One portal Try it can light and travel through. */
export interface PortalDef {
  /** The portal block's id. */
  readonly id: string;
  /** Its name in plain words. */
  readonly displayName: string;
  /** The frame: a block id or a `#tag`. */
  readonly frame: string;
  /** The block exits are built of; absent for a tag frame without `frame_block`. */
  readonly frameBlock?: string;
  /** The igniter: an item id or a `#tag`; `null` when only `light_portal` lights it. */
  readonly igniter: string | null;
  /** The dimension it leads to. */
  readonly destination: string;
  /** The dimension it leads back to from {@link destination}. */
  readonly returnTo: string;
  readonly arrival: PortalArrival;
  /** `travel.delay_ticks`, the survival wait; absent: the game rule's default. */
  readonly delayTicks?: number;
  /** `travel.cooldown_ticks`; absent: vanilla's ten ticks (B1156). */
  readonly cooldownTicks?: number;
  /** `travel.scale`, the destination's scale against {@link returnTo}. */
  readonly scale?: number;
  /** True for vanilla's own Nether portal. */
  readonly vanilla: boolean;
}

/** The igniter a portal without `igniter` takes (ADR 0077 D3, the schema's default). */
export const DEFAULT_IGNITER = 'minecraft:flint_and_steel';

/** The dimension a portal without `return_to` leads back to (the schema's default). */
export const DEFAULT_RETURN = 'minecraft:overworld';

/** The fire blocks that may stand inside a frame (`#minecraft:fire`) when its tag is not read. */
export const FIRE_BLOCKS: readonly string[] = Object.freeze([
  'minecraft:fire',
  'minecraft:soul_fire',
]);

/** Vanilla's Nether portal (ADR 0147 D9: "a vanilla Nether portal of obsidian travels the same way"). */
export const NETHER_PORTAL: PortalDef = Object.freeze({
  id: 'minecraft:nether_portal',
  displayName: 'Nether Portal',
  frame: 'minecraft:obsidian',
  frameBlock: 'minecraft:obsidian',
  igniter: DEFAULT_IGNITER,
  destination: 'minecraft:the_nether',
  returnTo: DEFAULT_RETURN,
  arrival: 'portal',
  vanilla: true,
});

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: Json | undefined): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

const whole = (value: Json | undefined, max: number): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max
    ? value
    : undefined;

/** `stone` as `minecraft:stone`; a `#tag` keeps its `#`. */
export function namespacedId(id: string): string {
  const tag = id.startsWith('#');
  const bare = tag ? id.slice(1) : id;
  const named = bare.includes(':') ? bare : `minecraft:${bare}`;
  return tag ? `#${named}` : named;
}

/** Reads a tag's members: `undefined` when no file the reader sees defines it. */
export type TagReader = (registry: 'block' | 'item', id: string) => readonly string[] | undefined;

/**
 * A tag reader over the lowered files (`data/<ns>/<tags>/<registry>/<path>.json`), with tags
 * inside tags; a tag the files do not define goes to `fallback` (vanilla's from the jar).
 */
export function filesTagReader(
  files: SimFiles,
  tagsFolder: string,
  fallback?: TagReader,
): TagReader {
  const cache = new Map<string, readonly string[] | undefined>();
  const read = (
    registry: 'block' | 'item',
    id: string,
    seen: Set<string>,
  ): string[] | undefined => {
    const named = namespacedId(id.replace(/^#/, ''));
    const key = `${registry}|${named}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const colon = named.indexOf(':');
    const json = readJsonFile(
      files,
      `data/${named.slice(0, colon)}/${tagsFolder}/${registry}/${named.slice(colon + 1)}.json`,
    );
    if (!isRecord(json) || !Array.isArray(json.values)) {
      const outside = fallback?.(registry, named);
      return outside === undefined ? undefined : [...outside];
    }
    const out: string[] = [];
    if (json.replace !== true) {
      // A project file adds to Minecraft's own entries of the same tag unless it replaces them.
      const outside = fallback?.(registry, named);
      if (outside !== undefined) out.push(...outside);
    }
    for (const value of json.values) {
      const entry = text(value) ?? (isRecord(value) ? text(value.id) : undefined);
      if (entry === undefined) continue;
      if (entry.startsWith('#')) out.push(...(read(registry, entry, seen) ?? []));
      else out.push(namespacedId(entry));
    }
    return out;
  };
  return (registry, id) => {
    const key = `${registry}|${namespacedId(id.replace(/^#/, ''))}`;
    if (!cache.has(key)) cache.set(key, read(registry, id, new Set()));
    return cache.get(key);
  };
}

/** Whether `id` is `spec` (an id) or one of its members (a `#tag`); `undefined` when the tag is not read. */
export function matchesSpec(
  spec: string,
  id: string,
  registry: 'block' | 'item',
  tags: TagReader,
): boolean | undefined {
  const wanted = namespacedId(spec);
  if (!wanted.startsWith('#')) return wanted === namespacedId(id);
  const members = tags(registry, wanted);
  return members === undefined ? undefined : members.includes(namespacedId(id));
}

const DEFINITION = /^msm\/([a-z0-9_.-]+)\/block\/(.+)\.json$/;

/**
 * The project's portal blocks in id order (the runtime lights the first whose frame and
 * igniter match), then vanilla's Nether portal.
 */
export function readPortals(catalogue: BlockCatalogue): readonly PortalDef[] {
  const files = catalogue.sourceFiles;
  const out: PortalDef[] = [];
  for (const path of [...files.keys()].sort()) {
    const match = DEFINITION.exec(path);
    if (match === null) continue;
    const definition = readJsonFile(files, path);
    if (!isRecord(definition) || definition.type !== 'portal') continue;
    const id = `${match[1]}:${match[2]}`;
    const frame = text(definition.frame);
    const destination = text(definition.destination);
    if (frame === undefined || destination === undefined) continue;
    const travel = isRecord(definition.travel) ? definition.travel : {};
    const frameBlock = text(definition.frame_block) ?? (frame.startsWith('#') ? undefined : frame);
    const igniter =
      definition.igniter === false ? null : (text(definition.igniter) ?? DEFAULT_IGNITER);
    const scale =
      typeof travel.scale === 'number' && Number.isFinite(travel.scale) && travel.scale > 0
        ? travel.scale
        : undefined;
    const delayTicks = whole(travel.delay_ticks, 32767);
    const cooldownTicks = whole(travel.cooldown_ticks, 32767);
    out.push(
      Object.freeze({
        id,
        displayName: catalogue.get(id)?.displayName ?? id,
        frame: namespacedId(frame),
        ...(frameBlock === undefined ? {} : { frameBlock: namespacedId(frameBlock) }),
        igniter: igniter === null ? null : namespacedId(igniter),
        destination: namespacedId(destination),
        returnTo: namespacedId(text(definition.return_to) ?? DEFAULT_RETURN),
        arrival: travel.arrival === 'surface' ? 'surface' : 'portal',
        ...(delayTicks === undefined ? {} : { delayTicks }),
        ...(cooldownTicks === undefined ? {} : { cooldownTicks }),
        ...(scale === undefined ? {} : { scale }),
        vanilla: false,
      }),
    );
  }
  out.push(NETHER_PORTAL);
  return out;
}

/** The frame rule of one portal: its frame blocks, and air, fire or itself inside. */
export function frameRuleOf(portal: PortalDef, tags: TagReader): FrameRule {
  const fire = tags('block', 'minecraft:fire') ?? FIRE_BLOCKS;
  return {
    isFrame: (state) =>
      state !== null && matchesSpec(portal.frame, state.name, 'block', tags) === true,
    isEmpty: (state: BlockState | null) =>
      state === null || state.name === portal.id || fire.includes(state.name),
  };
}
