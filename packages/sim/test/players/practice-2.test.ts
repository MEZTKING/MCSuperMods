/**
 * Practice players 2 (B745, ADR 0132 D10; the spike's K22, K24, K26 and K28): the actions batch
 * 2's games need, each driven as the panel and a round script drive it: walking into a box and
 * stopping; using and hitting an interaction (its `interaction` and `attack` records, `execute on
 * target` and `on attacker`, the project's advancements); an arrow at a player (the kill is the
 * shooter's, `#minecraft:is_projectile` holds) and at an interaction (it passes through); a hit
 * by a team (`entity_hurt_player` with `damage.source_entity`'s team); `/trigger` with a value
 * (one use each until enabled again); a pick in a dialog (the value filled into the button's
 * `/trigger`, refused for a command players may not run); a carrot on a stick counting on its
 * `minecraft.used` objective; placing and breaking a block.
 */
import { describe, expect, it } from 'vitest';
import {
  type CatalogueTarget,
  LocalWorldSource,
  PRACTICE_ARROW_DAMAGE,
  pickInDialog,
  practiceUuid,
} from '../../src/index.js';
import { FAKE_TARGET, testFiles } from '../blocks/helpers.js';

const TARGET = {
  ...FAKE_TARGET,
  folders: {
    ...FAKE_TARGET.folders,
    data: {
      tags: 'tags',
      function: 'function',
      predicate: 'predicate',
      advancement: 'advancement',
    },
  },
  dev: { gameRules: { keepInventory: 'keep_inventory' } },
  gameRules: { vanillaNames: ['keep_inventory', 'pvp'] },
} as unknown as CatalogueTarget;

const fn = (path: string, lines: readonly string[]): [string, string] => [
  `data/fx/function/${path}.mcfunction`,
  `${lines.join('\n')}\n`,
];

const advancement = (path: string, trigger: string, conditions: object, reward: string) =>
  [
    `data/fx/advancement/${path}.json`,
    JSON.stringify({
      criteria: { done: { trigger, conditions } },
      rewards: { function: `fx:${reward}` },
    }),
  ] as [string, string];

function area(extra: readonly [string, string][] = []) {
  const files = new Map<string, string>([...testFiles(), ...extra]);
  const source = new LocalWorldSource({ files, target: TARGET, seed: 5, logLimit: 100_000 });
  source.tick();
  return {
    source,
    run: (line: string) => source.chat(line),
    ticks: (n: number) => {
      for (let i = 0; i < n; i += 1) source.tick();
    },
    score: (holder: string, objective: string) => source.functions.state.score(holder, objective),
    tags: (holder: string) => [...(source.functions.state.tags.get(holder) ?? [])].sort(),
    said: () => source.lines.filter((line) => !line.onlyInMinecraft).map((line) => line.text),
    pos: (name: string) => source.practice.views().find((view) => view.name === name)?.pos,
  };
}

describe('walking into a box and stopping', () => {
  it('walks to the middle of a box of world positions, on its lowest blocks', () => {
    const { source, run, ticks, pos } = area();
    run('/fill 0 0 0 47 0 47 minecraft:stone');
    source.practice.add('Alex', { at: { pos: [5.5, 1, 5.5] } });
    expect(
      source.practice.act({
        do: 'walk',
        who: 'Alex',
        to: { box: { from: [20, 1, 30], to: [23, 3, 33] } },
      }).ok,
    ).toBe(true);
    ticks(200);
    expect(pos('Alex')).toEqual([22, 1, 32]);
  });

  it('stops where it is, mid-walk', () => {
    const { source, run, ticks, pos } = area();
    run('/fill 0 0 0 47 0 47 minecraft:stone');
    source.practice.add('Sam', { at: { pos: [5.5, 1, 5.5] } });
    source.practice.act({ do: 'walk', who: 'Sam', to: { pos: [40.5, 1, 5.5] } });
    ticks(10);
    const outcome = source.practice.act({ do: 'stop', who: 'Sam' });
    expect(outcome).toEqual({ ok: true, said: 'Sam stopped.' });
    const at = pos('Sam');
    ticks(40);
    expect(pos('Sam')).toEqual(at);
    expect(at?.[0]).toBeLessThan(10);
    expect(source.practice.views().find((view) => view.name === 'Sam')?.walking).toBe(false);
  });
});

