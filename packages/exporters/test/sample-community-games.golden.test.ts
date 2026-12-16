/**
 * Golden over the committed community games projects (`fixtures/sample-community-games`, ADR 0132;
 * plan `docs/PLAN-game-studio.md` B736 and B749): the Game and map Studio's twelve game types, each
 * made by its library starter as the Creator makes it, in a project of its own (a mod has one
 * game, ADR 0132 D6 and `games.too-many-games`), each in a namespace of its own so that their
 * jars can load side by side:
 *
 * - `lifesteal/` (`msm_sample_lifesteal`): the Lifesteal starter with its default answers, plus one
 *   edit for the parity tests: a player with no hearts left is **kept out for 5 seconds** of the
 *   server running and then comes back (the Hearts section's "kept out for a time"; the starter
 *   has them watch until the next round).
 * - `manhunt/` (`msm_sample_manhunt`): the Manhunt starter with its default answers.
 * - `bed-wars/` (`msm_sample_bed_wars`): the Bed Wars-style starter with its default answers (four
 *   teams; the islands' corner at -23 98 -23).
 * - `spleef/` (`msm_sample_spleef`): the Spleef starter with its default answers (the medium floor;
 *   the arena's corner at -13 95 -17).
 * - `sky-battles/`, `survival-games/`, `uhc/`, `tnt-run/`, `parkour/`, `hide-and-seek/` and
 *   `build-battle/` (`msm_sample_<game>`): batch 2's starters with their default answers.
 * - `murder-mystery/` (`msm_sample_murder_mystery`): the Murder mystery starter with its default
 *   answers, plus batch 2's story and command chain for their parity tests (`manorExtras`).
 *
 * As the app does (ADR 0082 D9), each project is expanded before validating and exporting, and
 * the mcfunction checker is told the ids the games lowering writes (`gamesGeneratedIds`).
 *
 * - The fixture equals the twelve projects built from the starters now; `UPDATE_GOLDENS=1` rewrites
 *   it (the README is hand-written).
 * - Every element validates with zero problems, the expansion has none and the plugins'
 *   validators report nothing above info on every target.
 * - The content jars export with zero problems above info; their SHA-256 are pinned per target.
 * - The vanilla data packs export with no problem above info (all twelve play without mods) and
 *   hold the game's round functions.
 * - With `MSM_RUNTIME_JAR` and `MSM_SAMPLE_COMMUNITY_GAMES_OUT`, for the selected target, the folder
 *   gets, for each game, `<namespace>.jar` (the real runtime nested), the vanilla data pack
 *   `<namespace>.zip` and `<namespace>_pack.jar` (that data pack as a Fabric mod of its own, for
 *   the parity GameTests "as a vanilla pack"), plus one `fabric-facts.json` for
 *   `tools/run-fabric-server`, one `packs.json` for `vanilla-packs.ts` and `games.txt` (one line a
 *   game: its folder, namespace and test prefix) for CI's loops.
 * - With `MSM_PAPER_RUNTIME_JAR` and `MSM_SAMPLE_COMMUNITY_GAMES_OUT` (B790), for the selected
 *   target, each game's Paper plugin `<namespace>-paper.jar` (and the game night's menu variant's,
 *   `msm_sample_game_night_menu-paper.jar`) over that runtime jar, `paper-facts.json` for
 *   `tools/run-paper-server` (`minecraft`, and `build`, `sha256` and `api` from the target's Paper
 *   facts, and `games`: each suite's mod and jar) and `paper-games.txt` (one line a suite: its
 *   name, mod and jar).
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
  ContentBundle,
  Element,
  Json,
  Plugin,
  Problem,
  Project,
  TargetFacts,
} from '@msm/plugin-api';
import dataPackPlugin from '@msm/plugin-datapack';
import gamesPlugin, { GAMES_CHECKER_CATEGORIES, gamesGeneratedIds } from '@msm/plugin-games';
import { libraryStarters } from '@msm/plugin-library';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import structuresPlugin from '@msm/plugin-structures';
import { chainTemplateData } from '@msm/plugin-structures/command-blocks';
import worldgenPlugin from '@msm/plugin-worldgen';
import {
  createSchemaIndex,
  parseVanillaMcdocSymbols,
  type RegistryIndex,
  type SchemaIndex,
  validateJson,
} from '@msm/schemas';
import {
  collectProjectObjectives,
  createMcfunctionService,
  type McfunctionService,
} from '@msm/schemas/mcfunction';
import { builtInTargets, readVendoredJson, type TargetBundle } from '@msm/targets';
import { unzipSync, zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createFabricContentJarExporter,
  createMemorySink,
  createZipSink,
  dataPackExporter,
  type FabricContentJarOptions,
  modOnlyIdsOf,
  nestedRuntimePath,
  runExport,
} from '../src/index';
import { createPaperPluginExporter, PAPER_INDEX_PATH } from '../src/paper-plugin/index';
import { lessNotInThisVersion } from './not-in-this-version';
import { registryIndexOn, renamedOf } from './on-target';
import { defaultTarget, selectedTarget } from './selected-target';

vi.setConfig({ testTimeout: 60_000 });

const update = process.env.UPDATE_GOLDENS === '1';

const here = dirname(fileURLToPath(import.meta.url));
const fixturesRoot = join(here, 'fixtures');
const sampleRoot = join(here, '..', '..', '..', 'fixtures', 'sample-community-games');
const NOW = '2026-12-03T00:00:00.000Z';
/** Files of the fixture that the test does not generate. */
const HAND_WRITTEN = new Set(['README.md']);
/** Two zones on opposite sides of the date line, so a local-time leak changes the bytes. */
const TIME_ZONES = ['Pacific/Kiritimati', 'America/Los_Angeles'] as const;

/** The plugins the projects need, in the app's registration order. */
const PLUGINS: readonly Plugin[] = [
  resourcePackPlugin,
  dataPackPlugin,
  structuresPlugin,
  worldgenPlugin,
  gamesPlugin,
];
const VALIDATORS = PLUGINS.flatMap((plugin) => plugin.contributes.validators ?? []);

