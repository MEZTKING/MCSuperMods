/**
 * Golden over the committed Rules on Paper project (`fixtures/sample-rules-paper`, ADR 0144 D11,
 * plan B1105): namespace `msm_sample_rules_paper`, built here in code (no flow makes a project
 * for every trigger a Paper server hears) from nothing only MSM's Fabric mod carries:
 *
 * - **A small arena game**: the custom game `skirmish` in rounds, the team `red`, the objective
 *   `points` (and the scenarios' own `checks`, `joins`, `deaths`, `respawns`, `beats` and
 *   `jumps`), the two-second timer `round`, the area `arena` with a reset, eight small areas (the
 *   pads), the one block `magic_block` and the kit `starter`.
 * - **Ten project commands**, `rp_items` to `rp_report`, each typed by a stand-in player. Nine
 *   run their rule in the book's script; `rp_gift` has only plain steps, so its rule is the
 *   command's own event.
 * - **Four rule books**: `rules/players` (joining, dying, respawning and every two seconds, made
 *   only of commands: B1110's tick function without the mod), `rules/games` (every games trigger,
 *   made only of commands: the function route without the mod), `rules/commands` (the pads' twins
 *   behind a command, the steps only a script can do, the order of a command and a read, the plain
 *   gift and the report of every reading) and `rules/events` (the other player, world and "any"
 *   triggers, and one games trigger whose rule needs the script).
 *
 * Together the books use each of the 32 triggers, 63 steps, 26 conditions and 14 readings that
 * run on a Paper server at least once (ADR 0144 D6), and nothing else.
 *
 * As the app does (ADR 0082 D9), the project is expanded before validating and exporting, and the
 * mcfunction checker is told the ids the games lowering writes, the bridge's functions and has
 * calls of the project's commands masked.
 *
 * - The fixture equals the project built here; `UPDATE_GOLDENS=1` rewrites it (`README.md` and
 *   `scenarios.json` are written by hand).
 * - Every element validates with zero problems, the expansion has none and the plugins'
 *   validators report nothing above info on every target.
 * - Every rule's route is counted per host: scripts and one event with the Fabric mod, functions
 *   and scripts on a Paper server, functions alone in a data pack (ADR 0144 A1).
 * - The content jar exports with zero problems and its SHA-256 is pinned per target; the Paper
 *   plugin exports with nothing above info and its SHA-256 is pinned (over stand-in runtime and
 *   Rhino jars) on a target with Paper facts; the vanilla data pack exports with one warning, for
 *   the function of the one games rule that needs the script (the porch), which it leaves out.
 * - `scenarios.json` is format 1, names real rules, plays every rule or names it with its reason,
 *   and keeps a scenario of the `datapack` column to rules on the function route.
 * - With `MSM_RUNTIME_JAR` and `MSM_SAMPLE_RULES_PAPER_OUT`, for the selected target, the folder
 *   gets `msm_sample_rules_paper.jar` (the real runtime nested) and `fabric-facts.json` for
 *   `tools/run-fabric-server`, the vanilla data pack `msm_sample_rules_paper.zip` with
 *   `packs.json`, and `msm_sample_rules_paper_pack.jar`: the same vanilla data pack as a Fabric
 *   mod of its own (no runtime), for the scenarios' `datapack` column. With
 *   `MSM_PAPER_RUNTIME_JAR` and `MSM_PAPER_RHINO_JAR` as well, it gets the Paper plugin jar and
 *   `paper-facts.json` for `tools/run-paper-server` (B1106).
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createElement,
  createEmptyProject,
  createMemoryFileSystem,
  type DirEntry,
  ElementKindRegistry,
  expandProject,
  loadProject,
  type MemoryFileSystem,
  type ProjectFileSystem,
  registerPlugin,
  saveProject,
  utf8,
} from '@msm/core';
import type {
  ContentBundleElement,
  Element,
  Json,
  Plugin,
  Problem,
  Project,
  ResourceLocation,
  TargetFacts,
} from '@msm/plugin-api';
import blocksItemsPlugin, { blockGeneratedModelIds, blockItemIdOf } from '@msm/plugin-blocks-items';
import dataPackPlugin from '@msm/plugin-datapack';
import gamesPlugin, { gamesGeneratedIds } from '@msm/plugin-games';
import modelsAnimPlugin from '@msm/plugin-models-anim';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import rulesPlugin, {
  CONDITIONS,
  generatedScript,
  RULES_KIND,
  type RuleHost,
  type RuleRoute,
  ruleRoutes,
  ruleScriptPath,
  rulesGeneratedIds,
  STEPS,
  TRIGGERS,
  VALUES,
} from '@msm/plugin-rules';
import scriptingPlugin, { COMMAND_KIND, findHandlerDefinitions } from '@msm/plugin-scripting';
import structuresPlugin from '@msm/plugin-structures';
import worldgenPlugin from '@msm/plugin-worldgen';
import {
  createRegistryIndex,
  createSchemaIndex,
  parseVanillaMcdocSymbols,
  type RegistryIndex,
  type SchemaIndex,
  validateJson,
} from '@msm/schemas';
import { createMcfunctionService, type McfunctionService } from '@msm/schemas/mcfunction';
import { builtInTargets, readVendoredJson, type TargetBundle } from '@msm/targets';
import { unzipSync, zipSync } from 'fflate';
import ts from 'typescript';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createFabricContentJarExporter,
  createMemorySink,
  createZipBytes,
  createZipSink,
  dataPackExporter,
  ExportProblemCodes,
  type FabricContentJarOptions,
  MOD_ONLY_FUNCTION,
  modOnlyIdsOf,
  nestedRuntimePath,
  resourcePackExporter,
  runExport,
  type ScriptTranspileResult,
  vanillaSafeExporter,
} from '../src/index';
import {
  createPaperPluginExporter,
  PAPER_INDEX_PATH,
  paperPluginFileName,
} from '../src/paper-plugin/index';
import { defaultTarget, selectedTarget } from './selected-target';

vi.setConfig({ testTimeout: 60_000 });

const update = process.env.UPDATE_GOLDENS === '1';

const here = dirname(fileURLToPath(import.meta.url));
const fixturesRoot = join(here, 'fixtures');
const sampleRoot = join(here, '..', '..', '..', 'fixtures', 'sample-rules-paper');
const NAMESPACE = 'msm_sample_rules_paper';
const PROJECT_NAME = 'MSM Sample Rules Paper';
const NOW = '2026-12-09T00:00:00.000Z';
/** Files of the fixture that the test does not generate. */
const HAND_WRITTEN = new Set(['README.md', 'scenarios.json']);
/** Two zones on opposite sides of the date line, so a local-time leak changes the bytes. */
const TIME_ZONES = ['Pacific/Kiritimati', 'America/Los_Angeles'] as const;

/** The plugins the sample needs, in the app's registration order (rules after scripting). */
const PLUGINS: readonly Plugin[] = [
  resourcePackPlugin,
  dataPackPlugin,
  structuresPlugin,
  worldgenPlugin,
  blocksItemsPlugin,
  modelsAnimPlugin,
  scriptingPlugin,
  rulesPlugin,
  gamesPlugin,
];
const VALIDATORS = PLUGINS.flatMap((plugin) => plugin.contributes.validators ?? []);

const registry = new ElementKindRegistry();
for (const plugin of PLUGINS) registerPlugin(registry, plugin);

const meta = {
  msmVersion: '1.5.28',
  plugins: ['msm.blocks-items', 'msm.datapack', 'msm.games', 'msm.rules', 'msm.structures'],
};
const stubRuntimeJar = utf8.encode('PK stub msm_runtime jar for the sample-rules-paper golden');
/** Stand-ins for the Paper runtime jar and the staged Rhino jar (`paper-plugin.test.ts`). */
const stubPaperRuntimeJar = createZipBytes([
  {
    path: 'dev/mcsupermods/paper/MsmPaperBootstrap.class',
    data: utf8.encode('bootstrap class bytes'),
  },
  { path: 'dev/mcsupermods/paper/MsmPaperPlugin.class', data: utf8.encode('plugin class bytes') },
  { path: 'paper-plugin.yml', data: utf8.encode('name: msm_paper_scaffold\n') },
]);
const stubRhinoJar = createZipBytes([
  {
    path: 'META-INF/licenses/rhino-LICENSE.txt',
    data: utf8.encode('Mozilla Public License Version 2.0\n'),
  },
  { path: 'org/mozilla/javascript/Context.class', data: utf8.encode('context class bytes') },
]);

/** The transpiler of ADR 0031 D2: TypeScript to ES5 CommonJS; syntax errors as problems. */
function typescriptTranspile(source: string, name: string): ScriptTranspileResult {
  const output = ts.transpileModule(source, {
    fileName: name,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES5,
      module: ts.ModuleKind.CommonJS,
      downlevelIteration: true,
      ignoreDeprecations: '6.0',
    },
  });
  const diagnostics = (output.diagnostics ?? []).filter(
    (diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error,
  );
  if (diagnostics.length > 0) {
    return {
      problems: diagnostics.map((diagnostic) => ({
        severity: 'error',
        code: 'scripting.syntax',
        message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
        file: name,
      })),
    };
  }
  return { js: output.outputText };
}
// The project -------------------------------------------------------------------------------

type JsonRecord = { [key: string]: Json };

const ns = (path: string): ResourceLocation => `${NAMESPACE}:${path}`;
/** The scoreboard name of a project objective or team: the id with `:` and `/` as dots. */
const board = (path: string): string => `${NAMESPACE}.${path.replace(/\//g, '.')}`;

/** Ids the parity scenarios (`fixtures/sample-rules-paper/scenarios.json`) name. */
const SAMPLE_IDS = Object.freeze({
  red: ns('red'),
  points: ns('points'),
  checks: ns('checks'),
  jumps: ns('jumps'),
  round: ns('round'),
  arena: ns('arena'),
  magicBlock: ns('magic_block'),
  starter: ns('starter'),
  skirmish: ns('skirmish'),
  prize: ns('prize'),
  bonus: ns('bonus'),
  reward: ns('reward'),
  floor: ns('floor'),
  marker: ns('marker'),
});

/** The scoreboard objective the rules' marks are counted on (`#<name>` holders and players). */
const CHECKS = board('checks');

/**
 * The pads: one small area each, a row along x at z 20 to 22, floors at height 99 (a scenario
 * builds the floor it stands on). A stand-in moved onto a pad enters its area, which fires the
 * pad's rules: on Fabric through the signal and the generated script, on a Paper server and in
 * a data pack as functions in the area's hook tag (ADR 0144 A1).
 */
const PADS = ['items', 'state', 'show', 'world', 'logic', 'checks', 'game', 'porch'] as const;
type Pad = (typeof PADS)[number];
const padId = (pad: Pad): ResourceLocation => ns(`pad/${pad}`);
const padFrom = (pad: Pad): [number, number, number] => [PADS.indexOf(pad) * 10, 100, 20];
const padTo = (pad: Pad): [number, number, number] => [PADS.indexOf(pad) * 10 + 2, 103, 22];

