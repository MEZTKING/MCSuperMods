/**
 * The mechanics and the win of B747 (ADR 0132 D2; plan `docs/PLAN-game-studio.md` B747):
 * `vanishing_floor`, `checkpoints`, `secret_roles` and `first_to_finish`, on every built-in target.
 * Every function line of three sample games (TNT run, Parkour and Murder mystery as their starters
 * make them) through `@msm/schemas/mcfunction` with no error and no warning; the lines the B740
 * spike measured (K23 the four-corner step and the marker, K26 the checkpoint lines, the clock and
 * the ways back, K24 kills told apart by the projectile tag, GL16 the quiet rules); the generated
 * ids against the files; one case per problem code; and play-throughs in Try it's function
 * engine: a stepped block reddens and is gone six ticks later, and a runner who falls through the
 * last floor is out; a runner reaches the checkpoints in order, goes back by each way, finishes
 * first and keeps a best time; the detective's arrow ends the round for the innocents, and a shot
 * at one's own side puts the shooter out too.
 */
import type {
  Element,
  Json,
  JsonObject,
  OutputFile,
  Problem,
  ValidationInput,
} from '@msm/plugin-api';
import { validateJson } from '@msm/schemas';
import { defaultFunctionUri } from '@msm/schemas/mcfunction';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { gamesGeneratedIds, gamesKinds, gameValidator } from '../../../src/index';
import {
  bestObjective,
  courseTime,
  readCheckpoints,
  usedCriterion,
} from '../../../src/lowering/game/mechanics/checkpoints';
import { rebuildsVanishingFloor } from '../../../src/lowering/game/mechanics/floor';
import { lowerMechanic } from '../../../src/lowering/game/mechanics/index';
import { generatedIdsOf } from '../../../src/lowering/game/mechanics/kill-pair';
import { markedBlock } from '../../../src/lowering/game/mechanics/vanishing-floor';
import { CHECKPOINTS_PROBLEM_CODES } from '../../../src/validators-mechanics/checkpoints';
import {
  itemsWithoutSlot,
  SECRET_ROLES_PROBLEM_CODES,
} from '../../../src/validators-mechanics/secret-roles';
import { VANISHING_FLOOR_PROBLEM_CODES } from '../../../src/validators-mechanics/vanishing-floor';
import { FIRST_TO_FINISH_PROBLEM_CODES } from '../../../src/validators-wins/first-to-finish';
import { lowerOn } from '../../on-target';
import { element, projectIdsOf, textOf, toolsFor } from '../../pieces-support';
import { type Action, play, warmUp } from './sim-support';

/**
 * The practice actions of batch 2 these tests use beside the shared ones (`@msm/sim`'s
 * `PracticeAction` has both): a shot with a bow and a `/trigger`.
 */
type RunAction =
  | Action
  | { do: 'shoot'; who: string; target: string; damage?: number }
  | { do: 'trigger'; who: string; objective: string; value?: number };

/** `act` taking batch 2's actions too. */
const runner =
  (act: (action: Action) => { ok: boolean; said: string }) =>
  (action: RunAction): { ok: boolean; said: string } =>
    act(action as Action);

const round = (extra: Record<string, Json> = {}): Json => ({
  kind: 'rounds',
  start: 'command',
  countdown: 0,
  win: [{ type: 'last_standing', by: 'players' }],
  after: 'stay',
  ...extra,
});

const area = (id: string, from: [number, number, number], to: [number, number, number]) =>
  element('msm:area', id, { name: id, dimension: 'minecraft:overworld', from, to });

/**
 * TNT run: two floors of TNT, both rebuilt before a round by the game's one floor (a box around
 * both, the floors' building placed in it), out below the lower one.
 */
const TOP = area('demo:tnt/top', [-6, 72, -6], [5, 72, 5]);
const BOTTOM = area('demo:tnt/bottom', [-6, 66, -6], [5, 66, 5]);
const ARENA = area('demo:tnt/arena', [-6, 66, -6], [5, 72, 5]);
const FLOOR: JsonObject = {
  type: 'floor',
  area: 'demo:tnt/arena',
  block: 'minecraft:tnt',
  tool: 'minecraft:tnt',
  drops: false,
  structure: 'demo:tnt/floors',
  from: [-6, 66, -6],
  to: [5, 72, 5],
};
const TNT = element('msm:game', 'demo:tnt', {
  type: 'tnt_run',
  name: 'TNT run',
  players: { min: 2, max: 16 },
  round: round(),
  mechanics: [
    {
      type: 'vanishing_floor',
      floors: ['demo:tnt/top', 'demo:tnt/bottom'],
      block: 'minecraft:tnt',
      delay_ticks: 6,
      falling: false,
    },
    FLOOR,
    { type: 'fall_out', below_y: 64, action: 'out' },
  ],
});

/** Parkour: a race over three checkpoints and a finish, every way back, best times kept. */
const BEST = element('msm:objective', 'demo:parkour/best', {
  criterion: 'dummy',
  name: 'Best time',
  display: 'none',
  render: 'integer',
});
const PARKOUR = element('msm:game', 'demo:parkour', {
  type: 'parkour',
  name: 'Parkour',
  players: { min: 1, max: 50 },
  lobby: {
    spawn: [0, 64, -10],
    teams: 'none',
    board: { objective: 'demo:parkour/best', shows: 'time', slot: 'sidebar' },
  },
  round: round({ win: [{ type: 'first_to_finish' }], length: 300 }),
  mechanics: [
    {
      type: 'checkpoints',
      checkpoints: [
        { from: [0, 64, 0], to: [2, 66, 2] },
        { from: [8, 64, 0], to: [10, 66, 2] },
        { from: [14, 64, 0], to: [16, 66, 2], spawn: [15, 64, 1] },
      ],
      finish: { from: [20, 64, 0], to: [22, 66, 2] },
      fall: { from: [-4, 50, -4], to: [26, 58, 6] },
      back: ['fall', 'death', 'item', 'trigger'],
      keep_best: true,
    },
  ],
});