const registry = new ElementKindRegistry();
for (const plugin of PLUGINS) registerPlugin(registry, plugin);

const meta = {
  msmVersion: '1.5.12',
  plugins: ['msm.datapack', 'msm.games', 'msm.structures'],
};
const stubRuntimeJar = utf8.encode('PK stub msm_runtime jar for the sample-community-games golden');

type JsonRecord = { [key: string]: Json };

/** One game of the fixture. */
interface SampleGame {
  /** The fixture's sub-folder, which is also the starter's id. */
  readonly folder: string;
  readonly namespace: string;
  readonly projectName: string;
  /** The game's id path (from the starter's default name). */
  readonly game: string;
  /** The parity test methods' prefix, as the GameTest names have it (snake case). */
  readonly tests: string;
  /** Answers over the starter's defaults. */
  readonly values?: Record<string, Json>;
  /** Hand-made changes after the starter, with the note they add. */
  readonly edit?: (bundle: ContentBundle, namespace: string) => void;
  /** Builds the project from several starters instead of the folder's one (the game night). */
  readonly build?: (game: SampleGame) => Promise<ContentBundle>;
}

/** The fixture's twelve games (ids the parity tests, `SampleCommunityGamesParityTest`, name). */
const GAMES: readonly SampleGame[] = [
  {
    folder: 'lifesteal',
    namespace: 'msm_sample_lifesteal',
    projectName: 'MSM Sample Lifesteal',
    game: 'lifesteal',
    tests: 'lifesteal',
    edit(bundle, namespace) {
      const entry = bundle.elements.find((element) => element.id === `${namespace}:lifesteal`);
      if (entry === undefined) throw new Error('no Lifesteal game');
      const data = entry.data as JsonRecord;
      const hearts = (data.mechanics as JsonRecord[]).find(
        (mechanic) => mechanic.type === 'hearts',
      );
      if (hearts === undefined) throw new Error('no hearts mechanic');
      hearts.at_zero = 'kept_out';
      hearts.kept_out_seconds = KEPT_OUT_SECONDS;
      entry.notes = `${entry.notes ?? ''} Changed for the fixture: a player with no hearts left is kept out for ${KEPT_OUT_SECONDS} seconds of the server running, then comes back with 3 hearts (the starter has them watch until the next round).`;
    },
  },
  {
    folder: 'manhunt',
    namespace: 'msm_sample_manhunt',
    projectName: 'MSM Sample Manhunt',
    game: 'manhunt',
    tests: 'manhunt',
  },
  {
    folder: 'bed-wars',
    namespace: 'msm_sample_bed_wars',
    projectName: 'MSM Sample Bed Wars',
    game: 'bed_wars',
    tests: 'bed_wars',
  },
  {
    folder: 'spleef',
    namespace: 'msm_sample_spleef',
    projectName: 'MSM Sample Spleef',
    game: 'spleef',
    tests: 'spleef',
  },
  // Batch 2 (B746 to B748; B749).
  {
    folder: 'sky-battles',
    namespace: 'msm_sample_sky_battles',
    projectName: 'MSM Sample Sky Battles',
    game: 'sky_battles',
    tests: 'sky_battles',
  },
  {
    folder: 'survival-games',
    namespace: 'msm_sample_survival_games',
    projectName: 'MSM Sample Survival Games',
    game: 'survival_games',
    tests: 'survival_games',
  },
  {
    folder: 'uhc',
    namespace: 'msm_sample_uhc',
    projectName: 'MSM Sample UHC',
    game: 'uhc',
    tests: 'uhc',
  },
  {
    folder: 'tnt-run',
    namespace: 'msm_sample_tnt_run',
    projectName: 'MSM Sample TNT Run',
    game: 'tnt_run',
    tests: 'tnt_run',
  },
  {
    folder: 'parkour',
    namespace: 'msm_sample_parkour',
    projectName: 'MSM Sample Parkour',
    game: 'parkour',
    tests: 'parkour',
  },
  {
    folder: 'murder-mystery',
    namespace: 'msm_sample_murder_mystery',
    projectName: 'MSM Sample Murder Mystery',
    game: 'murder_mystery',
    tests: 'murder_mystery',
    edit(bundle, namespace) {
      bundle.elements.push(...manorExtras(namespace));
    },
  },
  {
    folder: 'hide-and-seek',
    namespace: 'msm_sample_hide_and_seek',
    projectName: 'MSM Sample Hide and Seek',
    game: 'hide_and_seek',
    tests: 'hide_and_seek',
  },
  {
    folder: 'build-battle',
    namespace: 'msm_sample_build_battle',
    projectName: 'MSM Sample Build Battle',
    game: 'build_battle',
    tests: 'build_battle',
  },
  // Batch 3 (B884 to B888; B891).
  {
    folder: 'capture-the-flag',
    namespace: 'msm_sample_capture_the_flag',
    projectName: 'MSM Sample Capture the Flag',
    game: 'capture_the_flag',
    tests: 'capture_the_flag',
  },
  {
    folder: 'king-of-the-hill',
    namespace: 'msm_sample_king_of_the_hill',
    projectName: 'MSM Sample King of the Hill',
    game: 'king_of_the_hill',
    tests: 'king_of_the_hill',
  },
  {
    folder: 'duels',
    namespace: 'msm_sample_duels',
    projectName: 'MSM Sample Duels',
    game: 'duels',
    tests: 'duels',
  },
  {
    folder: 'prison',
    namespace: 'msm_sample_prison',
    projectName: 'MSM Sample Prison',
    game: 'prison',
    tests: 'prison',
  },
  {
    folder: 'skyblock',
    namespace: 'msm_sample_skyblock',
    projectName: 'MSM Sample Skyblock',
    game: 'sky_survival/game',
    tests: 'skyblock',
    values: { islands: true },
  },
  {
    folder: 'one-block',
    namespace: 'msm_sample_one_block',
    projectName: 'MSM Sample One Block',
    game: 'one_block/game',
    tests: 'one_block',
  },
  {
    folder: 'game-night',
    namespace: 'msm_sample_game_night',
    projectName: 'MSM Sample Game Night',
    game: 'spleef',
    tests: 'game_night',
    build: gameNightBundle,
  },
];

