/**
 * The advancement criteria Try it grants from what players do (B742, ADR 0132 D4, K30): the
 * criteria a story's lowering writes, each with its own guard (the `player` condition, so a step
 * done out of order is not granted).
 *
 * - `minecraft:player_interacted_with_entity`: a player (you or a practice player) uses an entity,
 *   such as the interaction standing in front of a story's person; the entity's condition reads
 *   its type, its tags and its data (`minecraft:nbt`).
 * - `minecraft:player_killed_entity`: you kill a mob by hand (practice players' kills are granted
 *   by `players/practice.ts`, B728).
 * - `minecraft:location`: checked each tick for every living player at their feet (the
 *   `player_in_box` form).
 * - `minecraft:impossible`: only commands grant it, as in the game.
 *
 * Each criterion is granted as the game grants it (`advancement grant <player> only <id>
 * <criterion>`), so the rewards run as the player. A part of a condition Try it cannot work out
 * is said once as "Only in Minecraft" and passes, as `players/practice.ts` does; any other
 * trigger a story uses (`inventory_changed` and the rest) is said once and never granted here.
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import type { VanillaChatAnswer } from '../commands/functions.js';
import { nbtMatches } from '../commands/games-commands.js';
import {
  type CommandState,
  holderOf,
  parseSnbt,
  type SimAdvancement,
} from '../commands/vanilla.js';
import type { CommandActor } from '../players/actor.js';
import type { EntitySample, EvalContext, Situation } from '../predicates/api.js';
import { testPredicate } from '../predicates/api.js';
import type { PlayerAdvancementsSample } from '../predicates/conditions.js';
import { unsupportedWords } from '../predicates/words.js';
import { normaliseId } from '../tags/lookup.js';
import type { SimLog } from '../types.js';

/** The triggers this module grants. */
export const GRANTED_TRIGGERS = Object.freeze([
  'minecraft:player_interacted_with_entity',
  'minecraft:player_killed_entity',
  'minecraft:location',
  'minecraft:impossible',
] as const);

/** The triggers the sim grants elsewhere (`players/practice.ts`, B728). */
const GRANTED_ELSEWHERE: readonly string[] = [
  'minecraft:consume_item',
  'minecraft:entity_killed_player',
];

/** What the criteria read and do. */
export interface CriteriaHost {
  readonly functions: {
    readonly state: CommandState;
    projectAdvancements(): readonly SimAdvancement[];
    runLine(
      line: string,
      options?: { readonly as?: CommandActor | null; readonly quiet?: boolean },
    ): VanillaChatAnswer;
  };
  readonly log: SimLog;
  /** What the condition evaluators read. */
  readonly evalContext: () => EvalContext;
  /** Every living player now, with their feet (you first, then the practice players). */
  readonly players: () => readonly {
    readonly actor: CommandActor;
    readonly pos: readonly [number, number, number];
  }[];
}

/** An entity a player used: its type, its tags and its data. */
export interface UsedEntity {
  readonly type: string;
  readonly tags: readonly string[];
  readonly data: JsonObject;
}

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A player's advancements as the condition evaluators read them (`type_specific/player`). */
export function playerAdvancementsSample(
  state: CommandState,
  holder: string,
  advancements: readonly SimAdvancement[],
): PlayerAdvancementsSample {
  const out: Record<string, { done: boolean; criteria: string[] }> = {};
  const held = state.advancements.get(holder);
  if (held === undefined) return out;
  for (const advancement of advancements) {
    const criteria = held.get(advancement.id);
    if (criteria === undefined || criteria.size === 0) continue;
    out[advancement.id] = {
      done: state.advancementDone(holder, advancement),
      criteria: [...criteria],
    };
  }
  return out;
}

/** The criteria of a project's advancements for one trigger. */
interface Criterion {
  readonly advancement: SimAdvancement;
  readonly name: string;
  readonly conditions: JsonObject;
}

/** Grants the criteria of what players do; see the module comment. */
export class AdvancementCriteria {
  private byTrigger:
    | { readonly from: readonly SimAdvancement[]; readonly map: Map<string, Criterion[]> }
    | undefined;
  private readonly said = new Set<string>();

  private readonly host: CriteriaHost;

  constructor(host: CriteriaHost) {
    this.host = host;
  }

  /** A player used an entity: its `player_interacted_with_entity` criteria. */
  interacted(actor: CommandActor, entity: UsedEntity): string[] {
    return this.grant(actor, 'minecraft:player_interacted_with_entity', undefined, (one) =>
      this.entityPasses(one.conditions.entity, entity),
    );
  }

  /** You killed a mob of `type` by hand: its `player_killed_entity` criteria. */
  killed(actor: CommandActor, type: string): string[] {
    return this.grant(actor, 'minecraft:player_killed_entity', undefined, (one) => {
      if (one.conditions.killing_blow !== undefined) {
        this.only('the killing blow of an advancement (Try it passes it)');
      }
      return this.entityPasses(one.conditions.entity, { type, tags: [], data: {} });
    });
  }

  /** Each tick: the `minecraft:location` criteria of every living player where they stand. */
  tick(): void {
    if (this.criteria('minecraft:location').length === 0) return;
    for (const { actor, pos } of this.host.players()) {
      this.grant(actor, 'minecraft:location', pos, () => true);
    }
  }

