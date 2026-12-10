/**
 * Item frames in the redstone area (ADR 0138 D11; plan brief B1080). An item frame is a fixed
 * thing of the area: the cell it hangs in, the way it faces (away from the block it hangs on),
 * its item and the item's rotation (0 to 7). The engine holds them beside the blocks; a
 * comparator reads one through a solid block by `comparator.itemFrame` (plugin API 1.36.0): only
 * a frame facing the comparator's own way, hung on the far side of the block behind it, gives
 * `byRotation[rotation]` with an item and `empty` without one.
 *
 * When a comparator sees a change (B1076 R35, measured on both targets): a frame hung, given an
 * item or turned by a step tells the comparators by the block it hangs on, so the reading shows
 * one tick later (a comparator's delay from an action, R1); a frame placed with its block by
 * `place template` tells nobody, and is read only when a neighbour update next reaches the
 * comparator ({@link RedstoneEngine.hangFrame} with `quiet`).
 *
 * {@link framesFromTemplate} reads a structure template's item frame entities (pure), for the
 * hosts that place a template into the area (Run its redstone, the showroom, Try it's building
 * ground: B1085 wires them).
 *
 * **Coming down (the B1184 probe's R43; plan brief B1185's seam, filled by B1091).** A frame
 * keeps the tick it was hung ({@link ItemFrames.hangTick}: the engine's tick when it received the
 * frame, for one from a template, a ground or From my world too, RL22); the engine calls
 * {@link ItemFrames.tick} once a game tick, in the entities phase, for the checks due
 * (`PreviewFacts.frames.firstCheck` after hanging, then every `period`): a frame whose block no
 * longer holds it by R41's rule (`RedstoneFactsIndex.frameHangs`) comes down there and then,
 * sending the `fall` events with no source. Between the block's change and the check it hangs in
 * the air; the comparator behind follows the block at the change, not the check (R43).
 *
 * **By hand (ADR 0138 D20 as amended; plan brief B1091).** {@link hangFrameByHand},
 * {@link useFrameByHand} and {@link hitFrameByHand} are the player's hand on a frame, as the
 * B1184 probe's R42 measured a creative player's: a frame hangs empty at rotation 0; using it
 * with an item puts the item in at the rotation the frame keeps; using a filled frame again (with
 * any item or none, sneaking too) turns the item one of `rotationSteps`, wrapping; an empty hand
 * on an empty frame does nothing; a hit empties a filled frame (the rotation kept) and takes an
 * empty one down. Each sends its action's game events (`PreviewFacts.frames.actions`) from the
 * frame's point and gives its sound event name (the glow frame's twin for a glow frame); nothing
 * is used up or dropped (RL18). Whether a frame may hang on a face is the host's question
 * (`RedstoneFactsIndex.frameHangs` with the cell in front, and no frame on that face).
 *
 * @packageDocumentation
 */

import type {
  PreviewFacts,
  RedstoneFacts,
  RedstoneItemFrameAction,
  RedstoneItemFrameHandFacts,
  VibrationEventName,
} from '@msm/plugin-api';
import type { TemplateMirror, TemplateRotation } from '../commands/placing.js';
import { parseSnbt } from '../commands/vanilla.js';
import type { BlockPos, BlockState, Vec3 } from '../types.js';
import { DIR_NAMES, type Dir, dirOf, opposite, type PartContext, step } from './parts/part.js';
import type { RedstoneFrameFacing, RedstoneGameEventSource, RedstoneItemFrame } from './types.js';

function cellKey(pos: BlockPos): string {
  return `${pos.x},${pos.y},${pos.z}`;
}

/** A frame's key: its cell and its facing. */
function frameKey(pos: BlockPos, facing: RedstoneFrameFacing): string {
  return `${cellKey(pos)},${facing}`;
}

/**
 * What {@link ItemFrames.tick} gets of the engine (plan brief B1185's seam): the part context,
 * the game events (`RedstoneEngine.gameEvent`), taking a frame down (`RedstoneEngine.takeFrame`)
 * and the preview facts the hanging rule and the frame facts come from
 * (`RedstoneEngineOptions.previewFacts`).
 */
