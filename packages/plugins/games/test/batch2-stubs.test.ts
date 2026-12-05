/**
 * Batch 2's shared points (ADR 0132; B741): every new part is there and hidden behind its flag.
 * The story's kind and validator are not listed; each new mechanic and win lowers to nothing and
 * its check reports one `games.not-ready` info; the border's new fields do the same (the lobby's
 * are listed since B745, so they lower and are checked in `game/lobby*.test.ts`); and a batch 1
 * game with any unlisted part added lowers byte for byte as it did without.
 */
import type { Element, Json, OutputFile, Problem, ValidationInput } from '@msm/plugin-api';
import { createSchemaIndex, validateJson } from '@msm/schemas';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import plugin, {
  BORDER_2_LISTED,
  GAMES_KIND_IDS,
  gameKind,
  gamesKinds,
  gamesValidators,
  LOBBY_2_LISTED,
  lowerStory,
  MECHANIC_CHECKS,
  MECHANIC_LISTED,
  MECHANIC_LOWERINGS,
  MECHANIC_TYPES,
  NOT_READY_CODE,
  STORY_KIND_LISTED,
  storyKind,
  storyValidator,
  WIN_LISTED,
} from '../src/index';
import { lowerWin } from '../src/lowering/game/win/index';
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

const BATCH_2_MECHANICS = [
  'start_spots',
  'loot_refill',
  'grace',
  'healing',
  'vanishing_floor',
  'checkpoints',
  'secret_roles',
  'disguise',
  'plots',
  'themes',
  'voting',
] as const;

const BATCH_2_WINS = ['first_to_finish', 'most_points'] as const;

/** A valid sample of each batch 2 mechanic (the schema's smallest). */
const MECHANIC_SAMPLES: Record<(typeof BATCH_2_MECHANICS)[number], Json> = {
  start_spots: { type: 'start_spots', spots: [{ at: [0, 64, 0] }], per: 'player' },
  loot_refill: { type: 'loot_refill', keep_loaded: true },
  grace: { type: 'grace', seconds: 60 },
  healing: { type: 'healing', natural: false, under_names: true, in_list: true },
  vanishing_floor: {
    type: 'vanishing_floor',
    floors: ['demo:arena'],
    block: 'minecraft:tnt',
    delay_ticks: 6,
    falling: false,
  },
  checkpoints: {
    type: 'checkpoints',
    checkpoints: [{ from: [0, 64, 0], to: [2, 66, 2] }],
    finish: { from: [10, 64, 10], to: [12, 66, 12] },
    back: ['fall'],
    keep_best: true,
  },
  secret_roles: {
    type: 'secret_roles',
    roles: ['murderer'],
    titles: [],
    quiet: true,
    at_death: 'clear',
  },
  disguise: {
    type: 'disguise',
    role: 'hider',
    as: 'block',
    block: 'minecraft:stone',
    found_by: ['hit'],
    when_found: 'out',
  },
  plots: {
    type: 'plots',
    origin: [0, 64, 0],
    size: 16,
    height: 32,
    count: 8,
    per_row: 4,
    gap: 4,
    rewall_seconds: 5,
    move_back: true,
    reset_between_rounds: true,
  },
  themes: { type: 'themes', themes: [{ name: 'A castle', weight: 1 }], show_title: true },
  voting: { type: 'voting', highest: 5, seconds_per_plot: 20, skip_own: true },
};