/**
 * The Murder mystery project's two additions for batch 2's other parity cases (B749): a story
 * (`msm:story`, B742) and a command chain made as the Command blocks tab's **Make a chain** makes
 * it (B743). The game needs four players, so a test with fewer never starts a round and plays the
 * story and the chain alone.
 *
 * - `murder_mystery/butlers_errand`: the butler (a villager in the lobby at 4 101 -24) asks for a
 *   candle; the cellar (an area west of the lobby, -24 100 -30 to -20 104 -26) counts only after
 *   talking to him; coming back to him finishes the story.
 * - `murder_mystery/manor_lights`: three command blocks in a row (an impulse block that needs
 *   redstone, then two chain blocks), each setting one block at 24 101 -24, 25 101 -24 and
 *   26 101 -24.
 */
function manorExtras(namespace: string): ContentBundle['elements'] {
  const cellar = `${namespace}:murder_mystery/cellar` as const;
  return [
    {
      id: cellar,
      kind: 'msm:area',
      data: {
        name: 'Cellar',
        dimension: 'minecraft:overworld',
        from: [-24, 100, -30],
        to: [-20, 104, -26],
      },
      notes: 'Added for the fixture: the cellar the butler sends players to.',
    },
    {
      id: `${namespace}:murder_mystery/butlers_errand`,
      kind: 'msm:story',
      data: {
        name: "The butler's errand",
        tab: {
          title: "The butler's errand",
          description: 'The butler needs a light.',
          icon: 'minecraft:candle',
        },
        start: 'first_join',
        people: [
          {
            id: 'butler',
            name: 'The butler',
            look: 'villager',
            at: [4, 101, -24],
            lines: ['The lights are out again.', 'Could you fetch a candle from the cellar?'],
          },
        ],
        steps: [
          {
            id: 'meet_the_butler',
            title: 'Meet the butler',
            description: 'He stands by the door.',
            hidden: false,
            when: { type: 'talks_to', person: 'butler' },
            does: [{ type: 'say', lines: ['The cellar is to the west.'] }],
            toast: true,
            announce: false,
          },
          {
            id: 'find_the_cellar',
            title: 'Find the cellar',
            description: 'A candle waits there.',
            hidden: false,
            after: 'meet_the_butler',
            when: { type: 'enters_area', area: cellar },
            does: [{ type: 'give', item: 'minecraft:candle', count: 1 }],
            toast: true,
            announce: false,
          },
          {
            id: 'back_to_the_butler',
            title: 'Back to the butler',
            description: 'Bring him the candle.',
            hidden: false,
            after: 'find_the_cellar',
            when: { type: 'talks_to', person: 'butler' },
            does: [{ type: 'experience', amount: 10 }],
            toast: true,
            announce: false,
          },
        ],
        repeatable: false,
      },
      notes:
        'Added for the fixture: a story of three steps, each finished only after the one before.',
    },
    {
      id: `${namespace}:murder_mystery/manor_lights`,
      kind: 'minecraft:structure_template',
      data: chainTemplateData(
        [
          'setblock 24 101 -24 minecraft:gold_block',
          'setblock 25 101 -24 minecraft:emerald_block',
          'setblock 26 101 -24 minecraft:diamond_block',
        ],
        defaultTarget().target,
      ) as unknown as Json,
      notes:
        'Added for the fixture: a command chain as Make a chain makes it (an impulse block that needs redstone, then two chain blocks).',
    },
  ];
}

/**
 * Warnings the fixture keeps on purpose, as `<folder> <code>`: none since the world setup's check
 * knows a game that gives every player an island (Skyblock's `own_islands`) needs no start.
 */
const KNOWN_WARNINGS = new Set<string>();

/** How long the fixture's Lifesteal keeps a player with no hearts out, in seconds. */
const KEPT_OUT_SECONDS = 5;

/** The round functions every game's data pack must hold, by id path under its namespace. */
const ROUND_FUNCTIONS = ['load', 'tick', 'start', 'stop', 'end', 'out', 'back'] as const;

/** A starter's bundle with its default answers and `values` over them, as the Creator builds it. */
async function starterBundle(
  id: string,
  namespace: string,
  projectName: string,
  values: Record<string, Json> = {},
): Promise<ContentBundle> {
  const starter = libraryStarters.find((entry) => entry.id === id);
  if (starter === undefined) throw new Error(`no starter ${id}`);
  const defaults: Record<string, Json> = {};
  for (const parameter of starter.parameters ?? []) {
    if ('default' in parameter && parameter.default !== undefined) {
      defaults[parameter.id] = parameter.default as Json;
    }
  }
  return structuredClone(
    await starter.build({
      namespace,
      projectName,
      target: defaultTarget().target,
      values: { ...defaults, ...values },
    }),
  );
}

/** The game's bundle with its answers and edits, as the Creator builds it. */
async function bundleOf(game: SampleGame): Promise<ContentBundle> {
  const bundle =
    game.build === undefined
      ? await starterBundle(game.folder, game.namespace, game.projectName, game.values)
      : await game.build(game);
  game.edit?.(bundle, game.namespace);
  return bundle;
}

// The game night (B891) -----------------------------------------------------------------------

/** How far east (+) and west (-) of Spleef the game night moves King of the hill's and Duels' arenas. */
const GAME_NIGHT_APART = 48;

/** A position `[x, y, z]` given as three whole or decimal numbers in a row in a command line. */
const LINE_POSITION =
  /(?<![\w.~^-])(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)(?![\w.])/g;

const isPosition = (value: Json): value is [number, number, number] =>
  Array.isArray(value) && value.length === 3 && value.every((part) => typeof part === 'number');

/** `value` with every position (an array of three numbers) moved `dx` blocks east. */
function movedEast(value: Json, dx: number): Json {
  if (isPosition(value)) return [value[0] + dx, value[1], value[2]];
  if (Array.isArray(value)) return value.map((part) => movedEast(part, dx));
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, part]) => [key, movedEast(part, dx)]),
    );
  }
  return value;
}

