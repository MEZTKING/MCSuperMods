/**
 * A round hands the world back (ADR 0132 D11, E11; B883, the B880 spike's K46): each of the twelve
 * built games (`fixtures/sample-community-games`, their games-plugin elements as the starters made
 * them) played in Try it's function engine with practice players, once to its end and once
 * stopped: the state after the round equals the state before it (the border, the game rules, most
 * health and the other attributes, effects, display slots), with the world's rules set to values
 * of their own first so a round must put back what it found. Spawn points a round set go to the
 * lobby's spawn, a shop's traders are gone; a game's `keeps` leaves those as the round made them.
 * The kept chunks are read from the lowered files (Try it's area is always loaded): every chunk a
 * round forceloads it lets go of. Every hand-back line is checked offline on both targets.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Element, Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { defaultFunctionUri } from '@msm/schemas/mcfunction';
import { builtInTargets } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { GAMES_KIND_IDS, gamesGeneratedIds, gamesKinds } from '../../src/index';
import { ENDING_SECONDS } from '../../src/lowering/game/names';
import { projectIdsOf, textOf, toolsFor } from '../pieces-support';
import { type Play, play, warmUp } from './mechanics/sim-support';

const REPO_ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));
const FIXTURES = join(REPO_ROOT, 'fixtures', 'sample-community-games');

/** Every JSON file under `dir`. */
function jsonFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return jsonFiles(path);
    return name.endsWith('.json') ? [path] : [];
  });
}

/** A built game: its folder and the games-plugin elements of its project. */
interface BuiltGame {
  readonly folder: string;
  readonly game: Element;
  readonly elements: readonly Element[];
}

const KINDS = new Set<string>(GAMES_KIND_IDS);
/** Projects of several games behind a main lobby, played by `test/main-lobby/` instead (B891). */
const SEVERAL_GAMES = new Set(['game-night']);

const BUILT: readonly BuiltGame[] = readdirSync(FIXTURES)
  .filter((name) => statSync(join(FIXTURES, name)).isDirectory() && !SEVERAL_GAMES.has(name))
  .sort()
  .map((folder) => {
    const elements = jsonFiles(join(FIXTURES, folder, 'content'))
      .map((path) => JSON.parse(readFileSync(path, 'utf8')) as Element)
      .filter((one) => KINDS.has(one.kind));
    const game = elements.find((one) => one.kind === 'msm:game');
    if (game === undefined) throw new Error(`no game in ${folder}`);
    return { folder, game, elements };
  });

const dataOf = (one: Element): JsonObject => one.data as JsonObject;
const pathOf = (one: Element): string => one.id.slice(one.id.indexOf(':') + 1);
const nsOf = (one: Element): string => one.id.slice(0, one.id.indexOf(':'));
const withData = (one: Element, extra: Record<string, Json>): Element => ({
  ...one,
  data: { ...dataOf(one), ...extra },
});

/** The value each boolean game rule the twelve games turn has in a new world. */
const WORLD_RULES: Readonly<Record<string, boolean>> = Object.freeze({
  block_drops: true,
  immediate_respawn: false,
  keep_inventory: false,
  natural_health_regeneration: true,
  pvp: true,
  show_advancement_messages: true,
  show_death_messages: true,
});

/** The lowered files of a game's elements on a target. */
async function loweredOf(elements: readonly Element[], index = 0): Promise<OutputFile[]> {
  const bundle = builtInTargets[index];
  if (bundle === undefined) throw new Error('no target');
  const files: OutputFile[] = [];
  for (const one of elements) {
    const kind = gamesKinds.find((entry) => entry.id === one.kind);
    if (kind === undefined) throw new Error(`no kind ${one.kind}`);
    files.push(...(await kind.lower(one, bundle.target)));
  }
  return files;
}

const functionText = (files: readonly OutputFile[]): string =>
  files
    .filter((file) => file.language === 'mcfunction')
    .map(textOf)
    .join('\n');

/** The boolean game rules a game's lowered files set. */
function rulesOf(files: readonly OutputFile[]): string[] {
  const rules = new Set<string>();
  for (const m of functionText(files).matchAll(/gamerule (\w+) (?:true|false)/g))
    rules.add(m[1] as string);
  return [...rules].sort();
}

