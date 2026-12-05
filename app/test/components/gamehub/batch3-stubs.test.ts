/**
 * B881's shared points of batch 3 in the Game and map Studio's hub: the seven round scripts are
 * stubs and not registered, the Lobby tab is not a list until `msm:main_lobby` is listed (its
 * groups, main lobbies first, are named for B889), and the catalogue's six batch 3 cards keep
 * their words.
 */
import { MAIN_LOBBY_KIND_LISTED } from '@msm/plugin-games';
import { describe, expect, it } from 'vitest';
import { GAME_TYPES } from '../../../src/renderer/src/gamehub/catalogue-model';
import { HUB_LIST_TABS, hubGroups } from '../../../src/renderer/src/gamehub/hub-model';
import { ROUND_SCRIPTS, roundScriptFor } from '../../../src/renderer/src/gamehub/rounds';
import {
  CAPTURE_THE_FLAG_ROUND,
  CAPTURE_THE_FLAG_ROUND_LISTED,
} from '../../../src/renderer/src/gamehub/rounds/capture-the-flag';
import { DUELS_ROUND, DUELS_ROUND_LISTED } from '../../../src/renderer/src/gamehub/rounds/duels';
import {
  KING_OF_THE_HILL_ROUND,
  KING_OF_THE_HILL_ROUND_LISTED,
} from '../../../src/renderer/src/gamehub/rounds/king-of-the-hill';
import {
  MAIN_LOBBY_ROUND,
  MAIN_LOBBY_ROUND_LISTED,
} from '../../../src/renderer/src/gamehub/rounds/main-lobby';
import {
  ONE_BLOCK_ROUND,
  ONE_BLOCK_ROUND_LISTED,
} from '../../../src/renderer/src/gamehub/rounds/one-block';
import { PRISON_ROUND, PRISON_ROUND_LISTED } from '../../../src/renderer/src/gamehub/rounds/prison';
import {
  SKYBLOCK_ROUND,
  SKYBLOCK_ROUND_LISTED,
} from '../../../src/renderer/src/gamehub/rounds/skyblock';
import { BED_BATTLE, mod } from './hub-fixtures';

const ROUNDS = [
  [CAPTURE_THE_FLAG_ROUND, CAPTURE_THE_FLAG_ROUND_LISTED],
  [KING_OF_THE_HILL_ROUND, KING_OF_THE_HILL_ROUND_LISTED],
  [DUELS_ROUND, DUELS_ROUND_LISTED],
  [SKYBLOCK_ROUND, SKYBLOCK_ROUND_LISTED],
  [ONE_BLOCK_ROUND, ONE_BLOCK_ROUND_LISTED],
  [PRISON_ROUND, PRISON_ROUND_LISTED],
  [MAIN_LOBBY_ROUND, MAIN_LOBBY_ROUND_LISTED],
] as const;

describe("batch 3's hub stubs (B881)", () => {
  it('has a round script stub for each new type and the main lobby, registered once listed', () => {
    expect(ROUNDS.map(([script]) => script.starter)).toEqual([
      'capture-the-flag',
      'king-of-the-hill',
      'duels',
      'skyblock',
      'one-block',
      'prison',
      'main-lobby',
    ]);
    // A round leaves the stubs once its brief lists it (B884: Capture the flag, King of the hill;
    // B885: Duels; B887: Skyblock, One block; B888: Prison).
    expect(DUELS_ROUND_LISTED).toBe(true);
    expect(SKYBLOCK_ROUND_LISTED).toBe(true);
    expect(ONE_BLOCK_ROUND_LISTED).toBe(true);
    expect(PRISON_ROUND_LISTED).toBe(true);
    for (const [script, listed] of ROUNDS) {
      if (listed) {
        expect(script.players.length, script.type).toBeGreaterThan(0);
        expect(roundScriptFor(script.type), script.type).toBe(script);
        continue;
      }
      expect(script.players).toEqual([]);
      expect(ROUND_SCRIPTS[script.starter], script.type).toBeUndefined();
      expect(roundScriptFor(script.type), script.type).toBeUndefined();
    }
  });

  it('has the Lobby tab among the list tabs once the main lobby is listed (B886)', () => {
    expect(MAIN_LOBBY_KIND_LISTED).toBe(true);
    expect(HUB_LIST_TABS).toContain('lobby');
  });

  it('names the Lobby list’s groups for B889: main lobbies first, then each game’s lobby', () => {
    const groups = hubGroups(BED_BATTLE, 'lobby');
    expect(groups.map((group) => group.title)).toEqual(['Main lobbies', 'Each game’s lobby']);
    expect(groups[0]?.items).toEqual([]);
    expect(groups[0]?.make).toEqual({
      type: 'kind',
      kind: 'msm:main_lobby',
      label: 'Make a main lobby',
    });
    for (const item of groups[1]?.items ?? []) expect(item.pointer).toBe('/lobby');
    expect(hubGroups(mod('Empty', []), 'lobby')[1]?.items).toEqual([]);
  });

  it('gives the six batch 3 cards their words', () => {
    const ids = [
      'capture-the-flag',
      'king-of-the-hill',
      'duels',
      'skyblock',
      'one-block',
      'prison',
    ];
    expect(GAME_TYPES.slice(12).map((entry) => entry.id)).toEqual(ids);
    for (const entry of GAME_TYPES.slice(12)) expect(entry.words.length).toBeGreaterThan(3);
  });
});
