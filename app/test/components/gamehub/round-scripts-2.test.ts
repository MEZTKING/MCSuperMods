/**
 * Round scripts 2 (B745, ADR 0132 D10): the steps batch 2's games need, each driven from a script
 * on the real lowered files in `@msm/sim` (walk into a box or a team's area, stop, use or hit a
 * thing, shoot, `/trigger` with a value, say ready, pick in a dialog, use an item, place a
 * block), with their words ("Sam is ready.", "Ann voted 4 for Bob’s plot."); and a round that
 * starts from its lobby: the players walk into their teams' areas, say ready, the countdown runs
 * and the script plays on to its win, on both targets. The batch 1 scripts' own test
 * (`round-scripts.test.ts`) still plays them unchanged.
 */
import type { Element, Json, Target } from '@msm/plugin-api';
import { LocalWorldSource } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  BED_WARS_ROUND,
  boardTime,
  cornerFor,
  focusOf,
  lobbyScript,
  placesOf,
  playRoundHeadless,
  ROUND_STATES,
  RoundPlayer,
  type RoundScript,
  readyObjective,
  roundFactsOf,
  SCRIPT_ACTIONS,
  startsFromLobby,
  stepWords,
} from '../../../src/renderer/src/gamehub/rounds';
import { sidebarNumber } from '../../../src/renderer/src/tryit/games/GamesPanel';
import {
  choicesFor,
  moreChoicesFor,
  practiceOffers,
} from '../../../src/renderer/src/tryit/games/PracticePlayers';
import { BED_STATES, BED_WARS, element, lowered } from './round-support';

const PADS = [
  element('msm:area', 'demo:red_pad', {
    name: 'Red pad',
    dimension: 'minecraft:overworld',
    from: [3, 70, -2],
    to: [6, 72, 2],
  }),
  element('msm:area', 'demo:blue_pad', {
    name: 'Blue pad',
    dimension: 'minecraft:overworld',
    from: [-6, 70, -2],
    to: [-3, 72, 2],
  }),
  element('msm:objective', 'demo:best_time', {
    criterion: 'dummy',
    name: 'Best time',
    display: 'none',
    render: 'integer',
  }),
];

/** The batch 1 Bed Wars-style game with a lobby 2: team areas, ready by all, a board of times. */
function bedWarsWithLobby(
  ready: Json = { by: 'trigger', needed: 'all' },
  teamAreas: Json = [
    { team: 'demo:red', area: 'demo:red_pad' },
    { team: 'demo:blue', area: 'demo:blue_pad' },
  ],
): Element[] {
  return [
    ...BED_WARS.map((one) => {
      if (one.kind !== 'msm:game') return one;
      const data = one.data as Record<string, Json>;
      return element('msm:game', one.id, {
        ...data,
        round: { ...(data.round as Record<string, Json>), countdown: 2 },
        lobby: {
          spawn: [0, 70, 0],
          teams: 'auto',
          team_areas: teamAreas,
          ready,
          board: { objective: 'demo:best_time', shows: 'time', slot: 'sidebar' },
        },
      });
    }),
    ...PADS,
  ];
}

async function sourceOf(elements: readonly Element[], target: Target) {
  return new LocalWorldSource({
    files: await lowered(elements, target),
    target: target as never,
    seed: 7,
    logLimit: 100_000,
    vanillaBlockstates: BED_STATES,
  });
}

