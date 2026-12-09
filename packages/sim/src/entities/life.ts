/**
 * Mobs that live (B1167, ADR 0147 D4 as amended by A6). `EntityWorld.hit` asks
 * {@link MobLife.hit} and `EntityWorld.step` calls {@link MobLife.tick}; the source runs a
 * death's triggers and scripts (`msm:on_death`, `entity.death`) when the hit's outcome is `died`.
 *
 * With Minecraft's measured facts (`PreviewFacts.mobLife`, through the hooks' state facts):
 *
 * - A mob has the health its definition gives (`msm:health`'s `max`; 20, the runtime's default,
 *   without one), set at its first hit.
 * - A hit deals the held item's damage (`damage.ts`) scaled by the **attack cooldown**,
 *   `damage * (floor + (1 - floor) * s * s)` with `s = min(1, (ticks since the last swing + 0.5)
 *   / (20 / attack speed))`; a swing starts the cooldown again, and so does changing the held
 *   item, seen at the next tick (the measured hand-then-sword reading, B1156 TQ5). A change seen
 *   only at the hit itself is taken as long past.
 * - For `hurtTicks` (10) after a hit that landed outside the hurt time, a weaker or equal hit
 *   does nothing and a stronger one deals only what it exceeds the last by; the hurt time goes
 *   on (A6).
 * - A hit that lands fires `entity.hurt` (before; in the preview a script cannot cancel it) and
 *   `entity.damaged` (with what the mob lost), `msm:on_hurt` through the hooks, the mob's hurt
 *   sound, and sets {@link SimEntity.hurtUntil} (the red flash and B1168's panic) and the name
 *   plate ("12 of 20"). A hit that does nothing fires only `entity.hurt`, as the runtime does
 *   before the game's own hurt-time check.
 * - At 0 health the mob dies: `entity.damaged` with what it had left (the runtime fires it before
 *   `entity.death`), the death sound, its loot table rolled and listed ("Would drop 2 Ruby"), not
 *   given; it is removed `removeAfterDeathTicks` (20) ticks later, and a hit meanwhile does
 *   nothing.
 * - **Shift and hit** removes a mob at once, as before (ADR 0085 D6).
 * - **Game events** (ADR 0138 D21 as amended, the B1184 probe's R49; plan brief B1089): a hit
 *   that lands sends `entity_damage` at the mob, and a death `entity_damage` and `entity_die` in
 *   the same tick, through {@link MobHooks.gameEvent} (the host hands them to the sculk
 *   sensors). The drops are listed, not dropped, so their landings are not sent (RL19).
 *
 * Without the facts (they load lazily), a hit removes the mob at once, as before B1167. Armour,
 * enchantments, critical hits, knock-back and a script cancelling `entity.hurt` are said once.
 */

import type { Json, JsonObject, MobLifeFacts } from '@msm/plugin-api';
import { readJsonFile } from '../blocks/catalogue.js';
import type { VanillaStateFacts } from '../blocks/state-facts.js';
import type { ItemStack } from '../events/actions.js';
import type { Situation } from '../predicates/api.js';
import type { EncodedValue } from '../script/protocol.js';
import { MobSounds } from '../sounds/mobs.js';
import type { SimEffect, SimFiles, SimLog } from '../types.js';
import { type CatalogueEntity, plainEntityName, plainList } from './catalogue.js';
import { attackScale, hurtBy, itemCombat } from './damage.js';
import type { SimEntity } from './sim-entity.js';

export {
  attackScale,
  type HurtResult,
  hurtBy,
  type ItemCombat,
  type ItemCombatSource,
  itemCombat,
  itemDefinition,
} from './damage.js';

/** What a hit did: nothing (`none`), hurt the mob, or killed it (its death runs now). */
export type MobHitOutcome = 'none' | 'hurt' | 'died';

/** How the player hit. */
export interface MobHitBy {
  /** The item in the main hand, if any. */
  readonly item: string | undefined;
  /** Shift and hit removes a mob at once (D4). */
  readonly sneaking: boolean;
}