/** Murder mystery: a secret murderer with a knife, a detective with a bow, the innocents. */
const KNIFE = element('msm:kit', 'demo:knife', {
  name: 'Knife',
  clear_first: true,
  items: [
    {
      item: 'minecraft:iron_sword',
      count: 1,
      slot: 'hotbar.1',
      components: { 'minecraft:custom_name': 'Knife' },
    },
  ],
});
const BOW = element('msm:kit', 'demo:bow', {
  name: 'Bow',
  clear_first: true,
  items: [
    { item: 'minecraft:bow', count: 1, slot: 'hotbar.1' },
    { item: 'minecraft:arrow', count: 1, slot: 'hotbar.2' },
  ],
});
const MURDER = element('msm:game', 'demo:murder', {
  type: 'murder_mystery',
  name: 'Murder',
  players: { min: 3, max: 16 },
  roles: [
    { id: 'murderer', name: 'Murderer', count: 1, kit: 'demo:knife' },
    { id: 'detective', name: 'Detective', count: 1, kit: 'demo:bow' },
    { id: 'innocent', name: 'Innocent', count: 'rest' },
  ],
  round: round({
    length: 300,
    win: [
      { type: 'role_dies', role: 'murderer', winner: 'innocent' },
      { type: 'last_standing', by: 'players' },
      { type: 'timer_ends', winner: 'role', role: 'innocent' },
    ],
  }),
  mechanics: [
    { type: 'elimination', lives: 1, out: 'spectate', announce: true },
    {
      type: 'secret_roles',
      roles: ['murderer'],
      titles: [
        { role: 'murderer', title: 'Murderer', subtitle: 'Get everyone out unseen' },
        { role: 'detective', title: 'Detective', subtitle: 'Find the murderer' },
        { role: 'innocent', title: 'Innocent', subtitle: 'Stay alive' },
      ],
      quiet: true,
      at_death: 'keep',
    },
  ],
});

/**
 * The Parkour starter's function that clears the best times: it names the best times' objective,
 * so the lobby's board is set by something in the project (the lobby check).
 */
const CLEAR_BEST = element('minecraft:function', 'demo:parkour/clear_best', {
  lines: ['scoreboard players reset * demo.parkour.best'],
});

const GAMES = [TNT, PARKOUR, MURDER];
const PIECES = [TOP, BOTTOM, ARENA, BEST, KNIFE, BOW];

/** The ids the samples name that no sample lowers. */
const EXTRA_IDS: Readonly<Record<string, readonly string[]>> = { structure: ['demo:tnt/floors'] };
const OWN = ['vanishing_floor', 'checkpoints', 'secret_roles'];

async function allFiles(bundle: TargetBundle): Promise<OutputFile[]> {
  const out: OutputFile[] = [];
  for (const one of [...GAMES, ...PIECES]) {
    const kind = gamesKinds.find((entry) => entry.id === one.kind);
    if (kind === undefined) throw new Error(`no kind ${one.kind}`);
    out.push(...(await lowerOn(bundle.target, kind.lower(one, bundle.target))));
  }
  return out;
}

const mechanicsOf = (one: Element): JsonObject[] =>
  ((one.data as JsonObject).mechanics as JsonObject[]) ?? [];