/** The parts of Try it's command state these tests read. */
interface WorldState {
  readonly display: ReadonlyMap<string, string>;
  readonly spawnPoints: ReadonlyMap<string, { readonly pos: Json }>;
  readonly effects: ReadonlyMap<string, ReadonlyMap<string, { readonly until: number }>>;
  readonly games: {
    readonly border: {
      readonly centre: { readonly x: number; readonly z: number };
      readonly to: number;
      readonly damage: number;
      readonly buffer: number;
      readonly warningDistance: number;
      readonly warningTime: number;
    };
    readonly gameRules: ReadonlyMap<string, boolean | number>;
    readonly things: ReadonlyMap<number, { readonly type: string; readonly data: JsonObject }>;
    attribute(holder: string, id: string): number | undefined;
  };
}

const stateOf = (world: Play): WorldState => world.source.functions.state as unknown as WorldState;

const PLAYERS = ['Alex', 'Sam', 'Kim', 'Lee'] as const;
const ATTRIBUTES = ['minecraft:max_health', 'minecraft:movement_speed', 'minecraft:jump_strength'];

/** What a round must hand back, read from Try it's state. */
function snapshot(world: Play): Json {
  const state = stateOf(world);
  const { border } = state.games;
  return {
    border: {
      centre: [border.centre.x, border.centre.z],
      size: border.to,
      damage: border.damage,
      buffer: border.buffer,
      warning: [border.warningDistance, border.warningTime],
    },
    rules: Object.fromEntries([...state.games.gameRules].sort(([a], [b]) => a.localeCompare(b))),
    display: Object.fromEntries([...state.display].sort(([a], [b]) => a.localeCompare(b))),
    players: Object.fromEntries(
      PLAYERS.map((who) => [
        who,
        {
          attributes: ATTRIBUTES.map((id) => state.games.attribute(who, id) ?? null),
          effects: [...(state.effects.get(who)?.keys() ?? [])].sort(),
        },
      ]),
    ),
  };
}

const STATE = (game: Element): [string, string] => [
  `#${pathOf(game)}.state`,
  `${nsOf(game)}.msm_game`,
];

/** The world near the games' arenas, with the area's corner where they are built. */
const CORNER = { x: -24, y: 90, z: -24 };

/**
 * Loads a game with its world's rules set and four practice players in its lobby. With `turned`,
 * each rule the round sets has the other value than a new world's first, so a round must put back
 * what it found, not vanilla's.
 */
async function ready(built: BuiltGame, game: Element = built.game, turned = false): Promise<Play> {
  const elements = built.elements.map((one) => (one.id === game.id ? game : one));
  const world = await play(elements, CORNER);
  world.source.practice.setUserAway(true);
  world.ticks(2);
  // The rules the game's round sets, as a world has them (the world setup's own are the world's).
  for (const rule of rulesOf(await loweredOf([game]))) {
    const value = WORLD_RULES[rule];
    if (value === undefined) throw new Error(`no world value for the rule ${rule}`);
    world.source.chat(
      // Since B890 every rule, the floor's and the checkpoints' too, goes back as found.
      `/gamerule ${rule} ${turned ? !value : value}`,
    );
  }
  const lobby = (dataOf(game).lobby as JsonObject | undefined)?.spawn as number[] | undefined;
  const [x, y, z] = lobby ?? [0, 101, 0];
  PLAYERS.forEach((who, i) => {
    world.act({ do: 'join', who, at: { pos: [(x as number) + i, y as number, z as number] } });
  });
  world.ticks(30);
  return world;
}

/** Starts a round and plays until it is under way. */
function startRound(world: Play, game: Element): void {
  const fn = `${nsOf(game)}:msm_games/game/${pathOf(game)}`;
  world.source.chat(`/function ${fn}/start`);
  const countdown = ((dataOf(game).round as JsonObject).countdown as number | undefined) ?? 10;
  world.ticks(countdown * 20 + 40);
}

const run = (world: Play, game: Element, name: string): void => {
  world.source.chat(`/function ${nsOf(game)}:msm_games/game/${pathOf(game)}/${name}`);
};

