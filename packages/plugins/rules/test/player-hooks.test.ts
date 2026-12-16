/**
 * Four player triggers on the function route (ADR 0144 A9; B1110): a rule on a player joining,
 * dying, respawning or "every few seconds for each player" made only of commands is a data pack
 * function on a Paper server and in a vanilla export, fired by the host book's tick function
 * from scores; with MSM's Fabric mod nothing changes. The text of every function is checked by
 * the offline `mcfunction` checker on both targets.
 */
import { readFile } from 'node:fs/promises';
import type { Element, Json, JsonObject, OutputFile, TargetFacts } from '@msm/plugin-api';
import { createMcfunctionService, defaultFunctionUri } from '@msm/schemas/mcfunction';
import { builtInTargets, readVendoredJson } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { everyTicks, hasPlayerHookFacts, playerHook, tickFunctionId } from '../src/compile/players';
import {
  expandRules,
  lowerRuleBook,
  type RuleHost,
  ruleRoutes,
  rulesGeneratedIds,
  TRIGGERS,
} from '../src/node';
import { onTarget } from './on-target';
import { applyPatches, book, PROJECT } from './support';

const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);
const [first] = builtInTargets;
if (first === undefined) throw new Error('no built-in target');
const target = first.target;

const text = (file: OutputFile | undefined): string =>
  file === undefined ? '' : new TextDecoder().decode(file.contents as Uint8Array);

/** The expanded books and their lowered files, by path. */
function lowered(books: readonly Element[], facts: TargetFacts = target) {
  const all = [...PROJECT, ...books];
  const result = expandRules({ elements: all, target: facts });
  const expanded = applyPatches(all, result.patches).filter((element) =>
    books.some((one) => one.id === element.id),
  );
  // As the target's game reads them: an older target's inline predicates in its shape (B1377c).
  const files = onTarget(
    facts,
    expanded.flatMap((element) => lowerRuleBook(element, facts)),
  ).files;
  return {
    expanded,
    files,
    problems: result.problems,
    byPath: new Map(files.map((file) => [file.path, file])),
  };
}

const OVERLAY = 'msm/demo/paper/rules';
const DATA = `${OVERLAY}/datapack/data`;
const FUNCTIONS = `${DATA}/demo/function/msm_rules`;
const FABRIC_SCRIPT = 'msm/demo/script/rules/rules.ts';
const PAPER_SCRIPT = `${OVERLAY}/script/rules.ts`;

const on = (key: string, trigger: string, steps: Json[], more: JsonObject = {}): JsonObject => ({
  do: steps,
  key,
  ...(more.only_if === undefined ? {} : { only_if: more.only_if }),
  when: { ...(more.options === undefined ? {} : { options: more.options }), trigger },
});

const SAY: Json = { step: 'show_message', text: ['Hi'] };
const BREAD: Json = { count: 1, item: 'minecraft:bread', step: 'give_item' };
const UP = { offset: [0, 2, 0], place: 'offset' };
const WAIT: Json = { seconds: 1, step: 'wait' };

const FOUR = ['player_joined', 'player_died', 'player_respawned', 'player_every'] as const;

const ALL_FOUR: Json[] = [
  on('hello', 'player_joined', [SAY, { step: 'teleport', to: UP }]),
  on('ouch', 'player_died', [SAY]),
  on('back', 'player_respawned', [BREAD]),
  on('pulse', 'player_every', [SAY], { options: { interval_seconds: 2 } }),
  on('pulse_two', 'player_every', [BREAD], { options: { interval_seconds: 9 } }),
  on('hello_two', 'player_joined', [BREAD]),
];

const routes = (rules: Json[], host: RuleHost, facts: TargetFacts = target) =>
  ruleRoutes([book(rules)], PROJECT, facts, host).rules.map((route) => ({
    key: route.key,
    route: route.route,
    runs: route.runs,
  }));