/** A command line with its positions and selector boxes' `x=` moved `dx` blocks east. */
function lineMovedEast(line: string, dx: number): string {
  if (line.startsWith('#')) return line;
  const shift = (x: string): string => String(Number(x) + dx);
  return line
    .replaceAll(LINE_POSITION, (_whole, x: string, y: string, z: string) => `${shift(x)} ${y} ${z}`)
    .replaceAll(/([[,]x=)(-?\d+(?:\.\d+)?)/g, (_whole, head: string, x: string) => head + shift(x));
}

/**
 * One starter's elements for the game night, moved `dx` blocks east: its areas, its game's places
 * and its functions' lines (the structure templates are relative and stay as they are). The world
 * setup and the pack are left out (a mod has one of each: Spleef's); the arena the world setup
 * placed at the first join becomes the game's lobby building instead, placed when the game is first
 * chosen (the expander does not yet place arenas apart, GL44).
 */
function movedGame(bundle: ContentBundle, dx: number): ContentBundle['elements'] {
  const setup = bundle.elements.find((entry) => entry.kind === 'msm:world_setup');
  const start = (setup?.data as JsonRecord | undefined)?.start as JsonRecord | undefined;
  if (start === undefined) throw new Error('no arena placed by the world setup');
  const out: ContentBundle['elements'] = [];
  for (const entry of bundle.elements) {
    if (entry.kind === 'msm:world_setup' || entry.kind === 'msm:pack') continue;
    if (entry.kind === 'msm:pack_mcmeta' || entry.kind === 'minecraft:pack_mcmeta') continue;
    const moved = structuredClone(entry);
    if (entry.kind === 'msm:area' || entry.kind === 'msm:game') {
      moved.data = movedEast(entry.data, dx);
    }
    if (entry.kind === 'minecraft:function') {
      const data = moved.data as JsonRecord;
      data.lines = (data.lines as string[]).map((line) => lineMovedEast(line, dx));
    }
    if (entry.kind === 'msm:game') {
      const lobby = (moved.data as JsonRecord).lobby as JsonRecord;
      lobby.building = {
        structure: start.structure as string,
        at: movedEast(start.at as Json, dx),
      };
      moved.notes = `${entry.notes ?? ''} Changed for the game night: moved ${Math.abs(dx)} blocks ${dx > 0 ? 'east' : 'west'} of Spleef, and its arena is the lobby's building, placed when the game is first chosen.`;
    }
    out.push(moved);
  }
  return out;
}

/**
 * Spleef's elements for the game night: its world setup places the hall at the first join (the
 * spawn on it, where the main lobby's spawn is) and leaves the welcome to the main lobby; Spleef's
 * arena becomes its lobby's building, placed when it is first chosen, as the other two games' are.
 * Without this the first player's first join sent them to Spleef's balcony after the main lobby
 * had welcomed them to the hall (a follow-up for the expander: a main lobby's world start).
 */
function spleefInTheNight(bundle: ContentBundle, hall: string): ContentBundle['elements'] {
  const setup = bundle.elements.find((entry) => entry.kind === 'msm:world_setup');
  const start = (setup?.data as JsonRecord | undefined)?.start as JsonRecord | undefined;
  if (setup === undefined || start === undefined)
    throw new Error('no arena placed by the world setup');
  return bundle.elements.map((entry) => {
    if (entry.kind === 'msm:world_setup') {
      const moved = structuredClone(entry);
      const data = moved.data as JsonRecord;
      data.start = { structure: hall, at: [...HALL_AT], spawn: [8, 1, 10] };
      delete data.new_player;
      moved.notes = `${entry.notes ?? ''} Changed for the game night: the hall is placed at the first join instead, with the spawn on it, and the main lobby says the welcome.`;
      return moved;
    }
    if (entry.kind === 'msm:game') {
      const moved = structuredClone(entry);
      const lobby = (moved.data as JsonRecord).lobby as JsonRecord;
      lobby.building = { structure: start.structure as string, at: start.at as Json };
      moved.notes = `${entry.notes ?? ''} Changed for the game night: its arena is the lobby's building, placed when the game is first chosen.`;
      return moved;
    }
    return entry;
  });
}

/** The main lobby's hall: a 17 by 13 floor of smooth stone at y 100 with three wool pads. */
const HALL_AT = [-8, 100, 34] as const;
/** The pads' corners in the hall (relative), each 3 by 3, in the order of the games. */
const HALL_PADS = [
  { x: 2, block: 'minecraft:light_blue_wool' },
  { x: 7, block: 'minecraft:yellow_wool' },
  { x: 12, block: 'minecraft:red_wool' },
] as const;
const HALL_PAD_Z = 2;

function hallTemplate(): Json {
  const palette = ['minecraft:smooth_stone', ...HALL_PADS.map((pad) => pad.block)];
  const blocks: Json[] = [];
  for (let x = 0; x < 17; x++) {
    for (let z = 0; z < 13; z++) {
      const pad = HALL_PADS.findIndex(
        (one) => x >= one.x && x < one.x + 3 && z >= HALL_PAD_Z && z < HALL_PAD_Z + 3,
      );
      blocks.push([x, 0, z, pad + 1]);
    }
  }
  return { size: [17, 1, 13], palette, blocks, block_entities: [] };
}

/**
 * The game night: Spleef (its default answers, its world setup and arena at the origin), King of
 * the hill 48 blocks east and Duels 48 blocks west, all in one namespace, behind a main lobby
 * `game_night` on a hall south of Spleef (spawn 0 101 44) with a pad each (`game_night/pads/<n>`),
 * chosen by walking onto a pad (E4's default), everyone back after each round.
 */
async function gameNightBundle(game: SampleGame): Promise<ContentBundle> {
  const ns = game.namespace;
  const spleef = await starterBundle('spleef', ns, game.projectName);
  const hill = await starterBundle('king-of-the-hill', ns, game.projectName);
  const duels = await starterBundle('duels', ns, game.projectName);
  const hall = `${ns}:game_night/hall` as const;
  const elements = [
    ...spleefInTheNight(spleef, hall),
    ...movedGame(hill, GAME_NIGHT_APART),
    ...movedGame(duels, -GAME_NIGHT_APART),
  ];
  const games = elements.filter((entry) => entry.kind === 'msm:game');
  expect(games.map((entry) => entry.id)).toEqual([
    `${ns}:spleef`,
    `${ns}:king_of_the_hill`,
    `${ns}:duels`,
  ]);
  const ids = elements.map((entry) => entry.id);
  expect(new Set(ids).size).toBe(ids.length);
  const pads = HALL_PADS.map((pad, i) => {
    const x = HALL_AT[0] + pad.x;
    const z = HALL_AT[2] + HALL_PAD_Z;
    return {
      id: `${ns}:game_night/pads/${i + 1}` as const,
      kind: 'msm:area',
      data: {
        name: `Pad ${i + 1}`,
        dimension: 'minecraft:overworld',
        from: [x, HALL_AT[1] + 1, z],
        to: [x + 2, HALL_AT[1] + 2, z + 2],
      },
      notes: `Added for the game night: the pad of ${games[i]?.id}; walking onto it chooses that game.`,
    };
  });
  elements.push(
    {
      id: hall,
      kind: 'minecraft:structure_template',
      data: hallTemplate(),
      notes:
        'Added for the game night: the main lobby hall, a floor of smooth stone with three wool pads.',
    },
    ...pads,
    {
      id: `${ns}:game_night`,
      kind: 'msm:main_lobby',
      data: {
        name: 'Game night',
        spawn: [0, HALL_AT[1] + 1, 44],
        building: { structure: hall, at: [...HALL_AT] },
        games: games.map((entry, i) => ({
          game: entry.id,
          icon: ['minecraft:snowball', 'minecraft:yellow_banner', 'minecraft:iron_sword'][
            i
          ] as string,
          pad: pads[i]?.id as string,
        })),
        choose: 'walk',
        after_round: 'back_here',
        welcome: 'Welcome to Game night! Walk onto a pad to choose the next game.',
      },
      notes:
        'Added for the game night: Spleef, King of the hill and Duels behind one main lobby, chosen by walking onto a pad.',
    },
  );
  return { elements, assets: [] };
}

/** Builds one game into a project the way the app's `newProject` does, then saves it. */
async function buildGame(game: SampleGame): Promise<MemoryFileSystem> {
  const bundle = await bundleOf(game);
  const project = createEmptyProject(game.projectName, {
    targets: [defaultTarget().target.id],
    plugins: PLUGINS.filter((plugin) => (plugin.contributes.elementKinds ?? []).length > 0).map(
      (plugin) => plugin.id,
    ),
  });
  const namespaces = new Map<string, Project['namespaces'][number]>();
  const namespaceOf = (name: string) => {
    let found = namespaces.get(name);
    if (found === undefined) {
      found = { name, elements: [], assets: [] };
      namespaces.set(name, found);
    }
    return found;
  };
  namespaceOf(game.namespace);
  for (const entry of bundle.elements) {
    namespaceOf(entry.id.slice(0, entry.id.indexOf(':'))).elements.push(
      createElement({
        id: entry.id as Element['id'],
        kind: entry.kind,
        data: structuredClone(entry.data),
        now: () => NOW,
        ...(entry.notes === undefined ? {} : { notes: entry.notes }),
        ...(entry.tags === undefined ? {} : { tags: entry.tags }),
      }),
    );
  }
  expect(bundle.assets).toEqual([]);
  project.namespaces.push(...namespaces.values());
  const fs = createMemoryFileSystem();
  await saveProject(fs, project, registry);
  return fs;
}

/** A read-only file system over one game's fixture folder. */
function gameFs(game: SampleGame): ProjectFileSystem {
  const resolvePath = (path: string): string =>
    join(sampleRoot, game.folder, ...path.split('/').filter((part) => part !== ''));
  const readOnly = async (): Promise<never> => {
    throw new Error('The sample project is read-only in tests.');
  };
  return {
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
}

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

async function loadGame(game: SampleGame): Promise<Project> {
  const { project, problems } = await loadProject(gameFs(game), registry);
  expect(problems).toEqual([]);
  return project;
}

/** The project as the app's session validates and exports it: expanded, with no problems. */
async function expandGame(game: SampleGame, target: TargetFacts): Promise<Project> {
  const expansion = await expandProject(await loadGame(game), PLUGINS, target);
  expect(expansion.problems).toEqual([]);
  return expansion.project;
}

const elementsOf = (project: Project): Element[] =>
  project.namespaces.flatMap((namespace) => namespace.elements);

// Registries and checkers -------------------------------------------------------------------

/**
 * The project's own ids per registry, as the app derives them: element ids under their kind's
 * registry and the ids the games lowering writes (B551b, its checker categories included).
 */
function projectIds(project: Project): Record<string, string[]> {
  const ids: Record<string, string[]> = {};
  const add = (name: string, id: string): void => {
    ids[name] = [...(ids[name] ?? []), id];
  };
  for (const element of elementsOf(project)) {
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
  }
  for (const [name, list] of Object.entries(ids)) ids[name] = [...new Set(list)].sort();
  return ids;
}

/** The ids the mcfunction checker declares, with the objectives the project's functions add. */
function checkerIdsOf(project: Project, ids: Record<string, string[]>): Record<string, string[]> {
  const out: Record<string, string[]> = {
    ...ids,
    'tag/function': [
      ...new Set([...(ids['tag/function'] ?? []), 'minecraft:load', 'minecraft:tick']),
    ].sort(),
  };
  const sources: string[] = [];
  for (const element of elementsOf(project)) {
    const lines = (element.data as { lines?: unknown }).lines;
    if (element.kind === 'minecraft:function' && Array.isArray(lines)) {
      sources.push(lines.filter((line) => typeof line === 'string').join('\n'));
    }
  }
  const objective = [...new Set([...collectProjectObjectives(sources), ...(out.objective ?? [])])];
  if (objective.length > 0) out.objective = objective.sort();
  for (const category of GAMES_CHECKER_CATEGORIES) {
    if (ids[category] !== undefined) out[category] = [...ids[category]];
  }
  return out;
}

const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);

interface GameContext {
  registries: RegistryIndex;
  checkerIds: Record<string, string[]>;
}

interface TargetContext {
  schemaIndex: SchemaIndex;
  mcfunction: McfunctionService;
  games: Map<string, GameContext>;
  /** Vanilla's registries of the target, for a project's own context. */
  vanilla: Record<string, string[]>;
}

/** A project's registries and the ids its functions are checked with. */
function gameContextOf(project: Project, vanilla: Record<string, string[]>): GameContext {
  const ids = projectIds(project);
  return {
    registries: registryIndexOn({ vanilla, project: ids }),
    checkerIds: checkerIdsOf(project, ids),
  };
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
  const games = new Map<string, GameContext>();
  for (const game of GAMES) {
    // The ids of the expanded project, as the app checks it: a game behind a main lobby gets its
    // `behind` from the expander, and with it `choose`, `release` and its own round objective.
    const project = await expandGame(game, bundle.target);
    games.set(game.folder, gameContextOf(project, vanilla as Record<string, string[]>));
  }
  return {
    schemaIndex: createSchemaIndex(parseVanillaMcdocSymbols(symbols), {
      mcVersion: bundle.target.mcVersion,
      ...renamedOf(bundle.target),
    }),
    mcfunction: await createMcfunctionService(
      { commands, blocks, registries: vanilla as Record<string, string[]> },
      { mcVersion: bundle.target.mcVersion },
    ),
    games,
    vanilla: vanilla as Record<string, string[]>,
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

const gameOf = (project: Project): JsonRecord => {
  const games = elementsOf(project).filter((element) => element.kind === 'msm:game');
  expect(games).toHaveLength(1);
  return games[0]?.data as JsonRecord;
};

// Tests -------------------------------------------------------------------------------------

describe('sample community games projects', () => {
  it('equal the twelve starters saved as projects', async () => {
    const generated: Record<string, Uint8Array> = {};
    for (const game of GAMES) {
      for (const [path, bytes] of Object.entries((await buildGame(game)).snapshot())) {
        generated[`${game.folder}/${path}`] = bytes;
      }
    }
    if (update) {
      for (const path of await listFiles(sampleRoot)) {
        if (!HAND_WRITTEN.has(path)) await rm(join(sampleRoot, ...path.split('/')));
      }
      for (const game of GAMES) {
        await rm(join(sampleRoot, game.folder), { recursive: true, force: true });
      }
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

  it.each(GAMES.map((game) => [game.folder, game] as const))(
    '%s loads with zero problems and has one game of its type',
    async (_folder, game) => {
      const project = await loadGame(game);
      expect(project.name).toBe(game.projectName);
      // Skyblock's extra wandering trader trades sit in vanilla's tag, under `minecraft`.
      expect(
        project.namespaces
          .map((namespace) => namespace.name)
          .filter((name) => name !== 'minecraft'),
      ).toEqual([game.namespace]);
      const ofKind = (kind: string): number =>
        elementsOf(project).filter((element) => element.kind === kind).length;
      expect(ofKind('msm:world_setup')).toBe(1);
      if (game.build === gameNightBundle) {
        const types = elementsOf(project)
          .filter((element) => element.kind === 'msm:game')
          .map((element) => (element.data as JsonRecord).type);
        expect(types.sort()).toEqual(['duels', 'king_of_the_hill', 'spleef']);
        expect(ofKind('msm:main_lobby')).toBe(1);
        return;
      }
      const data = gameOf(project);
      expect(data.type).toBe(game.folder.replaceAll('-', '_'));
      expect(ofKind('msm:main_lobby')).toBe(0);
    },
  );

  it('keeps the Lifesteal player with no hearts out for a short time', async () => {
    const data = gameOf(await loadGame(GAMES[0] as SampleGame));
    const hearts = (data.mechanics as JsonRecord[]).find((mechanic) => mechanic.type === 'hearts');
    expect(hearts?.at_zero).toBe('kept_out');
    expect(hearts?.kept_out_seconds).toBe(KEPT_OUT_SECONDS);
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'sample community games export (%s)',
  (_id, bundle) => {
    const { target } = bundle;
    let context: TargetContext;

    beforeAll(async () => {
      context = await contextFor(bundle);
    }, 120_000);

    const gameContext = (game: SampleGame): GameContext => {
      const found = context.games.get(game.folder);
      if (found === undefined) throw new Error(`no context for ${game.folder}`);
      return found;
    };

    /** A project other than the folder's (the game night's menu), with its own context. */
    interface Variant {
      project: Project;
      context: GameContext;
    }

    function validateTextFor(game: SampleGame, variant?: Variant) {
      return async (file: { language?: string; contents: unknown; path: string }) => {
        if (file.language !== 'mcfunction') return [];
        const source = utf8.decode(file.contents as Uint8Array).replace(/\n$/, '');
        const found = await context.mcfunction.check(source, {
          uri: `file:///msm/${file.path}`,
          projectIds: (variant?.context ?? gameContext(game)).checkerIds,
        });
        return found.map(
          (problem): Problem => ({
            severity: problem.severity,
            code: problem.code,
            message: `line ${problem.line + 1}: ${problem.message}`,
            file: file.path,
          }),
        );
      };
    }

    async function exportJar(
      game: SampleGame,
      factory: FabricContentJarOptions = { loadRuntimeJar: async () => stubRuntimeJar },
      variant?: Variant,
    ): Promise<Uint8Array> {
      const sink = createZipSink();
      const report = await runExport({
        project: variant?.project ?? (await expandGame(game, target)),
        registry,
        target,
        schemaIndex: context.schemaIndex,
        registries: (variant?.context ?? gameContext(game)).registries,
        exporter: createFabricContentJarExporter(factory),
        sink,
        readAsset: (namespace, path) => gameFs(game).readFile(`assets/${namespace}/${path}`),
        meta,
        validateText: validateTextFor(game, variant),
      });
      expect(report.problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
      expect(report.ok).toBe(true);
      return sink.finish();
    }

    /** The vanilla data pack as the app exports it. */
    async function exportDataPack(game: SampleGame, variant?: Variant) {
      const sink = createMemorySink();
      const report = await runExport({
        project: variant?.project ?? (await expandGame(game, target)),
        registry,
        target,
        schemaIndex: context.schemaIndex,
        registries: (variant?.context ?? gameContext(game)).registries,
        exporter: dataPackExporter,
        sink,
        readAsset: (namespace, path) => gameFs(game).readFile(`assets/${namespace}/${path}`),
        meta,
        validateText: validateTextFor(game, variant),
      });
      return { report, files: sink.files() };
    }

    describe.each(GAMES.map((game) => [game.folder, game] as const))('%s', (_folder, game) => {
      it('validates every element with zero problems', async () => {
        // Element data is written in the current formats: on an older target (one that converts
        // its lowered files, ADR 0158 A5) the exported files, checked below, are its game's.
        if (bundle.target.convertLowered !== undefined) return;
        const problems: string[] = [];
        for (const element of elementsOf(await loadGame(game))) {
          const kind = registry.get(element.kind);
          if (kind === undefined) throw new Error(`unknown kind ${element.kind}`);
          const hidden = kind.hiddenPaths ?? [];
          const node = context.schemaIndex.resolveSchemaRef(kind.schema);
          for (const problem of validateJson(element.data, node, {
            registries: gameContext(game).registries,
          })) {
            if (
              hidden.some((path) => problem.path === path || problem.path.startsWith(`${path}/`))
            ) {
              continue;
            }
            problems.push(`${element.id} ${problem.path} ${problem.code}: ${problem.message}`);
          }
        }
        expect(problems).toEqual([]);
      });

      it('expands with no problems and passes every validator with nothing above info', async () => {
        const elements = elementsOf(await expandGame(game, target));
        const found = (
          await Promise.all(
            VALIDATORS.map((validator) =>
              validator.validate({ elements, target, registry: gameContext(game).registries }),
            ),
          )
        ).flat();
        // An older version without trades as data says so once for each part (ADR 0158 A7).
        expect(
          lessNotInThisVersion(found, elements, target).filter(
            (problem) =>
              problem.severity !== 'info' && !KNOWN_WARNINGS.has(`${game.folder} ${problem.code}`),
          ),
        ).toEqual([]);
      });

      it('exports the content jar with the round functions and no msm definitions', async () => {
        const files = unzipSync(await exportJar(game));
        const paths = Object.keys(files).sort();
        const fn = target.folders.data.function;
        for (const name of ROUND_FUNCTIONS) {
          expect(paths, name).toContain(
            `data/${game.namespace}/${fn}/msm_games/game/${game.game}/${name}.mcfunction`,
          );
        }
        expect(paths.some((path) => path.startsWith('msm/'))).toBe(false);
        const modJson = JSON.parse(utf8.decode(files['fabric.mod.json'] as Uint8Array)) as {
          id: string;
        };
        expect(modJson.id).toBe(game.namespace);
        expect(files[nestedRuntimePath(meta.msmVersion)]).toEqual(stubRuntimeJar);
      });

      it('exports the vanilla data pack with no problem above info', async () => {
        const { report, files } = await exportDataPack(game);
        expect(report.problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
        expect(report.ok).toBe(true);
        const paths = [...files.keys()];
        const fn = target.folders.data.function;
        for (const name of ROUND_FUNCTIONS) {
          expect(paths, name).toContain(
            `data/${game.namespace}/${fn}/msm_games/game/${game.game}/${name}.mcfunction`,
          );
        }
        expect(paths.some((path) => path.startsWith('msm/'))).toBe(false);
      });

      describe('content jar', () => {
        const hashFile = join(
          fixturesRoot,
          target.id,
          `sample-community-games-${game.folder}-jar.sha256`,
        );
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
              hashes.push(sha256(await exportJar(game)));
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
    });

    const runtimeJarPath = process.env.MSM_RUNTIME_JAR;
    const outDir = process.env.MSM_SAMPLE_COMMUNITY_GAMES_OUT;
    it.runIf(runtimeJarPath !== undefined && outDir !== undefined && bundle === selectedTarget())(
      'writes the content jars, the vanilla data packs and the packs as mods for the server checks',
      async () => {
        const fabric = target.fabric;
        if (fabric === undefined) throw new Error(`${target.id} has no Fabric facts`);
        const out = outDir as string;
        const runtimeJar = new Uint8Array(await readFile(runtimeJarPath as string));
        const runtimeVersion = jarModVersion(runtimeJar);
        await mkdir(out, { recursive: true });
        const facts = {
          expectBlocks: 0,
          expectItems: 0,
          fabricApi: fabric.api,
          java: target.java,
          loader: fabric.loader,
          minecraft: target.mcVersion,
          runtimeVersion,
        };
        await writeFile(join(out, 'fabric-facts.json'), `${JSON.stringify(facts, null, 2)}\n`);
        const packs: JsonRecord[] = [];
        const lines: string[] = [];
        /** Writes `<name>.jar` (the content jar) and `<name>_pack.jar`; returns the data pack. */
        const writeJars = async (game: SampleGame, name: string, variant?: Variant) => {
          const jar = await exportJar(
            game,
            { loadRuntimeJar: async () => runtimeJar, runtimeVersion },
            variant,
          );
          expect(unzipSync(jar)[nestedRuntimePath(runtimeVersion)]).toEqual(runtimeJar);
          await writeFile(join(out, `${name}.jar`), jar);
          const { report, files } = await exportDataPack(game, variant);
          expect(report.problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
          expect(report.ok).toBe(true);
          // The data pack as a Fabric mod of its own, for the parity GameTests: the GameTest
          // server makes its own world, so a world's datapacks folder is not read.
          const modFiles: Record<string, Uint8Array> = {
            'fabric.mod.json': utf8.encode(
              `${JSON.stringify(
                {
                  schemaVersion: 1,
                  id: `${name}_pack`,
                  version: '1.0.0',
                  name: `${game.projectName}${variant === undefined ? '' : ', chosen by the menu'} (vanilla data pack)`,
                  description:
                    "The fixture's vanilla data pack as a mod, for the parity GameTests (B736).",
                  environment: '*',
                  depends: { fabricloader: '*', minecraft: '*' },
                },
                null,
                2,
              )}\n`,
            ),
          };
          for (const [path, bytes] of files) {
            if (path.startsWith('data/')) modFiles[path] = bytes;
          }
          await writeFile(
            join(out, `${name}_pack.jar`),
            zipSync(modFiles, { mtime: new Date(1980, 0, 1) }),
          );
          return files;
        };
        for (const game of GAMES) {
          const files = await writeJars(game, game.namespace);
          // The vanilla data pack, as the app exports it, for vanilla-packs.ts.
          const zip = createZipSink();
          for (const [path, bytes] of files) await zip.writeFile(path, bytes);
          await writeFile(join(out, `${game.namespace}.zip`), zip.finish());
          packs.push({
            zip: `${game.namespace}.zip`,
            source: `fixtures/sample-community-games/${game.folder}`,
            mod: false,
            leftOut: 0,
            skippedFunctions: [],
          });
          lines.push(`${game.folder} ${game.namespace} ${game.tests}`);
        }
        // The game night once more with its main lobby chosen by the menu (B891): a main lobby
        // has one way to choose, so the menu's parity test plays this copy, in its own run
        // (variants.txt: folder, jar name, test prefix). Not a fixture folder of its own.
        const night = GAMES.find((game) => game.build === gameNightBundle) as SampleGame;
        const loaded = await loadGame(night);
        for (const element of elementsOf(loaded)) {
          if (element.kind === 'msm:main_lobby') (element.data as JsonRecord).choose = 'menu';
        }
        const expansion = await expandProject(loaded, PLUGINS, target);
        expect(expansion.problems).toEqual([]);
        await writeJars(night, `${night.namespace}_menu`, {
          project: expansion.project,
          context: gameContextOf(expansion.project, context.vanilla),
        });
        await writeFile(
          join(out, 'variants.txt'),
          `${night.folder}-menu ${night.namespace}_menu menu_night\n`,
        );
        await writeFile(
          join(out, 'packs.json'),
          `${JSON.stringify({ minecraft: target.mcVersion, packs }, null, 2)}\n`,
        );
        await writeFile(join(out, 'games.txt'), `${lines.join('\n')}\n`);
      },
      240_000,
    );

    // The Paper plugins of the nineteen games and the menu variant (B790), with the just-built
    // Paper runtime (`MSM_PAPER_RUNTIME_JAR`, engine-paper/build/libs), for the Paper server
    // checks of `tools/run-paper-server` (one suite a game, named by its folder). Every game
    // exports whole with nothing above info (B786); its suite's name is its folder's.
    const paperRuntimeJarPath = process.env.MSM_PAPER_RUNTIME_JAR;
    it.runIf(
      paperRuntimeJarPath !== undefined && outDir !== undefined && bundle === selectedTarget(),
    )(
      'writes the Paper plugin jars and paper-facts.json for the Paper server checks',
      async () => {
        const paper = target.paper;
        if (paper === undefined) throw new Error(`${target.id} has no Paper facts`);
        const out = outDir as string;
        const runtimeJar = new Uint8Array(await readFile(paperRuntimeJarPath as string));
        await mkdir(out, { recursive: true });
        const suites: { suite: string; mod: string; jar: string }[] = [];
        const writePaper = async (
          game: SampleGame,
          suite: string,
          name: string,
          variant?: Variant,
        ) => {
          const project = variant?.project ?? (await expandGame(game, target));
          const sink = createZipSink();
          const report = await runExport({
            project,
            registry,
            target,
            schemaIndex: context.schemaIndex,
            registries: (variant?.context ?? gameContext(game)).registries,
            exporter: createPaperPluginExporter({
              loadPaperRuntimeJar: async () => runtimeJar,
              modOnly: modOnlyIdsOf(projectIds(project)),
            }),
            sink,
            readAsset: (namespace, path) => gameFs(game).readFile(`assets/${namespace}/${path}`),
            meta,
            validateText: validateTextFor(game, variant),
          });
          expect(report.problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
          expect(report.ok).toBe(true);
          const jar = sink.finish();
          const entries = unzipSync(jar);
          const index = JSON.parse(utf8.decode(entries[PAPER_INDEX_PATH] as Uint8Array)) as {
            mod: string;
          };
          expect(index.mod).toBe(game.namespace);
          // Every class of the runtime is carried.
          for (const path of Object.keys(unzipSync(runtimeJar))) {
            if (path.endsWith('.class')) expect(entries[path], path).toBeDefined();
          }
          const file = `${name}-paper.jar`;
          await writeFile(join(out, file), jar);
          suites.push({ suite, mod: index.mod, jar: file });
        };
        for (const game of GAMES) await writePaper(game, game.folder, game.namespace);
        const night = GAMES.find((game) => game.build === gameNightBundle) as SampleGame;
        const loaded = await loadGame(night);
        for (const element of elementsOf(loaded)) {
          if (element.kind === 'msm:main_lobby') (element.data as JsonRecord).choose = 'menu';
        }
        const expansion = await expandProject(loaded, PLUGINS, target);
        expect(expansion.problems).toEqual([]);
        await writePaper(night, `${night.folder}-menu`, `${night.namespace}_menu`, {
          project: expansion.project,
          context: gameContextOf(expansion.project, context.vanilla),
        });
        const facts = {
          api: paper.api,
          build: paper.minBuild,
          games: suites,
          minecraft: target.mcVersion,
          sha256: paper.sha256,
        };
        await writeFile(join(out, 'paper-facts.json'), `${JSON.stringify(facts, null, 2)}\n`);
        await writeFile(
          join(out, 'paper-games.txt'),
          `${suites.map((entry) => `${entry.suite} ${entry.mod} ${entry.jar}`).join('\n')}\n`,
        );
      },
      240_000,
    );
  },
);
