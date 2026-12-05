// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B884 (ADR 0132; plan `docs/PLAN-game-studio.md` B884): the game types Capture the flag and King
 * of the hill in the Game Studio and the hub. Their starters' games open with **Flags** and
 * **Hills**, each with a live view that follows an edit and a moment of the practice round you
 * pick (the flags at home, on their carriers and lying where a carrier fell with their seconds,
 * each capture as a line; the hill tinted in its holder's colour, grey while contested, and the
 * sides' points rising); with every More options open each field of the two mechanics has a place;
 * both are offered by **Add something**; the catalogue cards read "Plays without mods"; and each
 * type's round script plays to a winner from the real lowered files of its starter on both
 * targets, in the Studio's live round too. The tick cost with seven practice players is measured
 * as sim commands a tick.
 */
import { CommandStack, commands, type Json, type Project, type ResourceLocation } from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';
import gamesPlugin from '@msm/plugin-games';
import { libraryExamples, libraryStarters } from '@msm/plugin-library';
import { type SchemaNode, validateJson } from '@msm/schemas';
import { LocalWorldSource } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCatalogue, MARK_LABELS } from '../../../../src/renderer/src/gamehub/catalogue-model';
import {
  cornerFor,
  focusOf,
  gameHolder,
  gameObjective,
  ROUND_STATES,
  RoundPlayer,
  type RoundScript,
  roundFactsOf,
  roundScriptFor,
} from '../../../../src/renderer/src/gamehub/rounds';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import {
  drawColour,
  flagEvents,
} from '../../../../src/renderer/src/studios/games/game-sections/FlagSection';
import {
  CONTESTED_GREY,
  frameAt,
  onHill,
} from '../../../../src/renderer/src/studios/games/game-sections/HillSection';
import { MECHANIC_OFFERED } from '../../../../src/renderer/src/studios/games/game-sections/offered';
import {
  isRoundPlay,
  lowerRoundFiles,
  playRound,
  type RoundPlay,
  roundElements,
} from '../../../../src/renderer/src/studios/games/game-sections/round-play';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { gamesProjectOf } from '../../../../src/renderer/src/tryit/grounds';
import { toSimFiles } from '../../../../src/renderer/src/tryit/session-source';
import { element } from '../../fixtures';
import { schemaIndex } from '../../forms/schemas';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../../lazy-chunks';
import { expectPlain } from '../../plain-sweep';
import { schemaState } from '../blocks-items/harness';
import { gameOf, loweredProject, playStarter, starterProject } from './sky-rounds';

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let schema: SchemaContextState;
let gameSchema: SchemaNode;
beforeAll(async () => {
  const index = await schemaIndex();
  schema = schemaState(bundle, index);
  gameSchema = index.resolve('::msm::games::Game');
  await preloadChunks(() => import('../../../../src/renderer/src/studios/games/GameStudio'));
}, PRELOAD_TIMEOUT_MS);
beforeEach(() => {
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  window.msmMoreOptionsOpen = true;
});

const KINDS: ElementKind[] = [...(gamesPlugin.contributes.elementKinds ?? [])];
const kindOf = (id: string): ElementKind => {
  const kind = KINDS.find((entry) => entry.id === id);
  if (kind === undefined) throw new Error(`No kind ${id}.`);
  return kind;
};

function Harness(props: { stack: CommandStack; id: ResourceLocation }) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useEffect(() => props.stack.subscribe(() => rerender()), [props.stack]);
  const subject = props.stack.state.namespaces[0]?.elements.find((entry) => entry.id === props.id);
  if (subject === undefined) return null;
  return (
    <ElementForm
      project={props.stack.state}
      element={subject}
      kind={kindOf(subject.kind)}
      problems={[]}
      schema={schema}
      onChange={(pointer, value, options) =>
        props.stack.execute(commands.setElementValue(props.id, pointer, value, options ?? {}))
      }
      focusPointer={null}
      onFocused={vi.fn()}
    />
  );
}

/** Opens the game of `project` in the Game Studio. */
function renderProject(project: Project) {
  const game = gameOf(project);
  const stack = new CommandStack(project);
  render(<Harness stack={stack} id={game.id} />);
  const data = () =>
    stack.state.namespaces[0]?.elements.find((entry) => entry.id === game.id)?.data as {
      [key: string]: Json;
    };
  return { stack, data };
}

