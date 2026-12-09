/**
 * Mobs that live (ADR 0147 D4, A6). B1160's scaffold: `EntityWorld.hit` asks {@link MobLife.hit}
 * and `EntityWorld.step` calls {@link MobLife.tick}; the source runs a death's triggers and
 * scripts when the hit's outcome is `died`. B1167 fills it (health, the hurt window, the attack
 * cooldown, removal 20 ticks after death, the drops listed); until then a hit removes the mob at
 * once, as today (ADR 0085 D6).
 */

import type { VanillaStateFacts } from '../blocks/state-facts.js';
import type { ItemStack } from '../events/actions.js';
import type { Situation } from '../predicates/api.js';
import type { EncodedValue } from '../script/protocol.js';
import type { SimLog } from '../types.js';
import type { CatalogueEntity } from './catalogue.js';
import type { SimEntity } from './sim-entity.js';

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

/** The mobs' health and death. */
export class MobLife {
  private readonly host: MobLifeHost;

  constructor(host: MobLifeHost) {
    this.host = host;
  }

  /** A hit by the player. The stub removes the mob at once, as before B1167. */
  hit(mob: SimEntity, _by: MobHitBy): MobHitOutcome {
    this.host.remove(mob.id);
    const kind = mob.kind;
    this.host.log.info(`You hit ${kind.displayName}; it is gone from the preview.`, kind.origin);
    this.host.sayOnce(
      `hit:${kind.id}`,
      `${kind.displayName}'s health, hurting, death and drops; a hit in the preview removes it`,
      kind,
    );
    return 'died';
  }

  /** One tick, before the mobs move (the dead are removed here, from B1167). */
  tick(): void {}
}
