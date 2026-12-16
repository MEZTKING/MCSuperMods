/**
 * The overlay for the hosts without MSM's Fabric mod (ADR 0144 A1 to A4; B1099): routes by host,
 * the run functions and their text, the load function, the Paper script and the sidecar. The
 * function text of every function-table step and condition is checked by the offline
 * `mcfunction` checker on both targets.
 */
import { readFile } from 'node:fs/promises';
import type { Element, Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { createMcfunctionService, defaultFunctionUri } from '@msm/schemas/mcfunction';
import { builtInTargets, readVendoredJson } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { areaFunction, gameFunction, kitGiveFunction, timerFunction } from '../src/compile/games';
import {
  CONDITIONS,
  compileRuleBook,
  expandRules,
  lowerRuleBook,
  RULES_COMPILE_CODES,
  RULES_OVERLAY_FIELD,
  ruleRoutes,
  rulesGeneratedIds,
  rulesKind,
  STEPS,
} from '../src/node';
import { onTarget } from './on-target';
import { applyPatches, book, PROJECT } from './support';

const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);
const [first] = builtInTargets;
if (first === undefined) throw new Error('no built-in target');
const target = first.target;

const text = (file: OutputFile | undefined): string =>
  file === undefined ? '' : new TextDecoder().decode(file.contents as Uint8Array);

/** The expanded book and its lowered files, by path. */
function lowered(rules: Json[], facts = target, elements: readonly Element[] = PROJECT) {
  const all = [...elements, book(rules)];
  const result = expandRules({ elements: all, target: facts });
  const expanded = applyPatches(all, result.patches).find((e) => e.id === 'demo:rules');
  if (expanded === undefined) throw new Error('no book');
  // As the target's game reads them: an older target's inline predicates in its shape (B1377c).
  const files = onTarget(facts, lowerRuleBook(expanded, facts)).files;
  return {
    expanded,
    files,
    problems: result.problems,
    byPath: new Map(files.map((file) => [file.path, file])),
  };
}

const OVERLAY = 'msm/demo/paper/rules';
const RUN = `${OVERLAY}/datapack/data/demo/function/msm_rules/run/rules`;
const SIDECAR = `${OVERLAY}/rules.json`;
const PAPER_SCRIPT = `${OVERLAY}/script/rules.ts`;
const FABRIC_SCRIPT = 'msm/demo/script/rules/rules.ts';

const onArea = (key: string, steps: Json[], onlyIf?: JsonObject, trigger = 'area_entered') => ({
  do: steps,
  key,
  ...(onlyIf === undefined ? {} : { only_if: onlyIf }),
  when: { subject: 'demo:arena', trigger },
});
const onTimer = (key: string, steps: Json[], onlyIf?: JsonObject) => ({
  do: steps,
  key,
  ...(onlyIf === undefined ? {} : { only_if: onlyIf }),
  when: { subject: 'demo:round', trigger: 'timer_ended' },
});

const SAY: Json = { step: 'show_message', text: ['Hi'] };
const SAY_ALL: Json = { step: 'show_message', text: ['Hi'], who: 'every_player' };
const WAIT: Json = { seconds: 1, step: 'wait' };
const UP = { offset: [0, 2, 0], place: 'offset' };
const NEAR = { radius: 8, who: 'players_nearby' };

