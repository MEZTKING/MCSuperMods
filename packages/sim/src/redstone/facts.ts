/**
 * The redstone facts as the engine reads them (ADR 0138 D3; plan brief B902): every number, every
 * block list and every block state property comes from the target's `TargetFacts.redstone`
 * (B901, from the B900 spike's `facts.json`). This file only indexes them for fast lookups and
 * turns the facts' words into the questions the parts ask ("which family is this block?", "does
 * a piston move it?", "what does a comparator read from it?").
 *
 * Where the facts are words rather than lists (the kinds of block dust stands on, what conducts),
 * {@link blockKind} reads the kind from the block's id the way the facts name it (`glass`,
 * `glowstone`, `leaves`, `slab_top`, `slab_bottom`, `stairs_top`, `hopper`, `conductors`); a
 * full list of conductors was not measured (the facts' own "verify at implementation"), so a
 * block the words do not name counts as a conductor unless it is a redstone part or a block that
 * is clearly not a full cube by its id. The host can answer for project blocks
 * (`RedstoneEngineOptions.isConductor`).
 *
 * Since plugin API 1.42.0 (plan brief B1083) what a piston does to a block comes from the B1076
 * registry sweep (`pistons.sweep`, ADR 0138 D9) in place of a guess by name, and this file has a
 * reader for each of the spike's other facts (attached parts, what wakes a quasi-connected part,
 * the torch's burnout window and relight, the priority rules, water and lava, things, vibrations)
 * for the briefs that run them (B1092, B1082, B1084).
 *
 * Since plugin API 1.48.0 (plan brief B1185) it reads the B1184 probe's facts for the briefs that
 * run them (B1091, B1089): the game event table ({@link RedstoneFactsIndex.vibrationEvent}), the
 * event each engine change sends ({@link RedstoneFactsIndex.causeEvent}), item frames by hand
 * ({@link RedstoneFactsIndex.frameHandFacts}, from the lazy preview facts) and R41's hanging rule
 * over the preview facts' collision shapes and flip list ({@link RedstoneFactsIndex.frameHangs}).
 *
 * @packageDocumentation
 */

import type {
  PreviewFacts,
  RedstoneAttachedCarrier,
  RedstoneAttachedKind,
  RedstoneAttachedOutcome,
  RedstoneAttachedPartFacts,
  RedstoneAttachedPlace,
  RedstoneChangeCause,
  RedstoneFacts,
  RedstoneFluidFlowFacts,
  RedstoneItemFrameHandFacts,
  RedstonePartFamily,
  RedstoneProjectPushFacts,
  RedstonePullOutcome,
  RedstonePushOutcome,
  RedstoneQuasiWakeCause,
  RedstoneThingFacts,
  RedstoneVibrationEventFacts,
  RedstoneVibrationFacts,
  ShapeBox,
  VibrationEventName,
} from '@msm/plugin-api';
import { fieldAt, stateIndex } from '../blocks/state-facts.js';
import type { BlockState, Face } from '../types.js';

/**
 * What the host can say of a project block for {@link RedstoneFactsIndex.pistonTreats} (ADR 0138
 * D9): its runtime block type (a key of `pistons.sweep.project`, such as `slab` or `torch_wall`),
 * or whether it is a container or a machine. The engine's `RedstoneProjectBlocks` answers the last
 * two; a block it says nothing of moves.
 */
export interface ProjectPushAnswers {
  /** The block's runtime type, as `pistons.sweep.project` names it, or `undefined`. */
  blockType?(state: BlockState): string | undefined;
  /** A project container's slots (`undefined` for none). */
  containerSlots?(state: BlockState): number | undefined;
  /** Whether the block is a machine. */
  machine?(state: BlockState): boolean;
}

/** A project block the host says nothing of: it moves, is pulled and sticks (D9). */
const PLAIN_PROJECT_BLOCK: RedstoneProjectPushFacts = {
  push: 'moves',
  pull: 'moves',
  slimePull: 'moves',
};

/** Whether a block id is Minecraft's own (the sweep's) rather than a project's. */
function isVanilla(name: string): boolean {
  return name.startsWith('minecraft:') || !name.includes(':');
}