/** Every function file of `element`'s mechanics of `type`, by its path in the game's folder. */
function filesOf(one: Element, type: string, bundle: TargetBundle): Map<string, string[]> {
  const context = { element: one, namespace: 'demo', target: bundle.target };
  const path = one.id.split(':')[1] as string;
  const prefix = `data/demo/function/msm_games/game/${path}/`;
  return new Map(
    mechanicsOf(one)
      .filter((mechanic) => mechanic.type === type)
      .flatMap((mechanic) => lowerMechanic(mechanic, context))
      .filter((file) => file.language === 'mcfunction')
      .map((file) => [
        file.path.slice(prefix.length, -'.mcfunction'.length),
        textOf(file).trimEnd().split('\n'),
      ]),
  );
}

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'the mechanics of B747 lowered for %s',
  (_targetId, bundle) => {
    beforeAll(async () => {
      await toolsFor(bundle);
    });

    // Lowers a game whose kill pairs or menus need the target's data forms (ADR 0132).
    it.runIf(bundle.target.dataForms !== undefined)(
      'every function line passes the mcfunction checker with no error and no warning',
      async () => {
        const tools = await toolsFor(bundle);
        const all = await allFiles(bundle);
        const folders = bundle.target.folders.data;
        const extra: Record<string, string[]> = Object.fromEntries(
          Object.entries(EXTRA_IDS).map(([category, ids]) => [category, [...ids]]),
        );
        for (const one of GAMES) {
          for (const [category, ids] of Object.entries(gamesGeneratedIds(one))) {
            extra[category] = [...(extra[category] ?? []), ...ids];
          }
        }
        const projectIds = projectIdsOf(all, folders, extra);
        const found: string[] = [];
        let lines = 0;
        for (const file of all.filter((entry) => entry.language === 'mcfunction')) {
          const match = /^data\/([^/]+)\/[^/]+\/(.+)\.mcfunction$/.exec(file.path);
          const [, namespace, path] = match as unknown as [string, string, string];
          const text = textOf(file);
          lines += text.split('\n').filter((line) => line.trim() !== '').length;
          const problems = await tools.mcfunction.check(text, {
            uri: defaultFunctionUri(namespace, path, folders.function),
            projectIds,
          });
          for (const problem of problems) {
            if (problem.severity !== 'error' && problem.severity !== 'warning') continue;
            found.push(`${file.path}:${problem.line + 1} ${problem.severity} ${problem.message}`);
          }
        }
        expect(found).toEqual([]);
        expect(lines).toBeGreaterThan(300);
      },
      240_000,
    );

    // Lowers a game whose kill pairs or menus need the target's data forms (ADR 0132).
    it.runIf(bundle.target.dataForms !== undefined)(
      'every JSON file passes its schema with no error and no unknown id',
      async () => {
        const tools = await toolsFor(bundle);
        for (const file of (await allFiles(bundle)).filter(
          (entry) => entry.language === undefined,
        )) {
          expect(file.schema, file.path).toBeDefined();
          const problems = validateJson(
            file.contents as Json,
            tools.schemas.resolveSchemaRef(file.schema as string),
            { registries: tools.registries },
          ).filter(
            (problem) => problem.severity === 'error' || problem.code === 'schema.unknown-id',
          );
          expect(problems, file.path).toEqual([]);
        }
      },
    );

    // Lowers a game whose kill pairs or menus need the target's data forms (ADR 0132).
    it.runIf(bundle.target.dataForms !== undefined)(
      'each mechanic’s generated ids are its files',
      () => {
        for (const one of GAMES) {
          const context = { element: one, namespace: 'demo', target: bundle.target };
          const ids = gamesGeneratedIds(one);
          for (const mechanic of mechanicsOf(one)) {
            if (!OWN.includes(String(mechanic.type))) continue;
            const files = lowerMechanic(mechanic, context);
            for (const [category, list] of Object.entries(generatedIdsOf(files, bundle.target))) {
              for (const id of list)
                expect(ids[category] ?? [], `${one.id} ${category}`).toContain(id);
            }
          }
        }
      },
    );

    // Lowers a game whose kill pairs or menus need the target's data forms (ADR 0132).
    it.runIf(bundle.target.dataForms !== undefined)(
      'B753: with secret roles the innocents win with their whole side, the detective too',
      async () => {
        const all = await allFiles(bundle);
        const won = (index: number) =>
          textOf(
            all.find(
              (file) =>
                file.path ===
                `data/demo/function/msm_games/game/murder/win/${index}/won.mcfunction`,
            ) as OutputFile,
          );
        const side =
          'execute as @a[tag=demo.game.murder.player,tag=!demo.game.murder.role.murderer] run tag @s add demo.game.murder.winner';
        // `role_dies` (the murderer out) and `timer_ends` (the time up): the open side wins.
        expect(won(0)).toContain(side);
        expect(won(2)).toContain(side);
      },
    );

    it('K23: four corners under the feet, a marker per stepped block, gone after the delay', () => {
      const files = filesOf(TNT, 'vanishing_floor', bundle);
      const tick = files.get('vanishing_floor/tick') ?? [];
      const corners = tick.filter((line) => line.includes(' if block ~ ~ ~ minecraft:tnt '));
      expect(corners).toHaveLength(4);
      // The markers' clock and drops come before the steps (B753), so a marker counts from the
      // tick after its step and the block goes `delay_ticks` ticks after it turned red.
      expect(tick[0]).toBe(
        'scoreboard players add @e[type=minecraft:marker,tag=demo.game.tnt.vanishing_floor.fall] demo.msm_vanish 1',
      );
      expect(tick.indexOf(corners[0] as string)).toBe(2);
      for (const offset of ['~-0.3 ~-0.01 ~-0.3', '~0.3 ~-0.01 ~-0.3', '~-0.3 ~-0.01 ~0.3']) {
        expect(corners.some((line) => line.includes(`positioned ${offset} `))).toBe(true);
      }
      expect(corners[0]).toContain(
        'align xyz positioned ~0.5 ~0.5 ~0.5 run function demo:msm_games/game/tnt/vanishing_floor/step',
      );
      expect(tick).toContain(
        'execute as @e[type=minecraft:marker,tag=demo.game.tnt.vanishing_floor.fall,scores={demo.msm_vanish=6..}] at @s run function demo:msm_games/game/tnt/vanishing_floor/drop',
      );
      expect(files.get('vanishing_floor/step')).toEqual([
        'setblock ~ ~ ~ minecraft:red_wool',
        'summon minecraft:marker ~ ~ ~ {Tags:["demo.game.tnt.vanishing_floor.fall"]}',
      ]);
      expect(files.get('vanishing_floor/drop')).toEqual([
        'setblock ~ ~ ~ minecraft:air',
        'kill @s',
      ]);
      expect(markedBlock('minecraft:white_wool')).toBe('minecraft:red_wool');
      expect(markedBlock('minecraft:red_concrete')).toBe('minecraft:orange_concrete');
      expect(markedBlock('minecraft:sand')).toBe('minecraft:red_wool');
      // Falling blocks: the same, with a falling block summoned where the block was.
      const falling = element('msm:game', 'demo:tnt', {
        ...(TNT.data as JsonObject),
        mechanics: [
          { ...(mechanicsOf(TNT)[0] as JsonObject), falling: true },
          ...mechanicsOf(TNT).slice(1),
        ],
      });
      expect(filesOf(falling, 'vanishing_floor', bundle).get('vanishing_floor/drop')).toEqual([
        'setblock ~ ~ ~ minecraft:air',
        'summon minecraft:falling_block ~ ~-0.5 ~ {BlockState:{Name:"minecraft:red_wool"},Time:1,DropItem:0b,CancelDrop:1b}',
        'kill @s',
      ]);
    });

    it('a floor that only rebuilds a vanishing floor gives no tool', () => {
      expect(rebuildsVanishingFloor(TNT, mechanicsOf(TNT)[1] as JsonObject)).toBe(true);
      const context = { element: TNT, namespace: 'demo', target: bundle.target };
      const files = lowerMechanic(mechanicsOf(TNT)[1] as JsonObject, context);
      const tool = files.find((file) => file.path.endsWith('/floor/tool.mcfunction'));
      expect(textOf(tool as OutputFile)).not.toMatch(/give|item replace/);
      const rebuild = files.find((file) => file.path.endsWith('/floor/rebuild.mcfunction'));
      expect(textOf(rebuild as OutputFile)).toContain('place template demo:tnt/floors -6 66 -6');
    });

    it('K26: a line per checkpoint, in order; spawn point and action bar; a clock', () => {
      const files = filesOf(PARKOUR, 'checkpoints', bundle);
      const tick = files.get('checkpoints/tick') ?? [];
      expect(tick[0]).toBe(
        'scoreboard players add @a[tag=demo.game.parkour.in,tag=!demo.game.parkour.checkpoints.finished] demo.msm_clock 1',
      );
      expect(tick).toContain(
        'execute in minecraft:overworld run execute as @a[tag=demo.game.parkour.in,tag=!demo.game.parkour.checkpoints.finished,x=8,y=64,z=0,dx=2,dy=2,dz=2,scores={demo.msm_cp=1}] run function demo:msm_games/game/parkour/checkpoints/reach/2',
      );
      expect(tick).toContain(
        'execute in minecraft:overworld run execute as @a[tag=demo.game.parkour.in,tag=!demo.game.parkour.checkpoints.finished,x=20,y=64,z=0,dx=2,dy=2,dz=2,scores={demo.msm_cp=3}] run function demo:msm_games/game/parkour/checkpoints/finish',
      );
      const reach = files.get('checkpoints/reach/3') ?? [];
      expect(reach).toContain('scoreboard players set @s demo.msm_cp 3');
      // Run in the game's dimension already (the tick's line), so no `in` of its own.
      expect(reach).toContain('spawnpoint @s 15 64 1');
      expect(reach.some((line) => line.startsWith('title @s actionbar'))).toBe(true);
      const load = files.get('checkpoints/load') ?? [];
      expect(load).toContain('scoreboard objectives add demo.msm_back trigger');
      expect(load).toContain(
        'scoreboard objectives add demo.msm_back_use minecraft.used:minecraft.carrot_on_a_stick',
      );
      expect(load).toContain(
        `scoreboard objectives add ${bestObjective({ namespace: 'demo', path: 'parkour' })} dummy`,
      );
      expect(bestObjective({ namespace: 'demo', path: 'parkour' })).toBe('demo.parkour.best');
      const begin = files.get('checkpoints/begin') ?? [];
      expect(begin).toContain('item replace entity @s hotbar.8 with minecraft:carrot_on_a_stick 1');
      expect(begin).toContain('scoreboard players enable @s demo.msm_back');
      // B890: the rule is recorded as found, and put back so (left alone when never recorded).
      expect(files.get('checkpoints/start')).toEqual([
        'execute store result score #parkour.found_immediate_respawn demo.msm_game run gamerule immediate_respawn',
        'gamerule immediate_respawn true',
      ]);
      expect(files.get('checkpoints/hand_back')).toEqual([
        'execute if score #parkour.found_immediate_respawn demo.msm_game matches 0 run gamerule immediate_respawn false',
        'execute if score #parkour.found_immediate_respawn demo.msm_game matches 1 run gamerule immediate_respawn true',
      ]);
      expect(files.get('checkpoints/end')).toContain(
        'function demo:msm_games/game/parkour/checkpoints/hand_back',
      );
      expect(files.get('checkpoints/said')).toEqual([
        '$tellraw @a [{"selector":"@s"},{"text":" finished in $(m):$(s1)$(s2).$(c1)$(c2)."}]',
      ]);
      expect(usedCriterion('minecraft:carrot_on_a_stick')).toBe(
        'minecraft.used:minecraft.carrot_on_a_stick',
      );
      expect(usedCriterion('warped_fungus_on_a_stick')).toBe(
        'minecraft.used:minecraft.warped_fungus_on_a_stick',
      );
      expect(courseTime(0)).toBe('0:00.00');
      expect(courseTime(1234)).toBe('1:01.70');
      expect(readCheckpoints(mechanicsOf(PARKOUR)[0] as JsonObject).checkpoints[0]?.spawn).toEqual([
        1, 64, 1,
      ]);
    });

    // Lowers a game whose kill pairs or menus need the target's data forms (ADR 0132).
    it.runIf(bundle.target.dataForms !== undefined)(
      'K24 and GL16: kills told apart by the projectile tag; the quiet rules for a round',
      () => {
        const files = filesOf(MURDER, 'secret_roles', bundle);
        // B883: each rule recorded as the round found it, and put back to that when it ends.
        const rules = ['show_advancement_messages', 'show_death_messages', 'keep_inventory'];
        const found = (rule: string): string => `#murder.found_${rule} demo.msm_game`;
        expect(files.get('secret_roles/start')).toEqual([
          ...rules.map((rule) => `execute store result score ${found(rule)} run gamerule ${rule}`),
          'gamerule show_advancement_messages false',
          'gamerule show_death_messages false',
          'gamerule keep_inventory true',
        ]);
        expect(files.get('secret_roles/hand_back')).toEqual([
          ...rules.flatMap((rule) => [
            `execute if score ${found(rule)} matches 0 run gamerule ${rule} false`,
            `execute unless score ${found(rule)} matches 0 run gamerule ${rule} true`,
          ]),
          'clear @a[tag=demo.game.murder.player] * 2147483647',
        ]);
        expect(files.get('secret_roles/show')).toContain(
          'execute if entity @s[tag=demo.game.murder.role.murderer] run title @s subtitle {"text":"Get everyone out unseen"}',
        );
        const context = { element: MURDER, namespace: 'demo', target: bundle.target };
        const advancements = mechanicsOf(MURDER)
          .flatMap((mechanic) => lowerMechanic(mechanic, context))
          .filter((file) => file.path.includes('/advancement/'));
        const blow = (way: string) =>
          JSON.stringify(
            (
              advancements.find((file) =>
                file.path.endsWith(`secret_roles/kill/${way}.json`),
              ) as OutputFile
            ).contents,
          );
        // The tag named as the target's form names it (26.x with `#`, 1.21.11 without, B1398).
        const tag = /"id":"(#?minecraft:is_projectile)"/.exec(
          JSON.stringify(bundle.target.dataForms?.player_killed_by_projectile),
        )?.[1];
        expect(tag).toBeDefined();
        expect(blow('shot')).toContain(`{"id":"${tag}","expected":true}`);
        expect(blow('blow')).toContain(`{"id":"${tag}","expected":false}`);
        // Murder mystery's kits give each item into its slot (GL17).
        expect(itemsWithoutSlot(KNIFE)).toEqual([]);
        expect(itemsWithoutSlot(BOW)).toEqual([]);
      },
    );
  },
);