describe('interactions: use and hit', () => {
  it('a use writes the interaction record, `execute on target` finds the user, and its advancement fires', () => {
    const { source, run, tags, score } = area([
      advancement(
        'used',
        'minecraft:player_interacted_with_entity',
        {
          entity: {
            type: 'minecraft:entity_properties',
            entity: 'this',
            predicate: { 'minecraft:nbt': '{Tags:["fx.catch"]}' },
          },
        },
        'used',
      ),
      fn('used', ['advancement revoke @s only fx:used', 'scoreboard players add @s used 1']),
    ]);
    run('/scoreboard objectives add used dummy');
    source.practice.add('Sam', { at: { pos: [12, 0, 10] } });
    run('/summon minecraft:interaction 11 0 11 {Tags:["fx.catch"],width:1.0f,height:1.0f}');
    expect(source.practice.act({ do: 'use_thing', who: 'Sam', type: 'interaction' })).toEqual({
      ok: true,
      said: 'Sam used the interaction.',
    });
    run('/execute as @e[type=minecraft:interaction] on target run tag @s add seeker');
    expect(tags('Sam')).toContain('seeker');
    expect(score('Sam', 'used')).toBe(1);
    const thing = [...source.functions.state.games.things.values()][0];
    expect((thing?.data.interaction as { player?: number[] } | undefined)?.player).toHaveLength(4);
    expect(practiceUuid('Sam')).toMatch(/^00000000-0000-4000-8000-0000[0-9a-f]{8}$/);
  });

  it('a hit writes the attack record and fires player_hurt_entity on the interaction', () => {
    const { source, run, tags, score } = area([
      advancement(
        'hit',
        'minecraft:player_hurt_entity',
        { entity: { type: 'minecraft:interaction' } },
        'hit',
      ),
      fn('hit', ['advancement revoke @s only fx:hit', 'scoreboard players add @s hits 1']),
    ]);
    run('/scoreboard objectives add hits dummy');
    source.practice.add('Kai', { at: { pos: [12, 0, 10] } });
    run('/summon minecraft:interaction 11 0 11');
    expect(source.practice.act({ do: 'hit_thing', who: 'Kai', type: 'interaction' }).ok).toBe(true);
    run('/execute as @e[type=minecraft:interaction] on attacker run tag @s add finder');
    expect(tags('Kai')).toContain('finder');
    expect(score('Kai', 'hits')).toBe(1);
    expect(source.practice.act({ do: 'use_thing', who: 'Kai', type: 'marker' })).toEqual({
      ok: false,
      said: 'There is no marker near Kai.',
    });
  });
});