const find = (testId: string) =>
  screen.findByTestId(testId, {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });
const change = (testId: string, value: string) =>
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
const mechanic = (data: { [key: string]: Json }, type: string) =>
  (data.mechanics as { [key: string]: Json }[]).find((one) => one.type === type) as {
    [key: string]: Json;
  };
const mechanicsOf = (made: Project) =>
  (gameOf(made).data as { mechanics: { [key: string]: Json }[] }).mechanics;
const errorsOf = (data: Json) =>
  validateJson(data, gameSchema)
    .filter((problem) => problem.severity === 'error')
    .map((problem) => `${problem.path} ${problem.code}`);

const ctf = (teams = '2') => starterProject('capture-the-flag', bundle.target, { teams });
const koth = () => starterProject('king-of-the-hill', bundle.target);

/** The Studio's live round of a project's game, as its sections play it. */
async function studioRound(project: Project, target = bundle.target): Promise<RoundPlay> {
  const game = gameOf(project);
  const elements = roundElements(project, game);
  const play = playRound({
    files: await lowerRoundFiles(elements, target),
    elements,
    gameId: game.id,
    target,
  });
  if (!isRoundPlay(play)) throw new Error(JSON.stringify(play));
  return play;
}

/** The schema's field paths under `node` (as the Game Studio's own test walks them). */
function schemaFieldPaths(node: SchemaNode, prefix: string, depth = 0): string[] {
  if (depth > 12) return [prefix];
  if (node.kind === 'reference') {
    return node.path.includes('VanillaComponents')
      ? [prefix]
      : schemaFieldPaths(node.resolve(), prefix, depth + 1);
  }
  const join = (key: string) => (prefix === '' ? key : `${prefix}.${key}`);
  if (node.kind === 'struct') {
    const named = node.fields.filter((field) => field.key !== '*');
    if (named.length === 0) return [prefix];
    const out = named.flatMap((field) => schemaFieldPaths(field.type, join(field.key), depth + 1));
    for (const spread of node.spreads) {
      if (spread.kind !== 'dispatcher') continue;
      const base = prefix.endsWith('[]') ? prefix.slice(0, -2) : prefix;
      for (const key of spread.keys()) {
        const member = spread.dispatch(key);
        if (member !== undefined)
          out.push(...schemaFieldPaths(member, `${base}[${key}]`, depth + 1));
      }
    }
    return out;
  }
  if (node.kind === 'list' && node.primitiveArray === undefined) {
    const item = node.item.kind === 'reference' ? node.item.resolve() : node.item;
    if (item.kind === 'struct') return schemaFieldPaths(item, `${prefix}[]`, depth + 1);
  }
  return [prefix];
}