/** The arena: a larger area with a reset, at the origin. */
const ARENA_FROM = [0, 100, 0] as const;
const ARENA_TO = [8, 104, 8] as const;
/** Where the arena's reset places its floor piece (3 by 3 smooth stone). */
const ARENA_FLOOR_AT = [3, 100, 3] as const;
/**
 * The game's lobby, outside every area: a waiting game sends each new player here once, in
 * Adventure mode.
 */
const LOBBY_AT = [4, 100, -12] as const;
/** The one block, away from the pads. */
const ONE_BLOCK_AT = [0, 100, 40] as const;

/**
 * The project commands, one a pack of steps: each is typed by a stand-in, and its rule is the
 * twin of a pad's (the same steps, run by the script host on Fabric and on a Paper server
 * alike). `gift` has only plain steps, so its rule becomes the command's own event; `report`
 * takes a number the rule reads back.
 */
const COMMANDS = [
  'items',
  'state',
  'show',
  'world',
  'logic',
  'check',
  'script',
  'order',
  'gift',
  'report',
] as const;
type CommandName = (typeof COMMANDS)[number];
/** A command's label is its element path, so its rules hear it on every host (B1101's note). */
const commandLabel = (name: CommandName): string => `rp_${name}`;
const commandId = (name: CommandName): ResourceLocation => ns(commandLabel(name));

// Steps the rules are made of ---------------------------------------------------------------

/** Tags the rule's player: the mark most scenarios read (`@a[name=...,tag=...]`). */
const tag = (name: string): JsonRecord => ({
  command: [`tag @s add ${name}`],
  step: 'run_command',
});
/** Adds one to a `#<holder>` score of the checks objective: the mark of a rule with no player. */
const count = (holder: string): JsonRecord => ({
  command: [`scoreboard players add #${holder} ${CHECKS} 1`],
  step: 'run_command',
});
const say = (text: string): JsonRecord => ({ step: 'show_message', text: [text] });
const below = (dx = 0): JsonRecord => ({ offset: [dx, -1, 0], place: 'offset' });
const all = (...conditions: JsonRecord[]): JsonRecord => ({ conditions, match: 'all' });
/** `if` with one condition: `then` when it holds. */
const when = (condition: JsonRecord, then: JsonRecord[], otherwise?: JsonRecord[]): JsonRecord => ({
  conditions: [condition],
  do: then,
  ...(otherwise === undefined ? {} : { else: otherwise }),
  match: 'all',
  step: 'if',
});

/**
 * The step packs. Each takes the prefix of its marks, so a pad's rule and its command twin
 * leave different tags on a player who triggers both.
 */
const PACKS = {
  /** Things in the inventory and experience. */
  items: (p: string): JsonRecord[] => [
    { count: 3, item: 'minecraft:diamond', step: 'give_item' },
    { count: 1, item: 'minecraft:diamond', step: 'take_item' },
    { loot_table: SAMPLE_IDS.prize, step: 'give_loot' },
    { kit: SAMPLE_IDS.starter, step: 'give_kit' },
    { amount: 5, levels: true, step: 'give_experience' },
    { amount: 3, step: 'give_experience' },
    tag(`${p}_items`),
  ],
  /** The player's own state. */
  state: (p: string): JsonRecord[] => [
    { mode: 'survival', step: 'set_game_mode' },
    { effect: 'minecraft:speed', level: 2, seconds: 30, step: 'give_effect' },
    { effect: 'minecraft:slowness', step: 'remove_effect' },
    { step: 'join_team', team: SAMPLE_IDS.red },
    { amount: 7, objective: SAMPLE_IDS.points, step: 'set_score' },
    { amount: 3, objective: SAMPLE_IDS.points, step: 'add_to_score' },
    { hearts: 12, step: 'set_most_hearts' },
    { hearts: 1, step: 'add_most_hearts' },
    { step: 'set_spawn_point' },
    { amount: 4, step: 'hurt' },
    tag(`${p}_state`),
  ],
  /** What a player is shown and hears. */
  show: (p: string): JsonRecord[] => [
    say('Hello from the rules.'),
    { step: 'show_title', subtitle: ['of rules'], title: ['Sample'] },
    { step: 'show_action_bar', text: ['Ready'] },
    { dialog: 'minecraft:server_links', step: 'open_dialog' },
    { pitch: 1.2, sound: 'minecraft:block.note_block.chime', step: 'play_sound', volume: 0.8 },
    { count: 4, particle: { type: 'minecraft:flame' }, spread: 0.5, step: 'spawn_particles' },
    {
      bar: 'alert',
      color: 'red',
      max: 10,
      step: 'show_boss_bar',
      title: ['Alert'],
      value: 3,
      who: 'player',
    },
    { seconds: 5, step: 'set_on_fire', who: 'player' },
    {
      step: 'show_message',
      text: [
        'Points: ',
        { objective: SAMPLE_IDS.points, value: 'score' },
        ', seconds left: ',
        { timer: SAMPLE_IDS.round, value: 'timer_left' },
        '.',
      ],
    },
    tag(`${p}_show`),
  ],
  /** Blocks, mobs, items on the ground and the world's own settings. */
  world: (p: string): JsonRecord[] => [
    { block: 'minecraft:gold_block', step: 'place_block', where: below() },
    { step: 'remove_block', where: below(1) },
    // Three blocks away, so its drop stays where it falls (a player picks up what lands beside).
    { drop_items: true, step: 'remove_block', where: below(-3) },
    {
      count: 2,
      mob: 'minecraft:pig',
      step: 'spawn_mob',
      where: { offset: [0, 0, 1], place: 'offset' },
    },
    { count: 3, item: 'minecraft:emerald', step: 'drop_item' },
    { loot_table: SAMPLE_IDS.bonus, step: 'drop_loot' },
    {
      step: 'place_structure',
      structure: SAMPLE_IDS.marker,
      where: { offset: [1, 0, 1], place: 'offset' },
    },
    { function: SAMPLE_IDS.reward, step: 'run_function' },
    { step: 'set_world_spawn' },
    { seconds: 600, step: 'set_weather', weather: 'rain' },
    { game_rule: 'minecraft:keep_inventory', step: 'set_game_rule', value: true },
    { step: 'set_world_border', width: 2000 },
    tag(`${p}_world`),
  ],
  /** The logic steps and the three kinds of "who". */
  logic: (p: string): JsonRecord[] => [
    when({ condition: 'player_sneaking' }, [tag(`${p}_sneaking`)], [tag(`${p}_standing`)]),
    {
      do: [{ amount: 1, objective: SAMPLE_IDS.points, step: 'add_to_score' }],
      step: 'repeat',
      times: 3,
    },
    { do: [tag(`${p}_each`)], step: 'for_each_player' },
    { do: [tag(`${p}_each_near`)], radius: 4, step: 'for_each_player' },
    {
      do: [
        { amount: 10, objective: SAMPLE_IDS.points, step: 'add_to_score' },
        { amount: 20, objective: SAMPLE_IDS.points, step: 'add_to_score' },
      ],
      step: 'pick_random',
      weights: [1, 1],
    },
    { count: 1, item: 'minecraft:stick', step: 'give_item', who: 'every_player' },
    {
      count: 1,
      item: 'minecraft:paper',
      step: 'give_item',
      who: { radius: 4, who: 'players_nearby' },
    },
    { step: 'ride', mount: 'player' },
    { step: 'dismount' },
    { step: 'leave_team' },
    tag(`${p}_logic`),
  ],
};

/** A condition of the checks pack: its mark, and whether a data pack function can ask it. */
interface Check {
  readonly mark: string;
  readonly condition: JsonRecord;
  readonly inFunction: boolean;
}

/** Every condition that runs on a Paper server, each marking the player when it holds. */
const CHECK_LIST: readonly Check[] = [
  { mark: 'standing', condition: { condition: 'player_sneaking', not: true }, inFunction: true },
  { mark: 'creative', condition: { condition: 'player_in_creative' }, inFunction: true },
  {
    mark: 'holding',
    condition: { condition: 'player_holding', hand: 'main', item: 'minecraft:stick' },
    inFunction: true,
  },
  {
    mark: 'has_item',
    condition: { condition: 'player_has_item', count: 2, item: 'minecraft:diamond' },
    inFunction: true,
  },
  {
    mark: 'level',
    condition: { compare: 'at_least', condition: 'player_level', number: 3 },
    inFunction: true,
  },
  { mark: 'chance', condition: { condition: 'chance', percent: 100 }, inFunction: true },
  { mark: 'no_chance', condition: { condition: 'chance', percent: 0 }, inFunction: true },
  { mark: 'day', condition: { condition: 'is_day' }, inFunction: true },
  { mark: 'night', condition: { condition: 'is_night' }, inFunction: true },
  { mark: 'raining', condition: { condition: 'is_raining' }, inFunction: true },
  { mark: 'calm', condition: { condition: 'is_thundering', not: true }, inFunction: true },
  {
    mark: 'block',
    condition: { block: 'minecraft:stone', condition: 'block_is', where: below() },
    inFunction: true,
  },
  { mark: 'on_foot', condition: { condition: 'is_riding', not: true }, inFunction: true },
  {
    mark: 'overworld',
    condition: { condition: 'dimension_is', dimension: 'minecraft:overworld' },
    inFunction: true,
  },
  { mark: 'in_area', condition: { area: padId('checks'), condition: 'in_area' }, inFunction: true },
  { mark: 'on_team', condition: { condition: 'on_team', team: SAMPLE_IDS.red }, inFunction: true },
  {
    mark: 'score',
    condition: { condition: 'score_at_least', number: 5, objective: SAMPLE_IDS.points },
    inFunction: true,
  },
  {
    mark: 'timer_off',
    condition: { condition: 'timer_running', not: true, timer: SAMPLE_IDS.round },
    inFunction: true,
  },
  {
    mark: 'not_last',
    condition: { condition: 'only_one_left', game: SAMPLE_IDS.skirmish, not: true },
    inFunction: true,
  },
  // The script host's own conditions.
  {
    mark: 'healthy',
    condition: { compare: 'at_least', condition: 'player_health', number: 10 },
    inFunction: false,
  },
  {
    mark: 'fed',
    condition: { compare: 'at_least', condition: 'player_food', number: 10 },
    inFunction: false,
  },
  {
    mark: 'is_player',
    condition: { condition: 'mob_is', mob: 'minecraft:player', who: 'player' },
    inFunction: false,
  },
  {
    mark: 'facing',
    condition: { condition: 'is_facing', direction: 'south', of: 'player' },
    inFunction: false,
  },
  {
    mark: 'rule',
    condition: {
      compare: 'equal_to',
      condition: 'game_rule',
      game_rule: 'minecraft:keep_inventory',
      value: false,
    },
    inFunction: false,
  },
  {
    mark: 'stat',
    condition: { condition: 'stat_at_least', number: 3, stat: 'minecraft:jump' },
    inFunction: false,
  },
  {
    mark: 'counter',
    condition: {
      compare: 'at_least',
      condition: 'counter',
      counter: 'visits',
      number: 1,
      scope: 'player',
    },
    inFunction: false,
  },
];

