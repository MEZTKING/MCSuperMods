/**
 * B1167: mobs with life on each built-in target's measured facts. An area of the mob test
 * project (`helpers.ts`) and the lowered `fixtures/sample-mod` items (the ruby sword, wand and
 * pickaxe the spike measured, B1156 TQ5), with hooks that record what the life sends.
 */
import type { PreviewFacts, Target } from '@msm/plugin-api';
import {
  buildCatalogue,
  buildEntityCatalogue,
  type EncodedValue,
  EntityWorld,
  fromPreviewFacts,
  type MobHooks,
  type SimEffect,
  SimWorld,
  type VanillaStateFacts,
} from '../../src/index.js';
import { FAKE_TARGET, testFiles, testLog } from '../blocks/helpers.js';
import { lowerFixture } from '../lower-fixture.js';
import { previewFactsOf, targetsWith } from '../targets-with.js';
import { mob, mobFiles, onFloor } from './helpers.js';

/** One built-in target, its measured facts and the sample mod's lowered files. */
export interface LifeTarget {
  readonly id: string;
  readonly facts: PreviewFacts;
  readonly state: VanillaStateFacts;
  readonly items: ReadonlyMap<string, string | Uint8Array>;
}

let loaded: Promise<readonly LifeTarget[]> | undefined;

/** The built-in targets with preview facts, those facts and the sample mod, loaded once a test file. */
export function lifeTargets(): Promise<readonly LifeTarget[]> {
  loaded ??= (async () => {
    const out: LifeTarget[] = [];
    // B1375c: the targets with preview facts (an older target leaves them out, ADR 0158 D9).
    for (const target of await targetsWith(previewFactsOf)) {
      const load = (target as Target & { loadPreviewFacts?: () => Promise<PreviewFacts> })
        .loadPreviewFacts;
      if (load === undefined) continue;
      const facts = await load.call(target);
      const lowered = await lowerFixture('sample-mod', target);
      const items = new Map(
        [...lowered.files].filter(([path]) => path.startsWith('msm/msm_sample_mod/item/')),
      );
      out.push({ id: target.id, facts, state: fromPreviewFacts(facts), items });
    }
    return out;
  })();
  return loaded;
}

/** The project items of the spike, by their ids. */
export const RUBY_SWORD = 'msm_sample_mod:ruby_sword';
export const RUBY_WAND = 'msm_sample_mod:ruby_wand';
export const RUBY_PICKAXE = 'msm_sample_mod:ruby_pickaxe';
export const IRON_SWORD = 'minecraft:iron_sword';

/** A mob area whose life runs on `target`'s facts, with everything the hooks were sent. */
export interface LifeArea {
  readonly entities: EntityWorld;
  readonly lines: string[];
  readonly only: string[];
  readonly events: [string, Readonly<Record<string, EncodedValue>>][];
  readonly effects: SimEffect[];
  readonly hurts: number[];
  readonly rolled: string[];
  /** The tick now. */
  now(): number;
  /** Holds an item (seen by the life at the next tick). */
  hold(item: string | undefined): void;
  /** Steps `n` ticks. */
  step(n?: number): void;
  /** Spawns a cow (20 health) at x on the floor and returns its id. */
  spawn(x?: number, type?: string): number;
  /** Hits a mob with an item, or the hand. */
  hit(id: number, item?: string, sneaking?: boolean): ReturnType<EntityWorld['hitBy']>;
  /** A mob's health now. */
  health(id: number): number | undefined;
}

/** A mob area on `target`'s facts; `facts: false` runs it without them. */
export function lifeArea(target: LifeTarget, options: { facts?: boolean } = {}): LifeArea {
  const files = new Map<string, string | Uint8Array>([
    ...mobFiles({
      'msm/zoo/entity/mouse.json': {
        format: 1,
        category: 'creature',
        size: { width: 0.4, height: 0.3 },
        components: { 'msm:health': { max: 3 } },
        loot_table: 'zoo:custom/mouse',
      },
    }),
    ...target.items,
  ]);
  let tick = 0;
  let held: string | undefined;
  const events: LifeArea['events'] = [];
  const effects: SimEffect[] = [];
  const hurts: number[] = [];
  const rolled: string[] = [];
  const hooks: MobHooks = {
    now: () => tick,
    scriptEvent: (name, payload) => events.push([name, payload]),
    rollLoot: (id) => {
      rolled.push(id);
      return id === 'zoo:entities/cow'
        ? { stacks: [{ id: 'minecraft:leather', count: 2 }], unsupported: [] }
        : undefined;
    },
    stateFacts: () =>
      options.facts === false
        ? ({ ...target.state, facts: undefined } as VanillaStateFacts)
        : target.state,
    files: () => files,
    heldItem: () => held,
    effect: (effect) => effects.push(effect),
    mobHurt: (_mob, amount) => hurts.push(amount),
  };
  const log = testLog();
  const blocks = buildCatalogue(testFiles(), FAKE_TARGET, log);
  const catalogue = buildEntityCatalogue(files, FAKE_TARGET, log);
  log.lines.length = 0;
  log.only.length = 0;
  const entities = new EntityWorld(new SimWorld(), blocks, catalogue, log, { seed: 5, hooks });
  return {
    entities,
    lines: log.lines,
    only: log.only,
    events,
    effects,
    hurts,
    rolled,
    now: () => tick,
    hold: (item) => {
      held = item;
    },
    step: (n = 1) => {
      for (let i = 0; i < n; i += 1) {
        tick += 1;
        entities.step();
      }
    },
    spawn: (x = 10, type = 'cow') => {
      const made = entities.spawn(mob(type), onFloor(x, 10));
      if (!made.spawned) throw new Error(made.reason);
      return made.entity.id;
    },
    hit: (id, item, sneaking = false) => {
      held = item;
      return entities.hitBy(id, { item, sneaking });
    },
    health: (id) => entities.entity(id)?.health,
  };
}