export interface FrameTickContext extends PartContext {
  gameEvent(
    name: VibrationEventName,
    at: Vec3,
    source?: RedstoneGameEventSource,
    affected?: BlockState | null,
  ): void;
  /** Takes a frame down; `line` is What happened's one line for it (a fall says why, not "taken down"). */
  takeFrame(
    pos: BlockPos,
    facing?: RedstoneFrameFacing,
    line?: string,
  ): RedstoneItemFrame | undefined;
  previewFacts(): PreviewFacts | undefined;
  /** Item frames by hand (`PreviewFacts.frames`), once the host has the preview facts. */
  frameHandFacts(): RedstoneItemFrameHandFacts | undefined;
}

/** The item frame's item id. */
export const ITEM_FRAME = 'minecraft:item_frame';
/** The glow item frame's item id. */
export const GLOW_ITEM_FRAME = 'minecraft:glow_item_frame';

/**
 * An item frame as the hand hangs it (plan brief B1091): a glow item frame says so. The engine's
 * frames keep the flag (`ItemFrames.put` copies it), so the view draws a glow frame lighter and
 * its sounds are the glow frame's. A frame from a template, a ground or From my world has none.
 */
export type HandItemFrame = RedstoneItemFrame & { readonly glow?: boolean };

/** Whether a frame is a glow item frame (hung by hand as one). */
export function isGlowFrame(frame: RedstoneItemFrame): boolean {
  return (frame as HandItemFrame).glow === true;
}

/** Whether an item id is an item frame or a glow item frame (with or without `minecraft:`). */
export function frameItemKind(
  item: string | undefined,
): 'item_frame' | 'glow_item_frame' | undefined {
  if (item === undefined) return undefined;
  const id = item.includes(':') ? item : `minecraft:${item}`;
  if (id === ITEM_FRAME) return 'item_frame';
  if (id === GLOW_ITEM_FRAME) return 'glow_item_frame';
  return undefined;
}

/** The frame's facing as a direction (north when it names none). */
export function frameDir(frame: RedstoneItemFrame): Dir {
  return dirOf(frame.facing) ?? 2;
}

/** The block an item frame hangs on (the cell behind it). */
export function frameSupport(frame: RedstoneItemFrame): BlockPos {
  return step(frame.pos, opposite(frameDir(frame)));
}

/** The signal a frame gives a comparator by the facts (`undefined` without the facts). */
export function frameSignal(
  facts: RedstoneFacts['comparator'],
  frame: RedstoneItemFrame,
): number | undefined {
  const reading = facts.itemFrame;
  if (reading === undefined) return undefined;
  if (frame.item === undefined) return reading.empty;
  const turns = reading.byRotation.length;
  if (turns === 0) return reading.empty;
  const rotation = ((Math.trunc(frame.rotation) % turns) + turns) % turns;
  return reading.byRotation[rotation] ?? reading.empty;
}

/** The item frames of one engine's area. */
export class ItemFrames {
  /** By cell, then by facing (a cell may hold one frame on each of its faces). */
  private readonly byCell = new Map<string, Map<RedstoneFrameFacing, RedstoneItemFrame>>();
  /** Each frame's hang tick, by {@link frameKey}. */
  private readonly hung = new Map<string, number>();

  /**
   * What a comparator reads from an item frame hanging in the cell `pos`, read from the side
   * `towards` (the side of the cell the comparator is on), or `undefined` when no frame there
   * faces the comparator's way. A target whose facts carry no `comparator.itemFrame` reads none
   * and says so.
   */
  reading(ctx: PartContext, pos: BlockPos, towards: Dir | undefined): number | undefined {
    if (towards === undefined) return undefined;
    const frame = this.byCell.get(cellKey(pos))?.get(DIR_NAMES[opposite(towards)]);
    if (frame === undefined) return undefined;
    const signal = frameSignal(ctx.facts.facts.comparator, frame);
    if (signal === undefined) {
      ctx.say(
        'comparator.item_frame',
        'a comparator reading an item frame through a block happens only in Minecraft',
      );
    }
    return signal;
  }

  /** The frame on `facing` in the cell `pos`, or the first frame there when `facing` is left out. */
  at(pos: BlockPos, facing?: RedstoneFrameFacing): RedstoneItemFrame | undefined {
    const cell = this.byCell.get(cellKey(pos));
    if (cell === undefined) return undefined;
    if (facing !== undefined) return cell.get(facing);
    return cell.values().next().value;
  }