/** The conditions a data pack function can ask too (the pad and the command). */
const checks = (p: string): JsonRecord[] => [
  ...CHECK_LIST.filter((check) => check.inFunction).map((check) =>
    when(check.condition, [tag(`${p}_${check.mark}`)]),
  ),
  tag(`${p}_checks`),
];

/** The conditions only the script host asks (a rule can have at most 50 steps, so its own rule). */
const scriptChecks = (p: string): JsonRecord[] => [
  { amount: 1, counter: 'visits', scope: 'player', step: 'add_to_counter' },
  ...CHECK_LIST.filter((check) => !check.inFunction).map((check) =>
    when(check.condition, [tag(`${p}_${check.mark}`)]),
  ),
  tag(`${p}_script_checks`),
];

/**
 * The order of a command and a read (ADR 0144 PR4, RP6): a block set by a command and asked
 * for by the rule itself on the next line, then a block set by the rule itself and asked for by
 * a command on the next line.
 */
const order = (p: string): JsonRecord[] => [
  { command: ['setblock ~ ~-1 ~ minecraft:gold_block'], step: 'run_command' },
  when(
    { block: 'minecraft:gold_block', condition: 'block_is', where: below() },
    [tag(`${p}_command_then_read_seen`)],
    [tag(`${p}_command_then_read_not_yet`)],
  ),
  { block: 'minecraft:emerald_block', step: 'place_block', where: below(1) },
  {
    command: [
      `execute if block ~1 ~-1 ~ minecraft:emerald_block run tag @s add ${p}_step_then_command_seen`,
    ],
    step: 'run_command',
  },
  {
    command: [
      `execute unless block ~1 ~-1 ~ minecraft:emerald_block run tag @s add ${p}_step_then_command_not_yet`,
    ],
    step: 'run_command',
  },
  tag(`${p}_order`),
];

const rule = (
  key: string,
  name: string,
  trigger: JsonRecord,
  steps: JsonRecord[],
  onlyIf?: JsonRecord,
): JsonRecord => ({
  do: steps,
  key,
  name,
  ...(onlyIf === undefined ? {} : { only_if: onlyIf }),
  when: trigger,
});

const padEntered = (pad: Pad): JsonRecord => ({ subject: padId(pad), trigger: 'area_entered' });
const typed = (name: CommandName): JsonRecord => ({
  subject: commandId(name),
  trigger: 'command_used',
});

// The rule books ----------------------------------------------------------------------------

/**
 * Rules on a player joining, dying, respawning and every two seconds, made only of commands:
 * on a Paper server and in a data pack they are functions run by the tick function of B1110.
 */
const PLAYER_RULES: Json = {
  counters: [],
  format: 1,
  rules: [
    rule('joined', 'Welcome a player who joins', { trigger: 'player_joined' }, [
      say('Welcome to the sample.'),
      { command: [`scoreboard players add @s ${board('joins')} 1`], step: 'run_command' },
    ]),
    rule('died', 'Count a death', { trigger: 'player_died' }, [
      { command: [`scoreboard players add @s ${board('deaths')} 1`], step: 'run_command' },
    ]),
    rule('respawned', 'A kit after a respawn', { trigger: 'player_respawned' }, [
      { kit: SAMPLE_IDS.starter, step: 'give_kit' },
      { command: [`scoreboard players add @s ${board('respawns')} 1`], step: 'run_command' },
    ]),
    rule(
      'every',
      'Count every two seconds for each player',
      { options: { interval_seconds: 2 }, trigger: 'player_every' },
      [{ command: [`scoreboard players add @s ${board('beats')} 1`], step: 'run_command' }],
    ),
  ],
};

/** Rules on the games triggers made only of commands: functions without the mod. */
const GAMES_RULES: Json = {
  counters: [],
  format: 1,
  rules: [
    rule('pad_items', 'The items pad', padEntered('items'), PACKS.items('pad')),
    rule('pad_state', 'The state pad', padEntered('state'), PACKS.state('pad')),
    rule('pad_show', 'The show pad', padEntered('show'), PACKS.show('pad')),
    rule('pad_world', 'The world pad', padEntered('world'), PACKS.world('pad')),
    rule('pad_logic', 'The logic pad', padEntered('logic'), PACKS.logic('pad')),
    rule('pad_checks', 'The checks pad', padEntered('checks'), checks('pad')),
    rule(
      'arena_entered',
      'Walking into the arena',
      { subject: SAMPLE_IDS.arena, trigger: 'area_entered' },
      [tag('arena_in')],
    ),
    rule(
      'arena_left',
      'Walking out of the arena',
      { subject: SAMPLE_IDS.arena, trigger: 'area_left' },
      [{ step: 'teleport', to: { offset: [0, 5, 0], place: 'offset' } }, tag('arena_out')],
    ),
    rule('game_pad', 'The game pad starts a round', padEntered('game'), [
      { game: SAMPLE_IDS.skirmish, step: 'start_game' },
      tag('pad_game'),
    ]),
    rule(
      'game_pad_left',
      'Leaving the game pad',
      { subject: padId('game'), trigger: 'area_left' },
      [{ game: SAMPLE_IDS.skirmish, step: 'take_out_of_game' }, tag('pad_game_left')],
    ),
    rule(
      'round_started',
      'A round starts its timer',
      { subject: SAMPLE_IDS.skirmish, trigger: 'game_started' },
      [count('game_started'), { step: 'start_timer', timer: SAMPLE_IDS.round }],
    ),
    rule(
      'round_over',
      'The timer ends the round',
      { subject: SAMPLE_IDS.round, trigger: 'timer_ended' },
      [
        count('timer_ended'),
        { amount: 1, objective: SAMPLE_IDS.points, step: 'add_to_score', who: 'every_player' },
        { area: SAMPLE_IDS.arena, step: 'reset_area' },
        { game: SAMPLE_IDS.skirmish, step: 'end_game' },
      ],
    ),
    rule(
      'round_ended',
      'A round that ends stops its timer',
      { subject: SAMPLE_IDS.skirmish, trigger: 'game_ended' },
      [count('game_ended'), { step: 'stop_timer', timer: SAMPLE_IDS.round }],
    ),
    rule(
      'any_break',
      'Count the one block',
      { subject: SAMPLE_IDS.magicBlock, trigger: 'one_block_broken' },
      [count('one_block')],
    ),
    rule(
      'phase_two',
      'Say so when the one block turns to gold',
      { options: { phase: 2 }, subject: SAMPLE_IDS.magicBlock, trigger: 'one_block_broken' },
      [
        { step: 'show_message', text: ['Gold at last!'], who: 'every_player' },
        count('one_block_gold'),
      ],
    ),
  ],
};

/** The command twins of the pads, the order rule, the plain gift and the report of readings. */
const COMMAND_RULES: Json = {
  counters: [
    { name: 'visits', scope: 'player', start: 0 },
    { name: 'reports', scope: 'world', start: 0 },
  ],
  format: 1,
  rules: [
    rule('cmd_items', 'The items command', typed('items'), PACKS.items('cmd')),
    rule('cmd_state', 'The state command', typed('state'), PACKS.state('cmd')),
    rule('cmd_show', 'The show command', typed('show'), PACKS.show('cmd')),
    rule('cmd_world', 'The world command', typed('world'), PACKS.world('cmd')),
    rule('cmd_logic', 'The logic command', typed('logic'), PACKS.logic('cmd')),
    rule('cmd_check', 'The check command', typed('check'), checks('cmd')),
    rule(
      'cmd_check_script',
      'The checks only a script can make',
      typed('check'),
      scriptChecks('cmd'),
    ),
    rule('cmd_script', 'Steps only a script can do', typed('script'), [
      { amount: 4, step: 'heal' },
      { food: 4, saturation: 2, step: 'feed' },
      { direction: 'up', step: 'launch', strength: 1 },
      { amount: 3, stat: 'minecraft:jump', step: 'add_to_stat' },
      { power: 1, step: 'explode', where: { offset: [0, -6, 0], place: 'offset' } },
      tag('cmd_script'),
      { seconds: 1, step: 'wait' },
      tag('cmd_script_waited'),
    ]),
    rule('cmd_order', 'A command and a read, in order', typed('order'), order('cmd')),
    rule('cmd_gift', 'A plain gift', typed('gift'), [
      { count: 2, item: 'minecraft:cookie', step: 'give_item' },
      { amount: 2, step: 'heal' },
      { effect: 'minecraft:glowing', seconds: 10, step: 'give_effect' },
      { function: SAMPLE_IDS.reward, step: 'run_function' },
      { sound: 'minecraft:block.note_block.chime', step: 'play_sound' },
    ]),
    rule('cmd_report', 'Report every reading', typed('report'), [
      { amount: 1, counter: 'reports', scope: 'world', step: 'add_to_counter' },
      { step: 'show_message', text: ['Typed ', { name: 'count', value: 'command_argument' }, '.'] },
      { step: 'show_message', text: ['Health ', { value: 'player_health' }, '.'] },
      { step: 'show_message', text: ['Food ', { value: 'player_food' }, '.'] },
      { step: 'show_message', text: ['Level ', { value: 'player_level' }, '.'] },
      { step: 'show_message', text: ['Height ', { axis: 'y', value: 'player_position' }, '.'] },
      { step: 'show_message', text: ['Players ', { value: 'player_count' }, '.'] },
      { step: 'show_message', text: ['Time ', { value: 'time_of_day' }, '.'] },
      { step: 'show_message', text: ['Facing ', { of: 'player', value: 'facing' }, '.'] },
      {
        step: 'show_message',
        text: ['Points ', { objective: SAMPLE_IDS.points, value: 'score' }, '.'],
      },
      {
        step: 'show_message',
        text: ['Left ', { timer: SAMPLE_IDS.round, value: 'timer_left' }, '.'],
      },
      { step: 'show_message', text: ['Team ', { team: SAMPLE_IDS.red, value: 'team_size' }, '.'] },
      { step: 'show_message', text: ['Random ', { max: 3, min: 3, value: 'random' }, '.'] },
      {
        step: 'show_message',
        text: ['Sum ', { a: { value: 'player_level' }, b: 10, op: '+', value: 'math' }, '.'],
      },
      {
        step: 'show_message',
        text: ['Reports ', { counter: 'reports', scope: 'world', value: 'counter' }, '.'],
      },
    ]),
  ],
};

