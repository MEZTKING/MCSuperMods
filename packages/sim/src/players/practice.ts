/**
 * Practice players at work (B728, ADR 0132 D10, amending ADR 0117 limit M14): up to seven stand-in
 * players beside Try it's own, driven from the panel "Your game" and by a type's round script
 * (`app/src/renderer/src/gamehub/rounds/`). Commands see them as players (`@a`, `@p`, `@r`, `@e`,
 * a name, `execute as`); this controller moves them and does what they do:
 *
 * - **join** (stand at a place, on a team) and **leave** (no selector finds them until they
 *   join again; their scores and tags stay, as a player's do while away);
 * - **walk** to a place, into an area or a box (B745) or beside another player, at a sprint,
 *   stepping up one block, falling where there is no ground down to the area's invisible floor,
 *   as you do (outside the area's columns there is no ground to know, so a practice player stands
 *   where it is; one put below the floor falls into the void); **stop** where they are (B745);
 * - **hit** another player (5 health a hit, two and a half hearts; armour, weapons and
 *   enchantments count only in Minecraft) or a thing such as a shop's interaction (`execute on
 *   attacker` finds the hitter; an interaction keeps its `attack` record, B745); **use** a thing
 *   (an interaction's `interaction` record, `execute on target`, B745); **knock out** (a hit that
 *   kills at once); **shoot** an arrow at a player or a thing (B745: a projectile, so the kill
 *   is the shooter's and `#minecraft:is_projectile` holds; an interaction lets it pass, K22);
 * - **break the block under** a player (in adventure mode only with an item whose `can_break`
 *   names the block, as in the game) or a block at a place; **place** a block at a place
 *   (B745: in creative any block, in survival one from the hotbar, never in adventure);
 * - **use** an item (its `consume_item` advancements fire, as eating does; a carrot on a stick
 *   and the other items that are not eaten are kept and count on `minecraft.used:<item>`, B745);
 * - **type** one of the game's commands (`/trigger withdraw`), **trigger** an objective with a
 *   value (B745: ready, back, a vote), and **pick** in a dialog (B745: the value filled into the
 *   button's `/trigger`, as the client sends it, K28).
 *
 * A hit or a shot fires the project's `player_hurt_entity` advancements of the hitter and
 * `entity_hurt_player` of a player hit (B745: `damage.source_entity` with its team, K22), tested
 * by `conditions.ts`. A death with a killer moves the kill scores (`playerDies`) and fires the
 * killer's `player_killed_entity` (with the killing blow, K24) and the victim's
 * `entity_killed_player` advancements of the project, as the game gives them, right after the
 * death and before the next tick. A fall below the world (world y -128) kills; a hit in the last
 * five seconds gives that kill to the hitter.
 *
 * Pure and deterministic like the rest of the package: the same actions give the same round.
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import type { FunctionEngine } from '../commands/functions.js';
import {
  KILL_CREDIT_TICKS,
  nbtMatches,
  playerHearts,
  type SimThing,
} from '../commands/games-commands.js';
import { PREVIEW_PLAYER_NAME } from '../commands/parse.js';
import { INTERACTION, touchInteraction } from '../commands/things.js';
import {
  countStatistic,
  holderOf,
  PREVIEW_PLAYER_UUID,
  parseSnbt,
  type SimAdvancement,
} from '../commands/vanilla.js';
import { PLAYER } from '../events/actions.js';
import type { BlockPos, BlockShapes, SimLog, Vec3 } from '../types.js';
import type { SimWorld } from '../world/sim-world.js';
import { type CommandActor, practiceUuid } from './actor.js';
import {
  type Blow,
  type ConditionSubject,
  damageMatches,
  damageSourceMatches,
  subjectMatches,
} from './conditions.js';
import { pickInDialog } from './dialogs.js';
import type { PracticeState } from './roster.js';

/** Blocks a practice player walks in a tick (a sprint, about 5.6 blocks a second; approximate). */
export const PRACTICE_WALK_SPEED = 0.28;

/** Health a practice hit takes (a stone sword's, as observed; armour is not counted). */
export const PRACTICE_HIT_DAMAGE = 5;

/**
 * Health a practice arrow takes (a bow drawn full; the game's varies with the arrow's speed, and
 * the spike saw 20 to 15 from six blocks, K22; approximate).
 */
export const PRACTICE_ARROW_DAMAGE = 5;

/**
 * Items a use does not eat (B745): they are kept and only count on `minecraft.used:<item>`
 * (a carrot on a stick rose on use, K26); every other item is eaten, as before.
 */
export const KEPT_ON_USE: readonly string[] = Object.freeze([
  'minecraft:carrot_on_a_stick',
  'minecraft:warped_fungus_on_a_stick',
  'minecraft:fishing_rod',
  'minecraft:bow',
  'minecraft:crossbow',
  'minecraft:shield',
  'minecraft:spyglass',
  'minecraft:goat_horn',
  'minecraft:compass',
  'minecraft:recovery_compass',
  'minecraft:clock',
]);

/** Blocks a practice player mines in one go when no count is given (B882). */
export const PRACTICE_MINE_COUNT = 8;

/** The world height below which a player dies in the void (the Overworld's bottom less 64). */
export const VOID_Y = -128;

/** How close counts as there already. */
const ARRIVED = 0.001;

/**
 * A place an action names: world positions, an area of the project, a box of world positions
 * (B745: walking into it goes to its middle, on its lowest blocks), or beside a player.
 */
export type PracticePlace =
  | { readonly pos: readonly [number, number, number] }
  | { readonly area: string }
  | {
      readonly box: {
        readonly from: readonly [number, number, number];
        readonly to: readonly [number, number, number];
      };
    }
  | { readonly player: string };

/** What an arrow is shot at: a player by name, or the nearest thing of a type. */
export type ShotTarget = string | { readonly thing: string };