describe('the four player triggers and their hooks', () => {
  it('are triggers of the catalogue that run on a Paper server by their script too', () => {
    for (const id of FOUR) {
      const trigger = TRIGGERS.find((entry) => entry.id === id);
      expect(trigger?.paper, id).toBe(true);
      expect(trigger?.signal, id).toBeUndefined();
      expect(trigger?.actors, id).toContain('player');
    }
    expect(FOUR.map(playerHook)).toEqual(['joined', 'died', 'respawned', 'every']);
    expect(playerHook('player_left')).toBeUndefined();
    expect(playerHook('world_every')).toBeUndefined();
  });

  it('need the two criteria of the target, which both built-in targets list', () => {
    for (const bundle of builtInTargets) {
      expect(hasPlayerHookFacts(bundle.target), bundle.target.id).toBe(true);
    }
    const scoreboard = target.scoreboard;
    if (scoreboard === undefined) throw new Error('no scoreboard facts');
    const without = (facts: Partial<TargetFacts>): TargetFacts => ({ ...target, ...facts });
    const noDeaths = without({
      scoreboard: {
        ...scoreboard,
        criteria: scoreboard.criteria.filter((name) => name !== 'deathCount'),
      },
    });
    const noLeavings = without({ scoreboard: { ...scoreboard, customStatCriteria: [] } });
    const { scoreboard: _left, ...rest } = target;
    const noFacts: TargetFacts = rest;
    for (const facts of [noDeaths, noLeavings, noFacts]) {
      expect(hasPlayerHookFacts(facts)).toBe(false);
      expect(routes(ALL_FOUR, 'paper', facts).map((route) => route.route)).toEqual(
        ALL_FOUR.map(() => 'script'),
      );
      // A games hook does not need them.
      expect(
        routes(
          [{ do: [SAY], key: 'a', when: { subject: 'demo:arena', trigger: 'area_entered' } }],
          'paper',
          facts,
        )[0]?.route,
      ).toBe('function');
    }
  });

  it('counts the ticks of "every few seconds" as the script does: at least 5, a second unset', () => {
    expect(everyTicks(2)).toBe(40);
    expect(everyTicks(0.25)).toBe(5);
    expect(everyTicks(0.05)).toBe(5);
    expect(everyTicks(undefined)).toBe(20);
  });
});

describe('routes of the four player triggers (ADR 0144 A9)', () => {
  it('are functions on a Paper server and in a vanilla export, and the script with the mod', () => {
    for (const host of ['paper', 'vanilla'] as const) {
      expect(routes(ALL_FOUR, host)).toEqual(
        ALL_FOUR.map((rule) => ({ key: (rule as JsonObject).key, route: 'function', runs: true })),
      );
    }
    expect(routes(ALL_FOUR, 'fabric')).toEqual(
      ALL_FOUR.map((rule) => ({ key: (rule as JsonObject).key, route: 'script', runs: true })),
    );
  });

  it('keep a trigger on the script when one of its rules needs it, the other triggers apart', () => {
    const rules = [
      on('hello', 'player_joined', [SAY]),
      on('later', 'player_joined', [WAIT, SAY]),
      on('ouch', 'player_died', [SAY]),
    ];
    expect(routes(rules, 'paper')).toEqual([
      { key: 'hello', route: 'script', runs: true },
      { key: 'later', route: 'script', runs: true },
      { key: 'ouch', route: 'function', runs: true },
    ]);
    expect(routes(rules, 'vanilla')).toEqual([
      { key: 'hello', route: 'script', runs: false },
      { key: 'later', route: 'script', runs: false },
      { key: 'ouch', route: 'function', runs: true },
    ]);
  });

  it('count one trigger across every book', () => {
    const one = book([on('hello', 'player_joined', [SAY])], [], 'demo:a_book');
    const two = book([on('later', 'player_joined', [WAIT, SAY])], [], 'demo:b_book');
    const found = ruleRoutes([one, two], PROJECT, target, 'paper').rules;
    expect(found.map((route) => [route.book, route.route])).toEqual([
      ['demo:a_book', 'script'],
      ['demo:b_book', 'script'],
    ]);
  });

  it('take a trigger to functions when its only other rule is left out on Paper', () => {
    const rules = [
      on('hello', 'player_joined', [SAY]),
      on('hud', 'player_joined', [{ hud: 'demo:mana', step: 'show_hud' }]),
    ];
    expect(routes(rules, 'paper')).toEqual([
      { key: 'hello', route: 'function', runs: true },
      { key: 'hud', route: 'script', runs: false },
    ]);
  });

  it('keep a rule about the killer, a counter or a reading on the script', () => {
    const cases: [string, Json[]][] = [
      ['player_died', [{ step: 'show_message', text: ['Got you'], who: 'other' }]],
      [
        'player_joined',
        [{ amount: 1, counter: 'visits', scope: 'player', step: 'add_to_counter' }],
      ],
      ['player_every', [{ amount: { value: 'player_level' }, step: 'hurt' }]],
      ['player_respawned', [{ amount: 4, step: 'heal' }]],
    ];
    for (const [trigger, steps] of cases) {
      const found = ruleRoutes(
        [book([on('a', trigger, steps)], [{ name: 'visits', scope: 'player', start: 0 }])],
        PROJECT,
        target,
        'paper',
      ).rules;
      expect(found[0]?.route, trigger).toBe('script');
    }
  });
});