/** Rules the script host runs on every host: the other player, world and "any" triggers. */
const EVENT_RULES: Json = {
  counters: [
    { name: 'chats', scope: 'player', start: 0 },
    { name: 'porch_visits', scope: 'player', start: 0 },
  ],
  format: 1,
  rules: [
    rule('left', 'Count a player who leaves', { trigger: 'player_left' }, [
      { command: [`scoreboard players add #left ${CHECKS} 1`], step: 'run_command' },
    ]),
    rule(
      'chatted',
      'Count the chat lines with the word',
      { options: { message_contains: 'sample' }, trigger: 'player_chatted' },
      [
        { amount: 2, counter: 'chats', scope: 'player', step: 'add_to_counter' },
        { amount: 1, counter: 'chats', scope: 'player', step: 'take_from_counter' },
        {
          step: 'show_message',
          text: ['Chats: ', { counter: 'chats', scope: 'player', value: 'counter' }, '.'],
        },
        when(
          {
            compare: 'at_least',
            condition: 'counter',
            counter: 'chats',
            number: 2,
            scope: 'player',
          },
          [
            say('That is twice.'),
            { amount: 0, counter: 'chats', scope: 'player', step: 'set_counter' },
          ],
        ),
        tag('chatted'),
      ],
    ),
    rule(
      'hushed',
      'Stop a chat line with the other word',
      { options: { message_contains: 'hush' }, trigger: 'player_chatted' },
      [{ step: 'stop_normal_action' }, tag('hushed')],
    ),
    rule('travelled', 'A player changes dimension', { trigger: 'player_changed_dimension' }, [
      tag('travelled'),
      when({ condition: 'dimension_is', dimension: 'minecraft:the_nether' }, [tag('in_nether')]),
    ]),
    rule('mounted', 'A player gets on something', { trigger: 'player_mounted' }, [
      tag('mounted'),
      when({ condition: 'is_riding', mount: 'minecraft:pig' }, [tag('on_pig')]),
      when({ condition: 'mob_is', mob: 'minecraft:pig', who: 'other' }, [tag('mount_is_pig')]),
    ]),
    rule('dismounted', 'A player gets off something', { trigger: 'player_dismounted' }, [
      tag('dismounted'),
    ]),
    rule('crafted', 'A player crafts', { trigger: 'player_crafted' }, [tag('crafted')]),
    rule(
      'picked_up',
      'A player picks up an emerald',
      { subject: 'minecraft:emerald', trigger: 'player_picked_up' },
      [tag('picked_up')],
    ),
    rule(
      'ate',
      'A player eats a golden apple',
      { subject: 'minecraft:golden_apple', trigger: 'player_ate' },
      [tag('ate')],
    ),
    rule('slept', 'A player goes to sleep', { trigger: 'player_slept' }, [tag('slept')]),
    rule('woke', 'A player wakes up', { trigger: 'player_woke' }, [tag('woke')]),
    rule(
      'advanced',
      'A player gets the first advancement',
      { subject: 'minecraft:story/root', trigger: 'player_advancement' },
      [tag('advanced')],
    ),
    rule('started', 'The world starts', { trigger: 'world_started' }, [
      {
        command: [`data modify storage ${NAMESPACE}:checks started set value 1b`],
        step: 'run_command',
      },
    ]),
    rule(
      'world_beat',
      'Every two seconds',
      { options: { interval_seconds: 2 }, trigger: 'world_every' },
      [
        count('world_every'),
        {
          command: [`scoreboard players set #players ${CHECKS} `, { value: 'player_count' }],
          step: 'run_command',
        },
      ],
    ),
    rule(
      'tnt_safe',
      'TNT breaks no blocks',
      { trigger: 'explosion' },
      [{ step: 'keep_blocks_safe' }, count('explosion_tnt')],
      all({ cause: 'minecraft:tnt', condition: 'caused_by' }),
    ),
    rule(
      'creeper_stopped',
      'Creepers do not explode',
      { trigger: 'explosion' },
      [{ step: 'stop_explosion' }, count('explosion_creeper')],
      all({ cause: 'minecraft:creeper', condition: 'caused_by' }),
    ),
    rule('explosions', 'Count every explosion', { trigger: 'explosion' }, [count('explosions')]),
    rule(
      'used_block',
      'A player uses a lodestone',
      { subject: 'minecraft:lodestone', trigger: 'any_block_used' },
      [tag('used_block')],
    ),
    rule(
      'glass_stays',
      'Glass cannot be broken',
      { subject: 'minecraft:glass', trigger: 'any_block_broken' },
      [{ step: 'stop_normal_action' }, say('This glass stays.')],
    ),
    rule(
      'broke_dirt',
      'A player breaks dirt',
      { subject: 'minecraft:dirt', trigger: 'any_block_broken' },
      [tag('broke_dirt')],
    ),
    rule(
      'no_tnt',
      'TNT cannot be placed',
      { subject: 'minecraft:tnt', trigger: 'any_block_placed' },
      [{ step: 'stop_placing' }, say('Not here.')],
    ),
    rule(
      'placed_dirt',
      'A player places dirt',
      { subject: 'minecraft:dirt', trigger: 'any_block_placed' },
      [tag('placed_dirt')],
    ),
    rule(
      'used_item',
      'A player uses a stick',
      { subject: 'minecraft:stick', trigger: 'any_item_used' },
      [tag('used_item')],
    ),
    rule(
      'pig_hurt',
      'A hurt pig catches fire',
      { subject: 'minecraft:pig', trigger: 'any_mob_hurt' },
      [{ seconds: 5, step: 'set_on_fire' }, count('pig_hurt')],
    ),
    rule(
      'pig_died',
      'A pig that dies leaves gold',
      { subject: 'minecraft:pig', trigger: 'any_mob_died' },
      [
        { count: 2, item: 'minecraft:gold_nugget', step: 'drop_item', where: 'mob' },
        count('pig_died'),
      ],
    ),
    rule(
      'pig_used',
      'A player who uses a pig rides it',
      { subject: 'minecraft:pig', trigger: 'any_mob_used' },
      [{ mount: 'mob', step: 'ride' }, tag('used_pig')],
    ),
    rule(
      'cow_used',
      'A cow a player uses goes away',
      { subject: 'minecraft:cow', trigger: 'any_mob_used' },
      [{ step: 'remove_mob' }, tag('used_cow')],
    ),
    // A games trigger whose rule needs the script: the signal reaches the script host (B1101).
    rule('porch', 'The porch keeps count and checks the order', padEntered('porch'), [
      { amount: 1, counter: 'porch_visits', scope: 'player', step: 'add_to_counter' },
      ...order('porch'),
      {
        step: 'show_message',
        text: ['Visits: ', { counter: 'porch_visits', scope: 'player', value: 'counter' }, '.'],
      },
    ]),
  ],
};

const BOOKS = Object.freeze({
  players: ns('rules/players'),
  games: ns('rules/games'),
  commands: ns('rules/commands'),
  events: ns('rules/events'),
});

/** The game: a custom game in rounds, started and ended only by the rules. */
const SKIRMISH: Json = {
  lobby: { spawn: [...LOBBY_AT], teams: 'none' },
  mechanics: [],
  name: 'Skirmish',
  players: { max: 8, min: 1 },
  round: {
    after: 'stay',
    countdown: 0,
    kind: 'rounds',
    length: 600,
    start: 'command',
    win: [{ type: 'timer_ends', winner: 'nobody' }],
  },
  type: 'custom',
};

/** A solid box of one block as a structure template. */
function solid(block: string, size: readonly [number, number, number]): Json {
  const blocks: number[][] = [];
  for (let y = 0; y < size[1]; y++) {
    for (let z = 0; z < size[2]; z++) {
      for (let x = 0; x < size[0]; x++) blocks.push([x, y, z, 0]);
    }
  }
  return { blocks, palette: [block], size: [...size] };
}

const oneItem = (item: string): Json => ({
  pools: [{ entries: [{ name: item, type: 'minecraft:item' }], rolls: 1 }],
  type: 'minecraft:gift',
});

/** The elements of the sample, hand-made (no flow makes a project for every Paper trigger). */
function sampleElements(): ContentBundleElement[] {
  const elements: ContentBundleElement[] = [
    {
      id: ns('mod'),
      kind: 'msm:mod',
      data: {
        authors: [],
        description: 'Rules that run on a Paper server, measured against Fabric.',
        licence: 'MIT',
        mod_id: NAMESPACE,
        name: PROJECT_NAME,
        version: '1.0.0',
      },
    },
    {
      id: ns('pack'),
      kind: 'minecraft:pack_mcmeta',
      data: { pack: { description: `${PROJECT_NAME}: rules on Fabric, Paper and in a data pack` } },
    },
    {
      id: SAMPLE_IDS.red,
      kind: 'msm:team',
      data: {
        collision: 'always',
        colour: 'red',
        friendly_fire: true,
        name: 'Red',
        name_tags: 'always',
        see_invisible_friends: true,
      },
    },
    ...(['points', 'checks', 'joins', 'deaths', 'respawns', 'beats'] as const).map(
      (path): ContentBundleElement => ({
        id: ns(path),
        kind: 'msm:objective',
        data: { criterion: 'dummy', display: 'none', name: path, render: 'integer' },
      }),
    ),
    {
      id: SAMPLE_IDS.jumps,
      kind: 'msm:objective',
      data: {
        criterion: 'minecraft.custom:minecraft.jump',
        display: 'none',
        name: 'jumps',
        render: 'integer',
      },
    },
    {
      id: SAMPLE_IDS.round,
      kind: 'msm:timer',
      data: {
        colour: 'white',
        count: 'down',
        name: 'Round',
        repeat: false,
        seconds: 2,
        show: 'none',
        starts: 'manual',
      },
    },
    {
      id: SAMPLE_IDS.arena,
      kind: 'msm:area',
      data: {
        dimension: 'minecraft:overworld',
        from: [...ARENA_FROM],
        name: 'Arena',
        reset: { structures: [{ at: [...ARENA_FLOOR_AT], structure: SAMPLE_IDS.floor }] },
        to: [...ARENA_TO],
      },
    },
    ...PADS.map(
      (pad): ContentBundleElement => ({
        id: padId(pad),
        kind: 'msm:area',
        data: {
          dimension: 'minecraft:overworld',
          from: padFrom(pad),
          name: `Pad ${pad}`,
          to: padTo(pad),
        },
      }),
    ),
    {
      id: SAMPLE_IDS.magicBlock,
      kind: 'msm:one_block',
      data: {
        announce: false,
        at: [...ONE_BLOCK_AT],
        loop: true,
        phases: [
          {
            blocks: [{ block: 'minecraft:stone', weight: 1 }],
            breaks: 2,
            chest_chance: 0,
            mob_chance: 0,
            name: 'Stone',
          },
          {
            blocks: [{ block: 'minecraft:gold_block', weight: 1 }],
            breaks: 2,
            chest_chance: 0,
            mob_chance: 0,
            name: 'Gold',
          },
        ],
      },
    },
    {
      id: SAMPLE_IDS.starter,
      kind: 'msm:kit',
      data: {
        clear_first: false,
        items: [{ count: 2, item: 'minecraft:bread' }],
        name: 'Starter',
      },
    },
    { id: SAMPLE_IDS.skirmish, kind: 'msm:game', data: SKIRMISH },
    { id: SAMPLE_IDS.prize, kind: 'minecraft:loot_table', data: oneItem('minecraft:emerald') },
    { id: SAMPLE_IDS.bonus, kind: 'minecraft:loot_table', data: oneItem('minecraft:lapis_lazuli') },
    {
      id: SAMPLE_IDS.reward,
      kind: 'minecraft:function',
      data: { lines: [`scoreboard players add #reward ${CHECKS} 1`] },
    },
    {
      id: SAMPLE_IDS.floor,
      kind: 'minecraft:structure_template',
      data: solid('minecraft:smooth_stone', [3, 1, 3]),
    },
    {
      id: SAMPLE_IDS.marker,
      kind: 'minecraft:structure_template',
      data: solid('minecraft:emerald_block', [1, 1, 1]),
    },
    ...COMMANDS.map(
      (name): ContentBundleElement => ({
        id: commandId(name),
        kind: COMMAND_KIND,
        data: {
          ...(name === 'report'
            ? { arguments: [{ max: 64, min: 0, name: 'count', type: 'integer' }] }
            : {}),
          name: commandLabel(name),
          permission: 0,
        },
      }),
    ),
    { id: BOOKS.players, kind: RULES_KIND, data: PLAYER_RULES },
    { id: BOOKS.games, kind: RULES_KIND, data: GAMES_RULES },
    { id: BOOKS.commands, kind: RULES_KIND, data: COMMAND_RULES },
    { id: BOOKS.events, kind: RULES_KIND, data: EVENT_RULES },
  ];
  return elements;
}