/** What a practice player (or, for some, Try it's own player, named `Player`) does. */
export type PracticeAction =
  | {
      readonly do: 'join';
      readonly who: string;
      readonly team?: string;
      readonly at?: PracticePlace;
    }
  | { readonly do: 'leave'; readonly who: string }
  | { readonly do: 'walk'; readonly who: string; readonly to: PracticePlace }
  | { readonly do: 'hit'; readonly who: string; readonly target: string; readonly damage?: number }
  | { readonly do: 'knock_out'; readonly who: string; readonly by?: string }
  | { readonly do: 'break_under'; readonly who: string; readonly target?: string }
  | { readonly do: 'break'; readonly who: string; readonly at: readonly [number, number, number] }
  | { readonly do: 'hit_thing'; readonly who: string; readonly type: string }
  | { readonly do: 'use'; readonly who: string; readonly item: string }
  | { readonly do: 'type'; readonly who: string; readonly line: string }
  /** B745: stands still where they are (a walk stops). */
  | { readonly do: 'stop'; readonly who: string }
  /** B745: uses (right-clicks) the nearest thing of `type`, such as an interaction. */
  | { readonly do: 'use_thing'; readonly who: string; readonly type: string }
  /** B745: shoots an arrow at a player or a thing. */
  | {
      readonly do: 'shoot';
      readonly who: string;
      readonly target: ShotTarget;
      readonly damage?: number;
    }
  /** B745: `/trigger <objective>`, or with `set` or `add` and a value. */
  | {
      readonly do: 'trigger';
      readonly who: string;
      readonly objective: string;
      readonly value?: number;
      readonly how?: 'set' | 'add';
    }
  /**
   * B745: picks `choice` in a dialog (its first input) and presses `button` (the first that runs
   * a command when absent): the dialog given, one by id from the dialogs set with
   * {@link PracticePlayers.setDialogs}, else the last one opened on your screen.
   */
  | {
      readonly do: 'pick';
      readonly who: string;
      readonly choice?: string | number;
      readonly button?: number | string;
      readonly dialog?: JsonObject | string;
    }
  /** B745: places a block at a place (world positions). */
  | {
      readonly do: 'place';
      readonly who: string;
      readonly at: readonly [number, number, number];
      readonly block: string;
    }
  /**
   * B882: mines up to `count` blocks (8 by default) in a box of world positions, top layer first
   * (a Prison mine): in survival each block is picked up as itself and counts on
   * `minecraft.mined:<block>`.
   */
  | {
      readonly do: 'mine';
      readonly who: string;
      readonly box: {
        readonly from: readonly [number, number, number];
        readonly to: readonly [number, number, number];
      };
      readonly count?: number;
    };

/** What an action did, in plain words for the panel and What happened. */
export interface PracticeOutcome {
  readonly ok: boolean;
  readonly said: string;
}

/** One player's row for the panel "Your game" and the Game tab's live view. */
export interface PracticeView {
  readonly name: string;
  readonly online: boolean;
  readonly dead: boolean;
  /** Health and most health in half hearts (2 a heart), as the hearts row draws them. */
  readonly health: number;
  readonly most: number;
  /** The team's name and chat colour, or `null`. */
  readonly team: string | null;
  readonly colour: string | null;
  readonly gameMode: string;
  /** Feet, in world positions (rounded to a tenth). */
  readonly pos: readonly [number, number, number];
  readonly walking: boolean;
}

/** What the controller works on. */
export interface PracticeHost {
  readonly world: SimWorld;
  readonly shapes: BlockShapes;
  readonly functions: FunctionEngine;
  readonly log: SimLog;
  now(): number;
  /** An area of the project in the test area (`min`, `max` in area positions), or `undefined`. */
  area(id: string): { readonly min: BlockPos; readonly max: BlockPos } | undefined;
  /** Where Try it's own player stands (area positions). */
  playerPosition(): Vec3;
  /** Moves Try it's own player (area positions). */
  teleportPlayer(pos: Vec3): void;
  /** A block's name in plain words ("Red Bed"). */
  blockName(id: string): string;
  /** A player died with a killer or none, after the advancements (scripts' `entity.death`). */
  died?(victim: CommandActor, killer: CommandActor | undefined): void;
}

/** The practice players' controller; see the module comment. */
export class PracticePlayers {
  private readonly host: PracticeHost;
  private readonly pending: {
    victim: CommandActor;
    killer: CommandActor | undefined;
    projectile: boolean;
  }[] = [];
  private settling = false;
  /** Whether the blow being dealt now is a projectile (read when its death is heard). */
  private projectileBlow = false;
  /** The project's dialogs by id, for a pick that names one (B745). */
  private dialogLookup: (id: string) => JsonObject | undefined = () => undefined;

  constructor(host: PracticeHost) {
    this.host = host;
  }

  private get state() {
    return this.host.functions.state;
  }

  private get roster() {
    return this.state.games.practice;
  }

  /** The practice players, in the order they joined. */
  all(): readonly PracticeState[] {
    return this.roster.all();
  }

  /**
   * Adds a practice player (the next free name when none is given) standing beside you, or at
   * `at`; on `team` when that team exists. `undefined` when seven are already here or the name is
   * taken.
   */
  add(name?: string, options: { readonly team?: string; readonly at?: PracticePlace } = {}) {
    const chosen = name ?? this.roster.nextName([PREVIEW_PLAYER_NAME]);
    if (chosen === undefined) return undefined;
    const index = this.roster.size;
    const angle = (index / 7) * Math.PI * 2;
    const me = this.host.playerPosition();
    const beside = { x: me.x + Math.cos(angle) * 2, y: me.y, z: me.z + Math.sin(angle) * 2 };
    const pos = options.at === undefined ? beside : (this.placeOf(options.at) ?? beside);
    const added = this.roster.add(chosen, pos, [PREVIEW_PLAYER_NAME]);
    if (added === undefined) return undefined;
    this.host.log.info(`${chosen} joined the game as a practice player.`);
    if (options.team !== undefined) this.joinTeam(chosen, options.team);
    return added;
  }

  /** Takes a practice player away altogether (their scores and tags are forgotten). */
  remove(name: string): boolean {
    if (!this.roster.remove(name)) return false;
    const { state } = this;
    for (const objective of state.objectives.values()) objective.scores.delete(name);
    state.tags.delete(name);
    state.teamOf.delete(name);
    state.games.dead.delete(name);
    state.games.health.delete(name);
    state.games.gameModes.delete(name);
    state.games.slots.delete(name);
    state.games.hurtBy.delete(name);
    this.host.log.info(`${name} is no longer a practice player.`);
    return true;
  }