  /**
   * Hangs a frame, or replaces the one on the same face of the same cell. A new frame hangs from
   * `hangTick` (0 when not given); a replaced one keeps its own (R43: the same frame changed).
   */
  put(frame: RedstoneItemFrame, hangTick = 0): void {
    const hungAt = frameKey(frame.pos, frame.facing);
    if (!this.hung.has(hungAt)) this.hung.set(hungAt, hangTick);
    const key = cellKey(frame.pos);
    let cell = this.byCell.get(key);
    if (cell === undefined) {
      cell = new Map();
      this.byCell.set(key, cell);
    }
    const kept: HandItemFrame = {
      pos: { x: frame.pos.x, y: frame.pos.y, z: frame.pos.z },
      facing: frame.facing,
      ...(frame.item === undefined ? {} : { item: frame.item }),
      rotation: frame.rotation,
      ...(isGlowFrame(frame) ? { glow: true } : {}),
    };
    cell.set(frame.facing, kept);
  }

  /** Takes a frame down; returns it, or `undefined` when none hung there. */
  take(pos: BlockPos, facing?: RedstoneFrameFacing): RedstoneItemFrame | undefined {
    const key = cellKey(pos);
    const cell = this.byCell.get(key);
    const frame = this.at(pos, facing);
    if (cell === undefined || frame === undefined) return undefined;
    cell.delete(frame.facing);
    if (cell.size === 0) this.byCell.delete(key);
    this.hung.delete(frameKey(frame.pos, frame.facing));
    return frame;
  }

  /**
   * The tick the frame on `facing` in the cell `pos` was hung (the trace's tick of the change
   * that hung it, R43 and RL22), or `undefined` when none hangs there.
   */
  hangTick(pos: BlockPos, facing: RedstoneFrameFacing): number | undefined {
    return this.hung.get(frameKey(pos, facing));
  }

  /**
   * Once a game tick, in the entities phase, at game time `gameTime` (the B1184 probe's R43):
   * the frames whose check is due (`firstCheck` ticks after hanging, then every `period`) and
   * whose block no longer holds them by R41's rule come down, sending the `fall` action's game
   * events from the frame's point with no source. A block the facts do not measure (a project's
   * block) keeps its frame, said once. Without the preview facts no check is answered: a frame
   * whose block is gone says so once and stays.
   */
  tick(ctx: FrameTickContext, gameTime: number): void {
    if (this.hung.size === 0) return;
    const facts = ctx.frameHandFacts();
    const preview = facts === undefined ? undefined : ctx.previewFacts();
    const falling: RedstoneItemFrame[] = [];
    for (const cell of this.byCell.values()) {
      for (const frame of cell.values()) {
        const behind = ctx.get(frameSupport(frame));
        if (facts === undefined) {
          if (behind === null) {
            ctx.say(
              'item_frame.check',
              "an item frame coming down when its block goes happens only in Minecraft until Minecraft's measured block facts are loaded",
            );
          }
          continue;
        }
        const hungAt = this.hung.get(frameKey(frame.pos, frame.facing)) ?? 0;
        if (!checkDue(gameTime - hungAt, facts)) continue;
        const holds = behind === null ? false : ctx.facts.frameHangs(behind, frame.facing, preview);
        if (holds === undefined) {
          ctx.say(
            'item_frame.unmeasured',
            `whether an item frame stays up on ${behind === null ? 'this block' : ctx.nameOf(behind)} is known only in Minecraft (here it stays)`,
          );
          continue;
        }
        if (!holds) falling.push(frame);
      }
    }
    for (const frame of falling) {
      const taken = ctx.takeFrame(
        frame.pos,
        frame.facing,
        'Nothing holds it up any more, so it falls.',
      );
      if (taken === undefined || facts === undefined) continue;
      sendFrameEvents(ctx, facts, 'fall', taken, undefined);
    }
  }

  /** Every frame, in the order they were first hung. */
  list(): readonly RedstoneItemFrame[] {
    const out: RedstoneItemFrame[] = [];
    for (const cell of this.byCell.values()) out.push(...cell.values());
    return out;
  }

  /** How many frames hang in the area. */
  get size(): number {
    let n = 0;
    for (const cell of this.byCell.values()) n += cell.size;
    return n;
  }

  /** Forgets every frame (the engine is reset). */
  clear(): void {
    this.byCell.clear();
    this.hung.clear();
  }
}

/** Whether a frame `age` ticks old has a check now: `firstCheck`, then every `period` after. */
function checkDue(age: number, facts: RedstoneItemFrameHandFacts): boolean {
  if (age < facts.firstCheck) return false;
  const period = Math.max(1, facts.period);
  return (age - facts.firstCheck) % period === 0;
}