/** Builds the sample into a project the way the app's `newProject` does, then saves it. */
async function buildSample(): Promise<MemoryFileSystem> {
  const project = createEmptyProject(PROJECT_NAME, {
    targets: [defaultTarget().target.id],
    plugins: PLUGINS.filter((plugin) => (plugin.contributes.elementKinds ?? []).length > 0).map(
      (plugin) => plugin.id,
    ),
  });
  const namespace: Project['namespaces'][number] = { name: NAMESPACE, elements: [], assets: [] };
  for (const entry of sampleElements()) {
    namespace.elements.push(
      createElement({
        id: entry.id as Element['id'],
        kind: entry.kind,
        data: structuredClone(entry.data),
        now: () => NOW,
      }),
    );
  }
  project.namespaces.push(namespace);
  const fs = createMemoryFileSystem();
  await saveProject(fs, project, registry);
  return fs;
}

/**
 * The routes of the books' rules (ADR 0144 A1): the plain gift is the command's own event on
 * every host; `function` rules are functions on a Paper server and in a data pack and script
 * rules with the Fabric mod; the rest are script rules wherever a script host is.
 */
const ROUTES = { total: 58, event: 1, function: 19 } as const;
/** The plain gift's actions, in the rule's order. */
const GIFT_ACTIONS: readonly string[] = [
  'give_item',
  'heal',
  'apply_effect',
  'run_function',
  'play_sound',
];
/** The run functions of the vanilla data pack, under `msm_rules/run/`. */
const RUN_FUNCTIONS: readonly string[] = [
  'rules/games/area/arena/entered/arena_entered',
  'rules/games/area/arena/left/arena_left',
  'rules/games/area/pad/checks/entered/pad_checks',
  'rules/games/area/pad/game/entered/game_pad',
  'rules/games/area/pad/game/left/game_pad_left',
  'rules/games/area/pad/items/entered/pad_items',
  'rules/games/area/pad/logic/entered/pad_logic',
  'rules/games/area/pad/show/entered/pad_show',
  'rules/games/area/pad/state/entered/pad_state',
  'rules/games/area/pad/world/entered/pad_world',
  'rules/games/game/skirmish/ended/round_ended',
  'rules/games/game/skirmish/started/round_started',
  'rules/games/one_block/magic_block/broken/2/phase_two',
  'rules/games/one_block/magic_block/broken/any_break',
  'rules/games/timer/round/ended/round_over',
  'rules/players/player/died/died',
  'rules/players/player/every/every',
  'rules/players/player/joined/joined',
  'rules/players/player/respawned/respawned',
];

const resolvePath = (path: string): string => join(sampleRoot, ...path.split('/'));
const readOnly = async (): Promise<never> => {
  throw new Error('The sample project is read-only in tests.');
};

/** A read-only file system over the fixture directory. */
const sampleFs: ProjectFileSystem = {
  readFile: async (path) => new Uint8Array(await readFile(resolvePath(path))),
  async readDir(path) {
    const entries = await readdir(resolvePath(path), { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() || entry.isDirectory())
      .map(
        (entry): DirEntry => ({
          name: entry.name,
          kind: entry.isDirectory() ? 'directory' : 'file',
        }),
      );
  },
  async exists(path) {
    try {
      await stat(resolvePath(path));
      return true;
    } catch {
      return false;
    }
  },
  writeFile: readOnly,
  mkdirp: readOnly,
  remove: readOnly,
};

async function listFiles(root: string, prefix = ''): Promise<string[]> {
  let entries: import('node:fs').Dirent[];
  try {
    entries = await readdir(join(root, prefix), { withFileTypes: true });
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const entry of entries) {
    const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) out.push(...(await listFiles(root, path)));
    else if (entry.isFile()) out.push(path);
  }
  return out.sort();
}

async function loadSample(): Promise<Project> {
  const { project, problems } = await loadProject(sampleFs, registry);
  expect(problems).toEqual([]);
  return project;
}

/**
 * The project as the app's session validates and exports it: expanded, with no problems. On a
 * target without Fabric facts (an older version until B1382) a rule book whose rules need the
 * mod's script says so once (`rules.no-scripts`); its rules made of commands still play from the
 * data pack alone (ADR 0144, ADR 0158 D2).
 */
async function expandSample(target: TargetFacts): Promise<Project> {
  const expansion = await expandProject(await loadSample(), PLUGINS, target);
  expect(
    expansion.problems.filter(
      (problem) => target.fabric !== undefined || problem.code !== 'rules.no-scripts',
    ),
  ).toEqual([]);
  return expansion.project;
}

const elementsOf = (project: Project): Element[] =>
  project.namespaces.flatMap((namespace) => namespace.elements);

const dataOf = (project: Project, id: string): JsonRecord =>
  elementsOf(project).find((element) => element.id === id)?.data as JsonRecord;

/** The generated script lines of every rule book of an expanded project, by book id. */
function ruleScripts(expanded: Project): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const element of elementsOf(expanded)) {
    if (element.kind !== RULES_KIND) continue;
    const lines = generatedScript(element.data);
    if (lines !== undefined) out.set(element.id, lines);
  }
  return out;
}

/**
 * What every expanded rule book adds for the checker (`rulesGeneratedIds`): the bridge's and the
 * overlay's functions, the signal command, and the objectives and boss bars the overlay's
 * functions name (ADR 0144 A2).
 */
function bridgeOf(
  expanded: Project,
): Record<'function' | 'command' | 'objective' | 'bossbar', string[]> {
  const found = {
    function: new Set<string>(),
    command: new Set<string>(),
    objective: new Set<string>(),
    bossbar: new Set<string>(),
  };
  for (const element of elementsOf(expanded)) {
    if (element.kind !== RULES_KIND) continue;
    const ids = rulesGeneratedIds(element.data);
    for (const category of ['function', 'command', 'objective', 'bossbar'] as const) {
      for (const id of ids[category]) found[category].add(id);
    }
  }
  return {
    function: [...found.function].sort(),
    command: [...found.command].sort(),
    objective: [...found.objective].sort(),
    bossbar: [...found.bossbar].sort(),
  };
}

/**
 * `problems` without the `scripting.unknown-handler` warnings for handlers a generated rule
 * script defines, as the app's session drops them (B371).
 */
function withoutRuleHandlers(problems: readonly Problem[], expanded: Project): Problem[] {
  const defined = new Set<string>();
  for (const lines of ruleScripts(expanded).values()) {
    for (const definition of findHandlerDefinitions(lines)) defined.add(definition.handler);
  }
  return problems.filter(
    (problem) =>
      problem.code !== 'scripting.unknown-handler' ||
      ![...defined].some((handler) => problem.message.includes(`"${handler}"`)),
  );
}

/**
 * The app's `maskProjectCommands` (B557 follow-up, `app/src/renderer/src/session/
 * mcfunction-problems.ts`), repeated here as `@msm/exporters` may not import the app: each call
 * of a project command (at a line's start or after `run`) and the rest of its line becomes `say`
 * and filler, or `list` for a bare literal, so the vanilla checker accepts it.
 */
function maskProjectCommands(source: string, literals: readonly string[]): string {
  if (literals.length === 0) return source;
  const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const call = new RegExp(`(^\\s*/?|\\brun\\s+)(${literals.map(escaped).join('|')})(?=\\s|$)`);
  return source
    .split('\n')
    .map((line) => {
      if (/^\s*[#$]/.test(line)) return line;
      const match = call.exec(line);
      if (match === null) return line;
      const start = match.index + (match[1] as string).length;
      const rest = line.slice(start + (match[2] as string).length).trim();
      const filler = 'x'.repeat(Math.max(1, line.length - start - 4));
      return `${line.slice(0, start)}${rest === '' ? 'list' : `say ${filler}`}`;
    })
    .join('\n');
}

// Registries and checkers -------------------------------------------------------------------

/**
 * The project's own ids per registry, as the app derives them: element ids under their kind's
 * registry, the block's item and generated models, the namespace's textures, the ids the games
 * lowering writes (B551b, its checker categories included) and the bridge's functions of the
 * expanded rule books (B557 follow-up).
 */
function projectIds(project: Project, expanded: Project): Record<string, string[]> {
  const ids: Record<string, string[]> = {};
  const add = (name: string, id: string): void => {
    ids[name] = [...(ids[name] ?? []), id];
  };
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      for (const [category, list] of Object.entries(gamesGeneratedIds(element))) {
        for (const id of list) add(category, id);
      }
      const name = registry.get(element.kind)?.registry;
      if (name === undefined) {
        if (element.kind.startsWith('minecraft:'))
          add(element.kind.slice('minecraft:'.length), element.id);
        continue;
      }
      if (name.includes(':') || element.kind === 'minecraft:pack_mcmeta') continue;
      add(name, element.id);
      if (element.kind === 'msm:block') {
        const itemId = blockItemIdOf(element.id, element.data);
        if (itemId !== undefined) add('item', itemId);
        for (const id of blockGeneratedModelIds(element.id, element.data as Json)) add('model', id);
      }
    }
    for (const asset of namespace.assets) {
      const match = /^textures\/(.+)\.png$/.exec(asset.path);
      if (match !== null) add('texture', `${namespace.name}:${match[1]}`);
    }
  }
  const generated = bridgeOf(expanded);
  for (const category of ['function', 'objective', 'bossbar'] as const) {
    for (const id of generated[category]) add(category, id);
  }
  for (const [name, list] of Object.entries(ids)) ids[name] = [...new Set(list)].sort();
  return ids;
}

const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);

interface TargetContext {
  schemaIndex: SchemaIndex;
  registries: RegistryIndex;
  mcfunction: McfunctionService;
  checkerIds: Record<string, string[]>;
  commands: string[];
  ids: Record<string, string[]>;
}