/** What the source gives the mobs' life and goals (bound late: the source makes them first). */
export interface MobHooks {
  /** The current tick. */
  now(): number;
  /** Sends a Script API event (`entity.hurt`, `entity.damaged`) to the scripts, if any. */
  scriptEvent(name: string, payload: Readonly<Record<string, EncodedValue>>): void;
  /** Rolls a loot table, as the functions' `loot` does. */
  rollLoot(
    id: string,
    situation: Situation,
  ): { readonly stacks: readonly ItemStack[]; readonly unsupported: readonly string[] } | undefined;
  /** The measured facts (`mobLife` through `facts`). */
  stateFacts(): VanillaStateFacts;
  /**
   * The area's lowered files (B1167): a mob's `msm:health` and `loot_table`, a project item's
   * tool or attribute modifiers. Without it a mob has 20 health and a project item hits as the
   * hand.
   */
  files?(): SimFiles;
  /**
   * The item in the player's main hand now (B1167): a change seen at a tick starts the attack
   * cooldown again, as in the game.
   */
  heldItem?(): string | undefined;
  /** Shows an effect (B1167: the mob's hurt and death sounds). */
  effect?(effect: SimEffect): void;
  /** Fires the mob's `msm:on_hurt` (B1167): a hit landed and it lives. */
  mobHurt?(mob: SimEntity, amount: number): void;
  /** A game event of the mob's (R49): hurt (`entity_damage`) or dead (`entity_die`). */
  gameEvent?(name: 'entity_damage' | 'entity_die', mob: SimEntity): void;
}

/** What {@link MobLife} works on. */
export interface MobLifeHost {
  readonly log: SimLog;
  /** Takes the mob out of the area. */
  remove(id: number): boolean;
  /** Says an "Only in Minecraft" line once per key. */
  sayOnce(key: string, what: string, kind: CatalogueEntity): void;
  readonly hooks?: MobHooks;
}

/** The health of a mob without `msm:health` (the runtime's default). */
export const DEFAULT_MOB_HEALTH = 20;

/** The damage source of a player's hit, as the runtime names it to scripts. */
const PLAYER_ATTACK = 'minecraft:player_attack';

const PLAYER_VALUE: EncodedValue = Object.freeze({ $entity: { kind: 'player' } });
const mobValue = (id: number): EncodedValue => ({ $entity: { kind: 'mob', id } });

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** One mob's life beyond its health. */
interface LifeState {
  /** The full health it started with. */
  max: number;
  /** The amount of the hit that started or last raised its hurt time. */
  lastHurt: number;
  /** The tick of the hit that started its hurt time. */
  hurtAt: number;
  /** The tick it died, once it has. */
  diedAt?: number;
}