/**
 * A frame's point, where its events (and the game's frame entity) are: the face of the block it
 * hangs on plus `offset` blocks along its facing (the B1184 probe's R41 and R44; 0.031).
 */
export function framePoint(frame: RedstoneItemFrame, offset: number): Vec3 {
  const d = frameDir(frame);
  const n = step({ x: 0, y: 0, z: 0 }, d);
  const back = 0.5 - offset;
  return {
    x: frame.pos.x + 0.5 - n.x * back,
    y: frame.pos.y + 0.5 - n.y * back,
    z: frame.pos.z + 0.5 - n.z * back,
  };
}

/**
 * What the hand needs of the engine: the members of `RedstoneEngine` that hang, change, take
 * down, find and hear frames (plan brief B1185's seams).
 */
export interface FrameHandEngine {
  hangFrame?(frame: RedstoneItemFrame, options?: { readonly quiet?: boolean }): void;
  takeFrame?(pos: BlockPos, facing?: RedstoneFrameFacing): RedstoneItemFrame | undefined;
  frameAt?(pos: BlockPos, facing?: RedstoneFrameFacing): RedstoneItemFrame | undefined;
  gameEvent?(
    name: VibrationEventName,
    at: Vec3,
    source?: RedstoneGameEventSource,
    affected?: BlockState | null,
  ): void;
}

/** What a hand action on a frame did. */
export interface FrameHandOutcome {
  /** The action it was (`undefined` when nothing happened: an empty hand on an empty frame). */
  readonly action?: RedstoneItemFrameAction;
  /** The frame as it is now (`undefined` once it is taken down, or when none was there). */
  readonly frame?: HandItemFrame;
  /** The sound event to play, without `minecraft:` (`entity.item_frame.add_item`). */
  readonly sound?: string;
  /** The point the sound and the events come from. */
  readonly at?: Vec3;
}

/** Who did a hand action: the player, sneaking or not. */
export interface FrameHandActor {
  readonly sneaking: boolean;
}

/** The thing a frame is as an event's source (`entity_die` where a target's take-down says so, R44). */
function frameThing(frame: RedstoneItemFrame): RedstoneGameEventSource {
  return { kind: 'thing', thing: isGlowFrame(frame) ? 'glow_item_frame' : 'item_frame' };
}

/** Sends an action's game events from the frame's point (R44); `player` is the hand, if any. */
function sendFrameEvents(
  engine: Pick<FrameHandEngine, 'gameEvent'>,
  facts: RedstoneItemFrameHandFacts,
  action: RedstoneItemFrameAction,
  frame: RedstoneItemFrame,
  player: FrameHandActor | undefined,
): Vec3 {
  const at = framePoint(frame, facts.offset);
  const source: RedstoneGameEventSource | undefined =
    player === undefined ? undefined : { kind: 'player', sneaking: player.sneaking };
  for (const name of facts.actions[action]?.events ?? []) {
    const from =
      action === 'take_down' && name === 'entity_die' && facts.takeDownDieSource === 'frame'
        ? frameThing(frame)
        : source;
    engine.gameEvent?.(name, at, from);
  }
  return at;
}

/** The sound event of an action for this frame (the glow frame's twin for a glow frame). */
export function frameSound(
  facts: RedstoneItemFrameHandFacts,
  action: RedstoneItemFrameAction,
  frame: RedstoneItemFrame,
): string | undefined {
  const one = facts.actions[action];
  if (one === undefined) return undefined;
  return isGlowFrame(frame) ? one.glowSound : one.sound;
}

/** The outcome of an action done: its events sent, its sound named. */
function done(
  engine: FrameHandEngine,
  facts: RedstoneItemFrameHandFacts,
  action: RedstoneItemFrameAction,
  frame: HandItemFrame,
  now: HandItemFrame | undefined,
  actor: FrameHandActor,
): FrameHandOutcome {
  const at = sendFrameEvents(engine, facts, action, frame, actor);
  const sound = frameSound(facts, action, frame);
  return {
    action,
    ...(now === undefined ? {} : { frame: now }),
    ...(sound === undefined ? {} : { sound }),
    at,
  };
}

/**
 * Hangs a new frame by hand in the cell `pos` facing `facing` (empty, rotation 0), a glow frame
 * when `glow`. The caller has checked that it may hang there (R41's rule, no frame on that face).
 * Returns the `hang` outcome, or nothing done when a frame already hangs on that face.
 */