/** Every step of the function table, on a player's hook. */
const PLAYER_STEPS: Json[] = [
  { count: 2, item: 'minecraft:diamond', step: 'give_item' },
  { count: 1, item: 'minecraft:dirt', step: 'take_item', who: 'every_player' },
  { amount: 2.5, step: 'hurt' },
  { amount: 1, step: 'hurt', who: NEAR },
  { amount: 3, levels: true, step: 'give_experience' },
  { amount: 7, step: 'give_experience', who: 'every_player' },
  { mode: 'adventure', step: 'set_game_mode' },
  { step: 'teleport', to: UP },
  {
    step: 'show_message',
    text: [
      'Score ',
      { objective: 'demo:points', value: 'score' },
      ', left ',
      { timer: 'demo:round', value: 'timer_left' },
      ' and ',
      { timer: 'demo:lap', value: 'timer_left' },
    ],
    who: 'every_player',
  },
  { step: 'show_title', subtitle: ['Good "luck"'], title: ['Go!'] },
  { step: 'show_action_bar', text: ["It's on"] },
  { effect: 'minecraft:speed', level: 2, seconds: 5.4, step: 'give_effect' },
  { effect: 'minecraft:speed', step: 'remove_effect' },
  { dialog: 'demo:welcome', step: 'open_dialog' },
  { loot_table: 'demo:lucky', step: 'give_loot' },
  { step: 'join_team', team: 'demo:red' },
  { step: 'leave_team' },
  { amount: 5, objective: 'demo:points', step: 'set_score' },
  { amount: 1, objective: 'demo:points', step: 'add_to_score', who: 'every_player' },
  { game: 'demo:lifesteal', hearts: 3, step: 'set_most_hearts' },
  { hearts: 12, step: 'set_most_hearts', who: 'every_player' },
  { game: 'demo:lifesteal', hearts: -2, step: 'add_most_hearts' },
  { hearts: 2, step: 'add_most_hearts' },
  { kit: 'demo:starter', step: 'give_kit', who: NEAR },
  { game: 'demo:lifesteal', step: 'take_out_of_game' },
  { step: 'set_spawn_point', where: UP },
  { block: 'minecraft:gold_block', step: 'place_block' },
  { drop_items: true, step: 'remove_block', where: UP },
  { step: 'remove_block' },
  { count: 2, mob: 'minecraft:pig', step: 'spawn_mob' },
  { count: 3, item: 'minecraft:apple', step: 'drop_item', where: UP },
  { seconds: 30, step: 'set_weather', weather: 'rain' },
  { step: 'set_weather', weather: 'clear' },
  { game_rule: 'minecraft:keep_inventory', step: 'set_game_rule', value: true },
  { function: 'demo:reward', step: 'run_function' },
  { command: ['/say hello  there'], step: 'run_command' },
  { loot_table: 'demo:lucky', step: 'drop_loot' },
  { mirror: 'left_right', step: 'place_structure', structure: 'demo:island' },
  { step: 'place_structure', structure: 'demo:island', where: UP },
  { area: 'demo:arena', step: 'reset_area' },
  { step: 'set_world_spawn' },
  { center: UP, seconds: 10, step: 'set_world_border', width: 100 },
  { step: 'set_world_border', width: 60 },
  { pitch: 1.5, sound: 'minecraft:block.note_block.pling', step: 'play_sound' },
  { sound: 'minecraft:block.note_block.pling', step: 'play_sound', volume: 2 },
  { count: 12, particle: 'minecraft:flame', spread: 0.5, step: 'spawn_particles' },
  {
    particle: { color: [1, 0, 0], scale: 1, type: 'minecraft:dust' },
    step: 'spawn_particles',
  },
  { seconds: 3, step: 'set_on_fire', who: 'every_player' },
  { mount: 'player', step: 'ride', who: NEAR },
  { step: 'dismount', who: 'every_player' },
  { bar: 'Round', color: 'red', max: 10, step: 'show_boss_bar', title: ['Round'], value: 4 },
  { bar: 'Round', step: 'show_boss_bar', visible: false },
  { step: 'start_timer', timer: 'demo:round' },
  { step: 'stop_timer', timer: 'demo:round' },
  { game: 'demo:duel', step: 'start_game' },
  { game: 'demo:duel', step: 'end_game', winners: 'player' },
  {
    conditions: [{ condition: 'is_day' }],
    do: [SAY, { step: 'teleport', to: UP }],
    else: [{ step: 'show_action_bar', text: ['Night'] }],
    step: 'if',
  },
  { conditions: [{ condition: 'is_raining' }], do: [SAY], step: 'if' },
  { do: [SAY, { step: 'leave_team' }], step: 'repeat', times: 2 },
  {
    do: [
      { amount: 1, step: 'hurt' },
      { function: 'demo:reward', step: 'run_function' },
    ],
    radius: 6,
    step: 'for_each_player',
  },
  {
    do: [SAY, { count: 1, item: 'minecraft:emerald', step: 'give_item' }, { step: 'leave_team' }],
    step: 'pick_random',
    weights: [1, 3, 0],
  },
];