  /** Takes every practice player away and brings Try it's own player back into the game. */
  removeAll(): void {
    for (const one of [...this.roster.all()]) this.remove(one.name);
    this.roster.userAway = false;
  }

  /**
   * Try it's own player watches from outside the game (Watch a round, a headless round): no
   * selector finds you, as if you had left; `false` brings you back.
   */
  setUserAway(away: boolean): void {
    if (this.roster.userAway === away) return;
    this.roster.userAway = away;
    this.host.log.info(
      away
        ? 'You watch from outside the game; the practice players play.'
        : 'You are back in the game.',
    );
  }

  /** Whether Try it's own player watches from outside the game. */
  get userAway(): boolean {
    return this.roster.userAway;
  }

  /** Does one action; deaths it causes are settled before it returns. */
  act(action: PracticeAction): PracticeOutcome {
    const outcome = this.run(action);
    this.settle();
    if (outcome.said !== '') this.host.log.info(outcome.said);
    return outcome;
  }

  /** One tick: walks and falls; a fall below the world kills. Call after the functions' tick. */
  tick(): void {
    const { world } = this.host;
    for (const one of this.roster.online()) {
      if (this.state.games.dead.has(one.name)) continue;
      if (one.walkTo !== null) this.stepWalk(one);
      const inColumns =
        one.pos.x >= 0 && one.pos.x < world.sizeX && one.pos.z >= 0 && one.pos.z < world.sizeZ;
      if (inColumns) this.stepFall(one);
      if (one.pos.y + this.state.corner.y < VOID_Y) this.voidDeath(one);
    }
    this.settle();
  }

  /**
   * A player died (the function engine's host hears it from `playerDies`): queued, and settled
   * after the action or tick that caused it.
   */
  died(victim: CommandActor, killer: CommandActor | undefined): void {
    this.pending.push({ victim, killer, projectile: this.projectileBlow });
  }

  /**
   * The project's dialogs by id (B745), for a pick that names a dialog: the app reads them from
   * the lowered files. A pick with no dialog uses the last one opened on your screen.
   */
  setDialogs(lookup: (id: string) => JsonObject | undefined): void {
    this.dialogLookup = lookup;
  }

  /**
   * Gives the deaths' advancements and tells the host, in the order the deaths happened (the
   * function engine calls it when a run has ended; the grants' own runs come back here and wait).
   */
  settle(): void {
    if (this.settling) return;
    this.settling = true;
    try {
      this.settleNow();
    } finally {
      this.settling = false;
    }
  }

  private settleNow(): void {
    while (this.pending.length > 0) {
      const { victim, killer, projectile } = this.pending.shift() as (typeof this.pending)[number];
      if (killer !== undefined && killer.kind !== 'mob') {
        const blow: Blow = { source: this.subjectOf(killer), projectile };
        this.grant(
          killer,
          'minecraft:player_killed_entity',
          (c) =>
            entityConditionMatches(c.entity, 'minecraft:player', this.host.log) &&
            damageSourceMatches(c.killing_blow, blow, this.host.log),
        );
        this.grant(victim, 'minecraft:entity_killed_player', (c) =>
          entityConditionMatches(c.entity, 'minecraft:player', this.host.log),
        );
      }
      this.host.died?.(victim, killer);
    }
  }

  /** The players' rows for the panel: yours first, then the practice players. */
  views(): PracticeView[] {
    const out: PracticeView[] = [];
    const me = this.host.playerPosition();
    out.push(this.view(PREVIEW_PLAYER_NAME, !this.roster.userAway, me, false));
    for (const one of this.roster.all()) {
      out.push(this.view(one.name, one.online, one.pos, one.walkTo !== null));
    }
    return out;
  }

  // -------------------------------------------------------------------------------------------

  private view(name: string, online: boolean, pos: Vec3, walking: boolean): PracticeView {
    const { state } = this;
    const hearts = playerHearts(state.games, name);
    const teamName = state.teamOf.get(name);
    const team = teamName === undefined ? undefined : state.teams.get(teamName);
    const { corner } = state;
    const tenth = (n: number): number => Math.round(n * 10) / 10;
    return {
      name,
      online,
      dead: hearts.dead,
      health: hearts.health,
      most: hearts.most,
      team: team?.displayName ?? teamName ?? null,
      colour: team === undefined || team.colour === 'reset' ? null : team.colour,
      gameMode: state.games.gameMode(name),
      pos: [tenth(pos.x + corner.x), tenth(pos.y + corner.y), tenth(pos.z + corner.z)],
      walking,
    };
  }

  private run(action: PracticeAction): PracticeOutcome {
    switch (action.do) {
      case 'join':
        return this.join(action.who, action.team, action.at);
      case 'leave':
        return this.leave(action.who);
      case 'walk':
        return this.walk(action.who, action.to);
      case 'hit':
        return this.hit(action.who, action.target, action.damage ?? PRACTICE_HIT_DAMAGE);
      case 'knock_out':
        return this.knockOut(action.who, action.by);
      case 'break_under':
        return this.breakUnder(action.who, action.target ?? action.who);
      case 'break':
        return this.breakAt(action.who, action.at);
      case 'hit_thing':
        return this.hitThing(action.who, action.type);
      case 'use':
        return this.use(action.who, action.item);
      case 'type':
        return this.type(action.who, action.line);
      case 'stop':
        return this.stop(action.who);
      case 'use_thing':
        return this.useThing(action.who, action.type);
      case 'shoot':
        return this.shoot(action.who, action.target, action.damage ?? PRACTICE_ARROW_DAMAGE);
      case 'trigger':
        return this.trigger(action);
      case 'pick':
        return this.pick(action);
      case 'place':
        return this.place(action.who, action.at, action.block);
      case 'mine':
        return this.mine(action.who, action.box, action.count ?? PRACTICE_MINE_COUNT);
    }
  }