describe('Capture the flag in the Game Studio', () => {
  it('lists a flag for each team with its place and base, and follows an edit', async () => {
    const { data } = renderProject(ctf('4'));
    await find('game-flag');
    expect(screen.queryByTestId('game-flag-not-ready')).toBeNull();
    expect(screen.getAllByTestId('game-flag-entry')).toHaveLength(4);
    const map = screen.getByTestId('game-flag-map');
    expect(within(map).getAllByTestId('game-flag-base')).toHaveLength(4);
    expect(within(map).getAllByTestId('game-flag-flag')).toHaveLength(4);
    change('game-flag-home-after', '30');
    fireEvent.blur(screen.getByTestId('game-flag-home-after'));
    expect(mechanic(data(), 'flag').home_after_seconds).toBe(30);
    fireEvent.click(screen.getByTestId('game-flag-3-remove'));
    expect((mechanic(data(), 'flag').flags as Json[]).length).toBe(3);
    expect(
      within(screen.getByTestId('game-flag-map')).getAllByTestId('game-flag-flag'),
    ).toHaveLength(3);
    fireEvent.click(screen.getByTestId('game-flag-glows'));
    expect(mechanic(data(), 'flag').glows).toBe(false);
    expect(screen.getByTestId('game-flag-words').textContent).toContain('(you wear its banner)');
    fireEvent.click(screen.getByTestId('game-flag-needs-home'));
    expect(mechanic(data(), 'flag').needs_own_flag_home).toBe(false);
    expect(screen.getByTestId('game-flag-words').textContent).not.toContain('while your own flag');
  });

  it('shows the practice round: a flag on its carrier, one lying with its seconds, each capture as a line', async () => {
    renderProject(ctf());
    await waitFor(() => expect(screen.getAllByTestId('game-flag-capture')).toHaveLength(3), {
      timeout: LAZY_CHUNK_TIMEOUT_MS,
    });
    const captures = screen.getAllByTestId('game-flag-capture').map((one) => one.textContent);
    for (const line of captures)
      expect(line).toMatch(/^(\d+ s|\d+:\d\d): Alex captured Blue’s flag\.$/);
    // The picture opens just after the round's drop: Red's flag lies where Sam fell.
    const states = () =>
      within(screen.getByTestId('game-flag-map'))
        .getAllByTestId('game-flag-flag')
        .map((one) => one.dataset.state);
    expect(states()).toEqual(['dropped', 'home']);
    expect(
      within(screen.getByTestId('game-flag-map')).getByTestId('game-flag-seconds').textContent,
    ).toMatch(/^1[0-5]$/);
    expect(screen.getAllByTestId('game-flag-state')[0]?.textContent).toMatch(
      /^Red’s flag lies where its carrier fell; it goes home in \d+ s or when one of its team touches it\.$/,
    );
    // A moment while Alex runs home with Blue's flag.
    const play = await studioRound(ctf());
    const took = flagEvents(play, ['Red', 'Blue']).find(
      (one) => one.kind === 'took' && one.flag === 1,
    );
    change('game-flag-moment', String((took?.tick ?? 0) + 40));
    expect(states()).toEqual(['home', 'carried']);
    expect(
      within(screen.getByTestId('game-flag-map')).getByTestId('game-flag-carrier'),
    ).toBeTruthy();
    expect(screen.getAllByTestId('game-flag-state')[1]?.textContent).toBe(
      'Alex carries Blue’s flag.',
    );
  });
});

describe('King of the hill in the Game Studio', () => {
  it('draws the hill in its holder’s colour, grey while contested, and the points rising', async () => {
    const { data } = renderProject(koth());
    await find('game-hill');
    await waitFor(
      () => expect(screen.getAllByTestId('game-hill-score').length).toBeGreaterThan(0),
      {
        timeout: LAZY_CHUNK_TIMEOUT_MS,
      },
    );
    const tile = () => within(screen.getByTestId('game-hill-map')).getByTestId('game-hill-tile');
    // At the end of the round Red holds the hill and has its 100 points.
    expect(tile().dataset.state).toBe('held');
    expect(tile().dataset.fill).toBe(drawColour('red'));
    expect(screen.getAllByTestId('game-hill-score-points')[0]?.textContent).toMatch(/^\d+ of 100$/);
    const play = await studioRound(koth());
    const hill = { x: -3, z: -3, w: 7, d: 7 };
    const contested = play.frames.find(
      (frame) => frame.state === 'playing' && onHill(frame, hill, false).length === 2,
    );
    expect(contested).toBeDefined();
    change('game-hill-moment', String(contested?.tick ?? 0));
    expect(tile().dataset.state).toBe('contested');
    expect(tile().dataset.fill).toBe(CONTESTED_GREY);
    expect(screen.getByTestId('game-hill-state').textContent).toMatch(
      /^Hill is contested by Blue and Red: nobody scores\.$/,
    );
    // The points rise between two moments of Red holding it alone.
    const held = play.frames.filter(
      (frame) => frame.state === 'playing' && onHill(frame, hill, false).length === 1,
    );
    const early = held[Math.floor(held.length / 4)]?.tick ?? 0;
    const late = held.at(-1)?.tick ?? 0;
    const pointsAtMoment = (tick: number) => {
      change('game-hill-moment', String(tick));
      return Number.parseInt(
        screen.getAllByTestId('game-hill-score-points')[0]?.textContent ?? '0',
        10,
      );
    };
    expect(pointsAtMoment(late)).toBeGreaterThan(pointsAtMoment(early));
    expect(frameAt(play, late)?.state).toBe('playing');
    // An edit: two points a second, said in the words.
    change('game-hill-points-per-second', '2');
    fireEvent.blur(screen.getByTestId('game-hill-points-per-second'));
    expect(mechanic(data(), 'hill').points_per_second).toBe(2);
    expect(screen.getByTestId('game-hill-words').textContent).toBe(
      'Each second the only team on the hill scores 2 points; while two teams stand on it, nobody scores. The first team to 100 wins.',
    );
    change('game-hill-contested', 'everyone');
    expect(mechanic(data(), 'hill').contested).toBe('everyone');
  });

  it('adds hills that take turns in More options', async () => {
    const { data } = renderProject(koth());
    await find('game-hill');
    fireEvent.click(screen.getByTestId('game-hill-add'));
    expect(mechanic(data(), 'hill').hills).toEqual(['demo:king_of_the_hill/hill', '']);
    expect(mechanic(data(), 'hill').move_seconds).toBe(60);
    expect(screen.getAllByTestId('game-hill-entry')).toHaveLength(2);
    expect(screen.getByTestId('game-hill-words').textContent).toContain(
      'The 2 hills take turns, 60 seconds each.',
    );
    fireEvent.click(screen.getByTestId('game-hill-1-remove'));
    expect(mechanic(data(), 'hill').hills).toEqual(['demo:king_of_the_hill/hill']);
    expect(mechanic(data(), 'hill').move_seconds).toBeUndefined();
  });
});