  /**
   * Says once each trigger of the project's advancements Try it does not grant (none of the
   * {@link GRANTED_TRIGGERS} or those `players/practice.ts` grants).
   */
  sayUngranted(): void {
    this.criteria('');
    for (const trigger of this.byTrigger?.map.keys() ?? []) {
      if ((GRANTED_TRIGGERS as readonly string[]).includes(trigger)) continue;
      if (GRANTED_ELSEWHERE.includes(trigger)) continue;
      this.only(`the advancement trigger ${trigger} (Try it does not grant it)`);
    }
  }

  // -------------------------------------------------------------------------------------------

  private criteria(trigger: string): readonly Criterion[] {
    const all = this.host.functions.projectAdvancements();
    if (this.byTrigger?.from !== all) {
      const map = new Map<string, Criterion[]>();
      for (const advancement of all) {
        for (const [name, one] of Object.entries(advancement.triggers ?? {})) {
          const list = map.get(one.trigger) ?? [];
          list.push({ advancement, name, conditions: one.conditions });
          map.set(one.trigger, list);
        }
      }
      this.byTrigger = { from: all, map };
    }
    return this.byTrigger.map.get(trigger) ?? [];
  }

  private grant(
    actor: CommandActor,
    trigger: string,
    pos: readonly [number, number, number] | undefined,
    passes: (one: Criterion) => boolean,
  ): string[] {
    const holder = holderOf(actor);
    const state = this.host.functions.state;
    const granted: string[] = [];
    for (const one of this.criteria(trigger)) {
      if (state.advancements.get(holder)?.get(one.advancement.id)?.has(one.name) === true) continue;
      if (!this.playerPasses(one.conditions.player, holder, pos)) continue;
      if (!passes(one)) continue;
      const answer = this.host.functions.runLine(
        `advancement grant ${holder} only ${one.advancement.id} ${one.name}`,
        { as: null, quiet: true },
      );
      if (answer.result === 'ran') granted.push(one.advancement.id);
    }
    return granted;
  }

  /** The criterion's `player` condition on the player (their advancements, tags and feet). */
  private playerPasses(
    condition: Json | undefined,
    holder: string,
    pos: readonly [number, number, number] | undefined,
  ): boolean {
    if (condition === undefined) return true;
    const state = this.host.functions.state;
    const sample: EntitySample = {
      type: 'minecraft:player',
      tags: [...(state.tags.get(holder) ?? [])],
      advancements: playerAdvancementsSample(
        state,
        holder,
        this.host.functions.projectAdvancements(),
      ),
      ...(pos === undefined ? {} : { position: pos }),
    };
    return this.passes(condition, {
      context: 'minecraft:advancement_entity',
      thisEntity: sample,
      ...(pos === undefined ? {} : { position: pos }),
    });
  }

  /** The criterion's `entity` condition on the entity used or killed. */
  private entityPasses(condition: Json | undefined, entity: UsedEntity): boolean {
    if (condition === undefined) return true;
    if (Array.isArray(condition)) return condition.every((one) => this.entityPasses(one, entity));
    if (!isRecord(condition)) return true;
    const type = condition.condition ?? condition.type;
    const properties =
      typeof type === 'string' && normaliseId(type) === 'minecraft:entity_properties';
    const predicate = properties ? condition.predicate : type === undefined ? condition : undefined;
    if (!isRecord(predicate)) {
      return this.passes(condition, { context: 'minecraft:entity', thisEntity: sampleOf(entity) });
    }
    // `minecraft:nbt` is read here: the entity's data with its tags (`Tags`).
    const rest: JsonObject = {};
    for (const [key, value] of Object.entries(predicate)) {
      if (normaliseId(key) !== 'minecraft:nbt') {
        rest[key] = value;
        continue;
      }
      const pattern = typeof value === 'string' ? safeSnbt(value) : value;
      if (pattern === undefined) {
        this.only('an entity data test Try it cannot read (Try it passes it)');
        continue;
      }
      const tags = [...new Set([...tagsOf(entity.data), ...entity.tags])];
      if (!nbtMatches({ ...entity.data, Tags: tags }, pattern)) return false;
    }
    if (Object.keys(rest).length === 0) return true;
    return this.passes(
      { condition: 'minecraft:entity_properties', entity: 'this', predicate: rest },
      { context: 'minecraft:entity', thisEntity: sampleOf(entity) },
    );
  }

  /** A condition in a situation; an unknown answer is said once and passes. */
  private passes(condition: Json, situation: Situation): boolean {
    const result = testPredicate(condition, situation, this.host.evalContext());
    if (result.answer === 'unknown') {
      for (const note of result.unsupported) {
        this.only(`an advancement's condition: ${unsupportedWords(note)} (Try it passes it)`);
      }
      return true;
    }
    return result.answer === 'yes';
  }

  private only(what: string): void {
    if (this.said.has(what)) return;
    this.said.add(what);
    this.host.log.onlyInMinecraft(what);
  }
}

function sampleOf(entity: UsedEntity): EntitySample {
  return { type: entity.type, tags: [...new Set([...tagsOf(entity.data), ...entity.tags])] };
}

function tagsOf(data: JsonObject): string[] {
  const tags = data.Tags;
  return Array.isArray(tags) ? tags.filter((tag): tag is string => typeof tag === 'string') : [];
}

function safeSnbt(text: string): Json | undefined {
  try {
    return parseSnbt(text);
  } catch {
    return undefined;
  }
}