/** A block id without `minecraft:` (the facts' form), or the full id for another namespace. */
export function factId(name: string): string {
  return name.startsWith('minecraft:') ? name.slice('minecraft:'.length) : name;
}

/** The kinds of block the dust facts name (see {@link blockKind}). */
export type BlockKind =
  | 'air'
  | 'conductor'
  | 'glass'
  | 'glowstone'
  | 'leaves'
  | 'slab_top'
  | 'slab_bottom'
  | 'stairs_top'
  | 'hopper'
  | 'part'
  | 'other';

/** The families that are full, solid blocks (they conduct like stone). */
const CONDUCTING_FAMILIES: ReadonlySet<RedstonePartFamily> = new Set([
  'lamp',
  'copper_bulb',
  'note_block',
  'dropper',
  'dispenser',
  'target',
  'command_block',
  'jukebox',
  'tnt',
  'crafter',
  'sticky',
]);

/**
 * Ids whose blocks are not full cubes or let light through, by the words of their id (the facts
 * name glass, glowstone and leaves; the rest are the same words for other non-full blocks). A
 * block that matches none of them and is not a redstone part conducts.
 */
const NOT_FULL_WORDS: readonly RegExp[] = [
  /glass/,
  /_pane$/,
  /_fence$/,
  /_wall$/,
  /_sign$/,
  /_carpet$/,
  /carpet$/,
  /_bars$/,
  /chain$/,
  /lantern$/,
  /_door$/,
  /_trapdoor$/,
  /_fence_gate$/,
  /_rail$/,
  /^rail$/,
  /torch$/,
  /_head$/,
  /_skull$/,
  /flower|tulip|dandelion|poppy|orchid|allium|azure_bluet|daisy|cornflower|lily/,
  /sapling$/,
  /_bed$/,
  /^ladder$/,
  /^vine$/,
  /^cobweb$/,
  /^scaffolding$/,
  /^snow$/,
  /_button$/,
  /_pressure_plate$/,
  /^water$/,
  /^lava$/,
  /^fire$/,
  /^moving_piston$/,
  /^piston_head$/,
  /^tripwire/,
  /^cake$/,
  /^chest$/,
  /^ender_chest$/,
  /shulker_box$/,
  /^bell$/,
  /^anvil$/,
  /^grindstone$/,
  /^lectern$/,
  /^enchanting_table$/,
  /^beacon$/,
  /^conduit$/,
  /^end_rod$/,
  /^bamboo$/,
  /^sugar_cane$/,
  /^cactus$/,
  /^short_grass$/,
  /^tall_grass$/,
  /^fern$/,
  /^dead_bush$/,
  /^decorated_pot$/,
  /^composter$/,
  /cauldron$/,
  /^brewing_stand$/,
  /^campfire$/,
  /^soul_campfire$/,
  /^honey_block$/,
  /^dragon_egg$/,
  /^heavy_core$/,
  /^daylight_detector$/,
  /_slab$/,
  /_stairs$/,
  /^farmland$/,
  /^dirt_path$/,
  /^soul_sand$/,
  /^mud$/,
  /^leaves$/,
  /_leaves$/,
  /^glowstone$/,
];

/** Each face's axis (0 x, 1 y, 2 z) and the way along it, from the block to the cell in front. */
const FACE_AXES: Readonly<Record<Face, readonly [axis: 0 | 1 | 2, sign: -1 | 1]>> = {
  down: [1, -1],
  up: [1, 1],
  north: [2, -1],
  south: [2, 1],
  west: [0, -1],
  east: [0, 1],
};

/**
 * An item frame's box in pixels of its own cell when it hangs on `face` of the block behind it
 * (so it faces `face`): `box` is the facts' box for a frame facing down
 * (`RedstoneItemFrameHandFacts.box`), turned (the B1184 probe's R41, its sweep's
 * `boxInPixelsOfItsCell` for each face).
 */