/** Every condition of the function table, each also turned round. */
const PLAYER_CONDITIONS: JsonObject[] = [
  { condition: 'player_sneaking' },
  { condition: 'player_in_creative' },
  { condition: 'player_holding', hand: 'either', item: 'minecraft:stick' },
  { condition: 'player_holding', item: 'minecraft:stick' },
  { condition: 'player_has_item', item: 'minecraft:stick' },
  { condition: 'player_has_item', count: 3, item: 'minecraft:stick' },
  { compare: 'at_least', condition: 'player_level', number: 5 },
  { compare: 'equal_to', condition: 'player_level', number: 5 },
  { condition: 'chance', percent: 25 },
  { condition: 'is_day' },
  { condition: 'is_night' },
  { condition: 'is_raining' },
  { condition: 'is_thundering' },
  {
    block: 'minecraft:stone',
    condition: 'block_is',
    where: { offset: [0, -1, 0], place: 'offset' },
  },
  { condition: 'is_riding' },
  { condition: 'is_riding', mount: 'minecraft:horse' },
  { condition: 'dimension_is', dimension: 'minecraft:the_nether' },
  { area: 'demo:arena', condition: 'in_area' },
  { condition: 'on_team', team: 'demo:red' },
  { condition: 'score_at_least', number: 3, objective: 'demo:points' },
  { condition: 'timer_running', timer: 'demo:round' },
  { condition: 'only_one_left', game: 'demo:duel' },
];

/** A timer that counts up, whose seconds left a function works out. */
const LAP = {
  formatVersion: 1,
  id: 'demo:lap',
  kind: 'msm:timer',
  data: { count: 'up', name: 'Lap', repeat: false, seconds: 60, show: 'none', starts: 'manual' },
  meta: { createdAt: '2026-01-01T00:00:00.000Z' },
} as unknown as Element;
const WIDE_PROJECT = [...PROJECT, LAP];

const WIDE_RULES: Json[] = [
  ...PLAYER_STEPS.map((step, index) => onArea(`s${index}`, [step])),
  onArea('all_steps', PLAYER_STEPS.slice(0, 40)),
  ...PLAYER_CONDITIONS.flatMap((condition, index) => [
    onArea(`c${index}`, [SAY], { conditions: [condition], match: 'all' }),
    onArea(`n${index}`, [SAY, { step: 'leave_team' }], {
      conditions: [{ ...condition, not: true }],
      match: 'all',
    }),
  ]),
  onArea('all_of', [SAY], { conditions: PLAYER_CONDITIONS, match: 'all' }),
  onArea('any_of', [SAY], { conditions: PLAYER_CONDITIONS, match: 'any' }),
  onArea(
    'any_then_else',
    [
      {
        conditions: [{ condition: 'is_day' }, { condition: 'chance', percent: 50 }],
        do: [SAY],
        else: [{ step: 'leave_team' }, SAY],
        match: 'any',
        step: 'if',
      },
    ],
    undefined,
    'area_left',
  ),
  onTimer('server', [
    { item: 'minecraft:diamond', step: 'give_item', who: 'every_player' },
    { amount: 1, step: 'hurt', who: 'every_player' },
    {
      step: 'show_message',
      text: ['Left ', { timer: 'demo:round', value: 'timer_left' }],
      who: 'every_player',
    },
    { seconds: 5, step: 'set_weather', weather: 'thunder' },
    { do: [SAY, { hearts: 1, step: 'add_most_hearts' }], step: 'for_each_player' },
  ]),
  onTimer('server_if', [SAY_ALL], { conditions: [{ condition: 'is_night' }], match: 'all' }),
  {
    do: [{ seconds: 1, step: 'set_weather', weather: 'clear' }],
    key: 'phase_two',
    when: { options: { phase: 2 }, subject: 'demo:magic_block', trigger: 'one_block_broken' },
  },
  {
    do: [SAY_ALL, { step: 'set_weather', weather: 'rain' }],
    key: 'phase_one',
    only_if: { conditions: [{ condition: 'is_day' }], match: 'all' },
    when: { options: { phase: 1 }, subject: 'demo:magic_block', trigger: 'one_block_broken' },
  },
];

