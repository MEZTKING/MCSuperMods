/**
 * B1167 (ADR 0147 D4, A6): mobs' health, the hurt time, the attack cooldown and death, against
 * the spike's readings on the game (B1156 TQ5, `docs/reference/spikes/b1156/results/*\/mobs.json`)
 * on both built-in targets.
 */
import { describe, expect, it } from 'vitest';
import { attackScale, healthPlate, hurtBy, itemCombat } from '../../src/index.js';
import {
  IRON_SWORD,
  type LifeArea,
  lifeArea,
  lifeTargets,
  RUBY_PICKAXE,
  RUBY_SWORD,
  RUBY_WAND,
} from './life-helpers.js';

const targets = await lifeTargets();

/** A fresh mob, hit once fully charged (40 ticks after spawning, as the spike did). */
function freshHit(area: LifeArea, item: string | undefined, x = 10): number {
  const id = area.spawn(x);
  area.step(40);
  area.hit(id, item);
  return id;
}

describe.each(targets)('mob life on $id', (target) => {
  it('reads the measured items and the project tools as the game deals them', () => {
    const life = target.facts.mobLife;
    expect(life.hurtTicks).toBe(10);
    expect(life.removeAfterDeathTicks).toBe(20);
    expect(life.cooldownFloor).toBeCloseTo(0.2, 6);
    const files = target.items;
    const of = (item: string | undefined) => itemCombat(item, life, files);
    expect(of(undefined)).toMatchObject({ damage: 1, attackSpeed: 4, source: 'hand' });
    expect(of('minecraft:stick')).toMatchObject({ damage: 1, attackSpeed: 4, source: 'hand' });
    expect(of(IRON_SWORD)).toMatchObject({ damage: 6, source: 'vanilla' });
    expect(of(IRON_SWORD).attackSpeed).toBeCloseTo(1.6, 5);
    // The spike's three project items (items.json): ruby sword 6 and 1.6, wand 4 and 1.6,
    // pickaxe (a custom material, bonus 3, attack speed -2.6) 5 and 1.4.
    expect(of(RUBY_SWORD)).toMatchObject({ damage: 6, source: 'tool' });
    expect(of(RUBY_SWORD).attackSpeed).toBeCloseTo(1.6, 5);
    expect(of(RUBY_WAND)).toMatchObject({ damage: 4, source: 'tool' });
    expect(of(RUBY_PICKAXE).damage).toBeCloseTo(5, 5);
    expect(of(RUBY_PICKAXE).attackSpeed).toBeCloseTo(1.4, 5);
  });

  it('takes attribute modifiers in place of a tool, adding only', () => {
    const files = new Map([
      [
        'msm/zoo/item/club.json',
        JSON.stringify({
          components: {
            'msm:tool': { type: 'sword', tier: 'iron' },
            'msm:components': {
              'minecraft:attribute_modifiers': [
                {
                  type: 'minecraft:attack_damage',
                  amount: 7,
                  operation: 'add_value',
                  slot: 'mainhand',
                  id: 'zoo:d',
                },
                {
                  type: 'minecraft:attack_speed',
                  amount: -3,
                  operation: 'add_value',
                  slot: 'mainhand',
                  id: 'zoo:s',
                },
                {
                  type: 'minecraft:attack_damage',
                  amount: 0.5,
                  operation: 'add_multiplied_base',
                  slot: 'mainhand',
                  id: 'zoo:m',
                },
                {
                  type: 'minecraft:attack_damage',
                  amount: 100,
                  operation: 'add_value',
                  slot: 'offhand',
                  id: 'zoo:o',
                },
              ],
            },
          },
        }),
      ],
    ]);
    const club = itemCombat('zoo:club', target.facts.mobLife, files);
    expect(club).toMatchObject({ damage: 8, attackSpeed: 1, source: 'modifiers' });
    expect(club.said).toContain('multiply');
  });

  it('deals 1 with the hand, 6 with the ruby sword and the iron sword, from 20 health', () => {
    const area = lifeArea(target);
    const hand = freshHit(area, undefined, 6);
    const ruby = freshHit(area, RUBY_SWORD, 10);
    const iron = freshHit(area, IRON_SWORD, 14);
    expect(area.health(hand)).toBe(19);
    expect(area.health(ruby)).toBe(14);
    expect(area.health(iron)).toBe(14);
    expect(area.entities.entity(iron)?.plate).toBe('14 of 20');
    expect(area.entities.entity(iron)?.hurtUntil).toBe(area.now() + 10);
    expect(area.hurts).toEqual([1, 6, 6]);
  });

  // The second hit on the same mob 1, 5, 9, 10, 11 and 20 ticks after the first (pair-N).
  const PAIRS: readonly (readonly [number, number, number])[] = [
    // gap, health after with the hand, health after with a sword
    [1, 19, 14],
    [5, 19, 14],
    [9, 19, 14],
    [10, 18, 14 - 4.5868797],
    [11, 18, 14 - 5.262719],
    [20, 18, 8],
  ];
  it.each(PAIRS)(
    'a second hit %i ticks later: nothing inside the hurt time, then it lands',
    (gap, hand, sword) => {
      for (const [item, expected] of [
        [undefined, hand],
        [RUBY_SWORD, sword],
        [IRON_SWORD, sword],
      ] as const) {
        const area = lifeArea(target);
        const id = freshHit(area, item);
        area.step(gap);
        area.hit(id, item);
        expect(area.health(id)).toBeCloseTo(expected, 4);
      }
    },
  );

  it('deals only the difference to a hurt mob when the second hit is stronger (0.576 more)', () => {
    const area = lifeArea(target);
    const id = freshHit(area, undefined);
    area.step(1);
    area.hold(IRON_SWORD);
    area.step(4);
    expect(area.hit(id, IRON_SWORD)).toBe('hurt');
    expect(19 - (area.health(id) ?? 0)).toBeCloseTo(0.57632065, 5);
    // The hurt time goes on from the first hit: the plate keeps it, and 5 ticks on it is over.
    expect(area.entities.entity(id)?.plate).toBe('18.4 of 20');
    expect(area.entities.entity(id)?.hurtUntil).toBe(area.now() + 5);

    const other = lifeArea(target);
    const strong = freshHit(other, IRON_SWORD);
    other.step(1);
    other.hold(undefined);
    other.step(4);
    expect(other.hit(strong, undefined)).toBe('none');
    expect(other.health(strong)).toBe(14);
    expect(other.lines.at(-1)).toContain('still hurt');
  });

  // A second mob hit 2, 5, 10 and 13 ticks after a first, charged hit (cooldown-N).
  const COOLDOWN: readonly (readonly [number, number, number])[] = [
    // gap, dealt with the hand, dealt with a sword
    [2, 0.39999962, 1.3920002],
    [5, 1, 2.12928],
    [10, 1, 4.5868797],
    [13, 1, 6],
  ];
  it.each(COOLDOWN)(
    'scales a hit on another mob %i ticks after a swing by the cooldown',
    (gap, hand, sword) => {
      for (const [item, expected] of [
        [undefined, hand],
        [RUBY_SWORD, sword],
        [IRON_SWORD, sword],
      ] as const) {
        const area = lifeArea(target);
        const second = area.spawn(14);
        freshHit(area, item, 6);
        area.step(gap);
        area.hit(second, item);
        expect(20 - (area.health(second) ?? 0)).toBeCloseTo(expected, 4);
      }
    },
  );

  it('dies at 0, fires its events in order, lists its drops and is removed 20 ticks later', () => {
    const area = lifeArea(target);
    const id = area.spawn();
    area.step(40);
    const outcomes = [];
    for (let k = 0; k < 4; k += 1) {
      outcomes.push(area.hit(id, IRON_SWORD));
      if (k < 3) area.step(25);
    }
    expect(outcomes).toEqual(['hurt', 'hurt', 'hurt', 'died']);
    expect(area.health(id)).toBe(0);
    expect(area.entities.entity(id)?.plate).toBe('0 of 20');
    // entity.hurt before each hit, entity.damaged after it; the killing blow's damage is what
    // the mob had left (2), as the runtime sends it before entity.death.
    expect(area.events.map(([name, payload]) => `${name} ${payload.amount}`)).toEqual([
      'entity.hurt 6',
      'entity.damaged 6',
      'entity.hurt 6',
      'entity.damaged 6',
      'entity.hurt 6',
      'entity.damaged 6',
      'entity.hurt 6',
      'entity.damaged 2',
    ]);
    expect(area.hurts).toEqual([6, 6, 6]);
    expect(area.rolled).toEqual(['zoo:entities/cow']);
    expect(area.lines).toContain('Would drop 2 Leather; nothing is given in the preview.');
    // A hit on the dead does nothing; it stays for 19 ticks and is gone at the 20th.
    expect(area.hit(id, IRON_SWORD)).toBe('none');
    expect(area.entities.life.dying(id)).toBe(true);
    area.step(19);
    expect(area.entities.entity(id)).toBeDefined();
    area.step(1);
    expect(area.entities.entity(id)).toBeUndefined();
    expect(area.entities.life.dying(id)).toBe(false);
  });

  it("takes the definition's health and loot table", () => {
    const area = lifeArea(target);
    const id = area.spawn(10, 'mouse');
    area.step(40);
    expect(area.hit(id, IRON_SWORD)).toBe('died');
    expect(area.rolled).toEqual(['zoo:custom/mouse']);
    expect(area.lines).toContain('Mouse has no loot table, so it would drop nothing.');
    expect(area.events.at(-1)).toEqual([
      'entity.damaged',
      expect.objectContaining({ amount: 3, source: 'minecraft:player_attack' }),
    ]);
  });

  it('removes a mob at once on Shift and hit, and without the facts, as before', () => {
    const area = lifeArea(target);
    const id = area.spawn();
    expect(area.hit(id, IRON_SWORD, true)).toBe('died');
    expect(area.entities.entity(id)).toBeUndefined();
    expect(area.events).toEqual([]);

    const bare = lifeArea(target, { facts: false });
    const cow = bare.spawn();
    expect(bare.hit(cow, IRON_SWORD)).toBe('died');
    expect(bare.entities.entity(cow)).toBeUndefined();
    expect(bare.lines.at(-1)).toContain('it is gone from the preview');
    expect(bare.only.some((line) => line.includes('health, hurting, death and drops'))).toBe(true);
  });

  it('says once what a hit leaves out', () => {
    const area = lifeArea(target);
    const a = freshHit(area, IRON_SWORD, 6);
    area.step(30);
    area.hit(a, IRON_SWORD);
    const said = area.only.filter((line) => line.includes('critical hits'));
    expect(said).toHaveLength(1);
    expect(said[0]).toContain('armour');
    expect(said[0]).toContain('knock-back');
  });
});

describe('the formulas', () => {
  it('charges a swing as the game does', () => {
    expect(attackScale(2, 1.6, 0.2)).toBeCloseTo(0.232, 6);
    expect(attackScale(1, 4, 0.2)).toBeCloseTo(0.272, 6);
    expect(attackScale(4.5, 4, 0.2)).toBe(1);
    expect(attackScale(Number.POSITIVE_INFINITY, 1.6, 0.2)).toBe(1);
    expect(attackScale(100, 0, 0.2)).toBe(0.2);
  });

  it('runs the hurt time', () => {
    expect(hurtBy(6, 1, false)).toEqual({ dealt: 6, restarts: true });
    expect(hurtBy(6, 6, true)).toEqual({ dealt: 0, restarts: false });
    expect(hurtBy(1.576, 1, true).dealt).toBeCloseTo(0.576, 6);
  });

  it('writes the plate in plain numbers', () => {
    expect(healthPlate(12, 20)).toBe('12 of 20');
    expect(healthPlate(18.42368, 20)).toBe('18.4 of 20');
    expect(healthPlate(-1, 20)).toBe('0 of 20');
  });
});