export function frameBoxInCell(box: ShapeBox, face: Face): ShapeBox {
  const [axis, sign] = FACE_AXES[face];
  const thick: readonly [number, number] = sign < 0 ? [box[1], box[4]] : [16 - box[4], 16 - box[1]];
  const across: readonly (readonly [number, number])[] = [
    [box[0], box[3]],
    [box[2], box[5]],
  ];
  const out = [0, 0, 0, 0, 0, 0];
  let k = 0;
  for (let a = 0; a < 3; a += 1) {
    const [lo, hi] = a === axis ? thick : (across[k++] as readonly [number, number]);
    out[a] = lo;
    out[a + 3] = hi;
  }
  return out as unknown as ShapeBox;
}

/** Whether two boxes in pixels overlap (touching faces do not). */
function overlaps(a: ShapeBox, b: ShapeBox): boolean {
  return a[0] < b[3] && b[0] < a[3] && a[1] < b[4] && b[1] < a[4] && a[2] < b[5] && b[2] < a[5];
}

/** The flip lists of the preview facts seen, as sets. */
const FLIPS = new WeakMap<PreviewFacts, ReadonlySet<string>>();

function flipsOf(preview: PreviewFacts): ReadonlySet<string> {
  let flips = FLIPS.get(preview);
  if (flips === undefined) {
    flips = new Set(preview.solidFlips ?? []);
    FLIPS.set(preview, flips);
  }
  return flips;
}

/**
 * Whether a block with these collision boxes (pixels) counts as solid by the bounds test of R41:
 * the bounds' average edge at least `solidBoundsAverage` of a block, or a whole block tall.
 */
function boundsSolid(boxes: readonly ShapeBox[], frames: RedstoneItemFrameHandFacts): boolean {
  if (boxes.length === 0) return false;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const box of boxes) {
    for (let a = 0; a < 3; a += 1) {
      lo[a] = Math.min(lo[a] as number, box[a] as number);
      hi[a] = Math.max(hi[a] as number, box[a + 3] as number);
    }
  }
  const edges = [0, 1, 2].map((a) => ((hi[a] as number) - (lo[a] as number)) / 16);
  const average = ((edges[0] as number) + (edges[1] as number) + (edges[2] as number)) / 3;
  return (
    average >= frames.solidBoundsAverage ||
    (frames.solidIfWholeHeight && (hi[1] as number) - (lo[1] as number) >= 16)
  );
}

/** Every number and list the engine reads, indexed (see the file's comment). */
export class RedstoneFactsIndex {
  readonly facts: RedstoneFacts;
  private readonly families = new Map<string, RedstonePartFamily>();
  private readonly moves: ReadonlySet<string>;
  private readonly breaks: ReadonlySet<string>;
  private readonly willNotMove: ReadonlySet<string>;
  private readonly containerSlots = new Map<string, number>();
  private readonly kinds = new Map<string, BlockKind>();
  /** Families by full block name (the engine asks this for every block it looks at). */
  private readonly byName = new Map<string, RedstonePartFamily | null>();
  /** Kinds by state (Try it's states are shared objects, so this is one lookup). */
  private readonly stateKinds = new WeakMap<BlockState, BlockKind>();
  /** The sticky blocks of `pistons.sticking.blocks` (none without the facts). */
  private readonly stickyIds: ReadonlySet<string>;
  /** The pairs of `pistons.sticking.notTogether`, written `a|b` sorted. */
  private readonly apart: ReadonlySet<string>;
  /** The families of `quasiConnectivity.parts` (none without the facts). */
  private readonly quasiFamilies: ReadonlySet<RedstonePartFamily>;
  /** The sweep's lists (`pistons.sweep`, plugin API 1.42.0), empty without it. */
  private readonly sweepBreaks: ReadonlySet<string>;
  private readonly sweepStays: ReadonlySet<string>;
  private readonly notPulled: ReadonlySet<string>;
  private readonly notSticky: ReadonlySet<string>;
  private readonly popsPull: ReadonlySet<string>;
  private readonly popsSlimePull: ReadonlySet<string>;
  /** The attached kinds of `attached.outcomes` by block id. */
  private readonly attachedKinds = new Map<string, RedstoneAttachedKind>();
  /** The game events of `vibrations.events` by name (plugin API 1.48.0), empty without them. */
  private readonly gameEvents: ReadonlyMap<string, RedstoneVibrationEventFacts>;