  /** Try it's own player or a practice player by name, with whether it is in the game. */
  private actorOf(name: string): CommandActor | undefined {
    if (name === PREVIEW_PLAYER_NAME) return PLAYER;
    return this.roster.get(name)?.actor;
  }

  private online(name: string): boolean {
    if (name === PREVIEW_PLAYER_NAME) return !this.roster.userAway;
    return this.roster.get(name)?.online === true;
  }

  private positionOf(name: string): Vec3 | undefined {
    if (name === PREVIEW_PLAYER_NAME) return this.host.playerPosition();
    return this.roster.get(name)?.pos;
  }

  private placeOf(place: PracticePlace): Vec3 | undefined {
    const { corner } = this.state;
    if ('pos' in place) {
      const [x, y, z] = place.pos;
      return { x: x - corner.x, y: y - corner.y, z: z - corner.z };
    }
    if ('area' in place) {
      const box = this.host.area(place.area);
      if (box === undefined) return undefined;
      return {
        x: (box.min.x + box.max.x + 1) / 2,
        y: box.min.y,
        z: (box.min.z + box.max.z + 1) / 2,
      };
    }
    if ('box' in place) {
      const { from, to } = place.box;
      const low = (i: 0 | 1 | 2): number => Math.min(from[i], to[i]);
      const high = (i: 0 | 1 | 2): number => Math.max(from[i], to[i]);
      return {
        x: (low(0) + high(0) + 1) / 2 - corner.x,
        y: low(1) - corner.y,
        z: (low(2) + high(2) + 1) / 2 - corner.z,
      };
    }
    const at = this.positionOf(place.player);
    return at === undefined ? undefined : { x: at.x + 1, y: at.y, z: at.z };
  }

  private joinTeam(name: string, team: string): void {
    if (!this.state.teams.has(team)) {
      this.host.log.info(`There is no team ${team} yet; ${name} joins no team.`);
      return;
    }
    this.host.functions.runLine(`team join ${team} ${name}`, { as: null, quiet: true });
  }

  private join(name: string, team: string | undefined, at: PracticePlace | undefined) {
    if (name === PREVIEW_PLAYER_NAME) {
      this.setUserAway(false);
      if (at !== undefined) {
        const pos = this.placeOf(at);
        if (pos !== undefined) this.host.teleportPlayer(pos);
      }
      if (team !== undefined) this.joinTeam(name, team);
      return { ok: true, said: '' };
    }
    const one = this.roster.get(name);
    if (one === undefined) {
      const added = this.add(name, {
        ...(team === undefined ? {} : { team }),
        ...(at === undefined ? {} : { at }),
      });
      return added === undefined
        ? {
            ok: false,
            said: `${name} cannot join: seven practice players are here, or the name is taken.`,
          }
        : { ok: true, said: '' };
    }
    if (at !== undefined) {
      const pos = this.placeOf(at);
      if (pos !== undefined) one.pos = pos;
    }
    if (!one.online) {
      one.online = true;
      this.host.functions.runLine(
        `tellraw @a {"text":"${name} joined the game","color":"yellow"}`,
        {
          as: null,
          quiet: true,
        },
      );
    }
    if (team !== undefined) this.joinTeam(name, team);
    return { ok: true, said: '' };
  }

  private leave(name: string): PracticeOutcome {
    if (name === PREVIEW_PLAYER_NAME) {
      this.setUserAway(true);
      return { ok: true, said: '' };
    }
    const one = this.roster.get(name);
    if (one === undefined || !one.online) return { ok: false, said: `${name} is not in the game.` };
    this.host.functions.runLine(`tellraw @a {"text":"${name} left the game","color":"yellow"}`, {
      as: null,
      quiet: true,
    });
    one.online = false;
    one.walkTo = null;
    // B882 (K35): leaving counts on `minecraft.custom:minecraft.leave_game`, read at the rejoin.
    countStatistic(this.state, name, 'minecraft.custom:minecraft.leave_game');
    return { ok: true, said: '' };
  }

  /** A practice player who can act now, or why not. */
  private able(name: string): PracticeState | string {
    const one = this.roster.get(name);
    if (one === undefined) return `${name} is not a practice player.`;
    if (!one.online) return `${name} is not in the game.`;
    if (this.state.games.dead.has(name)) return `${name} is dead and respawns in a moment.`;
    return one;
  }

  private walk(name: string, to: PracticePlace): PracticeOutcome {
    const one = this.able(name);
    if (typeof one === 'string') return { ok: false, said: one };
    const pos = this.placeOf(to);
    if (pos === undefined) return { ok: false, said: `${name} does not know where that is.` };
    one.walkTo = pos;
    return { ok: true, said: '' };
  }

  private stepWalk(one: PracticeState): void {
    const target = one.walkTo;
    if (target === null) return;
    const dx = target.x - one.pos.x;
    const dz = target.z - one.pos.z;
    const far = Math.hypot(dx, dz);
    if (far <= ARRIVED) {
      one.walkTo = null;
      return;
    }
    const last = far <= PRACTICE_WALK_SPEED;
    // A movement speed of 0 holds a player still (a head start), as it holds you (B727).
    if ((this.state.games.attribute(one.name, 'minecraft:movement_speed') ?? 1) <= 0) return;
    one.yaw = (Math.atan2(-dx, dz) * 180) / Math.PI;
    const step = Math.min(PRACTICE_WALK_SPEED, far);
    const next = {
      x: one.pos.x + (dx / far) * step,
      y: one.pos.y,
      z: one.pos.z + (dz / far) * step,
    };
    const feet = this.cell(next, 0);
    if (this.solid(feet)) {
      // Step up one block when the two above are free, as walking up a step does.
      if (one.fall === 0 && !this.solid(this.cell(next, 1)) && !this.solid(this.cell(next, 2))) {
        one.pos = { ...next, y: Math.floor(next.y) + 1 };
        if (last) one.walkTo = null;
        return;
      }
      one.walkTo = null;
      this.host.log.info(`${one.name} cannot get any further that way.`);
      return;
    }
    if (this.solid(this.cell(next, 1))) {
      one.walkTo = null;
      this.host.log.info(`${one.name} cannot get any further that way.`);
      return;
    }
    one.pos = next;
    if (last) one.walkTo = null;
  }