describe('arrows', () => {
  const KILLS = (expected: boolean, reward: string) =>
    advancement(
      reward,
      'minecraft:player_killed_entity',
      {
        entity: { 'minecraft:entity_type': 'minecraft:player' },
        killing_blow: { tags: [{ id: '#minecraft:is_projectile', expected }] },
      },
      reward,
    );

  it('an arrow kill is the shooter’s, a projectile: only the bow-kill advancement fires', () => {
    const { source, run, score, said } = area([
      KILLS(true, 'bow'),
      KILLS(false, 'knife'),
      fn('bow', ['advancement revoke @s only fx:bow', 'scoreboard players add @s bow 1']),
      fn('knife', ['advancement revoke @s only fx:knife', 'scoreboard players add @s knife 1']),
    ]);
    run('/scoreboard objectives add bow dummy');
    run('/scoreboard objectives add knife dummy');
    run('/scoreboard objectives add kills playerKillCount');
    source.practice.add('Cid', { at: { pos: [10, 0, 10] } });
    source.practice.add('Dan', { at: { pos: [16, 0, 10] } });
    expect(source.practice.act({ do: 'shoot', who: 'Cid', target: 'Dan' }).said).toBe(
      'Cid shot Dan.',
    );
    expect(source.functions.state.games.healthOf('Dan')).toBe(20 - PRACTICE_ARROW_DAMAGE);
    for (let i = 0; i < 3; i += 1) source.practice.act({ do: 'shoot', who: 'Cid', target: 'Dan' });
    expect(source.functions.state.games.dead.has('Dan')).toBe(true);
    expect([score('Cid', 'kills'), score('Cid', 'bow'), score('Cid', 'knife')]).toEqual([
      1,
      1,
      undefined,
    ]);
    expect(said()).toContain('Dan was shot by Cid');
  });

  it('a melee kill fires the knife advancement, not the bow one', () => {
    const { source, run, score } = area([
      KILLS(true, 'bow'),
      KILLS(false, 'knife'),
      fn('bow', ['advancement revoke @s only fx:bow', 'scoreboard players add @s bow 1']),
      fn('knife', ['advancement revoke @s only fx:knife', 'scoreboard players add @s knife 1']),
    ]);
    run('/scoreboard objectives add bow dummy');
    run('/scoreboard objectives add knife dummy');
    source.practice.add('Ann', { at: { pos: [10, 0, 10] } });
    source.practice.add('Bob', { at: { pos: [11, 0, 10] } });
    source.practice.act({ do: 'knock_out', who: 'Bob', by: 'Ann' });
    expect([score('Ann', 'bow'), score('Ann', 'knife')]).toEqual([undefined, 1]);
  });

  it('an arrow passes through an interaction (K22)', () => {
    const { source, run } = area();
    source.practice.add('Sam', { at: { pos: [12, 0, 10] } });
    run('/summon minecraft:interaction 11 0 11');
    expect(
      source.practice.act({ do: 'shoot', who: 'Sam', target: { thing: 'interaction' } }),
    ).toEqual({ ok: true, said: 'Sam’s arrow passed through the interaction.' });
    const thing = [...source.functions.state.games.things.values()][0];
    expect(thing?.data.attack).toBeUndefined();
  });

  it('a hit by a seeker fires the hider’s entity_hurt_player with the seeker’s team (K22)', () => {
    const { source, run, score } = area([
      advancement(
        'found',
        'minecraft:entity_hurt_player',
        { damage: { source_entity: { 'minecraft:team': 'fx.seek' } } },
        'found',
      ),
      fn('found', ['advancement revoke @s only fx:found', 'scoreboard players add @s found 1']),
    ]);
    run('/scoreboard objectives add found dummy');
    run('/team add fx.seek');
    run('/team add fx.hide');
    source.practice.add('Sam', { team: 'fx.seek', at: { pos: [10, 0, 10] } });
    source.practice.add('Hal', { team: 'fx.hide', at: { pos: [12, 0, 10] } });
    source.practice.add('Ivy', { team: 'fx.hide', at: { pos: [14, 0, 10] } });
    source.practice.act({ do: 'shoot', who: 'Sam', target: 'Hal' });
    expect(score('Hal', 'found')).toBe(1);
    source.practice.act({ do: 'hit', who: 'Hal', target: 'Ivy' });
    expect(score('Ivy', 'found')).toBeUndefined();
  });
});