  constructor(facts: RedstoneFacts) {
    this.facts = facts;
    for (const [family, part] of Object.entries(facts.parts) as [
      RedstonePartFamily,
      RedstoneFacts['parts'][RedstonePartFamily],
    ][]) {
      for (const block of part.blocks) {
        // The first family that names a block wins (`piston` holds `moving_piston` and its head).
        if (!this.families.has(block)) this.families.set(block, family);
      }
    }
    this.moves = new Set(facts.pistons.moves);
    this.breaks = new Set(facts.pistons.breaks);
    this.willNotMove = new Set(facts.pistons.willNotMove);
    for (const one of facts.comparator.fillMeasured) {
      this.containerSlots.set(one.container, one.slots);
    }
    const sticking = facts.pistons.sticking;
    this.stickyIds = new Set(sticking?.blocks ?? []);
    this.apart = new Set((sticking?.notTogether ?? []).map((pair) => [...pair].sort().join('|')));
    const quasi = facts.quasiConnectivity;
    this.quasiFamilies = new Set(quasi.pistonsPoweredFromAbove ? (quasi.parts ?? []) : []);
    const sweep = facts.pistons.sweep;
    this.sweepBreaks = new Set(sweep?.breaks ?? []);
    this.sweepStays = new Set(sweep?.stays ?? []);
    this.notPulled = new Set(sweep?.notPulled ?? []);
    this.notSticky = new Set(sweep?.notSticky ?? []);
    this.popsPull = new Set(sweep?.pops.pull ?? []);
    this.popsSlimePull = new Set(sweep?.pops.slimePull ?? []);
    for (const [kind, one] of Object.entries(facts.attached?.outcomes ?? {})) {
      for (const block of one?.blocks ?? [])
        this.attachedKinds.set(block, kind as RedstoneAttachedKind);
    }
    this.gameEvents = new Map((facts.vibrations?.events ?? []).map((one) => [one.name, one]));
  }

  /**
   * A game event of the target by its name, with or without `minecraft:` (`vibrations.events`,
   * the B1184 probe's R46): its frequency, radius, whether a sensor hears it and whether sneaking
   * silences it. `undefined` for an event the facts do not list, or a target without the table.
   */
  vibrationEvent(name: VibrationEventName): RedstoneVibrationEventFacts | undefined {
    return this.gameEvents.get(factId(name));
  }

  /**
   * The game event an engine change sends (`vibrations.causeEvents`, the B1184 probe's R47):
   * for a change that goes both ways, the `on` event (a lever on, a piston out, a door opened)
   * or, with `on` false, the `off` one. `null` for a change that sends none; `undefined` where the
   * facts do not settle it (a player's change, or a target without the table).
   */
  causeEvent(cause: RedstoneChangeCause, on = true): VibrationEventName | null | undefined {
    const value = this.facts.vibrations?.causeEvents?.[cause];
    if (value === undefined || value === null || typeof value === 'string') return value;
    return on ? value.on : value.off;
  }

  /**
   * Item frames by hand (`PreviewFacts.frames`, the B1184 probe's R41 to R45), from the target's
   * lazy preview facts once the host has them (the engine passes its
   * `RedstoneEngineOptions.previewFacts`); `undefined` before then or without them.
   */
  frameHandFacts(preview: PreviewFacts | undefined): RedstoneItemFrameHandFacts | undefined {
    return preview?.frames;
  }