  private stepFall(one: PracticeState): void {
    // The area's invisible floor holds a practice player as it holds you (limit L15); one put
    // below it falls on into the void.
    const floor = one.pos.y >= 0 ? -1 : Number.NEGATIVE_INFINITY;
    const ground = (cy: number): boolean =>
      cy <= floor || this.solid({ x: Math.floor(one.pos.x), y: cy, z: Math.floor(one.pos.z) });
    const standing = one.pos.y - Math.floor(one.pos.y) < 0.001 && ground(Math.floor(one.pos.y) - 1);
    if (standing) {
      one.fall = 0;
      return;
    }
    one.fall = Math.min(3.92, (one.fall + 0.08) * 0.98);
    let y = one.pos.y - one.fall;
    // Land on the first solid block passed on the way down.
    for (let cy = Math.ceil(one.pos.y) - 1; cy >= Math.floor(y); cy -= 1) {
      if (ground(cy) && cy + 1 <= one.pos.y) {
        y = cy + 1;
        one.fall = 0;
        break;
      }
    }
    one.pos = { ...one.pos, y };
  }

  private cell(pos: Vec3, up: number): BlockPos {
    return { x: Math.floor(pos.x), y: Math.floor(pos.y) + up, z: Math.floor(pos.z) };
  }

  private solid(pos: BlockPos): boolean {
    const { world } = this.host;
    if (!world.inBounds(pos)) return false;
    const state = world.get(pos);
    return state !== null && this.host.shapes.collision(state).length > 0;
  }

  private voidDeath(one: PracticeState): void {
    const hurt = this.state.games.hurtBy.get(one.name);
    const killer =
      hurt !== undefined && this.host.now() - hurt.tick <= KILL_CREDIT_TICKS ? hurt.by : undefined;
    const by = killer === undefined ? undefined : holderOf(killer);
    this.host.functions.playerDies(
      one.actor,
      by === undefined
        ? `${one.name} fell out of the world`
        : `${one.name} was knocked into the void by ${by}`,
      killer,
    );
  }

  /**
   * Hurts a player (yours or a practice player); a hit to nothing left kills, with the kill. The
   * hitter's `player_hurt_entity` and the player's `entity_hurt_player` advancements fire first.
   */
  private hurt(
    victimName: string,
    by: CommandActor,
    damage: number,
    projectile = false,
  ): PracticeOutcome {
    const victim = this.actorOf(victimName);
    if (victim === undefined || !this.online(victimName)) {
      return { ok: false, said: `${victimName} is not in the game.` };
    }
    const { games } = this.state;
    const byName = holderOf(by);
    if (games.dead.has(victimName)) return { ok: false, said: `${victimName} is already dead.` };
    const mode = games.gameMode(victimName);
    if (mode === 'creative' || mode === 'spectator') {
      return { ok: false, said: `${victimName} plays in ${mode} mode and cannot be hurt.` };
    }
    if (games.rule('pvp') === false) {
      return { ok: false, said: 'Players cannot hurt each other: the game rule pvp is off.' };
    }
    const teamA = this.state.teamOf.get(byName);
    const teamB = this.state.teamOf.get(victimName);
    if (
      teamA !== undefined &&
      teamA === teamB &&
      this.state.teams.get(teamA)?.friendlyFire === false
    ) {
      return {
        ok: false,
        said: `${byName} and ${victimName} are on one team, which does not hurt its own.`,
      };
    }
    games.hurtBy.set(victimName, { by, tick: this.host.now() });
    const blow: Blow = { source: this.subjectOf(by), projectile };
    const struck = this.subjectOf(victim);
    if (by.kind !== 'mob') {
      this.grant(
        by,
        'minecraft:player_hurt_entity',
        (c) =>
          subjectMatches(c.entity, struck, this.host.log) &&
          damageMatches(c.damage, blow, this.host.log),
      );
    }
    this.grant(victim, 'minecraft:entity_hurt_player', (c) =>
      damageMatches(c.damage, blow, this.host.log),
    );
    const health = games.healthOf(victimName) - damage;
    if (health > 0) {
      games.health.set(victimName, health);
      return {
        ok: true,
        said: projectile ? `${byName} shot ${victimName}.` : `${byName} hit ${victimName}.`,
      };
    }
    this.projectileBlow = projectile;
    try {
      this.host.functions.playerDies(
        victim,
        projectile ? `${victimName} was shot by ${byName}` : `${victimName} was slain by ${byName}`,
        by,
      );
    } finally {
      this.projectileBlow = false;
    }
    return { ok: true, said: '' };
  }

  /** Someone as an advancement's condition sees them: type, team and tags. */
  private subjectOf(actor: CommandActor): ConditionSubject {
    const holder = holderOf(actor);
    const team = this.state.teamOf.get(holder);
    const tags = [...(this.state.tags.get(holder) ?? [])];
    const type =
      actor.kind === 'mob'
        ? (this.state.games.things.get(actor.id)?.type ?? 'minecraft:entity')
        : 'minecraft:player';
    return {
      type,
      ...(team === undefined ? {} : { team }),
      data: { Tags: tags },
    };
  }

  /** A thing as an advancement's condition sees it: its type and data (its `Tags` included). */
  private thingSubject(thing: SimThing): ConditionSubject {
    return { type: thing.type, data: thing.data };
  }

  private hit(name: string, target: string, damage: number): PracticeOutcome {
    const who = this.attacker(name);
    if (typeof who === 'string') return { ok: false, said: who };
    return this.hurt(target, who, damage);
  }

  private knockOut(victim: string, by: string | undefined): PracticeOutcome {
    if (by === undefined) {
      const actor = this.actorOf(victim);
      if (actor === undefined || !this.online(victim)) {
        return { ok: false, said: `${victim} is not in the game.` };
      }
      this.host.functions.playerDies(actor, `${victim} died`);
      return { ok: true, said: '' };
    }
    const who = this.attacker(by);
    if (typeof who === 'string') return { ok: false, said: who };
    return this.hurt(victim, who, Number.POSITIVE_INFINITY);
  }