describe('the tick function and its scores', () => {
  const { byPath, expanded, files, problems } = lowered([book(ALL_FOUR)]);
  const lines = (path: string): string[] =>
    text(byPath.get(`${FUNCTIONS}/${path}.mcfunction`))
      .trimEnd()
      .split('\n');

  it('compiles without a problem and leaves every Fabric file as it was', () => {
    expect(problems).toEqual([]);
    const fabric = files.filter((file) => !file.path.startsWith(`${OVERLAY}/`));
    expect(fabric.map((file) => file.path)).toEqual([FABRIC_SCRIPT]);
    for (const key of ['hello', 'ouch', 'back', 'pulse', 'pulse_two', 'hello_two']) {
      expect(text(byPath.get(FABRIC_SCRIPT))).toContain(`// rule:${key}`);
    }
    // No rule is left for the Paper script, and nothing reaches the data pack layer.
    expect(byPath.get(PAPER_SCRIPT)).toBeUndefined();
    expect(files.filter((file) => file.layer === 'datapack')).toEqual([]);
  });

  it('writes one run function a rule, run as the player at their place', () => {
    expect(lines('run/rules/player/joined/hello')).toEqual([
      '# When a player joins, show the player the message "Hi" and teleport the player 0, 2, 0 blocks from here.',
      'tellraw @s "Hi"',
      'tp @s ~ ~2 ~',
    ]);
    expect(lines('run/rules/player/died/ouch').slice(1)).toEqual(['tellraw @s "Hi"']);
    expect(lines('run/rules/player/respawned/back').slice(1)).toEqual([
      'give @s minecraft:bread 1',
    ]);
    expect(lines('run/rules/player/every/pulse').slice(1)).toEqual(['tellraw @s "Hi"']);
  });

  it('fires them from scores in the tick function: joined, died, respawned, then every', () => {
    expect(tickFunctionId('demo:rules')).toBe('demo:msm_rules/tick/rules');
    expect(lines('tick/rules')).toEqual([
      '# Rules on a player joining, dying, respawning and every few seconds, read from scores.',
      'execute as @a[tag=!demo.msm_rules_seen] at @s run function demo:msm_rules/tick/rules.joined',
      'execute as @a[scores={demo.msm_rules_left=1..}] at @s run function demo:msm_rules/tick/rules.joined',
      'execute as @a[scores={demo.msm_rules_died=1..}] at @s run function demo:msm_rules/tick/rules.died',
      'execute if entity @a[scores={demo.msm_rules_respawn=1..},limit=1] run execute as @e[type=minecraft:player,scores={demo.msm_rules_respawn=1..}] at @s run function demo:msm_rules/tick/rules.respawned',
      'scoreboard players add #demo.rules.every demo.msm_rules 1',
      'execute if score #demo.rules.every demo.msm_rules matches 40.. run execute as @a at @s run function demo:msm_rules/tick/rules.every.1',
      'execute if score #demo.rules.every demo.msm_rules matches 40.. run scoreboard players set #demo.rules.every demo.msm_rules 0',
    ]);
  });

  it("puts a player's mark back before their rules run, in rule order", () => {
    expect(lines('tick/rules.joined')).toEqual([
      'tag @s add demo.msm_rules_seen',
      'scoreboard players set @s demo.msm_rules_left 0',
      'function demo:msm_rules/run/rules/player/joined/hello',
      'function demo:msm_rules/run/rules/player/joined/hello_two',
    ]);
    expect(lines('tick/rules.died')).toEqual([
      'scoreboard players set @s demo.msm_rules_died 0',
      'scoreboard players set @s demo.msm_rules_respawn 1',
      'function demo:msm_rules/run/rules/player/died/ouch',
    ]);
    expect(lines('tick/rules.respawned')).toEqual([
      'scoreboard players set @s demo.msm_rules_respawn 0',
      'function demo:msm_rules/run/rules/player/respawned/back',
    ]);
    // The rules of one book on "every few seconds" share its first rule's interval (R16).
    expect(lines('tick/rules.every.1')).toEqual([
      'function demo:msm_rules/run/rules/player/every/pulse',
      'function demo:msm_rules/run/rules/player/every/pulse_two',
    ]);
  });

  it('makes the scores in the load function and lists both functions in their tags', () => {
    expect(lines('load/rules')).toEqual([
      'scoreboard objectives add demo.msm_rules_left minecraft.custom:minecraft.leave_game',
      'tag @a add demo.msm_rules_seen',
      'scoreboard objectives add demo.msm_rules_died deathCount',
      'scoreboard objectives add demo.msm_rules_respawn dummy',
      'scoreboard objectives add demo.msm_rules dummy',
    ]);
    for (const [name, id] of [
      ['load', 'demo:msm_rules/load/rules'],
      ['tick', 'demo:msm_rules/tick/rules'],
    ]) {
      expect(byPath.get(`${DATA}/minecraft/tags/function/${name}.json`)).toEqual({
        contents: { values: [id] },
        layer: 'msm',
        merge: 'tag',
        path: `${DATA}/minecraft/tags/function/${name}.json`,
        schema: 'tag:function',
      });
    }
  });

  it('names its functions and objectives for the function checker', () => {
    const [copy] = expanded;
    expect(rulesGeneratedIds(copy?.data ?? null)).toEqual({
      bossbar: [],
      command: [],
      function: [
        'demo:msm_rules/load/rules',
        'demo:msm_rules/run/rules/player/died/ouch',
        'demo:msm_rules/run/rules/player/every/pulse',
        'demo:msm_rules/run/rules/player/every/pulse_two',
        'demo:msm_rules/run/rules/player/joined/hello',
        'demo:msm_rules/run/rules/player/joined/hello_two',
        'demo:msm_rules/run/rules/player/respawned/back',
        'demo:msm_rules/tick/rules',
        'demo:msm_rules/tick/rules.died',
        'demo:msm_rules/tick/rules.every.1',
        'demo:msm_rules/tick/rules.joined',
        'demo:msm_rules/tick/rules.respawned',
      ],
      objective: [
        'demo.msm_rules',
        'demo.msm_rules_died',
        'demo.msm_rules_left',
        'demo.msm_rules_respawn',
      ],
    });
  });

  it('says in the sidecar that each rule plays from the data pack, with no hook tag', () => {
    expect(byPath.get(`${OVERLAY}/rules.json`)?.contents).toEqual({
      format: 1,
      hooks: [],
      rules: ALL_FOUR.map((rule) => ({
        datapack: 'function',
        fabric: 'script',
        key: (rule as JsonObject).key,
        paper: 'function',
        sentence: expect.any(String),
      })),
    });
  });
});