const WIN_SAMPLES: Record<(typeof BATCH_2_WINS)[number], Json> = {
  first_to_finish: { type: 'first_to_finish' },
  most_points: { type: 'most_points', objective: 'demo:points', by: 'players' },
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

const problemsOf = (game: Element): Problem[] =>
  gameValidatorOf().validate(input([game, ...PIECE_ELEMENTS])) as Problem[];

const lowered = async (game: Element): Promise<string> =>
  JSON.stringify(
    (await gameKind.lower(game, target)).map((file: OutputFile) => [
      file.path,
      file.contents instanceof Uint8Array
        ? new TextDecoder().decode(file.contents)
        : JSON.stringify(file.contents),
    ]),
  );

describe('batch 2 shared points (B741)', () => {
  it('lists msm:story since B742: its kind and validator, a valid default that lowers', () => {
    expect(STORY_KIND_LISTED).toBe(true);
    expect(GAMES_KIND_IDS).toContain('msm:story');
    expect(gamesKinds.map((kind) => kind.id)).toContain('msm:story');
    expect(plugin.contributes.elementKinds?.map((kind) => kind.id)).toContain('msm:story');
    expect(gamesValidators).toContain(storyValidator);
    expect(storyKind.id).toBe('msm:story');
    const defaultData = storyKind.defaultData ?? null;
    expect(schemaErrors(storyKind.schema, defaultData)).toEqual([]);
    const story = element('msm:story', 'demo:tale', defaultData);
    expect(lowerStory(story, target).length).toBeGreaterThan(0);
    expect(
      (storyValidator.validate(input([story])) as Problem[]).map(
        (one) => `${one.severity} ${one.code}`,
      ),
    ).toEqual([]);
  });

  it('knows every batch 2 mechanic, each unlisted one lowering to nothing and not ready', async () => {
    // Batch 3's eight follow batch 2's eleven (B881, `batch3-stubs.test.ts`).
    expect(MECHANIC_TYPES.slice(11, 22)).toEqual([...BATCH_2_MECHANICS]);
    const game = sampleGame();
    const context = { element: game, namespace: 'demo', target };
    for (const type of BATCH_2_MECHANICS) {
      const mechanic = MECHANIC_SAMPLES[type] as Record<string, Json>;
      expect(
        schemaErrors(gameKind.schema, { ...(game.data as object), mechanics: [mechanic] }),
        type,
      ).toEqual([]);
      // A listed mechanic (B746 to B748) is tested by its own brief's tests.
      if (MECHANIC_LISTED[type]) continue;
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
    }
    for (const type of MECHANIC_TYPES.slice(0, 11)) expect(MECHANIC_LISTED[type]).toBe(true);
  });

  it('knows both batch 2 wins, each unlisted one adding nothing and not ready', () => {
    for (const type of BATCH_2_WINS) {
      // A listed win (B747, B748) is tested by its own brief's tests.
      if (WIN_LISTED[type]) continue;
      const game = withData(sampleGame(), {
        round: {
          kind: 'rounds',
          start: 'command',
          countdown: 0,
          win: [WIN_SAMPLES[type]],
          after: 'stay',
        },
      });
      expect(schemaErrors(gameKind.schema, game.data), type).toEqual([]);
      const problems = problemsOf(game).filter((one) => one.code === NOT_READY_CODE);
      expect(problems.map((one) => one.path)).toEqual(['/round/win/0/type']);
    }
  });

  it('reports the lobby and border fields as not ready while their flags are off', () => {
    const base = sampleGame();
    const data = base.data as Record<string, Json>;
    const game = withData(base, {
      lobby: {
        ...(data.lobby as Record<string, Json>),
        ready: { by: 'trigger', needed: 'all' },
      },
      mechanics: [
        ...((data.mechanics as Json[]) ?? []),
        {
          type: 'border',
          size: 100,
          centre: [0, 0],
          damage: { amount: 1, buffer: 2 },
          warning: { seconds: 10 },
        },
      ],
    });
    const index = (data.mechanics as Json[]).length;
    expect(
      problemsOf(game)
        .filter((one) => one.code === NOT_READY_CODE)
        .map((one) => one.path),
    ).toEqual([
      ...(LOBBY_2_LISTED ? [] : ['/lobby/team_areas', '/lobby/ready', '/lobby/board']),
      ...(BORDER_2_LISTED ? [] : [`/mechanics/${index}/damage`, `/mechanics/${index}/warning`]),
    ]);
  });

  it('lowers a batch 1 game byte for byte the same with batch 2 parts added', async () => {
    for (const sample of GAME_SAMPLES) {
      const game = sampleElement(sample);
      const data = game.data as Record<string, Json>;
      const before = await lowered(game);
      const mechanics = [...((data.mechanics as Json[]) ?? [])];
      const used = new Set(mechanics.map((one) => (one as { type: string }).type));
      // Only the parts still unlisted lower to nothing; a listed one adds its own files.
      const extra = BATCH_2_MECHANICS.filter(
        (type) => !used.has(type) && !MECHANIC_LISTED[type],
      ).map((type) => MECHANIC_SAMPLES[type]);
      const more = withData(game, {
        mechanics: [...mechanics, ...extra],
        ...(data.lobby === undefined || LOBBY_2_LISTED
          ? {}
          : {
              lobby: {
                ...(data.lobby as Record<string, Json>),
                ready: { by: 'trigger', needed: 'all' },
              },
            }),
      });
      expect(await lowered(more), sample.name).toBe(before);
    }
  });

  it('lowers an unlisted win to nothing', () => {
    const game = sampleGame();
    for (const type of BATCH_2_WINS) {
      if (WIN_LISTED[type]) continue;
      const build = {} as Parameters<typeof lowerWin>[0];
      expect(lowerWin(build, WIN_SAMPLES[type] as Record<string, Json>, 0), type).toEqual(
        lowerWin(build, { type: 'jetpack' }, 0),
      );
    }
    expect(game.kind).toBe('msm:game');
  });
});