describe('the two types of B884', () => {
  it.each([
    ['Capture the flag', () => ctf()],
    ['King of the hill', () => koth()],
  ])('%s is in plain words with More options closed', async (_name, make) => {
    window.msmMoreOptionsOpen = false;
    renderProject(make());
    const studio = await find('game-studio');
    await within(studio).findByTestId('game-round-line', {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });
    expectPlain(studio);
    expect(screen.getByTestId('game-made-of-words').textContent).toMatch(/^Plays without mods: /);
  });

  it('play each type’s round in the Studio’s live view to a winner', async () => {
    for (const [make, winner] of [
      [() => ctf(), 'Alex won the round of Capture the flag!'],
      [() => koth(), 'Alex won the round of King of the hill!'],
    ] as const) {
      renderProject(make());
      await find('game-studio');
      await waitFor(
        () => expect(screen.getByTestId('game-round-lines').textContent).toContain(winner),
        { timeout: LAZY_CHUNK_TIMEOUT_MS },
      );
      cleanup();
    }
  });

  it('have their mechanics offered in Add something, each with a default the schema accepts', async () => {
    for (const type of ['flag', 'hill']) {
      expect(MECHANIC_OFFERED[type as keyof typeof MECHANIC_OFFERED], type).toBe(true);
    }
    const made = koth();
    (gameOf(made).data as { mechanics: Json[] }).mechanics = [];
    const { data } = renderProject(made);
    await find('game-studio');
    for (const type of ['flag', 'hill']) {
      fireEvent.click(screen.getByTestId(`game-add-${type}`));
      expect(await find(`game-${type}`)).toBeTruthy();
      expect(screen.queryByTestId(`game-${type}-not-ready`)).toBeNull();
    }
    expect(errorsOf(data())).toEqual([]);
  });

  it('give every field of their mechanics a place with every More options open', async () => {
    window.msmMoreOptionsOpen = true;
    const made = koth();
    const hill = mechanicsOf(made).find((one) => one.type === 'hill') as { [key: string]: Json };
    hill.hills = ['demo:king_of_the_hill/hill', 'demo:king_of_the_hill/red_base'];
    hill.move_seconds = 30;
    mechanicsOf(made).push(...mechanicsOf(ctf()).filter((one) => one.type === 'flag'));
    expect(errorsOf(gameOf(made).data)).toEqual([]);
    renderProject(made);
    const studio = await find('game-studio');
    await find('game-flag');
    const fields = new Set(
      [...studio.querySelectorAll<HTMLElement>('[data-field]')].flatMap((node) =>
        (node.dataset.field ?? '').split(' ').filter((one) => one !== ''),
      ),
    );
    const reached = (path: string) =>
      [...fields].some(
        (field) => path === field || path.startsWith(`${field}.`) || path.startsWith(`${field}[`),
      );
    const paths = schemaFieldPaths(gameSchema, '').filter((path) =>
      /^mechanics\[(flag|hill)\]/.test(path),
    );
    expect(paths).toEqual(
      expect.arrayContaining([
        'mechanics[flag].flags[].base',
        'mechanics[flag].needs_own_flag_home',
        'mechanics[hill].move_seconds',
        'mechanics[hill].contested',
      ]),
    );
    expect(paths.filter((path) => !reached(path))).toEqual([]);
  });

  it('are in the catalogue with their pills, Plays without mods, and an example to try', () => {
    const { types } = buildCatalogue({
      starters: libraryStarters,
      examples: libraryExamples,
      target: bundle.target,
      exampleFor: (starterId, examples) => examples.find((one) => one.id === starterId)?.id,
    });
    const cards = ['capture-the-flag', 'king-of-the-hill'].map((id) =>
      types.find((card) => card.id === id),
    );
    expect(
      cards.map((card) => [card?.title, card?.playersLabel, card?.mark, card?.exampleId]),
    ).toEqual([
      ['Capture the flag', '4-20 players', 'without-mods', 'capture-the-flag'],
      ['King of the hill', '2-20 players', 'without-mods', 'king-of-the-hill'],
    ]);
    expect(cards.every((card) => card?.comingSoon === false)).toBe(true);
    const pills = cards.map((card) => (card?.mark == null ? '' : MARK_LABELS[card.mark]));
    expect(pills).toEqual(['Plays without mods', 'Plays without mods']);
  });

  it('register both round scripts', () => {
    expect(roundScriptFor('capture_the_flag')?.starter).toBe('capture-the-flag');
    expect(roundScriptFor('king_of_the_hill')?.starter).toBe('king-of-the-hill');
  });
});