async function contextFor(bundle: TargetBundle): Promise<TargetContext> {
  const read = (key: Parameters<typeof readVendoredJson>[1]) =>
    readVendoredJson(bundle, key, nodeReadFile);
  const [symbols, vanilla, commands, blocks] = await Promise.all([
    read('vanillaMcdocSymbols'),
    read('mcmetaRegistries'),
    read('mcmetaCommands'),
    read('mcmetaBlocks'),
  ]);
  const expanded = await expandSample(bundle.target);
  const ids = projectIds(await loadSample(), expanded);
  return {
    schemaIndex: createSchemaIndex(parseVanillaMcdocSymbols(symbols), {
      mcVersion: bundle.target.mcVersion,
    }),
    registries: createRegistryIndex({
      vanilla: vanilla as Record<string, string[]>,
      project: ids,
    }),
    mcfunction: await createMcfunctionService(
      { commands, blocks, registries: vanilla as Record<string, string[]> },
      { mcVersion: bundle.target.mcVersion },
    ),
    checkerIds: {
      ...ids,
      'tag/function': [
        ...new Set([...(ids['tag/function'] ?? []), 'minecraft:load', 'minecraft:tick']),
      ].sort(),
    },
    commands: bridgeOf(expanded).command,
    ids,
  };
}

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/** Runs `body` with `process.env.TZ` set to `zone`, restoring the previous value after. */
async function inTimeZone<T>(zone: string, body: () => Promise<T>): Promise<T> {
  const previous = process.env.TZ;
  process.env.TZ = zone;
  try {
    return await body();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}

/** The `version` of the `fabric.mod.json` inside a mod jar. */
function jarModVersion(jar: Uint8Array): string {
  const files = unzipSync(jar, { filter: (file) => file.name === 'fabric.mod.json' });
  const modJson = files['fabric.mod.json'];
  if (modJson === undefined) throw new Error('The runtime jar has no fabric.mod.json');
  const version = (JSON.parse(utf8.decode(modJson)) as { version?: unknown }).version;
  if (typeof version !== 'string') throw new Error('The runtime fabric.mod.json has no version');
  return version;
}

// The scenarios -----------------------------------------------------------------------------

const COLUMNS = ['fabric', 'paper', 'datapack'] as const;
type Column = (typeof COLUMNS)[number];

/** One scenario of `scenarios.json` (format 1; the fixture's README is its reference). */
interface Scenario {
  id: string;
  name: string;
  columns: Column[];
  rules: string[];
  players?: string[];
  setup?: string[];
  actions: JsonRecord[];
  cleanup?: string[];
}

interface ScenarioFile {
  format: number;
  namespace: string;
  world: { setup: string[] };
  scenarios: Scenario[];
  not_played: { rule: string; why: string }[];
}

async function readScenarios(): Promise<ScenarioFile> {
  return JSON.parse(await readFile(join(sampleRoot, 'scenarios.json'), 'utf8')) as ScenarioFile;
}

/** What a rule book's rules use, by walking every step, condition and reading. */
function usedParts(
  books: readonly Json[],
): Record<'trigger' | 'step' | 'condition' | 'value', Set<string>> {
  const used = {
    trigger: new Set<string>(),
    step: new Set<string>(),
    condition: new Set<string>(),
    value: new Set<string>(),
  };
  const walk = (value: Json | undefined): void => {
    if (Array.isArray(value)) {
      for (const entry of value) walk(entry);
      return;
    }
    if (typeof value !== 'object' || value === null) return;
    for (const key of ['trigger', 'step', 'condition', 'value'] as const) {
      const id = value[key];
      if (typeof id === 'string') used[key].add(id);
    }
    for (const entry of Object.values(value)) walk(entry);
  };
  for (const book of books) walk(book);
  return used;
}

// Tests -------------------------------------------------------------------------------------

describe('sample rules for Paper project', () => {
  it('equals the code saved as a project', async () => {
    const generated = (await buildSample()).snapshot();
    if (update) {
      await rm(join(sampleRoot, 'content'), { recursive: true, force: true });
      await rm(join(sampleRoot, 'msm.project.json'), { force: true });
      for (const [path, bytes] of Object.entries(generated)) {
        const file = join(sampleRoot, ...path.split('/'));
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, bytes);
      }
    }
    const onDisk = (await listFiles(sampleRoot)).filter((path) => !HAND_WRITTEN.has(path));
    expect(onDisk).toEqual(Object.keys(generated).sort());
    for (const [path, bytes] of Object.entries(generated)) {
      const file = new Uint8Array(await readFile(join(sampleRoot, ...path.split('/'))));
      expect(Buffer.from(file).equals(Buffer.from(bytes)), path).toBe(true);
    }
  });

  it('loads with zero problems and has the game, its pieces, the commands and four rule books', async () => {
    const project = await loadSample();
    expect(project.name).toBe(PROJECT_NAME);
    const ofKind = (kind: string): string[] =>
      elementsOf(project)
        .filter((element) => element.kind === kind)
        .map((element) => element.id)
        .sort();
    expect(ofKind('msm:game')).toEqual([SAMPLE_IDS.skirmish]);
    expect(ofKind('msm:team')).toEqual([SAMPLE_IDS.red]);
    expect(ofKind('msm:timer')).toEqual([SAMPLE_IDS.round]);
    expect(ofKind('msm:one_block')).toEqual([SAMPLE_IDS.magicBlock]);
    expect(ofKind('msm:kit')).toEqual([SAMPLE_IDS.starter]);
    expect(ofKind('msm:area')).toEqual([SAMPLE_IDS.arena, ...PADS.map(padId)].sort());
    expect(ofKind('msm:objective')).toHaveLength(7);
    expect(ofKind(COMMAND_KIND)).toEqual(COMMANDS.map(commandId).sort());
    expect(ofKind(RULES_KIND)).toEqual(Object.values(BOOKS).sort());
    // Nothing only the Fabric mod carries (ADR 0144 D11): no block, item, mob, effect, key bind
    // or vehicle of the project's own, and no script written by hand.
    for (const kind of [
      'msm:block',
      'msm:item',
      'msm:entity',
      'msm:effect',
      'msm:key_bind',
      'msm:vehicle',
      'msm:script',
    ]) {
      expect(ofKind(kind), kind).toEqual([]);
    }
    // A command's label is its element path (B1101's note in the README).
    for (const name of COMMANDS) {
      expect(dataOf(project, commandId(name)).name).toBe(commandId(name).split(':')[1]);
    }
  });

  it('uses every trigger, step, condition and reading that runs on a Paper server', () => {
    const used = usedParts([PLAYER_RULES, GAMES_RULES, COMMAND_RULES, EVENT_RULES]);
    const onPaper = (entries: readonly { id: string; paper: unknown }[]): string[] =>
      entries.filter((entry) => entry.paper === true).map((entry) => entry.id);
    const missing = (ids: readonly string[], set: ReadonlySet<string>): string[] =>
      ids.filter((id) => !set.has(id));
    // ADR 0144 D6's counts: 32 triggers, 63 steps, 26 conditions and 14 readings.
    expect(onPaper(TRIGGERS)).toHaveLength(32);
    expect(onPaper(STEPS)).toHaveLength(63);
    expect(onPaper(CONDITIONS)).toHaveLength(26);
    expect(onPaper(VALUES)).toHaveLength(14);
    expect(missing(onPaper(TRIGGERS), used.trigger)).toEqual([]);
    expect(missing(onPaper(STEPS), used.step)).toEqual([]);
    expect(missing(onPaper(CONDITIONS), used.condition)).toEqual([]);
    expect(missing(onPaper(VALUES), used.value)).toEqual([]);
    // And nothing that does not: the project exports for Paper with nothing left out.
    const offPaper = (entries: readonly { id: string; paper: unknown }[]): string[] =>
      entries.filter((entry) => entry.paper !== true).map((entry) => entry.id);
    expect(offPaper(TRIGGERS).filter((id) => used.trigger.has(id))).toEqual([]);
    expect(offPaper(STEPS).filter((id) => used.step.has(id))).toEqual([]);
    expect(offPaper(CONDITIONS).filter((id) => used.condition.has(id))).toEqual([]);
    expect(offPaper(VALUES).filter((id) => used.value.has(id))).toEqual([]);
  });
});