describe('round script steps 2', () => {
  it('names every action, the new ones included', () => {
    expect(SCRIPT_ACTIONS).toEqual(
      expect.arrayContaining([
        'stop',
        'use_thing',
        'shoot',
        'trigger',
        'ready',
        'pick',
        'use',
        'place',
      ]),
    );
  });

  it('says each new step in plain words', () => {
    const name = (ref: unknown) => (typeof ref === 'string' ? ref : 'Bob');
    expect(stepWords({ do: 'ready', who: 'Sam' }, name)).toBe('Sam is ready.');
    expect(stepWords({ do: 'ready', who: 'Sam', ready: false }, name)).toBe('Sam is not ready.');
    expect(stepWords({ do: 'pick', who: 'Ann', choice: 4, for: { role: 'builder' } }, name)).toBe(
      'Ann voted 4 for Bob’s plot.',
    );
    expect(stepWords({ do: 'pick', who: 'Ann', choice: 'red' }, name)).toBe('Ann picked red.');
    expect(stepWords({ do: 'shoot', who: 'Kai', target: 'Sam' }, name)).toBe('Kai shoots at Sam.');
    expect(
      stepWords({ do: 'shoot', who: 'Kai', target: { thing: 'minecraft:interaction' } }, name),
    ).toBe('Kai shoots at the interaction.');
    expect(stepWords({ do: 'use', who: 'Bo', item: 'minecraft:carrot_on_a_stick' }, name)).toBe(
      'Bo uses a carrot on a stick.',
    );
    expect(
      stepWords(
        { do: 'place', who: 'Bo', at: { pos: [0, 0, 0] }, block: 'minecraft:oak_planks' },
        name,
      ),
    ).toBe('Bo places oak planks.');
    expect(stepWords({ do: 'walk', who: 'Bo', to: { pos: [0, 0, 0] } }, name)).toBeUndefined();
  });

  it('formats a board time as the board writes it', () => {
    expect(boardTime(1234)).toBe('1:01.70');
    expect(boardTime(0)).toBe('0:00.00');
    expect(boardTime(20 * 60 * 3 + 19)).toBe('3:00.95');
  });
});