/**
 * The games whose round changes what {@link snapshot} reads while it is played (a border, game
 * rules, health under names, a head start's hold).
 */
const CHANGES: readonly string[] = Object.freeze([
  'bed-wars',
  'hide-and-seek',
  'lifesteal',
  'murder-mystery',
  'parkour',
  'sky-battles',
  'survival-games',
  'tnt-run',
  'uhc',
]);

/** The endless games whose `stop` empties the display slots they showed from the start (B903). */
const STOP_EMPTIES_SLOTS: readonly string[] = Object.freeze(['prison']);

const builtGame = (folder: string): BuiltGame => {
  const found = BUILT.find((one) => one.folder === folder);
  if (found === undefined) throw new Error(`no built game ${folder}`);
  return found;
};

beforeAll(async () => {
  await warmUp();
}, 120_000);

describe('the twelve built games hand the world back (B883)', () => {
  it("has the twelve and batch 3's six (B891)", () => {
    expect(BUILT.map((one) => one.folder)).toHaveLength(18);
  });

  it.each(BUILT.map((one) => [one.folder, one] as const))(
    '%s: the world after a round equals the world before it, ended and stopped',
    async (_folder, built) => {
      const world = await ready(built);
      const before = snapshot(world);
      startRound(world, built.game);
      expect(world.score(...STATE(built.game))).not.toBe(0);
      // A game whose round changes the world changes this snapshot while it is played.
      if (CHANGES.includes(built.folder)) expect(snapshot(world)).not.toEqual(before);
      run(world, built.game, 'end');
      world.ticks((ENDING_SECONDS + 2) * 20);
      expect(snapshot(world)).toEqual(before);
      startRound(world, built.game);
      run(world, built.game, 'stop');
      world.ticks(2);
      // An endless game that shows scores plays from the world's start, so `before` shows them;
      // its `stop` empties those slots (B903).
      expect(snapshot(world)).toEqual(
        STOP_EMPTIES_SLOTS.includes(built.folder)
          ? { ...(before as JsonObject), display: {} }
          : before,
      );
      // A world whose rules are not a new world's gets its own back.
      const turned = await ready(built, built.game, true);
      const own = snapshot(turned);
      startRound(turned, built.game);
      run(turned, built.game, 'end');
      turned.ticks((ENDING_SECONDS + 2) * 20);
      expect(snapshot(turned)).toEqual(own);
    },
    60_000,
  );

  it('Bed wars: spawn points go to the lobby and the traders go; kept with keeps', async () => {
    const built = builtGame('bed-wars');
    const traders = (world: Play): number =>
      [...stateOf(world).games.things.values()].filter((one) => one.type === 'minecraft:villager')
        .length;
    const spawns = (world: Play): Json[] =>
      PLAYERS.map((who) => stateOf(world).spawnPoints.get(who)?.pos ?? null);
    const world = await ready(built);
    startRound(world, built.game);
    expect(traders(world)).toBe(4);
    const inRound = spawns(world);
    run(world, built.game, 'stop');
    world.ticks(2);
    expect(traders(world)).toBe(0);
    const after = spawns(world);
    expect(new Set(after.map((pos) => JSON.stringify(pos))).size).toBe(1);
    expect(after).not.toEqual(inRound);

    const keeping = withData(built.game, { keeps: ['spawn_points', 'summoned'] });
    const kept = await ready(built, keeping);
    startRound(kept, keeping);
    const keptInRound = spawns(kept);
    run(kept, keeping, 'stop');
    kept.ticks(2);
    expect(traders(kept)).toBe(4);
    expect(spawns(kept)).toEqual(keptInRound);
  }, 60_000);

  it("Prison: stop hands back the rank and the money's display slots; kept with keeps (B903)", async () => {
    const built = builtGame('prison');
    const display = (world: Play): Json => (snapshot(world) as { display: Json }).display;
    const world = await ready(built);
    startRound(world, built.game);
    expect(Object.keys(display(world) as JsonObject)).toEqual(['below_name', 'sidebar']);
    run(world, built.game, 'stop');
    world.ticks(2);
    expect(display(world)).toEqual({});

    const keeping = withData(built.game, { keeps: ['display_slots'] });
    const kept = await ready(built, keeping);
    startRound(kept, keeping);
    const shown = display(kept);
    run(kept, keeping, 'stop');
    kept.ticks(2);
    expect(display(kept)).toEqual(shown);
  }, 60_000);

  it('UHC and Sky battles: kept display slots and a kept border stay as the round left them', async () => {
    const uhc = builtGame('uhc');
    const slots = withData(uhc.game, { keeps: ['display_slots'] });
    const world = await ready(uhc, slots);
    startRound(world, slots);
    const shown = snapshot(world) as { display: Json };
    run(world, slots, 'stop');
    world.ticks(2);
    expect((snapshot(world) as { display: Json }).display).toEqual(shown.display);
    expect(Object.keys(shown.display as JsonObject)).toEqual(['below_name', 'list']);

    const sky = builtGame('sky-battles');
    const border = withData(sky.game, { keeps: ['border'] });
    const kept = await ready(sky, border);
    startRound(kept, border);
    run(kept, border, 'stop');
    kept.ticks(2);
    const size = (
      (dataOf(border).mechanics as JsonObject[]).find((one) => one.type === 'border') as JsonObject
    ).size;
    expect(stateOf(kept).games.border.to).toBe(size);
  }, 60_000);

  it('every chunk a round forceloads it lets go of when it ends (kept chunks)', async () => {
    let forced = 0;
    for (const built of BUILT) {
      const files = await loweredOf([built.game]);
      // A chunk let go of in the function that loaded it (an island placed in one tick, K43)
      // is not kept, so only the others must be let go of by hand_back.
      const added = files
        .filter((file) => file.path.endsWith('.mcfunction'))
        .flatMap((file) => {
          const text = textOf(file);
          const adds = [...text.matchAll(/forceload add (\S+ \S+ \S+ \S+)/g)].map((m) => m[1]);
          const gone = new Set(
            [...text.matchAll(/forceload remove (\S+ \S+ \S+ \S+)/g)].map((m) => m[1]),
          );
          return file.path.includes('/hand_back') ? [] : adds.filter((box) => !gone.has(box));
        });
      const removed = files
        .filter((file) => file.path.includes('/hand_back'))
        .flatMap((file) => [...textOf(file).matchAll(/forceload remove (\S+ \S+ \S+ \S+)/g)])
        .map((m) => m[1]);
      expect(removed.sort(), built.folder).toEqual(added.sort());
      forced += added.length;
    }
    expect(forced).toBeGreaterThan(0);
  });

  it.each(
    builtInTargets
      .map((bundle, index) => [bundle.target.id, index] as const)
      // The twelve games' kill pairs and menus need the target's data forms (ADR 0132).
      .filter(([, index]) => builtInTargets[index]?.target.dataForms !== undefined),
  )(
    'every line of the twelve rounds and their hand-backs passes the checker on %s',
    async (_id, index) => {
      const bundle = builtInTargets[index];
      if (bundle === undefined) throw new Error('no target');
      const tools = await toolsFor(bundle);
      const folders = bundle.target.folders.data;
      const found: string[] = [];
      let lines = 0;
      for (const built of BUILT) {
        const files = await loweredOf(built.elements, index);
        const extra: Record<string, string[]> = {};
        for (const [category, ids] of Object.entries(gamesGeneratedIds(built.game)))
          extra[category] = [...ids];
        const projectIds = projectIdsOf(files, folders, extra);
        const root = `/function/msm_games/game/${pathOf(built.game)}/`;
        for (const file of files) {
          if (file.language !== 'mcfunction' || !file.path.includes(root)) continue;
          const text = textOf(file);
          if (!/hand_back|found_|queued|between_rounds|watching,gamemode/.test(text + file.path))
            continue;
          const match = /^data\/([^/]+)\/[^/]+\/(.+)\.mcfunction$/.exec(file.path);
          const [, namespace, path] = match as unknown as [string, string, string];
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
      }
      expect(found).toEqual([]);
      expect(lines).toBeGreaterThan(200);
    },
    240_000,
  );
});