/** A mob's health in plain words: `12`, `18.4`. */
export function healthWords(health: number): string {
  const rounded = Math.round(health * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** The name plate of a hurt mob: `12 of 20`. */
export function healthPlate(health: number, max: number): string {
  return `${healthWords(Math.max(0, health))} of ${healthWords(max)}`;
}

/** Stacks in plain words: `2 Ruby and 1 Bone`. */
function stacksWords(stacks: readonly ItemStack[]): string {
  return plainList(stacks.map((stack) => `${stack.count} ${plainEntityName(stack.id)}`));
}

/** The mobs' health and death. */
export class MobLife {
  private readonly host: MobLifeHost;
  private readonly state = new WeakMap<SimEntity, LifeState>();
  /** The dying, by id, with the tick each is removed at. */
  private readonly dyingNow = new Map<number, number>();
  /** The tick of the player's last swing (or held-item change); long ago at first. */
  private lastSwing = Number.NEGATIVE_INFINITY;
  /** The held item as the last tick or hit saw it. */
  private seenItem: string | undefined;
  private sounds: MobSounds | undefined;

  constructor(host: MobLifeHost) {
    this.host = host;
  }

  /** The measured numbers, or `undefined` while the facts are not loaded. */
  private facts(): MobLifeFacts | undefined {
    return this.host.hooks?.stateFacts().facts?.mobLife;
  }

  private now(): number {
    return this.host.hooks?.now() ?? 0;
  }

  /** Whether the mob has died and waits to be removed. */
  dying(id: number): boolean {
    return this.dyingNow.has(id);
  }

  /** A hit by the player; see the module comment. */
  hit(mob: SimEntity, by: MobHitBy): MobHitOutcome {
    const facts = this.facts();
    if (by.sneaking || facts === undefined) return this.removeAtOnce(mob);
    if (this.dyingNow.has(mob.id)) return 'none';
    const hooks = this.host.hooks as MobHooks;
    const kind = mob.kind;
    const now = this.now();
    this.sayCombatOnce(kind);

    // The attack cooldown: a held item changed but not yet seen at a tick counts as long past.
    this.seenItem = by.item;
    const files = hooks.files?.();
    const combat = itemCombat(by.item, facts, files);
    if (combat.said !== undefined) {
      this.host.sayOnce(`life:item:${by.item ?? ''}`, combat.said, kind);
    }
    const amount =
      combat.damage * attackScale(now - this.lastSwing, combat.attackSpeed, facts.cooldownFloor);
    this.lastSwing = now;

    const definition = this.definition(mob, files);
    const life = this.lifeOf(mob, definition);
    const health = mob.health ?? life.max;
    hooks.scriptEvent('entity.hurt', this.payload(mob, amount));
    const inWindow = now - life.hurtAt < facts.hurtTicks;
    const result = hurtBy(amount, life.lastHurt, inWindow);
    if (result.dealt <= 0) {
      this.host.log.info(
        inWindow
          ? `You hit ${kind.displayName}; it is still hurt, so a hit no stronger than the last does nothing.`
          : `You hit ${kind.displayName}; the hit dealt nothing.`,
        kind.origin,
      );
      return 'none';
    }
    life.lastHurt = amount;
    if (result.restarts) {
      life.hurtAt = now;
      mob.hurtUntil = now + facts.hurtTicks;
    }
    const after = Math.max(0, health - result.dealt);
    mob.health = after;
    mob.plate = healthPlate(after, life.max);
    const lost = health - after;
    if (after > 0) {
      this.host.log.info(
        `You hit ${kind.displayName} for ${healthWords(result.dealt)}; it has ${healthPlate(after, life.max)} health.`,
        kind.origin,
      );
      this.sound(mob, 'hurt', files);
      hooks.gameEvent?.('entity_damage', mob);
      hooks.mobHurt?.(mob, result.dealt);
      hooks.scriptEvent('entity.damaged', this.payload(mob, lost));
      return 'hurt';
    }
    life.diedAt = now;
    this.dyingNow.set(mob.id, now + facts.removeAfterDeathTicks);
    this.host.log.info(
      `You hit ${kind.displayName} for ${healthWords(result.dealt)}; it died.`,
      kind.origin,
    );
    this.sound(mob, 'death', files);
    hooks.gameEvent?.('entity_damage', mob);
    hooks.gameEvent?.('entity_die', mob);
    this.listDrops(mob, definition, by.item);
    hooks.scriptEvent('entity.damaged', this.payload(mob, lost));
    return 'died';
  }

  /**
   * One tick, before the mobs move: a held item that changed starts the attack cooldown again,
   * and the dead are removed once their time is up.
   */
  tick(): void {
    const hooks = this.host.hooks;
    if (hooks === undefined) return;
    const now = hooks.now();
    if (hooks.heldItem !== undefined) {
      const held = hooks.heldItem();
      if (held !== this.seenItem) {
        this.seenItem = held;
        this.lastSwing = now;
      }
    }
    for (const [id, removeAt] of [...this.dyingNow]) {
      if (now < removeAt) continue;
      this.dyingNow.delete(id);
      this.host.remove(id);
    }
  }

  /** Forgets the dying ("Clear the area" took every mob). */
  clear(): void {
    this.dyingNow.clear();
  }

  /** Shift and hit, or no facts yet: the mob goes at once, as before B1167. */
  private removeAtOnce(mob: SimEntity): MobHitOutcome {
    this.host.remove(mob.id);
    this.dyingNow.delete(mob.id);
    const kind = mob.kind;
    this.host.log.info(`You hit ${kind.displayName}; it is gone from the preview.`, kind.origin);
    if (this.facts() === undefined) {
      this.host.sayOnce(
        `hit:${kind.id}`,
        `${kind.displayName}'s health, hurting, death and drops; a hit in the preview removes it`,
        kind,
      );
    }
    return 'died';
  }

  private sayCombatOnce(kind: CatalogueEntity): void {
    this.host.sayOnce(
      'life:combat',
      "armour, enchantments, critical hits, knock-back and a script cancelling entity.hurt; in the preview a hit takes the held item's damage with the attack cooldown and the hurt time",
      kind,
    );
  }

  /** The mob's lowered definition, when the hooks give the files. */
  private definition(mob: SimEntity, files: SimFiles | undefined): JsonObject | undefined {
    if (files === undefined) return undefined;
    const id = mob.kind.id;
    const colon = id.indexOf(':');
    const json = readJsonFile(
      files,
      `msm/${id.slice(0, colon)}/entity/${id.slice(colon + 1)}.json`,
    );
    return isRecord(json) ? json : undefined;
  }

  /** The mob's life, made at its first hit with its definition's health. */
  private lifeOf(mob: SimEntity, definition: JsonObject | undefined): LifeState {
    const known = this.state.get(mob);
    if (known !== undefined) return known;
    const components = isRecord(definition?.components) ? definition.components : {};
    const health = components['msm:health'];
    const max =
      isRecord(health) && typeof health.max === 'number' && health.max > 0
        ? health.max
        : DEFAULT_MOB_HEALTH;
    const made: LifeState = { max, lastHurt: 0, hurtAt: Number.NEGATIVE_INFINITY };
    this.state.set(mob, made);
    mob.health = max;
    return made;
  }

  private payload(mob: SimEntity, amount: number): Record<string, EncodedValue> {
    return {
      entity: mobValue(mob.id),
      amount,
      attacker: PLAYER_VALUE,
      direct: PLAYER_VALUE,
      source: PLAYER_ATTACK,
    };
  }

  /** The mob's own hurt or death sound (B1164's `MobSounds`), when it has one. */
  private sound(mob: SimEntity, which: 'hurt' | 'death', files: SimFiles | undefined): void {
    const show = this.host.hooks?.effect;
    if (show === undefined || files === undefined) return;
    if (this.sounds === undefined) this.sounds = new MobSounds({ files, seed: 0x1167 });
    else this.sounds.setFiles(files);
    const snapshot = mob.snapshot();
    const effect = which === 'hurt' ? this.sounds.hurt(snapshot) : this.sounds.death(snapshot);
    if (effect !== null) show(effect);
  }

  /** Rolls the mob's loot table and lists what it would drop (D4: listed, not given). */
  private listDrops(
    mob: SimEntity,
    definition: JsonObject | undefined,
    item: string | undefined,
  ): void {
    const hooks = this.host.hooks as MobHooks;
    const kind = mob.kind;
    const colon = kind.id.indexOf(':');
    const table =
      typeof definition?.loot_table === 'string' && definition.loot_table !== ''
        ? definition.loot_table
        : `${kind.id.slice(0, colon)}:entities/${kind.id.slice(colon + 1)}`;
    const at = mob.position;
    const weapon =
      item === undefined || item === 'minecraft:air' ? {} : { weapon: { id: item, count: 1 } };
    const situation: Situation = {
      context: 'minecraft:entity',
      thisEntity: { type: kind.id, position: [at.x, at.y, at.z] },
      killer: { type: 'minecraft:player', player: true, ...weapon },
      directKiller: { type: 'minecraft:player' },
      damage: { type: PLAYER_ATTACK },
      position: [at.x, at.y, at.z],
    };
    const roll = hooks.rollLoot(table, situation);
    if (roll === undefined) {
      this.host.log.info(
        `${kind.displayName} has no loot table, so it would drop nothing.`,
        kind.origin,
      );
      return;
    }
    this.host.log.info(
      roll.stacks.length === 0
        ? `${kind.displayName} would drop nothing this time.`
        : `Would drop ${stacksWords(roll.stacks)}; nothing is given in the preview.`,
      kind.origin,
    );
    if (roll.unsupported.length > 0) {
      this.host.sayOnce(
        `life:loot:${table}`,
        `${plainList([...roll.unsupported])} in the loot table ${table} of ${kind.displayName}`,
        kind,
      );
    }
  }
}