describe('the panel’s practice players 2', () => {
  it('offers each new action, read from the game and the world', async () => {
    const [bundle] = builtInTargets;
    if (bundle === undefined) throw new Error('no target');
    const elements = [
      ...bedWarsWithLobby(),
      element('msm:objective', 'demo:vote', {
        criterion: 'trigger',
        name: 'Vote',
        display: 'none',
        render: 'integer',
      }),
      element('msm:objective', 'demo:rides', {
        criterion: 'minecraft.used:minecraft.carrot_on_a_stick',
        name: 'Rides',
        display: 'none',
        render: 'integer',
      }),
    ];
    const source = await sourceOf(elements, bundle.target);
    source.tick();
    source.chat('/summon minecraft:interaction 3 1 3');
    source.chat(
      '/dialog show @s {type:"minecraft:multi_action",title:"Vote",inputs:[{type:"minecraft:single_option",key:"choice",label:"Stars",options:[{id:"1"},{id:"4",display:"Four"}]}],actions:[{label:"Vote",action:{type:"minecraft:dynamic/run_command",template:"trigger demo.vote set $(choice)"}}]}',
    );
    const games = { elements } as unknown as Parameters<typeof practiceOffers>[1];
    const offers = practiceOffers(source, games);
    expect(offers.ready).toBe('demo.msm_ready');
    expect(offers.triggers).toEqual([{ objective: 'demo.vote', name: 'Vote' }]);
    expect(offers.usedItems).toEqual(['minecraft:carrot_on_a_stick']);
    expect(offers.things).toEqual(['minecraft:interaction']);
    source.practice.add('Ann');
    source.practice.add('Bob');
    const views = source.practice.views();
    const ann = views.find((one) => one.name === 'Ann');
    if (ann === undefined) throw new Error('no Ann');
    const labels = [
      ...choicesFor(ann, views, [], offers),
      ...moreChoicesFor(ann, views, offers),
    ].map((one) => one.label);
    expect(labels).toEqual(
      expect.arrayContaining([
        'Says ready',
        'Says not ready',
        'Shoots an arrow at Bob',
        'Uses the nearest interaction',
        'Hits the nearest interaction',
        'Shoots an arrow at the nearest interaction',
        'Types /trigger for Vote',
        'Uses a carrot on a stick',
        'Places a block beside them',
        'Breaks the block beside them',
      ]),
    );
    expect(labels).toContain('Picks Four in the dialog');
    const ready = choicesFor(ann, views, [], offers).find((one) => one.value === 'ready');
    expect(ready?.action).toEqual({
      do: 'trigger',
      who: 'Ann',
      objective: 'demo.msm_ready',
      value: 1,
      how: 'set',
    });
  });

  it('shows a holder’s fixed number format on the sidebar', async () => {
    const [bundle] = builtInTargets;
    if (bundle === undefined) throw new Error('no target');
    const source = await sourceOf(bedWarsWithLobby(), bundle.target);
    source.tick();
    source.chat('/scoreboard players set Ann demo.best_time 1234');
    expect(sidebarNumber(source, 'demo.best_time', 'Ann', 1234)).toBe('1234');
    source.chat(
      '/scoreboard players display numberformat Ann demo.best_time fixed {"text":"1:01.70"}',
    );
    expect(sidebarNumber(source, 'demo.best_time', 'Ann', 1234)).toBe('1:01.70');
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  'round scripts 2 on %s',
  (_id, target) => {
    it('drives each new action from a script', async () => {
      const elements = bedWarsWithLobby(undefined as unknown as Json).map((one) => {
        if (one.kind !== 'msm:game') return one;
        const { lobby: _lobby, ...data } = one.data as Record<string, Json>;
        return element('msm:game', one.id, data);
      });
      const facts = roundFactsOf(elements);
      if (facts === undefined) throw new Error('no game');
      expect(startsFromLobby(facts)).toBe(false);
      const source = await sourceOf(elements, target);
      source.functions.state.corner = cornerFor(placesOf(facts));
      source.tick();
      const [x, y, z] = [0, 64, 8];
      source.chat(`/fill ${x - 6} ${y - 1} ${z - 6} ${x + 6} ${y - 1} ${z + 6} minecraft:stone`);
      source.chat(`/summon minecraft:interaction ${x + 2} ${y} ${z} {width:1f,height:2f}`);
      source.chat('/scoreboard objectives add demo.vote trigger');
      source.chat(
        '/scoreboard objectives add demo.rides minecraft.used:minecraft.carrot_on_a_stick',
      );
      const dialog = {
        type: 'minecraft:multi_action',
        title: 'Vote',
        inputs: [
          {
            type: 'minecraft:single_option',
            key: 'choice',
            label: 'Stars',
            options: [{ id: '1' }, { id: '4' }],
          },
        ],
        actions: [
          {
            label: 'Vote',
            action: {
              type: 'minecraft:dynamic/run_command',
              template: 'trigger demo.vote set $(choice)',
            },
          },
        ],
      };
      const script: RoundScript = {
        type: 'bed_wars',
        starter: 'test',
        players: ['Ann', 'Bob'],
        steps: () => [
          { at: 0, action: { do: 'join', who: 'Ann', at: { pos: [x + 0.5, y, z + 0.5] } } },
          { at: 0, action: { do: 'join', who: 'Bob', at: { pos: [x - 3.5, y, z + 0.5] } } },
          {
            at: 2,
            action: {
              do: 'walk',
              who: 'Ann',
              to: { box: { from: [x + 4, y, z + 3], to: [x + 5, y, z + 4] } },
            },
          },
          { at: 3, action: { do: 'stop', who: 'Ann' } },
          { at: 5, action: { do: 'use_thing', who: 'Bob', type: 'minecraft:interaction' } },
          { at: 6, action: { do: 'hit_thing', who: 'Bob', type: 'minecraft:interaction' } },
          {
            at: 7,
            action: { do: 'shoot', who: 'Ann', target: { thing: 'minecraft:interaction' } },
          },
          { at: 8, action: { do: 'trigger', who: 'Ann', objective: 'demo.vote', value: 3 } },
          { at: 9, action: { do: 'pick', who: 'Bob', choice: 4, for: 'Ann', dialog } },
          { at: 10, action: { do: 'use', who: 'Ann', item: 'minecraft:carrot_on_a_stick' } },
          {
            at: 11,
            action: {
              do: 'place',
              who: 'Bob',
              at: { pos: [x - 2, y, z] },
              block: 'minecraft:oak_planks',
            },
          },
          { at: 12, action: { do: 'shoot', who: 'Bob', target: 'Ann', damage: 2 } },
        ],
      };
      const player = new RoundPlayer(source, script, facts);
      player.begin();
      source.chat('/gamemode creative Bob');
      source.chat('/give Ann minecraft:carrot_on_a_stick');
      source.chat('/scoreboard players enable @a demo.vote');
      const captions: string[] = [];
      for (let i = 0; i < 20; i += 1) {
        source.tick();
        player.afterTick();
        if (player.caption !== undefined && captions.at(-1) !== player.caption) {
          captions.push(player.caption);
        }
      }
      const lines = player.lines;
      expect(lines).toContain('Ann stopped.');
      expect(lines.some((line) => line.startsWith('Bob used the interaction'))).toBe(true);
      expect(lines).toContain('Ann’s arrow passed through the interaction.');
      expect(source.functions.state.score('Ann', 'demo.vote')).toBe(3);
      expect(source.functions.state.score('Bob', 'demo.vote')).toBe(4);
      expect(lines).toContain('Bob picked 4.');
      expect(source.functions.state.score('Ann', 'demo.rides')).toBe(1);
      const { corner } = source.functions.state;
      const placed = source.world.get({ x: x - 2 - corner.x, y: y - corner.y, z: z - corner.z });
      expect(placed?.name).toBe('minecraft:oak_planks');
      expect(lines).toContain('Bob shot Ann.');
      expect(captions).toEqual(
        expect.arrayContaining([
          'Ann stops.',
          'Ann types /trigger demo.vote set 3.',
          'Bob voted 4 for Ann’s plot.',
          'Ann uses a carrot on a stick.',
          'Bob places oak planks.',
          'Bob shoots at Ann.',
        ]),
      );
      player.stop();
    });

    it('starts a round from its lobby: teams by walking, ready, countdown, and on to the win', async () => {
      const elements = bedWarsWithLobby();
      const facts = roundFactsOf(elements);
      if (facts === undefined) throw new Error('no game');
      expect(startsFromLobby(facts)).toBe(true);
      expect(readyObjective(facts)).toBe('demo.msm_ready');
      const source = await sourceOf(elements, target);
      const run = playRoundHeadless(source, BED_WARS_ROUND, facts);
      expect(run.lines).toContain(
        'Try it put a floor under the lobby (your lobby’s own floor comes with its building).',
      );
      expect(run.lines).toContain('Alex is ready.');
      expect(run.lines).toContain('Sam is ready.');
      expect(run.lines.indexOf('Sam is ready.')).toBeLessThan(
        run.lines.indexOf('Bed battle: the round has started.'),
      );
      expect(run.won).toBe(true);
      expect(run.winners).toEqual(['Sam']);
      expect(run.lines).toContain('Sam won the round of Bed battle!');
    });

    it('keeps the teams the players picked by walking into the lobby’s team areas (B749)', async () => {
      // Blue's area first, so Alex (the first player) walks into Blue's although Blue is not the
      // first base's team: the round must not put Alex back on the first base's team.
      const elements = bedWarsWithLobby(undefined, [
        { team: 'demo:blue', area: 'demo:blue_pad' },
        { team: 'demo:red', area: 'demo:red_pad' },
      ]);
      const facts = roundFactsOf(elements);
      if (facts === undefined) throw new Error('no game');
      expect(
        BED_WARS_ROUND.steps(facts).some(
          (step) => step.action.do === 'join' && step.action.team !== undefined,
        ),
      ).toBe(false);
      const source = await sourceOf(elements, target);
      const run = playRoundHeadless(source, BED_WARS_ROUND, facts);
      expect(run.lines).toContain('Alex joined Blue.');
      expect(run.lines).toContain('Sam joined Red.');
      expect(run.lines).not.toContain('Alex joined Red.');
      expect(run.lines).not.toContain('Sam joined Blue.');
    });

    it('plays the lobby alone: four players pick two teams by walking and the countdown runs', async () => {
      const elements = bedWarsWithLobby();
      const facts = roundFactsOf(elements);
      if (facts === undefined) throw new Error('no game');
      const source = await sourceOf(elements, target);
      const script = lobbyScript(facts.type, ['Ann', 'Bo', 'Cy', 'Di']);
      source.functions.state.corner = cornerFor(focusOf(script, facts));
      source.tick();
      const player = new RoundPlayer(source, script, facts);
      player.begin();
      expect(player.lobby).toBe(true);
      for (let i = 0; i < 20 * 30 && player.lobby; i += 1) {
        source.tick();
        player.afterTick();
      }
      const state = source.functions.state.score('#beds.state', 'demo.msm_game');
      expect(player.lobby).toBe(false);
      expect(state).toBe(ROUND_STATES.countdown);
      const teams = source.practice
        .views()
        .filter((one) => ['Ann', 'Bo', 'Cy', 'Di'].includes(one.name))
        .map((one) => one.team);
      expect(teams).toEqual(['Red', 'Blue', 'Red', 'Blue']);
      expect(player.lines).toContain('Ann joined Red.');
      expect(player.lines).toContain('Bo joined Blue.');
      expect(player.lines.filter((line) => line.endsWith(' is ready.'))).toHaveLength(4);
      player.stop();
    });
  },
);
