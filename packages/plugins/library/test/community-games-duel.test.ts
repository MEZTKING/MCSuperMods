/**
 * Batch 3's game type Duels (ADR 0132; plan `docs/PLAN-game-studio.md` B885): listed as a data
 * pack starter for two (`battle`, 2 to 2), asking for a name, building one `msm:game` with its
 * arena of vanilla blocks, three kits and its world setup, whose places agree with the arena (the
 * two start spots on the pit's floor, the balcony behind its glass), the kit menu's kits are the
 * bundle's, the match is best of three, and the arena is put back on the starting hook; an example
 * with its starter's id; and the card follows the pixel rules (`checkArtRules`) and equals its
 * golden PNG in `fixtures/art/community-games-duel/` (`UPDATE_GOLDENS=1`). Validation and export
 * with the real plugins on both targets (nothing above info) live in
 * `packages/exporters/test/library.test.ts`, which also pins the `examples/games/` mirror; the
 * match played to its winner is the app's round script.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ContentBundle, ContentBundleElement, Json, JsonObject } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  COMMUNITY_GAMES_DUEL_ART,
  COMMUNITY_GAMES_DUEL_ART_IDS,
  communityGameDuelArtPixels,
  communityGameDuelArtPng,
} from '../src/art/recipes/community-games-duel';
import { checkArtRules } from '../src/art/rules';
import { DUEL_FLOOR_Y, DUEL_SIZE, duelArena } from '../src/content/arenas-duel';
import { communityGamesDuelExamples } from '../src/examples/index';
import plugin from '../src/index';
import { duelsBundle, duelsStarter } from '../src/starters/games/duels';

const here = dirname(fileURLToPath(import.meta.url));
const goldens = join(here, 'fixtures', 'art', 'community-games-duel');
const update = process.env.UPDATE_GOLDENS === '1';

type Pos = [number, number, number];

const run = (
  values: Record<string, Json> = {},
  bundle = builtInTargets[0] as (typeof builtInTargets)[number],
): ContentBundle =>
  duelsBundle({ namespace: 'demo', projectName: 'Demo', target: bundle.target, values });

const ofKind = (bundle: ContentBundle, kind: string): ContentBundleElement[] =>
  bundle.elements.filter((entry) => entry.kind === kind);
const only = (bundle: ContentBundle, kind: string): JsonObject => {
  const list = ofKind(bundle, kind);
  expect(list, kind).toHaveLength(1);
  return (list[0] as ContentBundleElement).data as JsonObject;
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

describe('the Duels starter (B885)', () => {
  it('is listed as a battle for two that plays without mods, asking for a name', () => {
    expect(duelsStarter.listed).toBe(true);
    const starter = (plugin.contributes.projectStarters ?? []).find((one) => one.id === 'duels');
    expect(starter?.game).toEqual({ category: 'battle', players: [2, 2] });
    expect(starter?.layers).toEqual(['datapack']);
    expect(duelsStarter.parameters?.map((one) => one.id)).toEqual(['game_name']);
  });

  it('builds one game of its type with its arena, three kits and its world, on both targets', () => {
    for (const target of builtInTargets) {
      const bundle = run({}, target);
      const ids = bundle.elements.map((entry) => entry.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(bundle.assets).toEqual([]);
      expect(only(bundle, 'msm:game').type).toBe('duels');
      expect(ofKind(bundle, 'minecraft:pack_mcmeta')).toHaveLength(1);
      expect(ofKind(bundle, 'msm:world_setup')).toHaveLength(1);
      expect(ofKind(bundle, 'minecraft:structure_template')).toHaveLength(1);
      expect(ofKind(bundle, 'msm:kit')).toHaveLength(3);
      for (const entry of bundle.elements) {
        expect(entry.kind, entry.id).toMatch(
          /^(minecraft:(pack_mcmeta|structure_template|function|tag\/function)|msm:(game|kit|world_setup))$/,
        );
      }
    }
  });

  it('plays a match of best of three, a kit chosen before each round, the sword by default', () => {
    const bundle = run();
    const game = only(bundle, 'msm:game');
    expect(game.players).toEqual({ min: 2, max: 2 });
    expect(game.round).toMatchObject({
      kind: 'rounds',
      start: 'enough_players',
      win: [
        { type: 'last_standing', by: 'players' },
        { type: 'timer_ends', winner: 'nobody' },
      ],
      after: 'next_round',
    });
    expect(mechanic(game, 'series')).toEqual({
      type: 'series',
      best_of: 3,
      by: 'players',
      seconds_between: 5,
      winner_stays: false,
    });
    const choice = mechanic(game, 'kit_choice');
    const kits = ofKind(bundle, 'msm:kit').map((entry) => entry.id);
    expect((choice.kits as JsonObject[]).map((one) => [one.kit, one.name])).toEqual([
      ['demo:duels/sword_kit', 'Sword'],
      ['demo:duels/bow_kit', 'Bow'],
      ['demo:duels/axe_kit', 'Axe'],
    ]);
    for (const offer of choice.kits as JsonObject[]) expect(kits).toContain(offer.kit);
    expect(choice).toMatchObject({
      when: 'each_round',
      default_kit: 'demo:duels/sword_kit',
      choose_seconds: 10,
    });
    expect(mechanic(game, 'elimination')).toMatchObject({ lives: 1, out: 'spectate' });
  });

  it('puts both players on the pit floor and the lobby on the balcony, behind glass', () => {
    const bundle = run();
    const game = only(bundle, 'msm:game');
    const template = only(bundle, 'minecraft:structure_template');
    const arena = duelArena();
    expect(DUEL_SIZE[0]).toBeLessThanOrEqual(48);
    expect(DUEL_SIZE[2]).toBeLessThanOrEqual(48);
    // Every block is set, air too, so placing it again puts it back.
    expect((template.blocks as unknown[]).length).toBe(DUEL_SIZE[0] * DUEL_SIZE[1] * DUEL_SIZE[2]);
    const spots = (mechanic(game, 'start_spots').spots as JsonObject[]).map((one) => one.at as Pos);
    expect(spots).toEqual(arena.spots);
    for (const spot of spots) {
      expect(spot[1]).toBe(DUEL_FLOOR_Y + 1);
      expect(blockAt(template, arena.corner, spot)).toBe('minecraft:air');
      expect(blockAt(template, arena.corner, [spot[0], spot[1] - 1, spot[2]])).toBe(
        'minecraft:polished_andesite',
      );
    }
    const balcony = (game.lobby as JsonObject).spawn as Pos;
    expect(balcony).toEqual(arena.balcony);
    expect(blockAt(template, arena.corner, balcony)).toBe('minecraft:air');
    expect(blockAt(template, arena.corner, [balcony[0], balcony[1] - 1, balcony[2]])).toBe(
      'minecraft:spruce_planks',
    );
    // The glass between the balcony and the pit.
    expect(blockAt(template, arena.corner, [balcony[0], balcony[1], balcony[2] + 2])).toBe(
      'minecraft:glass',
    );
    const setup = only(bundle, 'msm:world_setup');
    expect(setup.start).toEqual({
      structure: 'demo:duels/arena',
      at: arena.corner,
      spawn: arena.balconyInside,
    });
  });

  it('puts the arena back on the starting hook', () => {
    const bundle = run();
    const hook = bundle.elements.find((entry) => entry.id === 'demo:msm_games/game/duels/starting');
    expect(hook?.data).toEqual({ values: ['demo:duels/reset'] });
    const reset = bundle.elements.find((entry) => entry.id === 'demo:duels/reset');
    if (reset === undefined) throw new Error('no reset function');
    const lines = (reset.data as JsonObject).lines as string[];
    expect(lines).toContain(`place template demo:duels/arena ${duelArena().corner.join(' ')}`);
    expect(lines.some((line) => line.startsWith('kill @e[type=minecraft:arrow,'))).toBe(true);
  });

  it('has an example with its id', () => {
    expect(communityGamesDuelExamples.map((one) => one.id)).toEqual(['duels']);
    const [example] = communityGamesDuelExamples;
    expect(example?.title).toBe('Iron Pit');
  });
});

describe('the card of B885', () => {
  it('follows the pixel rules as an item', () => {
    for (const info of COMMUNITY_GAMES_DUEL_ART) {
      const pixels = communityGameDuelArtPixels(info.id);
      // `checkArtRules` reads the id only for the portal's see-through levels.
      expect(checkArtRules(pixels, { ...info, id: 'gem' as const }), info.id).toEqual([]);
    }
  });

  it.each(COMMUNITY_GAMES_DUEL_ART_IDS.map((id) => [id]))('%s equals its golden PNG', (id) => {
    const png = communityGameDuelArtPng(id);
    const file = join(goldens, `${id}.png`);
    if (update) {
      mkdirSync(goldens, { recursive: true });
      writeFileSync(file, png);
    }
    expect(Buffer.from(readFileSync(file)).equals(Buffer.from(png))).toBe(true);
  });
});