describe('sample rules for Paper scenarios', () => {
  it('is format 1, names real rules and keeps each scenario to the columns its rules play in', async () => {
    const file = await readScenarios();
    expect(file.format).toBe(1);
    expect(file.namespace).toBe(NAMESPACE);
    const target = defaultTarget().target;
    const elements = elementsOf(await loadSample());
    const books = elements.filter((element) => element.kind === RULES_KIND);
    const keyOf = (route: RuleRoute): string =>
      `${route.book.split(':')[1]?.replace(/^rules\//, '')}/${route.key}`;
    const vanilla = new Map(
      ruleRoutes(books, elements, target, 'vanilla').rules.map((route) => [keyOf(route), route]),
    );
    const allRules = [...vanilla.keys()].sort();
    const played = new Set<string>();
    const ids = new Set<string>();
    const names = new Set<string>();
    for (const scenario of file.scenarios) {
      expect(ids.has(scenario.id), `scenario id ${scenario.id} twice`).toBe(false);
      ids.add(scenario.id);
      expect(scenario.columns.length, scenario.id).toBeGreaterThan(0);
      for (const column of scenario.columns) expect(COLUMNS, scenario.id).toContain(column);
      expect(scenario.rules.length, scenario.id).toBeGreaterThan(0);
      for (const key of scenario.rules) {
        expect(allRules, `${scenario.id} names the rule ${key}`).toContain(key);
        played.add(key);
      }
      // A data pack plays only the rules on the function route (ADR 0144 A1).
      if (scenario.columns.includes('datapack')) {
        for (const key of scenario.rules) {
          expect(vanilla.get(key)?.route, `${scenario.id}: ${key} in a data pack`).toBe('function');
        }
      }
      // A stand-in's name is one scenario's own, so marks never pass from one to the next.
      for (const name of scenario.players ?? []) {
        expect(name, scenario.id).toMatch(/^[A-Za-z0-9_]{3,16}$/);
        expect(names.has(name), `player ${name} in two scenarios`).toBe(false);
        names.add(name);
      }
      for (const action of scenario.actions) {
        const kinds = ['console', 'player', 'wait', 'expect'].filter((key) => key in action);
        expect(kinds, `${scenario.id}: ${JSON.stringify(action)}`).toHaveLength(1);
        if (typeof action.player === 'string') {
          expect(scenario.players ?? [], scenario.id).toContain(action.player);
        }
      }
    }
    // Every enabled rule is played by a scenario or named with its reason.
    const notPlayed = file.not_played.map((entry) => entry.rule).sort();
    for (const key of notPlayed) expect(allRules, `not_played names ${key}`).toContain(key);
    expect(allRules.filter((key) => !played.has(key) && !notPlayed.includes(key))).toEqual([]);
    expect(notPlayed.filter((key) => played.has(key))).toEqual([]);
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'sample rules for Paper export (%s)',
  (_id, bundle) => {
    const { target } = bundle;
    let context: TargetContext;

    beforeAll(async () => {
      context = await contextFor(bundle);
    }, 120_000);

    async function validateText(file: { language?: string; contents: unknown; path: string }) {
      if (file.language !== 'mcfunction') return [];
      const source = maskProjectCommands(
        utf8.decode(file.contents as Uint8Array).replace(/\n$/, ''),
        context.commands,
      );
      const found = await context.mcfunction.check(source, {
        uri: `file:///msm/${file.path}`,
        projectIds: context.checkerIds,
      });
      return found.map(
        (problem): Problem => ({
          severity: problem.severity,
          code: problem.code,
          message: `line ${problem.line + 1}: ${problem.message}`,
          file: file.path,
        }),
      );
    }

    async function exportJar(
      factory: FabricContentJarOptions = { loadRuntimeJar: async () => stubRuntimeJar },
    ): Promise<Uint8Array> {
      const sink = createZipSink();
      const report = await runExport({
        project: await expandSample(target),
        registry,
        target,
        schemaIndex: context.schemaIndex,
        registries: context.registries,
        exporter: createFabricContentJarExporter({
          ...factory,
          transpileScript: async (source, name) => typescriptTranspile(source, name),
        }),
        sink,
        readAsset: (namespace, path) => sampleFs.readFile(`assets/${namespace}/${path}`),
        meta,
        validateText,
      });
      expect(report.problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
      expect(report.ok).toBe(true);
      return sink.finish();
    }

    /** The vanilla data pack as the app exports it, with the safety rule's report. */
    async function exportDataPack() {
      const sink = createMemorySink();
      const report = await runExport({
        project: await expandSample(target),
        registry,
        target,
        schemaIndex: context.schemaIndex,
        registries: context.registries,
        exporter: vanillaSafeExporter(
          dataPackExporter,
          modOnlyIdsOf(context.ids, context.commands),
        ),
        sink,
        readAsset: (namespace, path) => sampleFs.readFile(`assets/${namespace}/${path}`),
        meta,
        validateText,
      });
      return { report, files: sink.files() };
    }

    /** The Paper plugin as the app exports it over `runtime` and `rhino`. */
    async function exportPaper(runtime: Uint8Array, rhino: Uint8Array) {
      const sample = await loadSample();
      const sink = createZipSink();
      const report = await runExport({
        project: await expandSample(target),
        registry,
        target,
        schemaIndex: context.schemaIndex,
        registries: context.registries,
        exporter: createPaperPluginExporter({
          loadPaperRuntimeJar: async () => runtime,
          loadRhinoJar: async () => rhino,
          transpileScript: async (source, name) => typescriptTranspile(source, name),
          modOnly: modOnlyIdsOf(projectIds(sample, await expandSample(target)), context.commands),
        }),
        sink,
        readAsset: (namespace, path) => sampleFs.readFile(`assets/${namespace}/${path}`),
        meta,
        validateText,
      });
      return { report, jar: report.ok ? sink.finish() : undefined };
    }

    it('validates every element with zero problems', async () => {
      const problems: string[] = [];
      for (const element of elementsOf(await loadSample())) {
        const kind = registry.get(element.kind);
        if (kind === undefined) throw new Error(`unknown kind ${element.kind}`);
        const hidden = kind.hiddenPaths ?? [];
        const node = context.schemaIndex.resolveSchemaRef(kind.schema);
        for (const problem of validateJson(element.data, node, {
          registries: context.registries,
        })) {
          if (hidden.some((path) => problem.path === path || problem.path.startsWith(`${path}/`))) {
            continue;
          }
          problems.push(`${element.id} ${problem.path} ${problem.code}: ${problem.message}`);
        }
      }
      expect(problems).toEqual([]);
    });

    it('expands with no problems and passes every validator with nothing above info', async () => {
      const expanded = await expandSample(target);
      const elements = elementsOf(expanded);
      const found = (
        await Promise.all(
          VALIDATORS.map((validator) =>
            validator.validate({ elements, target, registry: context.registries }),
          ),
        )
      ).flat();
      expect(
        withoutRuleHandlers(found, expanded).filter((problem) => problem.severity !== 'info'),
      ).toEqual([]);
      // On Fabric every book is a script, as before ADR 0144 (A1).
      expect([...ruleScripts(expanded).keys()].sort()).toEqual(Object.values(BOOKS).sort());
    });

    it('routes every rule: scripts and one event on Fabric, functions and scripts on Paper, functions in a data pack', async () => {
      const elements = elementsOf(await loadSample());
      const books = elements.filter((element) => element.kind === RULES_KIND);
      const tally = (host: RuleHost): Record<string, number> => {
        const out: Record<string, number> = {};
        for (const route of ruleRoutes(books, elements, target, host).rules) {
          const name = route.runs ? route.route : 'left_out';
          out[name] = (out[name] ?? 0) + 1;
        }
        return out;
      };
      const total = [PLAYER_RULES, GAMES_RULES, COMMAND_RULES, EVENT_RULES]
        .map((book) => ((book as JsonRecord).rules as Json[]).length)
        .reduce((a, b) => a + b, 0);
      expect(total).toBe(ROUTES.total);
      expect(tally('fabric')).toEqual({ event: ROUTES.event, script: total - ROUTES.event });
      expect(tally('paper')).toEqual({
        event: ROUTES.event,
        function: ROUTES.function,
        script: total - ROUTES.event - ROUTES.function,
      });
      expect(tally('vanilla')).toEqual({
        function: ROUTES.function,
        left_out: total - ROUTES.function,
      });
      // Nothing needs the mod: no rule is left out on a Paper server.
      expect(
        ruleRoutes(books, elements, target, 'paper').rules.filter((route) => !route.paper),
      ).toEqual([]);
    });

    it('exports the content jar with the four rule scripts and the signal command', async () => {
      const files = unzipSync(await exportJar());
      const paths = Object.keys(files).sort();
      for (const id of Object.values(BOOKS)) {
        expect(paths, id).toContain(ruleScriptPath(id).replace(/\.ts$/, '.js'));
      }
      expect(paths).toContain(`msm/${NAMESPACE}/command/msm_signal.json`);
      for (const name of COMMANDS) {
        expect(paths, name).toContain(`msm/${NAMESPACE}/command/${commandLabel(name)}.json`);
      }
      // Fabric keeps today's routes: no file of the overlay and no run function (ADR 0144 A1).
      expect(paths.filter((path) => path.includes('/paper/'))).toEqual([]);
      expect(paths.filter((path) => path.includes('/msm_rules/run/'))).toEqual([]);
      expect(paths.filter((path) => path.includes('/msm_rules/tick/'))).toEqual([]);
      // The plain gift is the command's own event; the other commands run their book's script.
      const gift = JSON.parse(
        utf8.decode(files[`msm/${NAMESPACE}/command/${commandLabel('gift')}.json`] as Uint8Array),
      ) as { events: Record<string, { actions: { type: string }[] }> };
      const actions = Object.values(gift.events).flatMap((event) => event.actions);
      expect(actions.map((action) => action.type)).toEqual(GIFT_ACTIONS);
      const modJson = JSON.parse(utf8.decode(files['fabric.mod.json'] as Uint8Array)) as {
        id: string;
      };
      expect(modJson.id).toBe(NAMESPACE);
      expect(files[nestedRuntimePath(meta.msmVersion)]).toEqual(stubRuntimeJar);
    });

    it('exports the vanilla data pack with the function-routed rules and one warning, for the porch', async () => {
      const { report, files } = await exportDataPack();
      // The porch's rule needs the script, so its signal function names the mod's command: the
      // vanilla pack safety rule says so (ADR 0066), and a server without the mod skips it. So
      // on a target without Fabric facts (ADR 0158, B1394), where the rest plays all the same.
      const porch = `data/${NAMESPACE}/${target.folders.data.function}/msm_rules/signal/area/pad/porch/entered.mcfunction`;
      expect(
        report.problems
          .filter((problem) => problem.severity !== 'info')
          .map((problem) => [problem.severity, problem.code, problem.file]),
      ).toEqual([['warning', MOD_ONLY_FUNCTION, porch]]);
      expect(report.ok).toBe(true);
      const paths = [...files.keys()];
      const fn = target.folders.data.function;
      expect(paths.some((path) => path.startsWith('msm/'))).toBe(false);
      const rules = paths.filter((path) => path.includes('/msm_rules/'));
      // Only the porch still sends a signal (its rule needs the script); every other hook has
      // its run functions, and the four player triggers their tick function (B1110).
      expect(rules.filter((path) => path.includes('/msm_rules/signal/'))).toEqual([porch]);
      expect(rules.filter((path) => path.includes('/msm_rules/tick/')).length).toBeGreaterThan(0);
      const runs = rules
        .filter((path) => path.includes('/msm_rules/run/'))
        .map((path) => path.slice(`data/${NAMESPACE}/${fn}/msm_rules/run/`.length))
        .filter((path) => !/\.\d+\.mcfunction$/.test(path))
        .map((path) => path.replace(/\.mcfunction$/, ''));
      expect(runs.sort()).toEqual([...RUN_FUNCTIONS].sort());
      const tick = JSON.parse(
        utf8.decode(
          files.get(`data/minecraft/${target.folders.data.tags}/${fn}/tick.json`) as Uint8Array,
        ),
      ) as { values: (string | { id: string })[] };
      const tickIds = tick.values.map((value) => (typeof value === 'string' ? value : value.id));
      expect(tickIds).toContain(`${NAMESPACE}:msm_rules/tick/rules/players`);
    });

    it('reaches every rule of the one hook tag two listeners share (B1105b)', async () => {
      const fn = target.folders.data.function;
      const hookTag = `data/${NAMESPACE}/${target.folders.data.tags}/${fn}/msm_games/one_block/magic_block/broken.json`;
      const valueIds = (bytes: Uint8Array | undefined): string[] =>
        bytes === undefined
          ? []
          : (JSON.parse(utf8.decode(bytes)) as { values: (string | { id: string })[] }).values.map(
              (value) => (typeof value === 'string' ? value : value.id),
            );
      const signal = `${NAMESPACE}:msm_rules/signal/one_block/magic_block/broken`;
      const run = `${NAMESPACE}:msm_rules/run/rules/games/one_block/magic_block/broken`;

      // With the mod: the one block's rule for every phase and its rule for the second phase
      // each have a signal function in the tag, in rule order, and each sends the word the
      // games' script listens for.
      const jar = unzipSync(await exportJar());
      expect(valueIds(jar[hookTag])).toEqual([signal, `${signal}/2`]);
      const literal = `msm_signal_${NAMESPACE}`;
      const sent = (id: string): string =>
        utf8.decode(
          jar[`data/${NAMESPACE}/${fn}/${id.slice(NAMESPACE.length + 1)}.mcfunction`] ??
            new Uint8Array(),
        );
      expect(sent(signal)).toBe(`${literal} break+${NAMESPACE}+magic_block\n`);
      expect(sent(`${signal}/2`)).toBe(
        `execute if score #magic_block.phase ${NAMESPACE}.msm_one_block matches 1 run ${literal} break2+${NAMESPACE}+magic_block\n`,
      );
      const script = utf8.decode(
        jar[ruleScriptPath(BOOKS.games).replace(/\.ts$/, '.js')] ?? new Uint8Array(),
      );
      expect(script).toContain(`"break+${NAMESPACE}+magic_block"`);
      expect(script).toContain(`"break2+${NAMESPACE}+magic_block"`);

      // Without it: the tag runs both run functions in their place, and no run function of the
      // pack is left uncalled: a tag or another function names each.
      const { files } = await exportDataPack();
      expect(valueIds(files.get(hookTag))).toEqual([`${run}/any_break`, `${run}/2/phase_two`]);
      const called = new Set<string>();
      for (const [path, bytes] of files) {
        if (path.endsWith('.json') && path.includes(`/${target.folders.data.tags}/${fn}/`)) {
          for (const id of valueIds(bytes)) called.add(id);
        } else if (path.endsWith('.mcfunction')) {
          for (const match of utf8
            .decode(bytes)
            .matchAll(/\bfunction ([a-z0-9_.-]+:[a-z0-9_./-]+)/g)) {
            called.add(match[1] as string);
          }
        }
      }
      expect(
        RUN_FUNCTIONS.map((path) => `${NAMESPACE}:msm_rules/run/${path}`).filter(
          (id) => !called.has(id),
        ),
      ).toEqual([]);
    });

    it('leaves the rules out of the vanilla resource pack', async () => {
      const sink = createMemorySink();
      const report = await runExport({
        project: await expandSample(target),
        registry,
        target,
        schemaIndex: context.schemaIndex,
        registries: context.registries,
        exporter: resourcePackExporter,
        sink,
        readAsset: (namespace, path) => sampleFs.readFile(`assets/${namespace}/${path}`),
        meta,
      });
      expect(report.problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
      const paths = [...sink.files().keys()];
      expect(paths.some((path) => path.startsWith('msm/') || path.includes('/script/'))).toBe(
        false,
      );
    });

    describe('content jar', () => {
      const hashFile = join(fixturesRoot, target.id, 'sample-rules-paper-jar.sha256');
      const savedZone = process.env.TZ;
      afterAll(() => {
        expect(process.env.TZ).toBe(savedZone);
      });

      it('has the recorded SHA-256 in two time zones', async () => {
        const offsets: number[] = [];
        const hashes: string[] = [];
        for (const zone of TIME_ZONES) {
          await inTimeZone(zone, async () => {
            offsets.push(new Date(2000, 0, 1).getTimezoneOffset());
            hashes.push(sha256(await exportJar()));
          });
        }
        expect(new Set(offsets).size).toBe(TIME_ZONES.length);
        expect(new Set(hashes).size).toBe(1);
        const actual = hashes[0] as string;
        if (update) {
          await mkdir(dirname(hashFile), { recursive: true });
          await writeFile(hashFile, `${actual}\n`);
        }
        const expected = (await readFile(hashFile, 'utf8')).trim();
        expect(actual).toBe(expected);
      });
    });

    // The Paper plugin (ADR 0134, ADR 0144): only for a target with Paper facts.
    describe.runIf(target.paper !== undefined)('Paper plugin', () => {
      const hashFile = join(fixturesRoot, target.id, 'sample-rules-paper-plugin-jar.sha256');

      it('exports with nothing above info, every rule counted, the scripts and the script engine', async () => {
        const { report, jar } = await exportPaper(stubPaperRuntimeJar, stubRhinoJar);
        expect(report.problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
        expect(report.ok).toBe(true);
        expect(
          report.problems
            .filter((problem) => problem.code === ExportProblemCodes.paperRulesRun)
            .map((problem) => problem.message),
        ).toEqual([
          `${ROUTES.total} rules run on your server: ${ROUTES.function} as data pack functions, ${ROUTES.total - ROUTES.function} by the plugin.`,
        ]);
        const entries = unzipSync(jar as Uint8Array);
        const index = JSON.parse(utf8.decode(entries[PAPER_INDEX_PATH] as Uint8Array)) as {
          mod: string;
          format: number;
          commands: { label: string; runs: Record<string, unknown> }[];
          scripts?: string[];
        };
        expect(index.mod).toBe(NAMESPACE);
        expect(index.format).toBe(2);
        // Books with a rule the plugin runs: the commands' and the events'. The players' and
        // the games' books are functions only.
        expect(index.scripts).toEqual(
          [BOOKS.commands, BOOKS.events].map((id) => ruleScriptPath(id).replace(/\.ts$/, '.js')),
        );
        const labels = index.commands.map((command) => command.label).sort();
        expect(labels).toEqual([...COMMANDS.map(commandLabel), `msm_signal_${NAMESPACE}`].sort());
        const gift = index.commands.find((command) => command.label === commandLabel('gift'));
        expect(Object.keys(gift?.runs ?? {})).toEqual(['event']);
        expect(Object.keys(entries)).toContain('META-INF/licenses/rhino-LICENSE.txt');
        expect(Object.keys(entries).filter((path) => path.includes('/paper/rules/'))).toEqual([]);
      });

      it('has the recorded SHA-256', async () => {
        const { jar } = await exportPaper(stubPaperRuntimeJar, stubRhinoJar);
        const actual = sha256(jar as Uint8Array);
        if (update) {
          await mkdir(dirname(hashFile), { recursive: true });
          await writeFile(hashFile, `${actual}\n`);
        }
        expect(actual).toBe((await readFile(hashFile, 'utf8')).trim());
      });
    });

    const runtimeJarPath = process.env.MSM_RUNTIME_JAR;
    const outDir = process.env.MSM_SAMPLE_RULES_PAPER_OUT;
    it.runIf(runtimeJarPath !== undefined && outDir !== undefined && bundle === selectedTarget())(
      'writes the content jar, the vanilla data pack and the pack as a mod for the server checks',
      async () => {
        const fabric = target.fabric;
        if (fabric === undefined) throw new Error(`${target.id} has no Fabric facts`);
        const out = outDir as string;
        const runtimeJar = new Uint8Array(await readFile(runtimeJarPath as string));
        const runtimeVersion = jarModVersion(runtimeJar);
        const jar = await exportJar({ loadRuntimeJar: async () => runtimeJar, runtimeVersion });
        await mkdir(out, { recursive: true });
        await writeFile(join(out, `${NAMESPACE}.jar`), jar);
        const facts = {
          expectBlocks: 0,
          expectItems: 0,
          expectScripts: Object.keys(BOOKS).length,
          fabricApi: fabric.api,
          java: target.java,
          loader: fabric.loader,
          minecraft: target.mcVersion,
          runtimeVersion,
        };
        await writeFile(join(out, 'fabric-facts.json'), `${JSON.stringify(facts, null, 2)}\n`);
        expect(unzipSync(jar)[nestedRuntimePath(runtimeVersion)]).toEqual(runtimeJar);

        // The vanilla data pack, as the app exports it, for vanilla-packs.ts and for
        // tools/run-paper-server --datapack (B1106).
        const { report, files } = await exportDataPack();
        expect(report.ok).toBe(true);
        const zip = createZipSink();
        for (const [path, bytes] of files) await zip.writeFile(path, bytes);
        await writeFile(join(out, `${NAMESPACE}.zip`), zip.finish());
        // The porch's signal function calls the mod jar's command, so a server without the mod
        // drops it at load and its hook tag keeps loading through its optional entry (ADR 0115
        // D5); every other function of the pack must load.
        const fn = target.folders.data.function;
        const skippedFunctions = [...files.keys()]
          .filter((path) => path.includes('/msm_rules/signal/'))
          .map(
            (path) =>
              `${NAMESPACE}:${path.slice(`data/${NAMESPACE}/${fn}/`.length).replace(/\.mcfunction$/, '')}`,
          )
          .sort();
        expect(skippedFunctions).toEqual([`${NAMESPACE}:msm_rules/signal/area/pad/porch/entered`]);
        const packs = {
          minecraft: target.mcVersion,
          packs: [
            {
              zip: `${NAMESPACE}.zip`,
              source: 'fixtures/sample-rules-paper',
              mod: true,
              leftOut: 0,
              skippedFunctions,
            },
          ],
        };
        await writeFile(join(out, 'packs.json'), `${JSON.stringify(packs, null, 2)}\n`);

        // The same data pack as a Fabric mod of its own, for the parity scenarios' data pack
        // column: the GameTest server makes its own world, so a world's datapacks folder is
        // not read. Every file of the pack is carried, the overlay's functions among them, but
        // the porch's signal function, which the game drops at load anyway.
        const modFiles: Record<string, Uint8Array> = {
          'fabric.mod.json': utf8.encode(
            `${JSON.stringify(
              {
                schemaVersion: 1,
                id: `${NAMESPACE}_pack`,
                version: '1.0.0',
                name: `${PROJECT_NAME} (vanilla data pack)`,
                description:
                  "The fixture's vanilla data pack as a mod, for the parity scenarios' data pack column (B1105).",
                environment: '*',
                depends: { fabricloader: '*', minecraft: '*' },
              },
              null,
              2,
            )}\n`,
          ),
        };
        const skippedFiles = new Set(
          skippedFunctions.map(
            (id) => `data/${NAMESPACE}/${fn}/${id.slice(NAMESPACE.length + 1)}.mcfunction`,
          ),
        );
        for (const [path, bytes] of files) {
          if (path.startsWith('data/') && !skippedFiles.has(path)) modFiles[path] = bytes;
        }
        await writeFile(
          join(out, `${NAMESPACE}_pack.jar`),
          zipSync(modFiles, { mtime: new Date(1980, 0, 1) }),
        );
      },
      120_000,
    );

    // The Paper plugin for tools/run-paper-server (B1106), over the just-built Paper runtime
    // (`MSM_PAPER_RUNTIME_JAR`) and the staged Rhino jar (`MSM_PAPER_RHINO_JAR`), both from
    // engine-paper/build/libs.
    const paperRuntimeJarPath = process.env.MSM_PAPER_RUNTIME_JAR;
    const rhinoJarPath = process.env.MSM_PAPER_RHINO_JAR;
    it.runIf(
      paperRuntimeJarPath !== undefined &&
        rhinoJarPath !== undefined &&
        outDir !== undefined &&
        bundle === selectedTarget(),
    )(
      'writes the Paper plugin jar and paper-facts.json for the Paper server check',
      async () => {
        const paper = target.paper;
        if (paper === undefined) throw new Error(`${target.id} has no Paper facts`);
        const out = outDir as string;
        const { report, jar } = await exportPaper(
          new Uint8Array(await readFile(paperRuntimeJarPath as string)),
          new Uint8Array(await readFile(rhinoJarPath as string)),
        );
        expect(report.problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
        expect(report.ok).toBe(true);
        const name = paperPluginFileName({ id: NAMESPACE, version: '1.0.0' });
        await mkdir(out, { recursive: true });
        await writeFile(join(out, name), jar as Uint8Array);
        const facts = {
          api: paper.api,
          build: paper.minBuild,
          jar: name,
          minecraft: target.mcVersion,
          mod: NAMESPACE,
          sha256: paper.sha256,
        };
        await writeFile(join(out, 'paper-facts.json'), `${JSON.stringify(facts, null, 2)}\n`);
      },
      120_000,
    );
  },
);