describe('only what the rules need', () => {
  const functionsOf = (rules: Json[]) => {
    const { byPath, files } = lowered([book(rules)]);
    const read = (path: string): string[] =>
      text(byPath.get(`${FUNCTIONS}/${path}.mcfunction`))
        .trimEnd()
        .split('\n');
    return { byPath, files, read };
  };

  it('a joining alone: the leavings, the tag and nothing else', () => {
    const { byPath, read } = functionsOf([on('hello', 'player_joined', [SAY])]);
    expect(read('load/rules')).toEqual([
      'scoreboard objectives add demo.msm_rules_left minecraft.custom:minecraft.leave_game',
      'tag @a add demo.msm_rules_seen',
    ]);
    expect(read('tick/rules').slice(1)).toEqual([
      'execute as @a[tag=!demo.msm_rules_seen] at @s run function demo:msm_rules/tick/rules.joined',
      'execute as @a[scores={demo.msm_rules_left=1..}] at @s run function demo:msm_rules/tick/rules.joined',
    ]);
    expect(byPath.has(`${FUNCTIONS}/tick/rules.died.mcfunction`)).toBe(false);
  });

  it('a dying alone: no mark for a respawn', () => {
    const { byPath, read } = functionsOf([on('ouch', 'player_died', [SAY])]);
    expect(read('load/rules')).toEqual([
      'scoreboard objectives add demo.msm_rules_died deathCount',
    ]);
    expect(read('tick/rules').slice(1)).toEqual([
      'execute as @a[scores={demo.msm_rules_died=1..}] at @s run function demo:msm_rules/tick/rules.died',
    ]);
    expect(read('tick/rules.died')).toEqual([
      'scoreboard players set @s demo.msm_rules_died 0',
      'function demo:msm_rules/run/rules/player/died/ouch',
    ]);
    expect(byPath.has(`${FUNCTIONS}/tick/rules.respawned.mcfunction`)).toBe(false);
  });

  it('a respawning alone: the death is still read, to mark the player', () => {
    const { read } = functionsOf([on('back', 'player_respawned', [BREAD])]);
    expect(read('load/rules')).toEqual([
      'scoreboard objectives add demo.msm_rules_died deathCount',
      'scoreboard objectives add demo.msm_rules_respawn dummy',
    ]);
    expect(read('tick/rules.died')).toEqual([
      'scoreboard players set @s demo.msm_rules_died 0',
      'scoreboard players set @s demo.msm_rules_respawn 1',
    ]);
    expect(read('tick/rules.respawned')).toEqual([
      'scoreboard players set @s demo.msm_rules_respawn 0',
      'function demo:msm_rules/run/rules/player/respawned/back',
    ]);
  });

  it('one rule every quarter of a second: its run function called straight, every 5 ticks', () => {
    const { byPath, read } = functionsOf([
      on('pulse', 'player_every', [SAY], { options: { interval_seconds: 0.25 } }),
    ]);
    expect(read('load/rules')).toEqual(['scoreboard objectives add demo.msm_rules dummy']);
    expect(read('tick/rules').slice(1)).toEqual([
      'scoreboard players add #demo.rules.every demo.msm_rules 1',
      'execute if score #demo.rules.every demo.msm_rules matches 5.. run execute as @a at @s run function demo:msm_rules/run/rules/player/every/pulse',
      'execute if score #demo.rules.every demo.msm_rules matches 5.. run scoreboard players set #demo.rules.every demo.msm_rules 0',
    ]);
    expect(byPath.has(`${FUNCTIONS}/tick/rules.every.1.mcfunction`)).toBe(false);
  });

  it("the objective a rule's own score and a counter share is made once", () => {
    const pick: Json = { do: [SAY, BREAD], step: 'pick_random' };
    const { read } = functionsOf([
      on('lucky', 'player_joined', [pick]),
      on('pulse', 'player_every', [SAY]),
    ]);
    expect(read('load/rules')).toEqual([
      'scoreboard objectives add demo.msm_rules_left minecraft.custom:minecraft.leave_game',
      'tag @a add demo.msm_rules_seen',
      'scoreboard objectives add demo.msm_rules dummy',
    ]);
  });

  it('no tick function without such a rule, or when the trigger stays on the script', () => {
    const area = functionsOf([
      { do: [SAY], key: 'a', when: { subject: 'demo:arena', trigger: 'area_entered' } },
    ]);
    expect(area.files.filter((file) => file.path.includes('/tick'))).toEqual([]);
    const script = functionsOf([on('later', 'player_joined', [WAIT, SAY])]);
    expect(script.files.filter((file) => file.language === 'mcfunction')).toEqual([]);
    expect(text(script.byPath.get(PAPER_SCRIPT))).toContain('// rule:later');
    expect(script.byPath.get(PAPER_SCRIPT)).toMatchObject({ language: 'typescript', layer: 'msm' });
  });

  it('keeps a rule left out on Paper out of the functions and the Paper script', () => {
    const { byPath, read } = functionsOf([
      on('hello', 'player_joined', [SAY]),
      on('hud', 'player_joined', [{ hud: 'demo:mana', step: 'show_hud' }]),
    ]);
    expect(read('tick/rules.joined').slice(2)).toEqual([
      'function demo:msm_rules/run/rules/player/joined/hello',
    ]);
    expect(byPath.get(PAPER_SCRIPT)).toBeUndefined();
    expect(text(byPath.get(FABRIC_SCRIPT))).toContain('// rule:hud');
  });
});