  /**
   * Whether an item frame hangs on `face` of a block in `state` by R41's rule (the B1184 probe;
   * no exception on any default state of either built-in target), with `preview.frames`: (1) the
   * block counts as solid (its collision shape's bounds by `frames.solidBoundsAverage` and
   * `solidIfWholeHeight`, the
   * answer flipped for the blocks of `preview.solidFlips`), or it is one of `frames.sideOnly` and
   * `face` is a side; (2) the frame's box in the cell in front does not cut into the block's
   * collision shape; (3) the collision boxes `front` of the cell in front (pixels of that cell),
   * when given, do not overlap the frame's box. Whether a frame already hangs on that face is the
   * caller's question. `undefined` where it cannot be answered: no `frames` facts, no preview
   * facts, or a block they do not measure (a project's block).
   */
  frameHangs(
    state: BlockState,
    face: Face,
    preview: PreviewFacts | undefined,
    front?: readonly ShapeBox[],
  ): boolean | undefined {
    const frames = preview?.frames;
    const rows = preview?.blockStates.blocks[state.name];
    if (frames === undefined || preview === undefined || rows === undefined) return undefined;
    const shape = fieldAt(rows, rows.collision, stateIndex(rows, state));
    const boxes = preview.blockStates.shapes[shape] ?? [];
    let solid = boundsSolid(boxes, frames) !== flipsOf(preview).has(state.name);
    if (face !== 'up' && face !== 'down' && frames.sideOnly.includes(factId(state.name))) {
      solid = true;
    }
    if (!solid) return false;
    const own = frameBoxInCell(frames.box, face);
    const [axis, sign] = FACE_AXES[face];
    const behind = [...own];
    behind[axis] = (behind[axis] as number) + 16 * sign;
    behind[axis + 3] = (behind[axis + 3] as number) + 16 * sign;
    if (boxes.some((box) => overlaps(box, behind as unknown as ShapeBox))) return false;
    return !(front ?? []).some((box) => overlaps(box, own));
  }

  /**
   * Whether the block is one of the sticky blocks of `pistons.sticking` (ADR 0138 D8): it moves
   * the blocks touching it with it. False on a target without the sticking facts.
   */
  isSticky(state: BlockState): boolean {
    return this.stickyIds.has(factId(state.name));
  }

  /** Whether the facts say how blocks stick (`pistons.sticking`, plugin API 1.41.0). */
  get hasSticking(): boolean {
    return this.stickyIds.size > 0;
  }

  /**
   * Whether a sticky block takes a touching block with it: every block but those it is named not
   * to stick to (`pistons.sticking.notTogether`); whether the piston can move that block is
   * {@link pistonTreats}' question.
   */
  sticksTo(sticky: BlockState, other: BlockState): boolean {
    const pair = [factId(sticky.name), factId(other.name)].sort().join('|');
    return !this.apart.has(pair);
  }

  /**
   * Whether a part family is quasi-connected on this target (ADR 0138 D7,
   * `quasiConnectivity.parts`): also powered by what would power a part in the block above it.
   */
  quasiConnected(family: RedstonePartFamily): boolean {
    return this.quasiFamilies.has(family);
  }

  /**
   * Whether a quasi-connected part acts on power from above only when it gets a neighbour update
   * (`quasiConnectivity.actsOnlyOnANeighbourUpdate`, woken by what `wakesOn` names).
   */
  get quasiWaitsForUpdate(): boolean {
    const quasi = this.facts.quasiConnectivity;
    const wakes = quasi.wakesOn ?? ['neighbour_update'];
    return quasi.actsOnlyOnANeighbourUpdate && wakes.includes('neighbour_update');
  }

  /**
   * Whether a change wakes a quasi-connected part (`quasiConnectivity.wokenBy` and `notWokenBy`,
   * R25). A change the facts name in neither list, or a target without them, wakes it (B1079's
   * rule: any neighbour update).
   */
  quasiWakes(cause: RedstoneQuasiWakeCause): boolean {
    const quasi = this.facts.quasiConnectivity;
    if (quasi.wokenBy?.includes(cause) === true) return true;
    return quasi.notWokenBy?.includes(cause) !== true;
  }

  /** Whether an upward piston's head passes its updates to its base (`headPassesUpdates`, R25). */
  get quasiHeadPassesUpdates(): boolean {
    return this.facts.quasiConnectivity.headPassesUpdates === true;
  }

  /** What a part of this family does when the block it is on moves (`attached`, D10), if said. */
  attachedRule(family: RedstonePartFamily): RedstoneAttachedPartFacts | undefined {
    return this.facts.attached?.parts[family];
  }

  /** The kind of attached part a block is (`attached.outcomes`, R31), or `undefined`. */
  attachedKindOf(state: BlockState): RedstoneAttachedKind | undefined {
    return isVanilla(state.name) ? this.attachedKinds.get(factId(state.name)) : undefined;
  }