describe.each(builtInTargets.map((one) => [one.target.id, one.target] as const))(
  'the round scripts on %s, from the starters’ real lowered files',
  (_id, target) => {
    it('Capture the flag: a flag taken, dropped at a knock-out, sent home, then three captures win', () => {
      const { run } = playStarter('capture-the-flag', target);
      expect(run.won).toBe(true);
      const said = run.lines;
      const order = [
        'Sam took the Red flag.',
        'Sam was slain by Alex',
        'Sam dropped the Red flag.',
        'The Red flag is back at its base.',
        'Alex took the Blue flag.',
        'Alex captured the Blue flag.',
        'Alex won the round of Capture the flag!',
      ].map((line) => said.indexOf(line));
      expect(
        order.every((at) => at >= 0),
        JSON.stringify(order),
      ).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
      expect(said.filter((line) => line === 'Alex captured the Blue flag.')).toHaveLength(3);
      expect(run.winners).toEqual(['Alex']);
    });

    it('King of the hill: held alone it scores, contested nobody does, and 100 points win', () => {
      const { run } = playStarter('king-of-the-hill', target);
      expect(run.won).toBe(true);
      // From the start: in the lobby both stand on the hill, so it reads contested there.
      const started = run.lines.indexOf('King of the hill: the round has started.');
      expect(started).toBeGreaterThan(-1);
      const held = run.lines.indexOf('Red holds Hill.', started);
      const contested = run.lines.indexOf('Hill is contested.', held);
      expect(held).toBeGreaterThan(started);
      expect(contested).toBeGreaterThan(held);
      expect(run.lines.indexOf('Red holds Hill.', contested)).toBeGreaterThan(contested);
      expect(run.winners).toEqual(['Alex']);
      expect(run.lines).toContain('Alex won the round of King of the hill!');
    });

    it('plays in the Studio’s live round on the games files alone, with the beds standing', async () => {
      const flags = await studioRound(ctf(), target);
      expect(flags.won).toBe(true);
      // With the game's own bed tag, Sam comes back at the base after the knock-out.
      expect(flags.lines).not.toContain('Blue’s bed was broken: its players no longer come back.');
      expect(
        flags.lines.filter((line) => line === 'Sam respawned at their spawn point.').length,
      ).toBeGreaterThan(0);
      const hill = await studioRound(koth(), target);
      expect(hill.won).toBe(true);
      expect(hill.winners).toEqual(['Alex']);
    });
  },
);

