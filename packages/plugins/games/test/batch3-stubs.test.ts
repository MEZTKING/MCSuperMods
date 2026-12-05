/**
 * Batch 3's shared points (ADR 0132 D10 to D12; B881): every new part is there and hidden behind
 * its flag. `msm:main_lobby`'s kind, validator, template and search words are not listed, its
 * lowering writes nothing and its expander no patch; each new mechanic lowers to nothing and its
 * check reports one `games.not-ready` info; the game's `behind` and `keeps` do the same (B883
 * lowers both, held games and the hand back); a second game stays `games.too-many-games`; and
 * every built game lowers byte for byte as it did without the unlisted parts.
 */
import type { Element, Json, OutputFile, Problem, ValidationInput } from '@msm/plugin-api';
import { createSchemaIndex, validateJson } from '@msm/schemas';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import plugin, {
  GAMES_KIND_IDS,
  gameKind,
  gameRoundObjective,
  gamesGeneratedIds,
  gamesKinds,
  gamesValidators,
  KEEPS_LISTED,
  lowerMainLobby,
  MAIN_LOBBY_KIND_LISTED,
  MECHANIC_CHECKS,
  MECHANIC_LISTED,
  MECHANIC_LOWERINGS,
  MECHANIC_TYPES,
  mainLobbyExpander,
  mainLobbyKind,
  mainLobbyPatches,
  mainLobbyValidator,
  NOT_READY_CODE,
} from '../src/index';
import {
  GAME_HOOKS,
  GAME_HOOKS_3,
  GAME_QUEUE_TAG,
  GAME_RESERVED_OBJECTIVE_PATHS,
  gameNames,
} from '../src/lowering/game/names';
import { MAIN_LOBBY_SEARCH, MECHANIC_SEARCH, SEARCH } from '../src/search';
import { gameTemplates, mainLobbyTemplate } from '../src/templates/game';
import { GAME_SAMPLES, KIT_SAMPLES, PIECES, sampleElement } from './game/samples';
import { element } from './pieces-support';

const [bundle] = builtInTargets;
if (bundle === undefined) throw new Error('no built-in target');
const target = bundle.target;

const schemas = createSchemaIndex(
  { ref: 'empty', mcdoc: {}, dispatchers: {} },
  { mcVersion: '1.0' },
);

/** The schema errors of `value` against the schema `ref`, as `path code`. */
const schemaErrors = (ref: string, value: Json): string[] =>
  validateJson(value, schemas.resolveSchemaRef(ref))
    .filter((one) => one.severity === 'error')
    .map((one) => `${one.path} ${one.code}`);

const BATCH_3_MECHANICS = [
  'flag',
  'hill',
  'series',
  'kit_choice',
  'mines',
  'selling',
  'ranks',
  'own_islands',
] as const;

/** A valid sample of each batch 3 mechanic. */
const MECHANIC_SAMPLES: Record<(typeof BATCH_3_MECHANICS)[number], Json> = {
  flag: {
    type: 'flag',
    flags: [
      { team: 'demo:red', at: [-20, 65, 0], base: 'demo:red_base' },
      { team: 'demo:blue', at: [20, 65, 0], base: 'demo:blue_base' },
    ],
    worn: true,
    glows: true,
    home_after_seconds: 15,
    teammate_returns: true,
    needs_own_flag_home: true,
    captures: 'demo:captures',
  },
  hill: {
    type: 'hill',
    hills: ['demo:hill'],
    points: 'demo:points',
    points_per_second: 1,
    contested: 'nobody',
    by: 'teams',
  },
  series: { type: 'series', best_of: 3, by: 'players', seconds_between: 5, winner_stays: false },
  kit_choice: {
    type: 'kit_choice',
    kits: [
      { kit: 'demo:sword', icon: 'minecraft:iron_sword' },
      { kit: 'demo:bow', icon: 'minecraft:bow' },
    ],
    when: 'each_round',
    default_kit: 'demo:sword',
    choose_seconds: 15,
  },
  mines: {
    type: 'mines',
    mines: [
      {
        name: 'Mine A',
        area: 'demo:mine_a',
        blocks: [{ block: 'minecraft:stone', weight: 1 }],
        refill_seconds: 300,
        exit: [0, 65, -20],
      },
    ],
  },
  selling: {
    type: 'selling',
    prices: [{ item: 'minecraft:cobblestone', price: 1 }],
    money: 'demo:money',
    ways: ['trigger'],
    shows: ['sidebar'],
  },
  ranks: {
    type: 'ranks',
    ranks: [
      { id: 'a', name: 'Rank A', price: 0, colour: 'gray' },
      { id: 'free', name: 'Free', price: 1000, colour: 'gold' },
    ],
    last: 'nothing',
  },
  own_islands: {
    type: 'own_islands',
    island: 'demo:island',
    per: 'player',
    origin: [1000, 100, 1000],
    step: 1000,
    columns: 8,
    spawn: [3, 4, 3],
    home: true,
  },
};