  /**
   * What a part does at `place` on a moved `carrier` (`attached.outcomes`, R31), or `undefined`
   * where it was not measured or cannot stand (on honey where {@link honeyHoldsParts} is false).
   */
  attachedOutcome(
    state: BlockState,
    place: RedstoneAttachedPlace,
    carrier: RedstoneAttachedCarrier,
  ): RedstoneAttachedOutcome | undefined {
    const kind = this.attachedKindOf(state);
    if (kind === undefined) return undefined;
    return this.facts.attached?.outcomes?.[kind]?.places[place]?.[carrier];
  }

  /**
   * Whether parts stand on a honey block (`attached.honeyHoldsParts`, R40; before plugin API
   * 1.42.0 `honeySupports`).
   */
  honeyHoldsParts(): boolean {
    return this.facts.attached?.honeyHoldsParts ?? this.facts.honeySupports;
  }

  /** The torch burnout window in ticks (`torchBurnout.windowTicks`, R33), if measured. */
  burnoutWindowTicks(): number | undefined {
    return this.facts.torchBurnout.windowTicks;
  }

  /**
   * The ticks after the off that burnt it out that a burnt-out torch lights again by itself, if
   * its block is unpowered (`torchBurnout.relightCheckAfter` where `relightsBySelf`, R33), or
   * `undefined` where the facts do not say it does.
   */
  burnoutRelightTicks(): number | undefined {
    const burnout = this.facts.torchBurnout;
    return burnout.relightsBySelf === true ? burnout.relightCheckAfter : undefined;
  }

  /**
   * The priority a diode's tick is scheduled with by `priorities.rules` (R34): the first rule for
   * the part (or for every part) whose condition holds. `undefined` on a target without rules, and,
   * `otherwise` false, where only an `otherwise` rule matches.
   */
  priorityFor(
    part: RedstonePartFamily,
    when: { readonly facingDiode: boolean; readonly turningOn: boolean },
    otherwise = true,
  ): number | undefined {
    const rules = this.facts.priorities.rules;
    if (rules === undefined) return undefined;
    for (const rule of rules) {
      if (rule.part !== undefined && rule.part !== part) continue;
      if (rule.when === 'facing_diode' && !when.facingDiode) continue;
      if (rule.when === 'turning_on' && !when.turningOn) continue;
      if (!otherwise && rule.when === 'otherwise') return undefined;
      return rule.priority;
    }
    return undefined;
  }

  /** Water and lava (`fluidFlow`, R36), if the target has them. */
  fluidFlow(): RedstoneFluidFlowFacts | undefined {
    return this.facts.fluidFlow;
  }

  /** Things on plates and buttons (`things`, R37), if the target has them. */
  thingFacts(): RedstoneThingFacts | undefined {
    return this.facts.things;
  }

  /** Sculk sensors (`vibrations`, R38), if the target has them. */
  vibrationFacts(): RedstoneVibrationFacts | undefined {
    return this.facts.vibrations;
  }

  /**
   * Whether a sculk sensor hears a change (`vibrations.heard`, R38); `false` without the facts or
   * for a change they do not list.
   */
  vibrationHeard(cause: RedstoneChangeCause): boolean {
    return this.facts.vibrations?.heard.includes(cause) === true;
  }

  /**
   * A sculk sensor's power for a change `distance` blocks away (centre to centre), or 0 out of
   * range: the measured `vibrations.powerByDistance` for a sculk sensor at a whole distance, else
   * the words' rule `max(1, 15 - floor(distance * 15 / range))` with the distance as it is (a
   * piston a step aside and a step along, about 1.41 away, gives 13: `stick_kinds`).
   */
  vibrationPower(distance: number, calibrated: boolean): number {
    const facts = this.facts.vibrations;
    if (facts === undefined) return 0;
    const range = calibrated ? facts.calibratedRange : facts.range;
    if (distance < 1 || distance > range) return 0;
    const measured =
      calibrated || !Number.isInteger(distance) ? undefined : facts.powerByDistance[distance - 1];
    return measured ?? Math.max(1, 15 - Math.floor((distance * 15) / range));
  }