describe('several books', () => {
  const one = book(
    [
      on('hello', 'player_joined', [SAY]),
      on('pulse', 'player_every', [SAY], { options: { interval_seconds: 3 } }),
    ],
    [],
    'demo:a_book',
  );
  const two = book(
    [
      on('hello', 'player_joined', [BREAD]),
      on('slow', 'player_every', [BREAD], { options: { interval_seconds: 10 } }),
      on('slow_too', 'player_every', [SAY], { options: { interval_seconds: 1 } }),
      on('ouch', 'player_died', [SAY]),
    ],
    [],
    'other:games/b_book',
  );
  // Given out of order: the expander compiles books in id order.
  const { byPath, expanded } = lowered([two, one]);
  const read = (path: string): string[] => text(byPath.get(path)).trimEnd().split('\n');

  it('are served by one tick function, on the first book, in book order', () => {
    expect(read(`${FUNCTIONS}/tick/a_book.mcfunction`).slice(1)).toEqual([
      'execute as @a[tag=!demo.msm_rules_seen] at @s run function demo:msm_rules/tick/a_book.joined',
      'execute as @a[scores={demo.msm_rules_left=1..}] at @s run function demo:msm_rules/tick/a_book.joined',
      'execute as @a[scores={demo.msm_rules_died=1..}] at @s run function demo:msm_rules/tick/a_book.died',
      'scoreboard players add #demo.a_book.every demo.msm_rules 1',
      'execute if score #demo.a_book.every demo.msm_rules matches 60.. run execute as @a at @s run function demo:msm_rules/run/a_book/player/every/pulse',
      'execute if score #demo.a_book.every demo.msm_rules matches 60.. run scoreboard players set #demo.a_book.every demo.msm_rules 0',
      'scoreboard players add #other.games.b_book.every demo.msm_rules 1',
      'execute if score #other.games.b_book.every demo.msm_rules matches 200.. run execute as @a at @s run function demo:msm_rules/tick/a_book.every.2',
      'execute if score #other.games.b_book.every demo.msm_rules matches 200.. run scoreboard players set #other.games.b_book.every demo.msm_rules 0',
    ]);
    expect(read(`${FUNCTIONS}/tick/a_book.joined.mcfunction`).slice(2)).toEqual([
      'function demo:msm_rules/run/a_book/player/joined/hello',
      'function other:msm_rules/run/games/b_book/player/joined/hello',
    ]);
    expect(read(`${FUNCTIONS}/tick/a_book.died.mcfunction`)).toEqual([
      'scoreboard players set @s demo.msm_rules_died 0',
      'function other:msm_rules/run/games/b_book/player/died/ouch',
    ]);
    expect(read(`${FUNCTIONS}/tick/a_book.every.2.mcfunction`)).toEqual([
      'function other:msm_rules/run/games/b_book/player/every/slow',
      'function other:msm_rules/run/games/b_book/player/every/slow_too',
    ]);
  });

  it('leave the other book its run functions, with its sidecar', () => {
    const others = [...byPath.keys()].filter((path) => path.startsWith('msm/other/')).sort();
    const run = 'msm/other/paper/rules/datapack/data/other/function/msm_rules/run/games/b_book';
    expect(others).toEqual([
      `${run}/player/died/ouch.mcfunction`,
      `${run}/player/every/slow.mcfunction`,
      `${run}/player/every/slow_too.mcfunction`,
      `${run}/player/joined/hello.mcfunction`,
      'msm/other/paper/rules/games/b_book.json',
      // Fabric's script, as ever.
      'msm/other/script/rules/games/b_book.ts',
    ]);
    const host = expanded.find((element) => element.id === 'demo:a_book');
    const guest = expanded.find((element) => element.id === 'other:games/b_book');
    expect(rulesGeneratedIds(host?.data ?? null).objective).toEqual([
      'demo.msm_rules',
      'demo.msm_rules_died',
      'demo.msm_rules_left',
    ]);
    expect(rulesGeneratedIds(guest?.data ?? null).objective).toEqual([]);
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'the four player triggers on %s',
  (_id, bundle) => {
    const facts = bundle.target;
    const service = (async () => {
      const [commands, blocks, registries, mcdocSymbols] = await Promise.all([
        readVendoredJson(bundle, 'mcmetaCommands', nodeReadFile),
        readVendoredJson(bundle, 'mcmetaBlocks', nodeReadFile),
        readVendoredJson(bundle, 'mcmetaRegistries', nodeReadFile),
        readVendoredJson(bundle, 'vanillaMcdocSymbols', nodeReadFile),
      ]);
      return createMcfunctionService(
        { commands, blocks, registries: registries as Record<string, string[]> } as never,
        { mcVersion: facts.mcVersion, mcdocSymbols },
      );
    })();

    /** A book with rules on one trigger alone: steps with a place, a check, a loop, a pick. */
    const rulesOn = (trigger: string): Json[] => {
      const options = trigger === 'player_every' ? { options: { interval_seconds: 0.5 } } : {};
      return [
        on('plain', trigger, [SAY, BREAD, { step: 'teleport', to: UP }], options),
        on('checked', trigger, [{ block: 'minecraft:gold_block', step: 'place_block' }], {
          ...options,
          only_if: {
            conditions: [{ condition: 'player_sneaking' }, { condition: 'is_raining' }],
            match: 'all',
          },
        }),
        on(
          'nearby',
          trigger,
          [
            { amount: 1, step: 'hurt', who: { radius: 8, who: 'players_nearby' } },
            { do: [SAY, BREAD], step: 'pick_random' },
            { do: [{ step: 'leave_team' }], radius: 6, step: 'for_each_player' },
            {
              conditions: [{ condition: 'is_day' }],
              do: [SAY],
              else: [{ step: 'show_action_bar', text: ['Night'] }],
              step: 'if',
            },
            { amount: 1, objective: 'demo:points', step: 'add_to_score' },
          ],
          options,
        ),
      ];
    };

    it.each(FOUR)(
      'writes %s as functions the offline checker passes',
      async (trigger) => {
        const rules = rulesOn(trigger);
        const { expanded, files, problems } = lowered([book(rules)], facts);
        expect(problems).toEqual([]);
        expect(
          ruleRoutes([book(rules)], PROJECT, facts, 'vanilla').rules.map((route) => route.route),
        ).toEqual(['function', 'function', 'function']);
        const generated = rulesGeneratedIds(expanded[0]?.data ?? null);
        const projectIds = {
          function: generated.function,
          objective: ['demo.points', ...generated.objective],
        };
        const functions = files.filter((file) => file.language === 'mcfunction');
        const prefix = `${DATA}/demo/${facts.folders.data.function}/`;
        const paths = functions.map((file) => file.path.slice(prefix.length));
        expect(paths).toContain('msm_rules/tick/rules.mcfunction');
        expect(paths).toContain('msm_rules/load/rules.mcfunction');
        expect(paths).toContain(
          `msm_rules/run/rules/player/${playerHook(trigger)}/plain.mcfunction`,
        );
        for (const file of functions) {
          expect(file.layer, file.path).toBe('msm');
          expect(file.path.startsWith(prefix), file.path).toBe(true);
          const path = file.path.slice(prefix.length).replace(/\.mcfunction$/, '');
          expect(generated.function, file.path).toContain(`demo:${path}`);
          const source = text(file).replace(/\n$/, '');
          expect(source, file.path).not.toMatch(/^$/m);
          const found = await (await service).check(source, {
            uri: defaultFunctionUri('demo', path, facts.folders.data.function),
            projectIds,
          });
          expect(
            found.map((problem) => `${file.path}: ${problem.message}\n${source}`),
            file.path,
          ).toEqual([]);
        }
        // The tags are the target's own folders.
        const tags = `${DATA}/minecraft/${facts.folders.data.tags}/${facts.folders.data.function}`;
        expect(files.map((file) => file.path)).toContain(`${tags}/tick.json`);
        expect(files.map((file) => file.path)).toContain(`${tags}/load.json`);
      },
      240_000,
    );
  },
);