const input = (elements: readonly Element[]): ValidationInput =>
  ({ elements, target, registry: {} }) as unknown as ValidationInput;

const gameValidatorOf = () => {
  const validator = gamesValidators.find((one) => one.id === 'msm.games.game');
  if (validator === undefined) throw new Error('no game validator');
  return validator;
};

const sampleGame = () => {
  const sample = GAME_SAMPLES[0];
  if (sample === undefined) throw new Error('no sample game');
  return sampleElement(sample);
};

const withData = (game: Element, data: Record<string, Json>): Element =>
  element(game.kind, game.id, { ...(game.data as Record<string, Json>), ...data });

const PIECE_ELEMENTS = [...KIT_SAMPLES, ...PIECES].map(sampleElement);

const problemsOf = (...games: Element[]): Problem[] =>
  gameValidatorOf().validate(input([...games, ...PIECE_ELEMENTS])) as Problem[];

const lowered = async (game: Element): Promise<string> =>
  JSON.stringify(
    (await gameKind.lower(game, target)).map((file: OutputFile) => [
      file.path,
      file.contents instanceof Uint8Array
        ? new TextDecoder().decode(file.contents)
        : JSON.stringify(file.contents),
    ]),
  );

const mainLobby = (): Element =>
  element('msm:main_lobby', 'demo:night', mainLobbyKind.defaultData ?? null);