describe('the function table', () => {
  it('is covered by the wide book: every step and condition of the function route', () => {
    const used = new Set<string>();
    for (const step of PLAYER_STEPS) used.add((step as JsonObject).step as string);
    for (const condition of PLAYER_CONDITIONS) used.add(condition.condition as string);
    for (const entry of [...STEPS, ...CONDITIONS].filter((entry) => entry.functionRoute)) {
      expect(used, entry.id).toContain(entry.id);
    }
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'the function route on %s',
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

    it('writes every function-table entry as text the offline checker passes', async () => {
      const { expanded, files, problems } = lowered(WIDE_RULES, facts, WIDE_PROJECT);
      expect(problems).toEqual([]);
      const routes = ruleRoutes([book(WIDE_RULES)], WIDE_PROJECT, facts, 'paper').rules;
      expect(routes.filter((route) => route.route !== 'function')).toEqual([]);
      const generated = rulesGeneratedIds(expanded.data);
      const projectIds = {
        bossbar: generated.bossbar,
        dialog: ['demo:welcome'],
        function: [
          'demo:reward',
          timerFunction('demo:round', 'start'),
          timerFunction('demo:round', 'stop'),
          areaFunction('demo:arena', 'clear'),
          gameFunction('demo:duel', 'start'),
          gameFunction('demo:duel', 'end'),
          gameFunction('demo:lifesteal', 'out'),
          gameFunction('demo:lifesteal', 'hearts/apply'),
          kitGiveFunction('demo:starter'),
          ...generated.function,
        ],
        loot_table: ['demo:lucky'],
        objective: [
          'demo.points',
          'demo.msm_timers',
          'demo.msm_one_block',
          'demo.msm_hearts',
          ...generated.objective,
        ],
        structure: ['demo:island'],
        team: ['demo.red'],
      };
      const functions = files.filter((file) => file.language === 'mcfunction');
      expect(functions.length).toBeGreaterThan(WIDE_RULES.length);
      const prefix = `${OVERLAY}/datapack/data/demo/${facts.folders.data.function}/`;
      for (const file of functions.filter((file) => file.layer === 'msm')) {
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
    }, 240_000);
  },
);

describe('the run functions', () => {
  const { byPath, expanded, files } = lowered(WIDE_RULES, target, WIDE_PROJECT);
  const run = (path: string): string[] =>
    text(byPath.get(`${RUN}/${path}.mcfunction`))
      .trimEnd()
      .split('\n');

  it('are Paper-only files on the msm layer, one a rule, the hook as its signal names it', () => {
    const file = byPath.get(`${RUN}/area/arena/entered/s0.mcfunction`);
    expect(file).toMatchObject({ language: 'mcfunction', layer: 'msm' });
    expect(run('area/arena/entered/s0')).toEqual([
      '# When a player enters Arena, give the player who came in 2 Diamond.',
      'give @s minecraft:diamond 2',
    ]);
    expect(run('timer/round/ended/server_if').slice(1)).toEqual([
      'execute if predicate {type:"minecraft:time_check",clock:"minecraft:overworld",value:{min:13000,max:22999},period:24000} run tellraw @a "Hi"',
    ]);
    for (const file of files.filter((file) => file.path.startsWith(`${OVERLAY}/`))) {
      expect(file.layer, file.path).toBe('msm');
    }
  });

  it("checks a one block's phase as the signal function does", () => {
    expect(run('one_block/magic_block/broken/2/phase_two').slice(1)).toEqual([
      'execute if score #magic_block.phase demo.msm_one_block matches 1 run weather clear 1s',
    ]);
    const one = run('one_block/magic_block/broken/1/phase_one').slice(1);
    expect(one[0]).toBe(
      'execute unless score #magic_block.phase demo.msm_one_block matches 0 run return 0',
    );
    expect(one.slice(-2)).toEqual(['tellraw @a "Hi"', 'weather rain']);
  });

  it('runs a rule that uses a place at the player, and several players through @s', () => {
    expect(run('area/arena/entered/s7').slice(1)).toEqual(['execute at @s run tp @s ~ ~2 ~']);
    expect(run('area/arena/entered/s3').slice(1)).toEqual([
      'execute at @s run execute as @a[distance=..8] run damage @s 1',
    ]);
    expect(run('area/arena/entered/s2').slice(1)).toEqual(['damage @s 2.5']);
    const ride = PLAYER_STEPS.findIndex((step) => (step as JsonObject).step === 'ride');
    expect(text(byPath.get(`${RUN}/area/arena/entered/s${ride}.1.mcfunction`))).toContain(
      'execute as @a[distance=..8] run ride @s mount @a[tag=demo.msm_rules.mount,limit=1]',
    );
  });

  it('writes texts with literal words, scores and the seconds left on a timer', () => {
    const lines = run('area/arena/entered/s8').slice(1);
    expect(lines[lines.length - 1]).toBe(
      'tellraw @a ["Score ",{score:{name:"@s",objective:"demo.points"}},", left ",{score:{name:"#round",objective:"demo.msm_timers"}}," and ",{score:{name:"#t1",objective:"demo.msm_rules"}}]',
    );
    // A timer that counts up: its length less the seconds gone, never below 0.
    expect(lines.slice(0, -1)).toEqual([
      'scoreboard players set #t1 demo.msm_rules 60',
      'scoreboard players operation #t1 demo.msm_rules -= #lap demo.msm_timers',
      'execute if score #t1 demo.msm_rules matches ..-1 run scoreboard players set #t1 demo.msm_rules 0',
    ]);
  });

  it('picks one at random from a function of its own', () => {
    const pick = PLAYER_STEPS.findIndex((step) => (step as JsonObject).step === 'pick_random');
    expect(run(`area/arena/entered/s${pick}`).slice(1)).toEqual([
      `function demo:msm_rules/run/rules/area/arena/entered/s${pick}.1`,
    ]);
    expect(run(`area/arena/entered/s${pick}.1`)).toEqual([
      'execute store result score #t1 demo.msm_rules run random value 1..4',
      'execute if score #t1 demo.msm_rules matches 1 run return run tellraw @s "Hi"',
      'execute if score #t1 demo.msm_rules matches 2..4 run return run give @s minecraft:emerald 1',
    ]);
  });

  it('checks an "if" once, before its steps, and runs the "else" on the way out', () => {
    const branch = PLAYER_STEPS.findIndex((step) => (step as JsonObject).else !== undefined);
    const id = `demo:msm_rules/run/rules/area/arena/entered/s${branch}`;
    expect(run(`area/arena/entered/s${branch}`).slice(1)).toEqual([
      `execute at @s run function ${id}.1`,
    ]);
    expect(run(`area/arena/entered/s${branch}.1`)).toEqual([
      'execute if predicate {type:"minecraft:time_check",clock:"minecraft:overworld",value:{min:13000,max:22999},period:24000} run return run title @s actionbar "Night"',
      'tellraw @s "Hi"',
      'tp @s ~ ~2 ~',
    ]);
    // One of several is enough: leave only when none holds.
    const any = 'demo:msm_rules/run/rules/area/arena/left/any_then_else';
    expect(run('area/arena/left/any_then_else').slice(1)).toEqual([`function ${any}.2`]);
    expect(run('area/arena/left/any_then_else.1')).toEqual(['team leave @s', 'tellraw @s "Hi"']);
    expect(run('area/arena/left/any_then_else.2')).toEqual([
      `execute unless predicate {type:"minecraft:random_chance",chance:0.5} run execute if predicate {type:"minecraft:time_check",clock:"minecraft:overworld",value:{min:13000,max:22999},period:24000} run return run function ${any}.1`,
      'tellraw @s "Hi"',
    ]);
  });

  it('makes the objective in a load function with its minecraft:load entry, only when used', () => {
    const load = byPath.get(
      `${OVERLAY}/datapack/data/demo/function/msm_rules/load/rules.mcfunction`,
    );
    expect(text(load)).toBe('scoreboard objectives add demo.msm_rules dummy\n');
    expect(byPath.get(`${OVERLAY}/datapack/data/minecraft/tags/function/load.json`)).toEqual({
      contents: { values: ['demo:msm_rules/load/rules'] },
      layer: 'msm',
      merge: 'tag',
      path: `${OVERLAY}/datapack/data/minecraft/tags/function/load.json`,
      schema: 'tag:function',
    });
    expect(rulesGeneratedIds(expanded.data)).toMatchObject({
      bossbar: ['demo:rules_round'],
      objective: ['demo.msm_rules'],
    });
    const plain = lowered([onArea('a', [SAY])]);
    expect(plain.files.filter((file) => file.path.includes('/load'))).toEqual([]);
    // Fabric's bridge is still there beside the run function.
    expect(rulesGeneratedIds(plain.expanded.data)).toEqual({
      bossbar: [],
      command: ['msm_signal_demo'],
      function: [
        'demo:msm_rules/run/rules/area/arena/entered/a',
        'demo:msm_rules/signal/area/arena/entered',
      ],
      objective: [],
    });
  });

  it('hides the field it is handed in, and writes nothing without it', () => {
    expect(rulesKind.hiddenPaths).toContain(`/${RULES_OVERLAY_FIELD}`);
    expect(lowerRuleBook(book([onArea('a', [SAY])]), target)).toEqual([]);
  });
});

describe('routes by host (ADR 0144 A1)', () => {
  const routes = (rules: Json[], host: 'fabric' | 'paper' | 'vanilla') =>
    ruleRoutes([book(rules)], PROJECT, target, host).rules.map((route) => ({
      key: route.key,
      route: route.route,
      runs: route.runs,
    }));
  const sidecar = (rules: Json[]): JsonObject =>
    lowered(rules).byPath.get(SIDECAR)?.contents as JsonObject;

  it('keeps a hook with one script-only rule on the script on Paper and out of a data pack', () => {
    const rules = [onArea('fits', [SAY]), onArea('waits', [WAIT, SAY])];
    expect(routes(rules, 'paper')).toEqual([
      { key: 'fits', route: 'script', runs: true },
      { key: 'waits', route: 'script', runs: true },
    ]);
    expect(routes(rules, 'vanilla').map((route) => route.runs)).toEqual([false, false]);
    expect(routes(rules, 'fabric')).toEqual([
      { key: 'fits', route: 'script', runs: true },
      { key: 'waits', route: 'script', runs: true },
    ]);
    const { byPath, files } = lowered(rules);
    expect(sidecar(rules)).toEqual({
      format: 1,
      hooks: [],
      rules: ['fits', 'waits'].map((key) => ({
        datapack: 'left_out',
        fabric: 'script',
        key,
        needs: "This rule needs MSM's Fabric mod or a Paper server.",
        paper: 'script',
        sentence: expect.stringMatching(/^When a player enters Arena, /),
      })),
    });
    // The Paper script is written even when it equals Fabric's, and Fabric's files are as ever.
    expect(text(byPath.get(PAPER_SCRIPT))).toBe(text(byPath.get(FABRIC_SCRIPT)));
    expect(text(byPath.get(FABRIC_SCRIPT))).toContain('// rule:waits');
    expect(files.filter((file) => file.language === 'mcfunction' && file.layer === 'msm')).toEqual(
      [],
    );
    const fabricFiles = files.filter((file) => !file.path.startsWith(`${OVERLAY}/`));
    expect(fabricFiles.map((file) => file.path).sort()).toEqual([
      'data/demo/function/msm_rules/signal/area/arena/entered.mcfunction',
      'data/demo/tags/function/msm_games/area/arena/entered.json',
      'msm/demo/command/msm_signal.json',
      FABRIC_SCRIPT,
    ]);
  });

  it('takes a hook to functions on Paper when its only other rule is left out there', () => {
    const rules = [
      onArea('fits', [SAY]),
      onArea('hud', [{ hud: 'demo:mana', step: 'show_hud' }]),
      onArea('also', [{ step: 'leave_team' }]),
    ];
    expect(routes(rules, 'paper')).toEqual([
      { key: 'fits', route: 'function', runs: true },
      { key: 'hud', route: 'script', runs: false },
      { key: 'also', route: 'function', runs: true },
    ]);
    expect(routes(rules, 'vanilla')).toEqual([
      { key: 'fits', route: 'function', runs: true },
      { key: 'hud', route: 'script', runs: false },
      { key: 'also', route: 'function', runs: true },
    ]);
    const { byPath } = lowered(rules);
    const run = 'demo:msm_rules/run/rules/area/arena/entered';
    expect(sidecar(rules)).toEqual({
      format: 1,
      hooks: [
        {
          functions: [`${run}/fits`, `${run}/also`],
          signal: 'demo:msm_rules/signal/area/arena/entered',
          tag: 'demo:msm_games/area/arena/entered',
        },
      ],
      rules: [
        expect.objectContaining({
          datapack: 'function',
          fabric: 'script',
          key: 'fits',
          paper: 'function',
        }),
        {
          datapack: 'left_out',
          fabric: 'script',
          key: 'hud',
          needs: "Showing something on the screen needs MSM's Fabric mod.",
          paper: 'left_out',
          sentence: expect.any(String),
        },
        expect.objectContaining({
          datapack: 'function',
          fabric: 'script',
          key: 'also',
          paper: 'function',
        }),
      ],
    });
    // The rule left out is in no Paper script and no function; Fabric's script keeps all three.
    expect(byPath.get(PAPER_SCRIPT)).toBeUndefined();
    expect(byPath.get(`${RUN}/area/arena/entered/hud.mcfunction`)).toBeUndefined();
    for (const key of ['fits', 'hud', 'also']) {
      expect(text(byPath.get(FABRIC_SCRIPT))).toContain(`// rule:${key}`);
    }
  });

  it('leaves a rule that needs the mod out of the Paper script and keeps the others in it', () => {
    // A trigger only a script hears (a player joining is a function's, B1110).
    const join = (key: string, steps: Json[]) => ({
      do: steps,
      key,
      when: { trigger: 'player_changed_dimension' },
    });
    const rules = [join('hello', [SAY]), join('hud', [{ hud: 'demo:mana', step: 'show_hud' }])];
    const { byPath } = lowered(rules);
    const script = text(byPath.get(PAPER_SCRIPT));
    expect(script).toContain('// rule:hello');
    expect(script).not.toContain('// rule:hud');
    expect(text(byPath.get(FABRIC_SCRIPT))).toContain('// rule:hud');
    expect(sidecar(rules).rules).toEqual([
      expect.objectContaining({
        datapack: 'left_out',
        fabric: 'script',
        key: 'hello',
        paper: 'script',
      }),
      expect.objectContaining({
        datapack: 'left_out',
        fabric: 'script',
        key: 'hud',
        paper: 'left_out',
      }),
    ]);
  });

  it('keeps every rule on the script for a target without the forms', () => {
    const bare = { ...target, commands: { ...target.commands, forms: {} } } as typeof target;
    expect(
      ruleRoutes([book([onArea('a', [SAY])])], PROJECT, bare, 'paper').rules.map(
        (route) => route.route,
      ),
    ).toEqual(['script']);
  });

  it("keeps a reading in a command's words and a project game rule on the script", () => {
    const cases: Json[][] = [
      [{ command: ['say ', { objective: 'demo:points', value: 'score' }], step: 'run_command' }],
      [{ game_rule: 'demo:mana_regen', step: 'set_game_rule', value: false }],
    ];
    for (const steps of cases) {
      expect(routes([onArea('a', steps)], 'paper')[0]?.route, JSON.stringify(steps)).toBe('script');
    }
  });

  it('leaves a rule about a project statistic out on Paper, and runs a vanilla one', () => {
    const join = (key: string, stat: string, onlyIf?: JsonObject) => ({
      do: [{ amount: 1, stat, step: 'add_to_stat' }],
      key,
      ...(onlyIf === undefined ? {} : { only_if: onlyIf }),
      when: { trigger: 'player_joined' },
    });
    const rules = [
      join('own', 'demo:spells_cast'),
      join('vanilla', 'minecraft:jump'),
      {
        do: [SAY],
        key: 'reads',
        only_if: {
          conditions: [{ condition: 'stat_at_least', number: 2, stat: 'demo:spells_cast' }],
          match: 'all',
        },
        when: { trigger: 'player_joined' },
      },
    ];
    const rows = ruleRoutes([book(rules)], PROJECT, target, 'paper').rules;
    const needs = "A rule about your own statistics needs MSM's Fabric mod.";
    expect(rows.map((row) => [row.key, row.paper, row.needs])).toEqual([
      ['own', false, needs],
      ['vanilla', true, undefined],
      ['reads', false, needs],
    ]);
    expect(sidecar(rules).rules).toEqual([
      expect.objectContaining({ datapack: 'left_out', key: 'own', needs, paper: 'left_out' }),
      expect.objectContaining({ datapack: 'left_out', key: 'vanilla', paper: 'script' }),
      expect.objectContaining({ datapack: 'left_out', key: 'reads', needs, paper: 'left_out' }),
    ]);
  });

  it('writes a sidecar for every book with an enabled rule, and none for an empty one', () => {
    expect(lowered([]).files).toEqual([]);
    expect(lowered([{ ...onArea('off', [SAY]), enabled: false }]).files).toEqual([]);
    const plain = lowered([
      {
        do: [{ amount: 2, step: 'heal' }],
        key: 'a',
        when: { subject: 'demo:hello', trigger: 'command_used' },
      },
    ]);
    expect(plain.files.map((file) => file.path)).toEqual([SIDECAR]);
    expect(plain.byPath.get(SIDECAR)).toMatchObject({
      contents: {
        format: 1,
        hooks: [],
        rules: [{ datapack: 'left_out', fabric: 'event', key: 'a', paper: 'event' }],
      },
      layer: 'msm',
    });
  });
});

describe('a condition about one someone (ADR 0144 A4)', () => {
  const codes = (condition: JsonObject, trigger: JsonObject): string[] =>
    compileRuleBook(
      book([
        { do: [SAY], key: 'a', only_if: { conditions: [condition], match: 'all' }, when: trigger },
      ]),
      PROJECT,
      target,
    ).problems.map((problem) => problem.code);
  const hurt = { subject: 'demo:guard', trigger: 'mob_hurt' };

  it('is refused for every player nearby, with a code of its own', () => {
    expect(RULES_COMPILE_CODES.needsOneActor).toBe('rules.needs-one-actor');
    for (const condition of [
      { condition: 'mob_is', mob: 'minecraft:zombie', who: NEAR },
      { condition: 'is_riding', who: NEAR },
    ]) {
      expect(codes(condition, hurt), condition.condition).toEqual(['rules.needs-one-actor']);
      expect(codes(condition, { subject: 'demo:arena', trigger: 'area_entered' })).toEqual([
        'rules.needs-one-actor',
      ]);
    }
    const result = compileRuleBook(
      book([
        {
          do: [SAY],
          key: 'a',
          only_if: { conditions: [{ condition: 'is_riding', who: NEAR }], match: 'all' },
          when: hurt,
        },
      ]),
      PROJECT,
      target,
    );
    expect(result.problems[0]).toMatchObject({
      message:
        '"Someone is riding" asks about one someone: pick the player, the mob or the other one, not several players.',
      path: '/rules/0/only_if/conditions/0/who',
      severity: 'error',
    });
    expect(result.script).toBeNull();
  });

  it('still takes one someone the trigger has, and says so when it has none', () => {
    expect(codes({ condition: 'is_riding', who: 'mob' }, hurt)).toEqual([]);
    expect(codes({ condition: 'is_riding', who: 'every_player' }, hurt)).toEqual([
      'rules.no-such-actor',
    ]);
    expect([
      ...new Set(
        codes({ condition: 'is_riding' }, { subject: 'demo:round', trigger: 'timer_ended' }),
      ),
    ]).toEqual(['rules.no-such-actor']);
  });
});