export function hangFrameByHand(
  engine: FrameHandEngine,
  facts: RedstoneItemFrameHandFacts,
  pos: BlockPos,
  facing: RedstoneFrameFacing,
  glow: boolean,
  actor: FrameHandActor,
): FrameHandOutcome {
  if (engine.frameAt?.(pos, facing) !== undefined || engine.hangFrame === undefined) return {};
  const frame: HandItemFrame = { pos, facing, rotation: 0, ...(glow ? { glow: true } : {}) };
  engine.hangFrame(frame);
  return done(engine, facts, 'hang', frame, frame, actor);
}

/**
 * Uses the frame on `facing` in the cell `pos` with `item` in the hand (`undefined` for an empty
 * hand): an empty frame takes the item at the rotation it keeps; a filled one turns one step.
 */
export function useFrameByHand(
  engine: FrameHandEngine,
  facts: RedstoneItemFrameHandFacts,
  pos: BlockPos,
  facing: RedstoneFrameFacing,
  item: string | undefined,
  actor: FrameHandActor,
): FrameHandOutcome {
  const frame = engine.frameAt?.(pos, facing) as HandItemFrame | undefined;
  if (frame === undefined || engine.hangFrame === undefined) return {};
  if (frame.item === undefined) {
    if (item === undefined) return { frame };
    const filled: HandItemFrame = { ...frame, item: withNamespace(item) };
    engine.hangFrame(filled);
    return done(engine, facts, 'fill', frame, filled, actor);
  }
  const steps = Math.max(1, facts.rotationSteps);
  const turned: HandItemFrame = { ...frame, rotation: (Math.trunc(frame.rotation) + 1) % steps };
  engine.hangFrame(turned);
  return done(engine, facts, 'turn', frame, turned, actor);
}

/**
 * Hits the frame on `facing` in the cell `pos`: a filled frame is emptied (its rotation kept),
 * an empty one is taken down.
 */
export function hitFrameByHand(
  engine: FrameHandEngine,
  facts: RedstoneItemFrameHandFacts,
  pos: BlockPos,
  facing: RedstoneFrameFacing,
  actor: FrameHandActor,
): FrameHandOutcome {
  const frame = engine.frameAt?.(pos, facing) as HandItemFrame | undefined;
  if (frame === undefined) return {};
  if (frame.item !== undefined) {
    if (engine.hangFrame === undefined) return {};
    const emptied: HandItemFrame = {
      pos: frame.pos,
      facing: frame.facing,
      rotation: frame.rotation,
      ...(isGlowFrame(frame) ? { glow: true } : {}),
    };
    engine.hangFrame(emptied);
    return done(engine, facts, 'empty', frame, emptied, actor);
  }
  if (engine.takeFrame?.(pos, facing) === undefined) return {};
  return done(engine, facts, 'take_down', frame, undefined, actor);
}

/** An item id with its namespace. */
function withNamespace(item: string): string {
  return item.includes(':') ? item : `minecraft:${item}`;
}

/** Minecraft's `Facing` byte of a hanging thing (0 down, 1 up, 2 north, 3 south, 4 west, 5 east). */
const FACING_BYTE: readonly RedstoneFrameFacing[] = DIR_NAMES;

function numberOf(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    // SNBT kept as text: `3b`, `5`.
    const m = /^(-?\d+)[bBsSlL]?$/.exec(value.trim());
    if (m !== null) return Number(m[1]);
  }
  return undefined;
}

function triple(value: unknown): [number, number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 3) return undefined;
  const out = value.map(numberOf);
  if (out.some((n) => n === undefined)) return undefined;
  return out as [number, number, number];
}

function itemOf(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const id = (value as Record<string, unknown>).id;
  if (typeof id !== 'string' || id === '' || id === 'minecraft:air') return undefined;
  return id.includes(':') ? id : `minecraft:${id}`;
}

/**
 * An entity's NBT as an object: the game's template layout holds an object, a mod's structure
 * element (`EntityData` of the structures plugin) an SNBT string (B1095). `undefined` when it
 * is neither, or the string does not read.
 */
function entityNbt(value: unknown): Record<string, unknown> | undefined {
  let nbt: unknown = value;
  if (typeof value === 'string') {
    try {
      nbt = parseSnbt(value);
    } catch {
      return undefined;
    }
  }
  if (typeof nbt !== 'object' || nbt === null || Array.isArray(nbt)) return undefined;
  return nbt as Record<string, unknown>;
}