  /** The hitter: a practice player who can act, or Try it's own player in the game. */
  private attacker(name: string): CommandActor | string {
    if (name === PREVIEW_PLAYER_NAME) {
      if (this.roster.userAway) return 'You watch from outside the game.';
      if (this.state.games.dead.has(name)) return 'You are dead; you respawn in a moment.';
      if (this.state.games.gameMode(name) === 'spectator') return 'A spectator only watches.';
      return PLAYER;
    }
    const one = this.able(name);
    if (typeof one === 'string') return one;
    if (this.state.games.gameMode(name) === 'spectator') {
      return `${name} is a spectator and only watches.`;
    }
    return one.actor;
  }

  private breakUnder(name: string, target: string): PracticeOutcome {
    const at = this.positionOf(target);
    if (at === undefined || !this.online(target)) {
      return { ok: false, said: `${target} is not in the game.` };
    }
    const pos = this.cell({ ...at, y: at.y - 0.001 }, 0);
    return this.breakCell(name, pos);
  }

  private breakAt(name: string, at: readonly [number, number, number]): PracticeOutcome {
    const { corner } = this.state;
    return this.breakCell(name, {
      x: Math.floor(at[0] - corner.x),
      y: Math.floor(at[1] - corner.y),
      z: Math.floor(at[2] - corner.z),
    });
  }

  private breakCell(name: string, pos: BlockPos): PracticeOutcome {
    const who = this.attacker(name);
    if (typeof who === 'string') return { ok: false, said: who };
    const { world } = this.host;
    const state = world.inBounds(pos) ? world.get(pos) : null;
    if (state === null) return { ok: false, said: `There is no block there for ${name} to break.` };
    if (
      this.state.games.gameMode(name) === 'adventure' &&
      !this.mayBreakInAdventure(who, state.name)
    ) {
      return {
        ok: false,
        said: `${name} plays in adventure mode and holds nothing that may break ${this.host.blockName(state.name)}.`,
      };
    }
    const { corner } = this.state;
    this.host.functions.runLine(
      `setblock ${pos.x + corner.x} ${pos.y + corner.y} ${pos.z + corner.z} minecraft:air`,
      { as: null, quiet: true },
    );
    return { ok: true, said: `${name} broke ${this.host.blockName(state.name)}.` };
  }

  /** Whether an item in the player's hands names the block in its `can_break` (B720 K14). */
  private mayBreakInAdventure(who: CommandActor, block: string): boolean {
    const hotbar =
      who.kind === 'practice' ? (this.roster.get(who.name)?.inventory.slots ?? []) : [];
    if (who.kind === 'player') {
      this.host.log.onlyInMinecraft(
        'breaking blocks in adventure mode with your own items (Try it’s hotbar items carry no can_break)',
      );
      return false;
    }
    return hotbar.some((stack) => canBreak(stack?.components?.['minecraft:can_break'], block));
  }

  /** The nearest thing of `type` to a player, or why there is none. */
  private nearestThing(name: string, type: string): SimThing | string {
    const at = this.positionOf(name);
    if (at === undefined) return `${name} is not in the game.`;
    const wanted = type.includes(':') ? type : `minecraft:${type}`;
    let best: { thing: SimThing; far: number } | undefined;
    for (const thing of this.state.games.things.values()) {
      if (thing.type !== wanted) continue;
      const far = Math.hypot(thing.pos.x - at.x, thing.pos.y - at.y, thing.pos.z - at.z);
      if (best === undefined || far < best.far) best = { thing, far };
    }
    return best?.thing ?? `There is no ${thingWords(wanted)} near ${name}.`;
  }

  /** The UUID an interaction's record keeps for a player. */
  private uuidOf(who: CommandActor): string {
    return who.kind === 'practice' ? practiceUuid(who.name) : PREVIEW_PLAYER_UUID;
  }

  private hitThing(name: string, type: string): PracticeOutcome {
    const who = this.attacker(name);
    if (typeof who === 'string') return { ok: false, said: who };
    const thing = this.nearestThing(name, type);
    if (typeof thing === 'string') return { ok: false, said: thing };
    // B744's record: an interaction keeps who hit it (`attack`), as the game does (K22).
    if (thing.type === INTERACTION) {
      touchInteraction(thing, 'attack', who, this.uuidOf(who), this.host.now());
    } else thing.attacker = who;
    const struck = this.thingSubject(thing);
    const blow: Blow = { source: this.subjectOf(who), projectile: false };
    this.grant(
      who,
      'minecraft:player_hurt_entity',
      (c) =>
        subjectMatches(c.entity, struck, this.host.log) &&
        damageMatches(c.damage, blow, this.host.log),
    );
    return { ok: true, said: `${name} hit the ${thingWords(thing.type)}.` };
  }

  private useThing(name: string, type: string): PracticeOutcome {
    const who = this.attacker(name);
    if (typeof who === 'string') return { ok: false, said: who };
    const thing = this.nearestThing(name, type);
    if (typeof thing === 'string') return { ok: false, said: thing };
    if (thing.type === INTERACTION) {
      touchInteraction(thing, 'interaction', who, this.uuidOf(who), this.host.now());
    } else {
      this.host.log.onlyInMinecraft(`using a ${thingWords(thing.type)} (Try it uses interactions)`);
    }
    const used = this.thingSubject(thing);
    this.grant(who, 'minecraft:player_interacted_with_entity', (c) =>
      subjectMatches(c.entity, used, this.host.log),
    );
    return { ok: true, said: `${name} used the ${thingWords(thing.type)}.` };
  }

  private stop(name: string): PracticeOutcome {
    const one = this.able(name);
    if (typeof one === 'string') return { ok: false, said: one };
    const was = one.walkTo !== null;
    one.walkTo = null;
    return { ok: true, said: was ? `${name} stopped.` : '' };
  }