describe('the problems of B747’s mechanics and win', () => {
  const [bundle] = builtInTargets;
  if (bundle === undefined) throw new Error('no built-in target');

  const noRules = {
    ...bundle.target,
    gameRules: { ...bundle.target.gameRules, forGames: [] },
  };

  function problemsOf(
    game: Element,
    target: unknown = bundle?.target,
    pieces: readonly Element[] = [...PIECES, CLEAR_BEST],
  ): Problem[] {
    const input = {
      elements: [game, ...pieces],
      target,
      registry: {},
    } as unknown as ValidationInput;
    return gameValidator.validate(input) as Problem[];
  }

  const codesOf = (game: Element, target?: unknown, pieces?: readonly Element[]): string[] =>
    problemsOf(game, target, pieces).map((problem) => problem.code);

  const withMechanics = (game: Element, mechanics: Json[], data: Record<string, Json> = {}) =>
    element('msm:game', game.id, { ...(game.data as JsonObject), mechanics, ...data });

  const parkourWith = (patch: Record<string, Json>, data: Record<string, Json> = {}) =>
    withMechanics(PARKOUR, [{ ...(mechanicsOf(PARKOUR)[0] as JsonObject), ...patch }], data);

  const murderWith = (patch: Record<string, Json>) =>
    withMechanics(MURDER, [
      mechanicsOf(MURDER)[0] as JsonObject,
      { ...(mechanicsOf(MURDER)[1] as JsonObject), ...patch },
    ]);

  it('the three games have nothing above info', () => {
    for (const one of GAMES) {
      expect(
        problemsOf(one)
          .filter((problem) => problem.severity !== 'info')
          .map((problem) => `${problem.code} ${problem.path}`),
        one.id,
      ).toEqual([]);
    }
  });

  it.each<[string, () => string[]]>([
    [
      'games.vanishing-floor.unknown-area',
      () =>
        codesOf(
          withMechanics(TNT, [
            { ...(mechanicsOf(TNT)[0] as JsonObject), floors: ['demo:nowhere'] },
            ...mechanicsOf(TNT).slice(1),
          ]),
        ),
    ],
    [
      'games.vanishing-floor.not-rebuilt',
      () =>
        codesOf(
          withMechanics(TNT, [
            mechanicsOf(TNT)[0] as JsonObject,
            mechanicsOf(TNT)[2] as JsonObject,
          ]),
        ),
    ],
    [
      // The floor's box takes in the top floor only.
      'games.vanishing-floor.not-rebuilt',
      () =>
        codesOf(
          withMechanics(TNT, [
            mechanicsOf(TNT)[0] as JsonObject,
            { ...FLOOR, area: 'demo:tnt/top', structure: undefined as never },
            mechanicsOf(TNT)[2] as JsonObject,
          ]),
        ),
    ],
    [
      'games.vanishing-floor.other-block',
      () =>
        codesOf(
          withMechanics(TNT, [
            mechanicsOf(TNT)[0] as JsonObject,
            { ...FLOOR, structure: undefined as never, block: 'minecraft:sand' },
            mechanicsOf(TNT)[2] as JsonObject,
          ]),
        ),
    ],
    [
      'games.vanishing-floor.no-fall-out',
      () => codesOf(withMechanics(TNT, mechanicsOf(TNT).slice(0, 2))),
    ],
    [
      'games.vanishing-floor.no-fall-out',
      () =>
        codesOf(
          withMechanics(TNT, [
            ...mechanicsOf(TNT).slice(0, 2),
            { type: 'fall_out', below_y: 70, action: 'out' },
          ]),
        ),
    ],
    [
      'games.vanishing-floor.falling-cost',
      () =>
        codesOf(
          withMechanics(TNT, [
            { ...(mechanicsOf(TNT)[0] as JsonObject), falling: true },
            ...mechanicsOf(TNT).slice(1),
          ]),
        ),
    ],
    [
      'games.checkpoints.overlap',
      () =>
        codesOf(
          parkourWith({
            checkpoints: [
              { from: [0, 64, 0], to: [2, 66, 2] },
              { from: [1, 64, 1], to: [3, 66, 3] },
            ],
          }),
        ),
    ],
    [
      'games.checkpoints.fall-on-course',
      () => codesOf(parkourWith({ fall: { from: [-4, 50, -4], to: [26, 64, 6] } })),
    ],
    ['games.checkpoints.no-fall-box', () => codesOf(parkourWith({ fall: undefined as never }))],
    ['games.checkpoints.fall-unused', () => codesOf(parkourWith({ back: ['item'] }))],
    ['games.checkpoints.no-way-back', () => codesOf(parkourWith({ back: [] }))],
    [
      'games.checkpoints.no-race',
      () => codesOf(parkourWith({}, { round: round({ win: [], length: 300 }) })),
    ],
    [
      'games.checkpoints.no-winner',
      () =>
        codesOf(
          parkourWith(
            {},
            {
              round: {
                kind: 'endless',
                start: 'world_start',
                countdown: 0,
                win: [],
                after: 'stay',
              },
            },
          ),
        ),
    ],
    ['games.checkpoints.no-respawn-rule', () => codesOf(PARKOUR, noRules)],
    ['games.secret-roles.unknown-role', () => codesOf(murderWith({ roles: ['butler'] }))],
    [
      'games.secret-roles.on-team',
      () =>
        codesOf(
          withMechanics(MURDER, mechanicsOf(MURDER) as Json[], {
            roles: [
              { id: 'murderer', name: 'Murderer', count: 1, kit: 'demo:knife', team: 'demo:red' },
              { id: 'innocent', name: 'Innocent', count: 'rest' },
            ],
          }),
          undefined,
          [...PIECES, element('msm:team', 'demo:red', { name: 'Red', colour: 'red' })],
        ),
    ],
    [
      'games.secret-roles.give-without-slot',
      () =>
        codesOf(MURDER, undefined, [
          ...PIECES.filter((one) => one.id !== 'demo:bow'),
          element('msm:kit', 'demo:bow', {
            name: 'Bow',
            clear_first: true,
            items: [{ item: 'minecraft:bow', count: 1 }],
          }),
        ]),
    ],
    ['games.secret-roles.loud', () => codesOf(murderWith({ quiet: false }))],
    ['games.secret-roles.no-rule', () => codesOf(MURDER, noRules)],
    ['games.secret-roles.no-title', () => codesOf(murderWith({ titles: [] }))],
    ['games.first-to-finish.no-checkpoints', () => codesOf(withMechanics(PARKOUR, []))],
    [
      'games.first-to-finish.endless',
      () =>
        codesOf(
          parkourWith(
            {},
            {
              round: {
                kind: 'endless',
                start: 'command',
                countdown: 0,
                win: [{ type: 'first_to_finish' }],
                after: 'stay',
              },
            },
          ),
        ),
    ],
  ])('%s', (code, codes) => {
    expect(codes()).toContain(code);
  });

  it('lists every code it reports', () => {
    expect(VANISHING_FLOOR_PROBLEM_CODES).toHaveLength(5);
    expect(CHECKPOINTS_PROBLEM_CODES).toHaveLength(8);
    expect(SECRET_ROLES_PROBLEM_CODES).toHaveLength(6);
    // `no-finish` is kept for a finish the schema cannot leave out (a project saved by hand).
    expect(FIRST_TO_FINISH_PROBLEM_CODES).toHaveLength(3);
  });
});