  /** The part family of a block, or `undefined` for a block that is no redstone part. */
  familyOf(name: string): RedstonePartFamily | undefined {
    let family = this.byName.get(name);
    if (family === undefined) {
      family = this.families.get(factId(name)) ?? null;
      this.byName.set(name, family);
    }
    return family ?? undefined;
  }

  /** Every block id the facts name as a part, with its family. */
  partIds(): ReadonlyMap<string, RedstonePartFamily> {
    return this.families;
  }

  /** The kind of block the dust facts name (see the file's comment). */
  blockKind(state: BlockState | null): BlockKind {
    if (state === null) return 'air';
    let kind = this.stateKinds.get(state);
    if (kind === undefined) {
      kind = this.kindOfState(state);
      this.stateKinds.set(state, kind);
    }
    return kind;
  }

  private kindOfState(state: BlockState): BlockKind {
    const id = factId(state.name);
    if (id === 'air' || id === 'cave_air' || id === 'void_air') return 'air';
    if (id.endsWith('_slab')) {
      const type = state.properties.type;
      return type === 'top' ? 'slab_top' : type === 'double' ? 'conductor' : 'slab_bottom';
    }
    if (id.endsWith('_stairs')) return state.properties.half === 'top' ? 'stairs_top' : 'other';
    const cached = this.kinds.get(id);
    if (cached !== undefined) return cached;
    const kind = this.kindOfId(id);
    this.kinds.set(id, kind);
    return kind;
  }

  private kindOfId(id: string): BlockKind {
    const family = this.families.get(id);
    if (family === 'hopper') return 'hopper';
    if (family !== undefined)
      return CONDUCTING_FAMILIES.has(family) && id !== 'honey_block' ? 'conductor' : 'part';
    // Ice and sea lanterns are whole, see-through blocks that do not conduct: dust treats them as glass.
    if (id.includes('glass') || /(^|_)ice$/.test(id) || id === 'sea_lantern') return 'glass';
    if (id === 'glowstone') return 'glowstone';
    if (id.endsWith('leaves')) return 'leaves';
    if (NOT_FULL_WORDS.some((word) => word.test(id))) return 'other';
    return 'conductor';
  }

  /** Whether dust can stand on a block of this kind (`dust.standsOn`, `dust.notOn`). */
  dustStandsOn(kind: BlockKind): boolean {
    const word = kind === 'conductor' ? 'conductors' : kind;
    if (this.facts.dust.notOn.includes(word)) return false;
    return this.facts.dust.standsOn.includes(word);
  }

  /**
   * How a piston pushing a block treats it: it moves, breaks, or will not move. Minecraft's blocks
   * by the registry sweep (`pistons.sweep`, ADR 0138 D9, R30): a block in neither `stays` nor
   * `breaks` moves; on a target without the sweep, the blocks B900 tried (`pistons.moves`,
   * `breaks`, `willNotMove`), else it moves. An extended piston will not move (R29; the sweep
   * tried default states). A project block takes its type's outcome (`sweep.project`) as
   * `project` answers for it, and moves where it says nothing (D9).
   */
  pistonTreats(state: BlockState, project?: ProjectPushAnswers): RedstonePushOutcome {
    const id = factId(state.name);
    if (state.properties.extended === 'true' && this.families.get(id) === 'piston') return 'stays';
    if (!isVanilla(state.name)) return this.projectOutcome(state, project).push;
    if (this.facts.pistons.sweep !== undefined) {
      if (this.sweepStays.has(id)) return 'stays';
      if (this.sweepBreaks.has(id)) return 'breaks';
      return 'moves';
    }
    if (this.willNotMove.has(id)) return 'stays';
    if (this.breaks.has(id)) return 'breaks';
    if (this.moves.has(id)) return 'moves';
    return 'moves';
  }

  /**
   * What an extended sticky piston retracting does to the block it holds (`pistons.sweep`, R30):
   * it moves, stays, or pops off (stays, having lost its support).
   */
  pullTreats(state: BlockState, project?: ProjectPushAnswers): RedstonePullOutcome {
    if (!isVanilla(state.name)) return this.projectOutcome(state, project).pull;
    const id = factId(state.name);
    if (this.pistonTreats(state) !== 'moves') return this.popsPull.has(id) ? 'pops' : 'stays';
    return this.notPulled.has(id) ? 'stays' : 'moves';
  }