/**
 * How a template is turned and mirrored where it is placed (`place template`'s rotation and
 * mirror): the mirror first, then the turn about the template's own 0, 0, 0, as its blocks.
 */
export interface FramePlacing {
  readonly rotation?: TemplateRotation;
  readonly mirror?: TemplateMirror;
}

/** A template cell turned and mirrored as `place template` turns its blocks. */
function turnedCell(cell: readonly [number, number, number], place: FramePlacing): BlockPos {
  let x = cell[0];
  let z = cell[2];
  if (place.mirror === 'left_right') z = -z;
  else if (place.mirror === 'front_back') x = -x;
  switch (place.rotation) {
    case 'clockwise_90':
      return { x: -z, y: cell[1], z: x };
    case 'counterclockwise_90':
      return { x: z, y: cell[1], z: -x };
    case '180':
      return { x: -x, y: cell[1], z: -z };
    default:
      return { x, y: cell[1], z };
  }
}

const CLOCKWISE: Readonly<Record<string, RedstoneFrameFacing>> = {
  north: 'east',
  east: 'south',
  south: 'west',
  west: 'north',
};

/**
 * A frame's facing turned and mirrored with its template; up and down stay. The item's own
 * rotation in the frame is kept (verify at implementation).
 */
function turnedFacing(facing: RedstoneFrameFacing, place: FramePlacing): RedstoneFrameFacing {
  let out = facing;
  if (place.mirror === 'left_right') {
    out = out === 'north' ? 'south' : out === 'south' ? 'north' : out;
  } else if (place.mirror === 'front_back') {
    out = out === 'east' ? 'west' : out === 'west' ? 'east' : out;
  }
  const turns =
    place.rotation === 'clockwise_90'
      ? 1
      : place.rotation === '180'
        ? 2
        : place.rotation === 'counterclockwise_90'
          ? 3
          : 0;
  for (let i = 0; i < turns; i += 1) out = CLOCKWISE[out] ?? out;
  return out;
}

/**
 * The item frames among a structure template's entities (the game's template layout: each entity
 * with `blockPos` and an object `nbt`; a mod's structure element: `block_pos` and `nbt` as an
 * SNBT string), `nbt.id` `minecraft:item_frame` or `minecraft:glow_item_frame`,
 * `Facing`, `Item` and `ItemRotation`), placed at `corner` (the template's own 0, 0, 0 in the
 * area) and turned and mirrored by `place` as the template's blocks are. Pure: anything that is not a frame, or a frame without a readable cell or facing, is
 * left out. The frames are read by a comparator only after a neighbour update reaches it (R35):
 * a host hangs them with {@link RedstoneEngine.hangFrame} and `quiet`.
 */
export function framesFromTemplate(
  template: unknown,
  corner: BlockPos = { x: 0, y: 0, z: 0 },
  place: FramePlacing = {},
): RedstoneItemFrame[] {
  if (typeof template !== 'object' || template === null || Array.isArray(template)) return [];
  const entities = (template as Record<string, unknown>).entities;
  if (!Array.isArray(entities)) return [];
  const out: RedstoneItemFrame[] = [];
  for (const entity of entities) {
    if (typeof entity !== 'object' || entity === null || Array.isArray(entity)) continue;
    const one = entity as Record<string, unknown>;
    const data = entityNbt(one.nbt);
    if (data === undefined) continue;
    const id = typeof data.id === 'string' ? data.id.replace(/^minecraft:/, '') : '';
    if (id !== 'item_frame' && id !== 'glow_item_frame') continue;
    const cell =
      triple(one.blockPos) ??
      triple(one.block_pos) ??
      triple((one.pos as unknown[] | undefined)?.map((n) => Math.floor(Number(n))));
    const facingByte = numberOf(data.Facing);
    const facing = facingByte === undefined ? undefined : FACING_BYTE[facingByte];
    if (cell === undefined || facing === undefined) continue;
    const item = itemOf(data.Item);
    const rotation = numberOf(data.ItemRotation) ?? 0;
    const shift = turnedCell(cell, place);
    out.push({
      pos: { x: corner.x + shift.x, y: corner.y + shift.y, z: corner.z + shift.z },
      facing: turnedFacing(facing, place),
      ...(item === undefined ? {} : { item }),
      rotation,
    });
  }
  return out;
}