describe('B747’s mechanics in Try it', () => {
  beforeAll(warmUp, 60_000);

  /** The area's corner so the samples' places land in it. */
  const TNT_CORNER = { x: -24, y: 60, z: -24 };
  const COURSE_CORNER = { x: -8, y: 50, z: -24 };
  const MURDER_CORNER = { x: -24, y: 53, z: -24 };

  it('TNT run: a stepped block reddens, is gone six ticks later, and a runner below is out', async () => {
    const { source, act, ticks, tags, said } = await play([TNT, ...PIECES], TNT_CORNER);
    source.practice.setUserAway(true);
    // The floors' building is not in these samples: the floors are filled by hand.
    source.chat('/fill -6 72 -6 5 72 5 minecraft:tnt');
    source.chat('/fill -6 66 -6 5 66 5 minecraft:tnt');
    act({ do: 'join', who: 'Alex', at: { pos: [0.5, 73, 0.5] } });
    act({ do: 'join', who: 'Sam', at: { pos: [3.5, 73, 3.5] } });
    source.chat('/function demo:msm_games/game/tnt/start');
    ticks(2);
    const block = (x: number, y: number, z: number) =>
      source.chat(`/execute if block ${x} ${y} ${z} minecraft:tnt`).result;
    expect(tags('Alex')).toContain('demo.game.tnt.in');
    ticks(1);
    const reddened = source.chat('/execute if block 0 72 0 minecraft:red_wool').answer.join(' ');
    expect(reddened).toMatch(/passed|1/i);
    ticks(7);
    expect(source.chat('/execute if block 0 72 0 minecraft:air').answer.join(' ')).toMatch(
      /passed|1/i,
    );
    expect(block(-5, 72, -5)).toBeDefined();
    // Alex falls through both floors (each drops under the feet) and ends below the lowest.
    ticks(40);
    expect(tags('Alex')).toContain('demo.game.tnt.out');
    ticks(40);
    expect(said().some((line) => line.includes('won the round of TNT run'))).toBe(true);
  });

  it('TNT run: a stepped block is gone exactly delay_ticks (6) ticks after it turned red (B753)', async () => {
    const { source, act, ticks } = await play([TNT, ...PIECES], TNT_CORNER);
    source.practice.setUserAway(true);
    source.chat('/fill -6 72 -6 5 72 5 minecraft:tnt');
    source.chat('/fill -6 66 -6 5 66 5 minecraft:tnt');
    act({ do: 'join', who: 'Alex', at: { pos: [0.5, 73, 0.5] } });
    act({ do: 'join', who: 'Sam', at: { pos: [3.5, 73, 3.5] } });
    source.chat('/function demo:msm_games/game/tnt/start');
    const is = (block: string) =>
      /passed|1/i.test(source.chat(`/execute if block 0 72 0 ${block}`).answer.join(' '));
    // One tick at a time, counted from the lowered functions: the tick the block turns red (the
    // step's own tick), then the tick it is air.
    let redAt = -1;
    let goneAt = -1;
    for (let tick = 1; tick <= 40 && goneAt < 0; tick++) {
      ticks(1);
      if (redAt < 0 && is('minecraft:red_wool')) redAt = tick;
      if (redAt >= 0 && is('minecraft:air')) goneAt = tick;
    }
    expect(redAt).toBeGreaterThan(0);
    expect(goneAt - redAt).toBe(6);
  });

  it('Parkour: checkpoints in order, back by each way, first to finish, a best time', async () => {
    const {
      source,
      act: shared,
      ticks,
      tags,
      score,
      said,
    } = await play([PARKOUR, ...PIECES], COURSE_CORNER);
    const act = runner(shared);
    source.practice.setUserAway(true);
    source.chat('/fill -4 63 -2 26 63 4 minecraft:stone');
    source.chat('/fill 4 63 -2 6 63 4 minecraft:air');
    act({ do: 'join', who: 'Alex', at: { pos: [0.5, 64, -9.5] } });
    act({ do: 'join', who: 'Sam', at: { pos: [1.5, 64, -9.5] } });
    source.chat('/function demo:msm_games/game/parkour/start');
    ticks(2);
    const cp = (who: string) => score(who, 'demo.msm_cp');
    expect(cp('Alex')).toBe(1);
    // Out of order: the third checkpoint counts only after the second.
    source.chat('/tp Alex 15.5 64 1.5');
    ticks(2);
    expect(cp('Alex')).toBe(1);
    source.chat('/tp Alex 9.5 64 1.5');
    ticks(2);
    expect(cp('Alex')).toBe(2);
    // Back by the item: to the second checkpoint.
    source.chat('/tp Alex 12.5 64 1.5');
    expect(act({ do: 'use', who: 'Alex', item: 'minecraft:carrot_on_a_stick' }).ok).toBe(true);
    ticks(2);
    const at = (who: string) => source.practice.all().find((one) => one.name === who)?.pos;
    const world = (who: string) => {
      const pos = at(who);
      return pos === undefined
        ? undefined
        : [pos.x + COURSE_CORNER.x, pos.y + COURSE_CORNER.y, pos.z + COURSE_CORNER.z];
    };
    expect(world('Alex')).toEqual([9.5, 64, 1.5]);
    // Back by the trigger.
    source.chat('/tp Alex 12.5 64 1.5');
    expect(act({ do: 'trigger', who: 'Alex', objective: 'demo.msm_back' }).ok).toBe(true);
    ticks(2);
    expect(world('Alex')).toEqual([9.5, 64, 1.5]);
    // Back by falling: Sam drops through the gap into the fall box and is sent to the start.
    act({ do: 'walk', who: 'Sam', to: { pos: [5.5, 64, 1.5] } });
    ticks(80);
    expect(world('Sam')).toEqual([1.5, 64, 1.5]);
    // Alex finishes first and wins; the best time is kept, as a negative number of ticks.
    source.chat('/tp Alex 15.5 64 1.5');
    ticks(2);
    expect(cp('Alex')).toBe(3);
    source.chat('/tp Alex 21.5 64 1.5');
    ticks(3);
    // The round has ended: the finished runners' tag is taken off, the winner's is on.
    expect(tags('Alex')).toContain('demo.game.parkour.winner');
    expect(tags('Alex')).not.toContain('demo.game.parkour.checkpoints.finished');
    expect(said().some((line) => /^Alex finished in 0:0\d\.\d\d\.$/.test(line))).toBe(true);
    expect(said()).toContain('Alex won the round of Parkour!');
    const best = score('Alex', 'demo.parkour.best');
    expect(best).toBeLessThan(0);
    expect(score('Sam', 'demo.parkour.best')).toBeUndefined();
  });

  it('Murder mystery: the detective’s arrow ends the round for the innocents, quietly', async () => {
    const {
      source,
      act: shared,
      ticks,
      tags,
      said,
    } = await play([MURDER, ...PIECES], MURDER_CORNER);
    const act = runner(shared);
    source.practice.setUserAway(true);
    for (const [who, x] of [
      ['Alex', 0.5],
      ['Sam', 2.5],
      ['Kim', 4.5],
      ['Lee', 6.5],
    ] as const) {
      act({ do: 'join', who, at: { pos: [x, 65, 0.5] } });
    }
    const rule = (name: string) =>
      (source.functions.state.games as unknown as { rule(name: string): unknown }).rule(name);
    // The world's rules as a world has them (Try it knows a rule once a command set it, and its
    // `gamerule <rule>` fails before; the round records what it finds, B883).
    for (const name of ['show_death_messages', 'show_advancement_messages', 'keep_inventory'])
      source.chat(`/gamerule ${name} ${name !== 'keep_inventory'}`);
    source.chat('/function demo:msm_games/game/murder/start');
    ticks(2);
    expect(rule('show_death_messages')).toBe(false);
    expect(rule('show_advancement_messages')).toBe(false);
    expect(rule('keep_inventory')).toBe(true);
    const names = ['Alex', 'Sam', 'Kim', 'Lee'];
    const withRole = (role: string) =>
      names.find((who) => tags(who).has(`demo.game.murder.role.${role}`)) as string;
    const murderer = withRole('murderer');
    const detective = withRole('detective');
    expect(murderer).toBeDefined();
    expect(detective).toBeDefined();
    // The knife is the iron sword named "Knife"; the bow and arrow are in their slots.
    const player = (who: string) => source.practice.all().find((one) => one.name === who);
    expect(player(murderer)?.inventory.count('minecraft:iron_sword')).toBe(1);
    expect(player(detective)?.inventory.count('minecraft:bow')).toBe(1);
    // A role is told only to its player ("To Sam: ..."), never on the public lines.
    const lines = said();
    expect(lines).toContain(`To ${murderer}: You are Murderer.`);
    const publicLines = lines.filter((line) => !line.startsWith('To ') && !/tag '/.test(line));
    expect(publicLines.some((line) => /murderer|detective/i.test(line))).toBe(false);
    expect(act({ do: 'shoot', who: detective, target: murderer, damage: 100 }).ok).toBe(true);
    ticks(5);
    expect(tags(murderer)).toContain('demo.game.murder.out');
    expect(tags(detective)).toContain('demo.game.murder.in');
    expect(said().some((line) => line.endsWith('won the round of Murder!'))).toBe(true);
    ticks(6 * 20);
    expect(rule('show_death_messages')).toBe(true);
    expect(rule('keep_inventory')).toBe(false);
  });

  it('Murder mystery: the detective wins with the innocents, even one who died earlier (B753)', async () => {
    const { source, act, ticks, tags, said } = await play([MURDER, ...PIECES], MURDER_CORNER);
    source.practice.setUserAway(true);
    for (const [who, x] of [
      ['Alex', 0.5],
      ['Sam', 2.5],
      ['Kim', 4.5],
      ['Lee', 6.5],
    ] as const) {
      act({ do: 'join', who, at: { pos: [x, 65, 0.5] } });
    }
    source.chat('/function demo:msm_games/game/murder/start');
    ticks(2);
    const names = ['Alex', 'Sam', 'Kim', 'Lee'];
    const withRole = (role: string) =>
      names.filter((who) => tags(who).has(`demo.game.murder.role.${role}`));
    const [murderer] = withRole('murderer') as [string];
    const [detective] = withRole('detective') as [string];
    const innocents = withRole('innocent');
    expect(innocents).toHaveLength(2);
    // The murderer's knife takes the detective first; then the murderer is out.
    expect(act({ do: 'hit', who: murderer, target: detective, damage: 100 }).ok).toBe(true);
    ticks(5);
    expect(tags(detective)).toContain('demo.game.murder.out');
    expect(act({ do: 'knock_out', who: murderer }).ok).toBe(true);
    ticks(5);
    expect(tags(murderer)).toContain('demo.game.murder.out');
    expect(said().some((line) => line.endsWith('won the round of Murder!'))).toBe(true);
    for (const who of [detective, ...innocents]) {
      expect(tags(who), who).toContain('demo.game.murder.winner');
    }
    expect(tags(murderer)).not.toContain('demo.game.murder.winner');
  });

  it('Murder mystery: shooting someone on your own side puts you out too', async () => {
    const {
      source,
      act: shared,
      ticks,
      tags,
      said,
    } = await play([MURDER, ...PIECES], MURDER_CORNER);
    const act = runner(shared);
    source.practice.setUserAway(true);
    for (const [who, x] of [
      ['Alex', 0.5],
      ['Sam', 2.5],
      ['Kim', 4.5],
      ['Lee', 6.5],
    ] as const) {
      act({ do: 'join', who, at: { pos: [x, 65, 0.5] } });
    }
    source.chat('/function demo:msm_games/game/murder/start');
    ticks(2);
    const names = ['Alex', 'Sam', 'Kim', 'Lee'];
    const withRole = (role: string) =>
      names.filter((who) => tags(who).has(`demo.game.murder.role.${role}`));
    const [detective] = withRole('detective') as [string];
    const [innocent] = withRole('innocent') as [string];
    expect(act({ do: 'shoot', who: detective, target: innocent, damage: 100 }).ok).toBe(true);
    ticks(5);
    expect(tags(innocent)).toContain('demo.game.murder.out');
    expect(tags(detective)).toContain('demo.game.murder.out');
    expect(said()).toContain(
      `To ${detective}: You shot someone on your own side, so you are out too.`,
    );
  });
});