describe('hills that take turns', () => {
  it('Alex follows the hill that counts; the moving hill’s lines and a win', async () => {
    const made = koth();
    const elements = made.namespaces[0]?.elements ?? [];
    elements.push(
      element('demo:king_of_the_hill/east' as ResourceLocation, 'msm:area', {
        name: 'East',
        dimension: 'minecraft:overworld',
        from: [6, 101, -3],
        to: [9, 103, 3],
      }),
    );
    const hill = mechanicsOf(made).find((one) => one.type === 'hill') as { [key: string]: Json };
    hill.hills = ['demo:king_of_the_hill/hill', 'demo:king_of_the_hill/east'];
    hill.move_seconds = 20;
    hill.points_per_second = 2;
    const play = await studioRound(made);
    expect(play.won).toBe(true);
    expect(play.lines).toContain('The hill moved to East.');
    expect(play.winners).toEqual(['Alex']);
  });
});

/**
 * Seven practice players play a round of each type, standing still, for 130 seconds after the
 * countdown; the sim's function engine counts the commands each tick runs.
 */
function tickCost(id: string, values: Record<string, string> = {}) {
  const target = bundle.target;
  const project = starterProject(id, target, values);
  const lowered = loweredProject(project, target);
  const elements = project.namespaces[0]?.elements ?? [];
  const facts = roundFactsOf(elements);
  if (facts === undefined) throw new Error('no game');
  const names = ['Alex', 'Sam', 'Kai', 'Noor', 'Ravi', 'Mia', 'Leo'];
  const script: RoundScript = {
    type: facts.type,
    starter: id,
    players: names,
    steps: () =>
      names.map((who, n) => ({
        at: 0,
        action: {
          do: 'join' as const,
          who,
          ...(facts.lobbySpawn === undefined
            ? {}
            : {
                at: {
                  pos: [
                    facts.lobbySpawn[0] + (n % 3),
                    facts.lobbySpawn[1],
                    facts.lobbySpawn[2],
                  ] as const,
                },
              }),
        },
      })),
  };
  const source = new LocalWorldSource({
    files: toSimFiles(lowered.files),
    target: target as never,
    seed: 7,
    logLimit: 100_000,
    games: gamesProjectOf(project),
  });
  const engine = source.functions as unknown as { used: number; usedTick: number };
  const counts: number[] = [];
  const perTick = new Map<number, number>();
  const startAt = facts.round.countdown * 20 + 40;
  source.functions.state.corner = cornerFor(focusOf(script, facts));
  source.tick();
  const player = new RoundPlayer(source, script, facts);
  player.begin();
  for (let tick = 0; tick < startAt + 20 * 130; tick += 1) {
    source.tick();
    player.afterTick();
    if (tick >= startAt) perTick.set(engine.usedTick, engine.used);
  }
  const first = Math.min(...perTick.keys());
  for (let tick = first; tick < first + 20 * 130; tick += 1) counts.push(perTick.get(tick) ?? 0);
  const state = source.functions.state.score(gameHolder(facts, 'state'), gameObjective(facts));
  const sorted = [...counts].sort((a, b) => a - b);
  return {
    playing: state === ROUND_STATES.playing,
    mean: counts.reduce((sum, one) => sum + one, 0) / Math.max(1, counts.length),
    most: sorted.at(-1) ?? 0,
  };
}

describe('the tick cost with seven practice players', () => {
  it.each([
    ['capture-the-flag', { teams: '4' }],
    ['king-of-the-hill', {}],
  ] as const)('%s runs at most a few hundred commands a tick', (id, values) => {
    const cost = tickCost(id, values);
    expect(cost.playing, id).toBe(true);
    // Reported in the brief's report: the mean and the most commands in one tick of 130 seconds’
    // play, seconds included.
    process.stderr.write(
      `B884 tick cost ${id}: mean ${cost.mean.toFixed(1)}, most ${cost.most} commands a tick\n`,
    );
    expect(cost.most).toBeLessThan(400);
  });
});