describe('triggers and dialogs', () => {
  it('/trigger with a value: one use each until enabled again', () => {
    const { source, run, score } = area();
    run('/scoreboard objectives add fx.vote trigger');
    source.practice.add('Ann');
    run('/scoreboard players enable Ann fx.vote');
    expect(
      source.practice.act({ do: 'trigger', who: 'Ann', objective: 'fx.vote', value: 4 }).ok,
    ).toBe(true);
    expect(score('Ann', 'fx.vote')).toBe(4);
    const again = source.practice.act({
      do: 'trigger',
      who: 'Ann',
      objective: 'fx.vote',
      value: 2,
    });
    expect(again.ok).toBe(false);
    expect(again.said).toContain('You cannot trigger this objective yet');
    run('/scoreboard players enable Ann fx.vote');
    source.practice.act({ do: 'trigger', who: 'Ann', objective: 'fx.vote' });
    expect(score('Ann', 'fx.vote')).toBe(5);
  });

  const VOTE = {
    type: 'minecraft:multi_action',
    title: 'Vote',
    pause: false,
    after_action: 'none',
    inputs: [
      {
        type: 'minecraft:single_option',
        key: 'choice',
        label: 'Score',
        options: [1, 2, 3, 4, 5].map((n) => ({ id: String(n), initial: n === 3 })),
      },
    ],
    actions: [
      {
        label: 'Vote',
        action: {
          type: 'minecraft:dynamic/run_command',
          template: 'trigger fx.vote set $(choice)',
        },
      },
    ],
  };

  it('a pick fills the button’s template and sends it as the player', () => {
    const { source, run, score } = area();
    run('/scoreboard objectives add fx.vote trigger');
    source.practice.add('Ann');
    source.practice.setDialogs((id) => (id === 'fx:vote' ? VOTE : undefined));
    run('/scoreboard players enable Ann fx.vote');
    expect(source.practice.act({ do: 'pick', who: 'Ann', choice: 4, dialog: 'fx:vote' })).toEqual({
      ok: true,
      said: 'Ann picked 4.',
    });
    expect(score('Ann', 'fx.vote')).toBe(4);
    expect(source.practice.act({ do: 'pick', who: 'Ann', choice: 9, dialog: VOTE })).toEqual({
      ok: false,
      said: '9 is not one of the dialog’s choices.',
    });
  });

  it('a pick reads the last dialog opened on your screen, inline as a macro writes it', () => {
    const { source, run, score } = area();
    run('/scoreboard objectives add fx.vote trigger');
    source.practice.add('Ann');
    run('/scoreboard players enable Ann fx.vote');
    expect(source.practice.act({ do: 'pick', who: 'Ann', choice: 2 }).said).toBe(
      'Ann has no dialog open.',
    );
    run(
      `/dialog show @a {type:"minecraft:notice",title:"Ready?",action:{label:"I am ready",action:{type:"minecraft:run_command",command:"/trigger fx.vote set 1"}}}`,
    );
    expect(source.practice.act({ do: 'pick', who: 'Ann' })).toEqual({
      ok: true,
      said: 'Ann pressed “I am ready”.',
    });
    expect(score('Ann', 'fx.vote')).toBe(1);
  });

  it('refuses a button command a player may not run (K28)', () => {
    expect(
      pickInDialog(
        {
          type: 'minecraft:notice',
          action: {
            label: 'Go',
            action: { type: 'minecraft:run_command', command: 'function fx:go' },
          },
        },
        undefined,
      ),
    ).toEqual({
      ok: false,
      why: 'A player cannot run /function from a dialog button (only an operator can); a button uses /trigger.',
    });
  });
});

describe('items and blocks', () => {
  it('a carrot on a stick is kept and counts on its minecraft.used objective (K26)', () => {
    const { source, run, score } = area();
    run('/scoreboard objectives add fx.back minecraft.used:minecraft.carrot_on_a_stick');
    source.practice.add('Kai');
    run('/give Kai minecraft:carrot_on_a_stick');
    expect(source.practice.act({ do: 'use', who: 'Kai', item: 'carrot_on_a_stick' }).ok).toBe(true);
    expect(source.practice.act({ do: 'use', who: 'Kai', item: 'carrot_on_a_stick' }).ok).toBe(true);
    expect(score('Kai', 'fx.back')).toBe(2);
  });

  it('places a block in creative, from the hotbar in survival, never in adventure; and breaks it', () => {
    const { source, run, said } = area();
    const block = (x: number, y: number, z: number) => source.world.get({ x, y, z })?.name ?? null;
    source.practice.add('Bo', { at: { pos: [10.5, 0, 10.5] } });
    run('/gamemode creative Bo');
    expect(
      source.practice.act({ do: 'place', who: 'Bo', at: [12, 0, 10], block: 'stone' }).ok,
    ).toBe(true);
    expect(block(12, 0, 10)).toBe('minecraft:stone');
    expect(
      source.practice.act({ do: 'place', who: 'Bo', at: [12, 0, 10], block: 'stone' }).ok,
    ).toBe(false);
    run('/gamemode survival Bo');
    expect(
      source.practice.act({ do: 'place', who: 'Bo', at: [13, 0, 10], block: 'stone' }).ok,
    ).toBe(false);
    run('/give Bo minecraft:stone 1');
    expect(
      source.practice.act({ do: 'place', who: 'Bo', at: [13, 0, 10], block: 'stone' }).ok,
    ).toBe(true);
    expect(source.practice.all()[0]?.inventory.count('minecraft:stone')).toBe(0);
    run('/gamemode adventure Bo');
    expect(
      source.practice.act({ do: 'place', who: 'Bo', at: [14, 0, 10], block: 'stone' }).said,
    ).toBe('Bo plays in adventure mode and cannot place blocks.');
    run('/gamemode creative Bo');
    expect(source.practice.act({ do: 'break', who: 'Bo', at: [12, 0, 10] }).ok).toBe(true);
    expect(block(12, 0, 10)).toBeNull();
    expect(said()).toContain('Bo placed Stone.');
  });
});