describe('batch 3 shared points (B881)', () => {
  it('keeps msm:main_lobby unlisted: kind, validator, template, search words', () => {
    expect(MAIN_LOBBY_KIND_LISTED).toBe(false);
    expect(GAMES_KIND_IDS).not.toContain('msm:main_lobby');
    expect(gamesKinds.map((kind) => kind.id)).not.toContain('msm:main_lobby');
    expect(plugin.contributes.elementKinds?.map((kind) => kind.id)).not.toContain('msm:main_lobby');
    expect(gamesValidators).not.toContain(mainLobbyValidator);
    expect(gameTemplates.map((one) => one.id)).not.toContain(mainLobbyTemplate.id);
    expect(SEARCH.keywords?.['msm:main_lobby']).toBeUndefined();
    const ideas = (SEARCH.vocabulary?.words ?? []).map((group) => group.idea);
    expect(ideas).not.toContain(MAIN_LOBBY_SEARCH.words[0]?.idea);
  });

  it('gives msm:main_lobby a valid default and template that lower to nothing yet', async () => {
    expect(mainLobbyKind.id).toBe('msm:main_lobby');
    expect(mainLobbyKind.folder).toBe('main_lobby');
    expect(schemaErrors(mainLobbyKind.schema, mainLobbyKind.defaultData ?? null)).toEqual([]);
    const fromTemplate = await mainLobbyTemplate.data({
      id: 'demo:main_lobby',
      namespace: 'demo',
      path: 'main_lobby',
      projectNamespace: 'demo',
      namespaces: ['demo'],
      kindDefault: mainLobbyKind.defaultData,
      target,
    } as unknown as Parameters<typeof mainLobbyTemplate.data>[0]);
    expect(schemaErrors(mainLobbyKind.schema, fromTemplate)).toEqual([]);
    expect(JSON.stringify(fromTemplate)).toContain('demo:first_game');
    const lobby = mainLobby();
    expect(lowerMainLobby(lobby, target)).toEqual([]);
    expect(await mainLobbyKind.lower(lobby, target)).toEqual([]);
    expect(gamesGeneratedIds(lobby)).toEqual({});
    expect(
      (mainLobbyValidator.validate(input([lobby])) as Problem[]).map(
        (one) => `${one.severity} ${one.code}`,
      ),
    ).toEqual([`info ${NOT_READY_CODE}`]);
  });

  it('registers the main lobby expander, which writes no patch while unlisted', async () => {
    expect(plugin.contributes.projectExpanders?.map((one) => one.id)).toEqual([
      'msm.games.floor-area',
      'msm.games.mines-area',
      'msm.games.main-lobby',
    ]);
    const game = withData(sampleGame(), {});
    const elements = [mainLobby(), game];
    expect(mainLobbyPatches(elements)).toEqual([]);
    expect(await mainLobbyExpander.expand({ elements, target } as never)).toEqual({
      patches: [],
      problems: [],
    });
  });

  it('knows every batch 3 mechanic, each unlisted one lowering to nothing and not ready', () => {
    expect(MECHANIC_TYPES.slice(22)).toEqual([...BATCH_3_MECHANICS]);
    const game = sampleGame();
    const context = { element: game, namespace: 'demo', target };
    // A mechanic leaves this test once its brief lists it (B884: flag, hill; B887: own_islands;
    // B888: mines, selling, ranks).
    for (const type of BATCH_3_MECHANICS.filter((one) => !MECHANIC_LISTED[one])) {
      const mechanic = MECHANIC_SAMPLES[type] as Record<string, Json>;
      expect(
        schemaErrors(gameKind.schema, { ...(game.data as object), mechanics: [mechanic] }),
        type,
      ).toEqual([]);
      expect(MECHANIC_LOWERINGS[type](mechanic, context), type).toEqual([]);
      const problems = MECHANIC_CHECKS[type](mechanic, {
        game,
        path: '/mechanics/0',
        input: input([game]),
      });
      expect(
        problems.map((one) => `${one.severity} ${one.code} ${one.path}`),
        type,
      ).toEqual([`info ${NOT_READY_CODE} /mechanics/0/type`]);
      expect(problems[0]?.message).toMatch(/^This part is not ready yet/);
      // Each has its search words, joined only once listed.
      expect(MECHANIC_SEARCH[type]?.length, type).toBeGreaterThan(0);
      const ideas = (SEARCH.vocabulary?.words ?? []).map((group) => group.idea);
      expect(ideas).not.toContain(MECHANIC_SEARCH[type]?.[0]?.idea);
    }
  });

  it("reports the game's behind and keeps as not ready while their flags are off", () => {
    expect(KEEPS_LISTED).toBe(false);
    const game = withData(sampleGame(), { behind: 'demo:night', keeps: ['border'] });
    expect(schemaErrors(gameKind.schema, game.data)).toEqual([]);
    expect(
      problemsOf(game)
        .filter((one) => one.code === NOT_READY_CODE)
        .map((one) => one.path),
    ).toEqual(['/behind', '/keeps']);
  });

  it('keeps a second game an error while the main lobby is unlisted, behind or not', () => {
    const first = sampleGame();
    const second = element('msm:game', 'demo:second', {
      ...(first.data as Record<string, Json>),
      behind: 'demo:night',
    });
    const codes = problemsOf(first, second)
      .filter((one) => one.code === 'games.too-many-games')
      .map((one) => one.elementId);
    expect(codes).toEqual(['demo:second']);
  });

  it('reserves batch 3 objective names and the per-game round score prefix', () => {
    for (const path of ['msm_money', 'msm_rank', 'msm_sell', 'msm_rankup', 'msm_pick', 'msm_left'])
      expect(GAME_RESERVED_OBJECTIVE_PATHS, path).toContain(path);
    expect(gameRoundObjective('demo', 'games/spleef')).toBe('demo.msm_round.games.spleef');
    const game = sampleGame();
    const own = element('msm:objective', 'demo:msm_round.spleef', {
      criterion: 'dummy',
      name: 'Round',
      display: 'none',
      render: 'integer',
    });
    const reserved = (
      gameValidatorOf().validate(input([game, own, ...PIECE_ELEMENTS])) as Problem[]
    ).filter((one) => one.code === 'games.game.reserved-name');
    expect(reserved.map((one) => one.elementId)).toEqual(['demo:msm_round.spleef']);
  });

  it('names the between_rounds hook and the queue tag; B883 writes the hook', async () => {
    expect(GAME_HOOKS).toHaveLength(15);
    expect(GAME_HOOKS_3).toEqual(['between_rounds']);
    expect(gameNames('demo', 'duel').tag(GAME_QUEUE_TAG)).toBe('demo.game.duel.next');
    const files = (await gameKind.lower(sampleGame(), target)) as OutputFile[];
    expect(files.some((file) => file.path.endsWith('/between_rounds.json'))).toBe(true);
  });

  it('lowers every built game byte for byte the same with batch 3 parts added', async () => {
    for (const sample of GAME_SAMPLES) {
      const game = sampleElement(sample);
      const data = game.data as Record<string, Json>;
      const before = await lowered(game);
      const mechanics = [...((data.mechanics as Json[]) ?? [])];
      const extra = BATCH_3_MECHANICS.filter((type) => !MECHANIC_LISTED[type]).map(
        (type) => MECHANIC_SAMPLES[type],
      );
      // B883 made `behind` (held games) and `keeps` (the hand back) change the lowering.
      const more = withData(game, { mechanics: [...mechanics, ...extra] });
      expect(await lowered(more), sample.name).toBe(before);
    }
  });
});