  private shoot(name: string, target: ShotTarget, damage: number): PracticeOutcome {
    const who = this.attacker(name);
    if (typeof who === 'string') return { ok: false, said: who };
    if (typeof target === 'string') return this.hurt(target, who, damage, true);
    const thing = this.nearestThing(name, target.thing);
    if (typeof thing === 'string') return { ok: false, said: thing };
    // K22: an interaction is not hit by projectiles: the arrow passes through it.
    if (thing.type === INTERACTION) {
      return { ok: true, said: `${name}’s arrow passed through the interaction.` };
    }
    thing.attacker = who;
    const struck = this.thingSubject(thing);
    const blow: Blow = { source: this.subjectOf(who), projectile: true };
    this.grant(
      who,
      'minecraft:player_hurt_entity',
      (c) =>
        subjectMatches(c.entity, struck, this.host.log) &&
        damageMatches(c.damage, blow, this.host.log),
    );
    return { ok: true, said: `${name} shot the ${thingWords(thing.type)}.` };
  }

  private trigger(action: Extract<PracticeAction, { do: 'trigger' }>): PracticeOutcome {
    const how = action.how ?? (action.value === undefined ? undefined : 'set');
    const line =
      how === undefined
        ? `trigger ${action.objective}`
        : `trigger ${action.objective} ${how} ${Math.trunc(action.value ?? 1)}`;
    return this.type(action.who, line);
  }

  private pick(action: Extract<PracticeAction, { do: 'pick' }>): PracticeOutcome {
    const who = this.attacker(action.who);
    if (typeof who === 'string') return { ok: false, said: who };
    const dialog = this.dialogOf(action.dialog);
    if (dialog === undefined) return { ok: false, said: `${action.who} has no dialog open.` };
    const pick = pickInDialog(dialog, action.choice, action.button);
    if (!pick.ok) return { ok: false, said: pick.why };
    const answer = this.host.functions.runLine(pick.line, { as: who, quiet: true });
    if (answer.result !== 'ran') {
      return { ok: false, said: answer.answer.join(' ') || `${action.who}’s pick did nothing.` };
    }
    return {
      ok: true,
      said:
        pick.value === undefined
          ? `${action.who} pressed ${pick.label === '' ? 'the button' : `“${pick.label}”`}.`
          : `${action.who} picked ${pick.value}.`,
    };
  }

  /** The dialog a pick names, or the last one opened on your screen. */
  private dialogOf(dialog: JsonObject | string | undefined): JsonObject | undefined {
    if (isRecord(dialog)) return dialog;
    if (typeof dialog === 'string') return this.dialogLookup(dialog);
    const shown = this.state.dialog;
    if (shown === null) return undefined;
    return shown.inline ?? this.dialogLookup(shown.id);
  }

  /** Mines blocks in a box, top layer first (B882); see {@link PracticeAction}. */
  private mine(
    name: string,
    box: {
      readonly from: readonly [number, number, number];
      readonly to: readonly [number, number, number];
    },
    count: number,
  ): PracticeOutcome {
    const who = this.attacker(name);
    if (typeof who === 'string') return { ok: false, said: who };
    const { world } = this.host;
    const { corner } = this.state;
    const low = (i: 0 | 1 | 2): number => Math.min(box.from[i], box.to[i]);
    const high = (i: 0 | 1 | 2): number => Math.max(box.from[i], box.to[i]);
    const mode = this.state.games.gameMode(name);
    const one = who.kind === 'practice' ? this.roster.get(who.name) : undefined;
    const mined = new Map<string, number>();
    let left = Math.max(1, Math.trunc(count));
    let refused: string | undefined;
    for (let y = high(1); y >= low(1) && left > 0; y -= 1) {
      for (let z = low(2); z <= high(2) && left > 0; z += 1) {
        for (let x = low(0); x <= high(0) && left > 0; x += 1) {
          const pos = { x: x - corner.x, y: y - corner.y, z: z - corner.z };
          const state = world.inBounds(pos) ? world.get(pos) : null;
          if (state === null) continue;
          if (mode === 'adventure' && !this.mayBreakInAdventure(who, state.name)) {
            refused = state.name;
            continue;
          }
          this.host.functions.runLine(`setblock ${x} ${y} ${z} minecraft:air`, {
            as: null,
            quiet: true,
          });
          left -= 1;
          mined.set(state.name, (mined.get(state.name) ?? 0) + 1);
          countStatistic(this.state, name, `minecraft.mined:${state.name.replace(':', '.')}`);
          // In survival the block is picked up; in creative nothing drops.
          if (mode === 'survival' && one !== undefined) one.inventory.give(state.name, 1);
        }
      }
    }
    if (mined.size === 0) {
      return {
        ok: false,
        said:
          refused === undefined
            ? `There is nothing left for ${name} to mine there.`
            : `${name} plays in adventure mode and holds nothing that may break ${this.host.blockName(refused)}.`,
      };
    }
    if (mode === 'survival') {
      this.host.log.onlyInMinecraft(
        'what a mined block drops by its loot table (a practice player picks up the block itself)',
      );
    }
    const words = [...mined].map(([id, n]) => `${n} ${this.host.blockName(id)}`).join(' and ');
    return { ok: true, said: `${name} mined ${words}.` };
  }

  private place(
    name: string,
    at: readonly [number, number, number],
    block: string,
  ): PracticeOutcome {
    const who = this.attacker(name);
    if (typeof who === 'string') return { ok: false, said: who };
    const { corner } = this.state;
    const pos = {
      x: Math.floor(at[0] - corner.x),
      y: Math.floor(at[1] - corner.y),
      z: Math.floor(at[2] - corner.z),
    };
    const { world } = this.host;
    if (!world.inBounds(pos)) return { ok: false, said: `That place is outside the test area.` };
    const id = block.includes(':') ? block : `minecraft:${block}`;
    if (world.get(pos) !== null) {
      return { ok: false, said: `There is a block there already for ${name} to place against.` };
    }
    const mode = this.state.games.gameMode(name);
    if (mode === 'adventure' || mode === 'spectator') {
      return { ok: false, said: `${name} plays in ${mode} mode and cannot place blocks.` };
    }
    let slot = -1;
    const one = who.kind === 'practice' ? this.roster.get(who.name) : undefined;
    if (mode !== 'creative') {
      if (one === undefined) return { ok: false, said: 'Place your own blocks from the hotbar.' };
      slot = one.inventory.slots.findIndex((stack) => stack?.id === id);
      if (slot < 0) return { ok: false, said: `${name} has no ${this.host.blockName(id)}.` };
    }
    const answer = this.host.functions.runLine(
      `setblock ${pos.x + corner.x} ${pos.y + corner.y} ${pos.z + corner.z} ${id}`,
      { as: null, quiet: true },
    );
    if (answer.result !== 'ran') {
      return { ok: false, said: `${name} cannot place ${this.host.blockName(id)}.` };
    }
    if (one !== undefined && slot >= 0) {
      const stack = one.inventory.slots[slot];
      if (stack != null) {
        one.inventory.set(slot, stack.count > 1 ? { ...stack, count: stack.count - 1 } : null);
      }
    }
    return { ok: true, said: `${name} placed ${this.host.blockName(id)}.` };
  }