  /**
   * What a slime block a piston pushes does to the block beside it (`pistons.sweep`, R30): drags
   * it (moves), leaves it (stays), or it pops off.
   */
  slimePullTreats(state: BlockState, project?: ProjectPushAnswers): RedstonePullOutcome {
    if (!isVanilla(state.name)) return this.projectOutcome(state, project).slimePull;
    const id = factId(state.name);
    if (this.pistonTreats(state) !== 'moves') return this.popsSlimePull.has(id) ? 'pops' : 'stays';
    return this.notSticky.has(id) ? 'stays' : 'moves';
  }

  /** A project block's outcomes by its type (`pistons.sweep.project`, D9). */
  projectOutcome(state: BlockState, project?: ProjectPushAnswers): RedstoneProjectPushFacts {
    const table = this.facts.pistons.sweep?.project;
    if (table === undefined || project === undefined) return PLAIN_PROJECT_BLOCK;
    const type =
      project.blockType?.(state) ??
      (project.containerSlots?.(state) !== undefined
        ? 'container'
        : project.machine?.(state) === true
          ? 'machine'
          : undefined);
    return (type === undefined ? undefined : table[type]) ?? PLAIN_PROJECT_BLOCK;
  }

  /** The slots of a container the comparator fill rule was measured on, or `undefined`. */
  slotsOf(name: string): number | undefined {
    return this.containerSlots.get(factId(name));
  }

  /**
   * A measured comparator reading of a block in this state holding `holding` (items written
   * `<id> <count>`, ids without `minecraft:`), or `undefined`. An item the spike wrote without its
   * count matches any count of it.
   */
  otherReading(state: BlockState, holding: readonly string[] = []): number | undefined {
    const id = factId(state.name);
    for (const one of this.facts.comparator.otherBlocks) {
      if (one.holding.length !== holding.length) continue;
      if (
        !one.holding.every((want, i) => {
          const have = holding[i] as string;
          return want === have || (!want.includes(' ') && have.split(' ')[0] === want);
        })
      ) {
        continue;
      }
      const open = one.block.indexOf('[');
      const name = open < 0 ? one.block : one.block.slice(0, open);
      if (name !== id) continue;
      if (open >= 0) {
        const props = one.block.slice(open + 1, -1).split(',');
        if (
          !props.every((pair) => {
            const [key, value] = pair.split('=');
            return key !== undefined && state.properties[key] === value;
          })
        ) {
          continue;
        }
      }
      return one.signal;
    }
    return undefined;
  }

  /** A repeater's delay in game ticks for its `delay` setting (1 to 4). */
  repeaterDelay(setting: string | undefined): number {
    const n = Number(setting ?? '1');
    const key = (n >= 1 && n <= 4 ? n : 1) as 1 | 2 | 3 | 4;
    return this.facts.timing.repeater[key];
  }

  /** How long a button stays pressed. */
  buttonTicks(name: string): number {
    const id = factId(name);
    const { timing } = this.facts;
    if (id === 'stone_button') return timing.buttonStone;
    if (id === 'polished_blackstone_button') return timing.buttonPolishedBlackstone;
    return timing.buttonWood;
  }

  /**
   * The lowest and highest priority the facts list for a diode (repeater or comparator), and the
   * one in between for a repeater. The game gives the lowest to a diode whose output points into
   * another diode's side or back, the middle to a repeater turning off, and the highest
   * otherwise (verify at implementation, RL7: no kept trace depends on it).
   */
  diodePriority(
    family: 'repeater' | 'comparator',
    intoDiode: boolean,
    turningOff: boolean,
  ): number {
    const values = [...this.facts.priorities[family]].sort((a, b) => a - b);
    const lowest = values[0] ?? 0;
    const highest = values[values.length - 1] ?? 0;
    if (intoDiode) return lowest;
    if (family === 'repeater' && turningOff && values.length > 2) return values[1] ?? highest;
    return highest;
  }
}
