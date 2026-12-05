/**
 * Batch 3's game type Prison (ADR 0132 D12; plan `docs/PLAN-game-studio.md` B888): listed as a
 * data pack starter with the catalogue's kind of game and player counts, asking for a name and
 * whether to use MSM's mod as well; one endless `msm:game` in its yard of vanilla blocks whose
 * places agree with the game's: each mine's box is a pit whose inside the yard leaves empty, its
 * exit on the strip in front of it, the sell area over the emerald pad, the free spot on the gold
 * pad outside the wall; three mines of rising worth for rising ranks; four ranks with prices that
 * rise; the mod form adds two commands and a HUD line and nothing else; an example with the
 * starter's id; and the card follows the pixel rules (`checkArtRules`) and equals its golden PNG
 * in `fixtures/art/community-games-prison/` (`UPDATE_GOLDENS=1`). Validation and export with the
 * real plugins on both targets (zero problems above info) live in
 * `packages/exporters/test/library.test.ts`, which also pins the `examples/games/` mirror; the
 * round played to a win is the app's round script.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  BundleContext,
  ContentBundle,
  ContentBundleElement,
  Json,
  JsonObject,
} from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  COMMUNITY_GAMES_PRISON_ART,
  COMMUNITY_GAMES_PRISON_ART_IDS,
  communityGamePrisonArtPixels,
  communityGamePrisonArtPng,
} from '../src/art/recipes/community-games-prison';
import { PRISON_FLOOR_Y, PRISON_MINE_DEPTH, PRISON_MINE_SIDE } from '../src/content/arenas-prison';
import { communityGamesPrisonExamples } from '../src/examples/community-games-prison';
import { checkArtRules, DEFAULT_COLOUR, libraryStarters } from '../src/index';
import {
  PRISON_MINES,
  PRISON_PRICES,
  PRISON_RANKS,
  prisonBundle,
  prisonStarter,
} from '../src/starters/games/prison';

const here = dirname(fileURLToPath(import.meta.url));
const goldens = join(here, 'fixtures', 'art', 'community-games-prison');
const update = process.env.UPDATE_GOLDENS === '1';

type Pos = [number, number, number];

const run = (
  values: Record<string, Json> = {},
  bundle = builtInTargets[0] as (typeof builtInTargets)[number],
): ContentBundle =>
  prisonBundle({
    namespace: 'demo',
    projectName: 'Demo',
    target: bundle.target,
    values,
  } as BundleContext);

const ofKind = (bundle: ContentBundle, kind: string): ContentBundleElement[] =>
  bundle.elements.filter((entry) => entry.kind === kind);
const only = (bundle: ContentBundle, kind: string): JsonObject => {
  const list = ofKind(bundle, kind);
  expect(list, kind).toHaveLength(1);
  return (list[0] as ContentBundleElement).data as JsonObject;
};
const find = (bundle: ContentBundle, id: string): JsonObject => {
  const found = bundle.elements.find((entry) => entry.id === id);
  if (found === undefined) throw new Error(`no ${id}`);
  return found.data as JsonObject;
};
const mechanic = (game: JsonObject, type: string): JsonObject => {
  const found = (game.mechanics as JsonObject[]).find((entry) => entry.type === type);
  if (found === undefined) throw new Error(`no mechanic ${type}`);
  return found;
};

/** The block state name at a world position of a template placed with its corner at `corner`. */
function blockAt(template: JsonObject, corner: Pos, at: Pos): string | undefined {
  const palette = template.palette as string[];
  const blocks = template.blocks as [number, number, number, number][];
  const [x, y, z] = [at[0] - corner[0], at[1] - corner[1], at[2] - corner[2]];
  const cell = blocks.find(([bx, by, bz]) => bx === x && by === y && bz === z);
  return cell === undefined ? undefined : palette[cell[3]];
}

function* inBox(box: { from: Json; to: Json }): Generator<Pos> {
  const [a, b] = [box.from as Pos, box.to as Pos];
  for (let x = Math.min(a[0], b[0]); x <= Math.max(a[0], b[0]); x += 1)
    for (let y = Math.min(a[1], b[1]); y <= Math.max(a[1], b[1]); y += 1)
      for (let z = Math.min(a[2], b[2]); z <= Math.max(a[2], b[2]); z += 1) yield [x, y, z];
}