  private use(name: string, item: string): PracticeOutcome {
    const who = this.attacker(name);
    if (typeof who === 'string' || who.kind !== 'practice') {
      return {
        ok: false,
        said: typeof who === 'string' ? who : 'Use your own items from the hotbar.',
      };
    }
    const one = this.roster.get(who.name) as PracticeState;
    const id = item.includes(':') ? item : `minecraft:${item}`;
    const slot = one.inventory.slots.findIndex((stack) => stack?.id === id);
    const stack = slot < 0 ? null : one.inventory.slots[slot];
    if (stack == null) return { ok: false, said: `${name} has no ${id}.` };
    // B745: the use counts on `minecraft.used:<item>` (K26: a carrot on a stick rose on use).
    const used = `minecraft.used:${id.replace(':', '.')}`;
    for (const objective of this.state.objectives.values()) {
      if (objective.criterion !== used) continue;
      objective.scores.set(name, ((objective.scores.get(name) ?? 0) + 1) | 0);
    }
    if (KEPT_ON_USE.includes(id)) return { ok: true, said: `${name} used ${id}.` };
    one.inventory.set(slot, stack.count > 1 ? { ...stack, count: stack.count - 1 } : null);
    this.grant(who, 'minecraft:consume_item', (c) => itemConditionMatches(c.item, stack));
    return { ok: true, said: `${name} used ${id}.` };
  }

  private type(name: string, line: string): PracticeOutcome {
    const who = this.attacker(name);
    if (typeof who === 'string') return { ok: false, said: who };
    const answer = this.host.functions.runLine(line, { as: who });
    return { ok: answer.result === 'ran', said: answer.answer.join(' ') };
  }

  /**
   * Grants every criterion of the project's advancements with this trigger whose conditions
   * pass, as the game gives them (`advancement grant ... only`), so rewards run as the player.
   */
  private grant(
    actor: CommandActor,
    trigger: string,
    passes: (conditions: JsonObject) => boolean,
  ): void {
    const holder = holderOf(actor);
    for (const advancement of this.host.functions.projectAdvancements()) {
      for (const [criterion, one] of Object.entries(advancement.triggers ?? {})) {
        if (one.trigger !== trigger || !passes(one.conditions)) continue;
        if (this.done(holder, advancement, criterion)) continue;
        this.host.functions.runLine(
          `advancement grant ${holder} only ${advancement.id} ${criterion}`,
          { as: null, quiet: true },
        );
      }
    }
  }

  private done(holder: string, advancement: SimAdvancement, criterion: string): boolean {
    return this.state.advancements.get(holder)?.get(advancement.id)?.has(criterion) === true;
  }
}

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A thing's type in words ("interaction", "block display"). */
const thingWords = (type: string): string => type.replace(/^minecraft:/, '').replaceAll('_', ' ');

/**
 * Whether an advancement's entity condition passes for an entity of `type`: the 26.x loot
 * condition form (`entity_properties` with a predicate, or a list of them) or the older bare
 * predicate. Only the entity type is read; any other part is said once and passes.
 */
export function entityConditionMatches(
  condition: Json | undefined,
  type: string,
  log: SimLog,
): boolean {
  if (condition === undefined) return true;
  if (Array.isArray(condition))
    return condition.every((one) => entityConditionMatches(one, type, log));
  if (!isRecord(condition)) return true;
  const kind = condition.condition ?? condition.type;
  const predicate =
    kind === 'minecraft:entity_properties' || kind === 'entity_properties'
      ? condition.predicate
      : condition;
  if (!isRecord(predicate)) return true;
  for (const [key, value] of Object.entries(predicate)) {
    if (key === 'type' || key === 'minecraft:entity_type') {
      if (!typeMatches(value, type)) return false;
    } else {
      log.onlyInMinecraft(`the entity test ${key} of an advancement (Try it passes it)`);
    }
  }
  return true;
}

function typeMatches(value: Json, type: string): boolean {
  if (typeof value === 'string') {
    if (value.startsWith('#')) return true;
    return (value.includes(':') ? value : `minecraft:${value}`) === type;
  }
  if (Array.isArray(value)) return value.some((one) => typeMatches(one, type));
  return true;
}

/** Whether an advancement's item condition passes for a stack: its items and custom data. */
export function itemConditionMatches(
  condition: Json | undefined,
  stack: { readonly id: string; readonly components?: JsonObject },
): boolean {
  if (!isRecord(condition)) return true;
  const items = condition.items;
  if (items !== undefined && !typeMatches(items, stack.id)) return false;
  const predicates = condition.predicates;
  if (isRecord(predicates)) {
    const wanted = predicates['minecraft:custom_data'];
    if (wanted !== undefined) {
      const pattern = typeof wanted === 'string' ? parseSnbt(wanted) : wanted;
      if (!nbtMatches(stack.components?.['minecraft:custom_data'], pattern)) return false;
    }
  }
  return true;
}

/** Whether a `can_break` component names a block (a block id, a list, or a list of predicates). */
function canBreak(component: Json | undefined, block: string): boolean {
  if (component === undefined) return false;
  if (Array.isArray(component)) return component.some((one) => canBreak(one, block));
  if (!isRecord(component)) return false;
  const blocks = component.blocks;
  if (blocks === undefined) return false;
  return typeMatches(blocks, block);
}
