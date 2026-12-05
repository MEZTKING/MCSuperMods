/**
 * The mechanic `loot_refill` of `msm:game` (ADR 0132 D2; B746, the B740 spike's K27): chests
 * emptied and filled again from loot tables when a round starts and, with `every_seconds`, again
 * and again while it is played. Each chest gets `data merge block <pos> {Items:[],LootTable:"<table>"}`:
 * it empties at once and rolls its loot when it is first opened (or broken), in scattered slots
 * as vanilla's chests do (K27; `loot replace` packs the first slots).
 *
 * A refill needs the chest's chunk loaded (K27, GL20: in an unloaded chunk the line fails). Each
 * line is guarded by `execute if loaded`, and with `keep_loaded` the chunks of the chests are
 * forceloaded in the game's dimension while a round is played (from its start, before the first
 * refill: B880's K43 placed a template in a chunk forceloaded the same tick), so a refill reaches
 * chests nobody is near. The round hands them back when it ends or is stopped (B883, ADR 0132
 * D11: `forceload remove`); a world that forceloaded them at every load before B883 keeps those
 * until a round of the game ends.
 *
 * The refill during a round runs on a `schedule` (K27: `schedule function <f> <n>t` ran on
 * time): each time it runs while the round is played it refills, tells everyone, and schedules
 * itself again; a round that ended stops it, and the next round's start replaces any schedule
 * still waiting (`schedule` replaces by default).
 *
 * `areas` (every chest in an `msm:area`) are kept in the data but not lowered yet: the area's box
 * is not known to a game's lowering and its chests are not listed (the check says so).
 *
 * Functions under `<ns>:msm_games/game/<path>/loot_refill/`: `fill` (every chest), `start` (hook
 * `started`; the forceloads first), `again` and `round` (the timed refill), `hand_back` (hooks
 * `ended`, `stopped`: the forceloads removed).
 */
import type { Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { blockPos, isRecord } from '../../shared-functions';
import type { MechanicLowering } from './index';
import { addGameIds, IdList, type MechanicIds, mechanicBuild, namesOf } from './kill-pair';

/**
 * Whether the Game Studio offers `loot_refill` and its lowering is real (B746). While it was
 * `false`, a game that had it lowered nothing for it and its check reported one info problem.
 */
export const LOOT_REFILL_LISTED = true;

/** The most chests a `loot_refill` mechanic lists (the schema's `@ 1..1024`). */
export const MAX_LOOT_CHESTS = 1024;

/** The most chunks the check lets `keep_loaded` forceload before it warns. */
export const MAX_KEPT_CHUNKS = 256;

const TABLE = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;

const isPos = (value: Json | undefined): boolean =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every((n) => typeof n === 'number' && Number.isFinite(n));

/** One chest a refill fills. */
export interface LootChest {
  readonly at: readonly [number, number, number];
  readonly lootTable: string;
}

/** The settings of a `loot_refill` mechanic. */
export interface LootRefillSettings {
  /** The chests by place (a chest without a place or a table is left out; the schema says so). */
  readonly chests: readonly LootChest[];
  /** How often they are filled again during a round, in seconds; absent: only at the start. */
  readonly every?: number;
  readonly keepLoaded: boolean;
}

/** Reads a `loot_refill` mechanic. */
export function readLootRefill(mechanic: JsonObject): LootRefillSettings {
  const list: Json[] = Array.isArray(mechanic.chests) ? mechanic.chests : [];
  const chests = list
    .filter(isRecord)
    .filter(
      (chest) =>
        isPos(chest.at) && typeof chest.loot_table === 'string' && TABLE.test(chest.loot_table),
    )
    .slice(0, MAX_LOOT_CHESTS)
    .map((chest) => ({ at: blockPos(chest.at), lootTable: chest.loot_table as string }));
  const every =
    typeof mechanic.every_seconds === 'number' && Number.isFinite(mechanic.every_seconds)
      ? Math.min(3600, Math.max(10, Math.trunc(mechanic.every_seconds)))
      : undefined;
  return {
    chests,
    ...(every === undefined ? {} : { every }),
    keepLoaded: mechanic.keep_loaded === true,
  };
}

/** The chunks the chests are in, `[x, z]` of each chunk's low corner block, in order, once each. */
export function chestChunks(chests: readonly LootChest[]): [number, number][] {
  const seen = new Map<string, [number, number]>();
  for (const { at } of chests) {
    const x = Math.floor(at[0] / 16) * 16;
    const z = Math.floor(at[2] / 16) * 16;
    const key = `${x},${z}`;
    if (!seen.has(key)) seen.set(key, [x, z]);
  }
  return [...seen.values()].sort(([ax, az], [bx, bz]) => az - bz || ax - bx);
}

/** The block data a refill merges into a chest: empty, with its loot table to roll. */
export const refillData = (lootTable: string): string =>
  `{Items:[],LootTable:${JSON.stringify(lootTable)}}`;

/** Lowers the `loot_refill` mechanic. */
export const lowerLootRefill: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = mechanicBuild(context);
  const { game, names, form } = build;
  const { chests, every, keepLoaded } = readLootRefill(mechanic);
  if (chests.length === 0) return [];
  const inGame = (command: string): string =>
    form('in_run', { dimension: game.dimension, command });
  const fill = chests.map(({ at: [x, y, z], lootTable }) =>
    inGame(
      form('if_loaded_run', {
        x,
        y,
        z,
        command: form('data_merge_block', { x, y, z, block_data: refillData(lootTable) }),
      }),
    ),
  );
  const schedule =
    every === undefined
      ? []
      : [form('schedule_function', { function: names.fn('loot_refill/again'), ticks: every * 20 })];
  const chunks = keepLoaded ? chestChunks(chests) : [];
  const forceload = (formName: 'forceload_add' | 'forceload_remove'): string[] =>
    chunks.map(([x, z]) => inGame(form(formName, { x1: x, z1: z, x2: x, z2: z })));
  const files: OutputFile[] = [
    build.file('loot_refill/fill', fill),
    build.file('loot_refill/start', [
      ...forceload('forceload_add'),
      build.run('loot_refill/fill'),
      ...schedule,
    ]),
    build.hookFile('started', [names.fn('loot_refill/start')]),
  ];
  if (every !== undefined) {
    files.push(
      build.file('loot_refill/again', [build.ifPlaying(build.run('loot_refill/round'))]),
      build.file('loot_refill/round', [
        build.run('loot_refill/fill'),
        build.say(`@a[tag=${names.tag('player')}]`, 'The chests are filled again.'),
        ...schedule,
      ]),
    );
  }
  if (keepLoaded) {
    files.push(
      build.file('loot_refill/hand_back', forceload('forceload_remove')),
      build.hookFile('ended', [names.fn('loot_refill/hand_back')]),
      build.hookFile('stopped', [names.fn('loot_refill/hand_back')]),
    );
  }
  return files;
};

/** The ids the `loot_refill` mechanic writes, for `gamesGeneratedIds`. */
export const lootRefillGeneratedIds: MechanicIds = (mechanic, element) => {
  const { chests, every, keepLoaded } = readLootRefill(mechanic);
  if (chests.length === 0) return {};
  const functions = ['fill', 'start'];
  if (every !== undefined) functions.push('again', 'round');
  if (keepLoaded) functions.push('hand_back');
  return addGameIds(
    new IdList(),
    namesOf(element),
    functions.map((name) => `loot_refill/${name}`),
    keepLoaded ? ['started', 'ended', 'stopped'] : ['started'],
  ).done();
};