describe('the Prison starter', () => {
  it('is listed, an economy game of 1 to 50, asking the name and the mod question', () => {
    expect(prisonStarter.listed).toBe(true);
    const made = libraryStarters.find((one) => one.id === 'prison');
    expect(made?.game).toEqual({ category: 'economy', players: [1, 50] });
    expect(made?.layers).toEqual(['datapack']);
    expect(prisonStarter.parameters?.map((one) => [one.id, one.type, one.default])).toEqual([
      ['game_name', 'string', 'Prison'],
      ['use_mod', 'boolean', false],
    ]);
    // The mod form's kinds are probed, so the starter says it may need them.
    expect(made?.requiresKinds).toEqual(
      expect.arrayContaining(['msm:command', 'msm:hud', 'msm:mod', 'msm:game']),
    );
  });

  it('builds one endless game with unique ids on both targets, plain data pack kinds', () => {
    for (const target of builtInTargets) {
      const bundle = run({}, target);
      const ids = bundle.elements.map((entry) => entry.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(bundle.assets).toEqual([]);
      const game = only(bundle, 'msm:game');
      expect(game.type).toBe('prison');
      expect(game.round).toEqual({
        kind: 'endless',
        start: 'world_start',
        countdown: 0,
        win: [],
        after: 'stay',
      });
      for (const entry of bundle.elements) {
        expect(entry.kind, entry.id).toMatch(
          /^(minecraft:(pack_mcmeta|structure_template)|msm:(game|kit|world_setup|area|objective))$/,
        );
      }
      const setup = only(bundle, 'msm:world_setup');
      expect(setup.game_rules).toEqual({
        spawn_monsters: false,
        keep_inventory: true,
        show_advancement_messages: false,
      });
      expect(setup.game_mode).toBe('survival');
    }
  });

  it('sinks each mine as a pit the yard leaves empty, its exit on the strip before it', () => {
    const bundle = run();
    const game = only(bundle, 'msm:game');
    const yard = find(bundle, 'demo:prison/yard');
    const corner = (only(bundle, 'msm:world_setup').start as JsonObject).at as Pos;
    const mines = mechanic(game, 'mines').mines as JsonObject[];
    expect(mines.map((one) => [one.name, one.least_rank])).toEqual([
      ['Mine A', undefined],
      ['Mine B', 'b'],
      ['Mine C', 'c'],
    ]);
    for (const mine of mines) {
      const area = find(bundle, mine.area as string);
      let cells = 0;
      for (const at of inBox(area as { from: Json; to: Json })) {
        expect(blockAt(yard, corner, at), `${mine.name} ${at}`).toBeUndefined();
        cells += 1;
      }
      expect(cells).toBe(PRISON_MINE_SIDE * PRISON_MINE_SIDE * PRISON_MINE_DEPTH);
      // The top is level with the yard's floor; the bottom and walls are stone bricks.
      const [x0, y0, z0] = area.from as Pos;
      expect((area.to as Pos)[1]).toBe(PRISON_FLOOR_Y);
      expect(blockAt(yard, corner, [x0, y0 - 1, z0])).toBe('minecraft:stone_bricks');
      expect(blockAt(yard, corner, [x0 + 1, y0, z0 - 1])).toBe('minecraft:stone_bricks');
      // The exit stands on concrete, one above the floor, outside the pit.
      const [ex, ey, ez] = mine.exit as Pos;
      expect(ey).toBe(PRISON_FLOOR_Y + 1);
      expect(blockAt(yard, corner, [ex, ey - 1, ez])).toMatch(/_concrete$/);
      expect(mine.refill_share).toBe(50);
      // A ladder leads out of the pit.
      const ladders = [...inBox({ from: [x0 - 1, y0, z0], to: [x0 - 1, PRISON_FLOOR_Y, z0 + 7] })]
        .map((at) => blockAt(yard, corner, at))
        .filter((state) => state?.startsWith('minecraft:ladder'));
      expect(ladders).toHaveLength(PRISON_MINE_DEPTH);
    }
    // Rising worth: each mine's blocks are worth more by weight than the one before.
    const price = new Map(PRISON_PRICES);
    const worth = PRISON_MINES.map(
      (one) =>
        one.blocks.reduce((sum, [block, weight]) => sum + (price.get(block) ?? 0) * weight, 0) /
        one.blocks.reduce((sum, [, weight]) => sum + weight, 0),
    );
    expect(worth).toEqual([...worth].sort((a, b) => a - b));
    // Every mine's block has a price.
    for (const one of PRISON_MINES)
      for (const [block] of one.blocks) expect(price.has(block)).toBe(true);
  });

  it('sells on the emerald pad and by trigger; ranks A, B, C and Free, the last free on gold', () => {
    const bundle = run();
    const game = only(bundle, 'msm:game');
    const yard = find(bundle, 'demo:prison/yard');
    const corner = (only(bundle, 'msm:world_setup').start as JsonObject).at as Pos;
    const selling = mechanic(game, 'selling');
    expect(selling).toMatchObject({
      money: 'demo:prison/money',
      ways: ['trigger', 'area'],
      area: 'demo:prison/sell',
      shows: ['sidebar'],
    });
    const sell = find(bundle, 'demo:prison/sell');
    const [sx, sy, sz] = sell.from as Pos;
    expect(blockAt(yard, corner, [sx, sy - 1, sz])).toBe('minecraft:emerald_block');
    const ranks = mechanic(game, 'ranks');
    expect((ranks.ranks as JsonObject[]).map((one) => [one.id, one.price, one.kit])).toEqual([
      ['a', 0, undefined],
      ['b', 250, 'demo:prison/rank_b'],
      ['c', 1000, 'demo:prison/rank_c'],
      ['free', 4000, undefined],
    ]);
    expect(PRISON_RANKS.map((one) => one.price)).toEqual([0, 250, 1000, 4000]);
    expect(ranks.last).toBe('free');
    const [fx, fy, fz] = ranks.free_at as Pos;
    expect(blockAt(yard, corner, [fx, fy - 1, fz])).toBe('minecraft:gold_block');
    // Outside the wall: east of the yard's sell pad and mines.
    expect(fx).toBeGreaterThan((find(bundle, 'demo:prison/mine_c').to as Pos)[0]);
    expect(find(bundle, 'demo:prison/rank_b').items).toEqual([
      { item: 'minecraft:iron_pickaxe', count: 1 },
    ]);
    expect(mechanic(game, 'kit_on')).toEqual({ type: 'kit_on', start: 'demo:prison/pickaxe' });
    // The lobby stands on the yard's floor.
    const lobby = (game.lobby as JsonObject).spawn as Pos;
    expect(blockAt(yard, corner, [lobby[0], lobby[1] - 1, lobby[2]])).toBe(
      'minecraft:polished_andesite',
    );
    // It fits the headless round's area.
    const [w, h, d] = yard.size as Pos;
    expect(Math.max(w, d)).toBeLessThanOrEqual(48);
    expect(h).toBeLessThanOrEqual(32);
  });

  it('with the mod adds /sell, /rankup and money on the screen, and nothing else', () => {
    const plain = run();
    const modded = run({ use_mod: true });
    const extra = modded.elements.filter(
      (entry) => !plain.elements.some((one) => one.id === entry.id),
    );
    expect(extra.map((entry) => [entry.kind, entry.id]).sort()).toEqual([
      ['msm:command', 'demo:rankup'],
      ['msm:command', 'demo:sell'],
      ['msm:hud', 'demo:prison/money_hud'],
      ['msm:mod', 'demo:mod'],
    ]);
    expect(find(modded, 'demo:sell')).toEqual({
      format: 1,
      name: 'sell',
      function: 'demo:msm_games/game/prison/selling/by_trigger',
    });
    expect(find(modded, 'demo:rankup').function).toBe(
      'demo:msm_games/game/prison/ranks/by_trigger',
    );
    expect(find(modded, 'demo:prison/money_hud')).toMatchObject({
      value: { source: 'score', objective: 'demo.prison.money' },
      text: 'Money: {value}',
    });
  });
});

describe('the Prison example', () => {
  it('is the starter’s, named Stone Yard, without a pack element', () => {
    expect(communityGamesPrisonExamples.map((one) => [one.id, one.title])).toEqual([
      ['prison', 'Stone Yard'],
    ]);
    const [example] = communityGamesPrisonExamples;
    const bundle = example?.build({
      namespace: 'demo',
      projectName: 'Demo',
      target: (builtInTargets[0] as (typeof builtInTargets)[number]).target,
      values: {},
    } as BundleContext) as ContentBundle;
    expect(ofKind(bundle, 'minecraft:pack_mcmeta')).toEqual([]);
    expect(only(bundle, 'msm:game').name).toBe('Stone Yard');
    expect(ofKind(bundle, 'msm:command')).toEqual([]);
  });
});

describe('the Prison card', () => {
  it('follows the pixel rules as an item at its own and other colours, seeds and details', () => {
    expect(COMMUNITY_GAMES_PRISON_ART.map((one) => one.id)).toEqual([
      ...COMMUNITY_GAMES_PRISON_ART_IDS,
    ]);
    for (const info of COMMUNITY_GAMES_PRISON_ART) {
      const rules = { ...info, id: 'gem' as const };
      for (const colour of [
        undefined,
        DEFAULT_COLOUR,
        [228, 184, 56] as const,
        [60, 120, 200] as const,
      ]) {
        for (const seed of [0, 1, 7]) {
          for (const detail of ['smooth', 'normal', 'rough'] as const) {
            const pixels = communityGamePrisonArtPixels(info.id, {
              ...(colour === undefined ? {} : { colour: [...colour] as never }),
              seed,
              detail,
            });
            expect(checkArtRules(pixels, rules), `${info.id} ${colour} ${seed} ${detail}`).toEqual(
              [],
            );
          }
        }
      }
    }
  });

  it.each(COMMUNITY_GAMES_PRISON_ART_IDS.map((id) => [id]))('%s equals its golden PNG', (id) => {
    const png = communityGamePrisonArtPng(id);
    const file = join(goldens, `${id}.png`);
    if (update) {
      mkdirSync(goldens, { recursive: true });
      writeFileSync(file, png);
    }
    expect(Buffer.from(readFileSync(file)).equals(Buffer.from(png))).toBe(true);
  });
});
