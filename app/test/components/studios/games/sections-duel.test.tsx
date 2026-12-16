// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B885 (ADR 0132; plan `docs/PLAN-game-studio.md` B885, K37, K38, E7): Duels in the Game Studio
 * and the hub. Its starter's game opens with **A match of several rounds**, whose strip names each
 * round of a practice match played on the game's real lowered files ("Round 2 of 3, Ann 1, Sam
 * 0"), who won it, the kit each player played with and whether the arena is put back, and follows
 * an edit; **Choosing a kit** draws its menu as the dialog view draws a dialog, and lists the kits
 * played with (the default for a player who chose none); **Players and rounds** says how the
 * match is played and gives `keeps` its place under More options. The catalogue card reads "Plays
 * without mods"; the round script plays the first round, and the match is played to its winner
 * 2 to 1 from the starter's real lowered files on both targets; the tick cost with seven
 * practice players is measured as sim commands a tick.
 */
import { CommandStack, commands, type Json, type Project, type ResourceLocation } from '@msm/core';
import type { ElementKind, Target } from '@msm/plugin-api';
import gamesPlugin from '@msm/plugin-games';
import { libraryStarters } from '@msm/plugin-library';
import { LocalWorldSource } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCatalogue } from '../../../../src/renderer/src/gamehub/catalogue-model';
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
import {
  DUELS_ROUND,
  type DuelMatch,
  matchOf,
  matchRoundWords,
  playDuelMatch,
} from '../../../../src/renderer/src/gamehub/rounds/duels';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import { matchLine } from '../../../../src/renderer/src/studios/games/game-sections/RoundSection';
import { matchBoxes } from '../../../../src/renderer/src/studios/games/game-sections/SeriesSection';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { gamesProjectOf } from '../../../../src/renderer/src/tryit/grounds';
import { toSimFiles } from '../../../../src/renderer/src/tryit/session-source';
import { schemaIndex } from '../../forms/schemas';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../../lazy-chunks';
import { expectPlain } from '../../plain-sweep';
import { schemaState } from '../blocks-items/harness';
import { gameOf, loweredProject, playStarter, starterProject } from './sky-rounds';

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let schema: SchemaContextState;
beforeAll(async () => {
  const index = await schemaIndex();
  schema = schemaState(bundle, index);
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

const duels = () => starterProject('duels', bundle.target);

/** The whole match of the Duels starter played on its real lowered files, as Try it plays it. */
function playStarterMatch(target: Target): { match: DuelMatch; source: LocalWorldSource } {
  const project = starterProject('duels', target);
  const lowered = loweredProject(project, target);
  const facts = roundFactsOf(project.namespaces[0]?.elements ?? []);
  if (facts === undefined) throw new Error('no game');
  const source = new LocalWorldSource({
    files: toSimFiles(lowered.files),
    target: target as never,
    seed: 7,
    logLimit: 100_000,
    games: gamesProjectOf(project),
  });
  source.functions.state.corner = cornerFor(focusOf(DUELS_ROUND, facts));
  source.tick();
  return { match: playDuelMatch(source, facts), source };
}

describe('Duels in the Game Studio', () => {
  it('a match of several rounds: the strip names each round of a practice match, and follows an edit', async () => {
    const { data } = renderProject(duels());
    await find('game-studio');
    const rounds = () =>
      within(screen.getByTestId('game-series-strip')).getAllByTestId('game-series-round');
    expect(rounds()).toHaveLength(3);
    expect(screen.getByTestId('game-series-arena').textContent).toBe(
      'Before each round the arena is put back: reset places arena again.',
    );
    const words = await screen.findByText(
      /won it 2 to 1\.$/,
      { selector: '[data-testid="game-series-words"]' },
      { timeout: 30_000 },
    );
    expect(words.textContent).toBe(
      'The first to win 2 of 3 rounds wins the match. In a practice match Ann won it 2 to 1.',
    );
    expect(rounds().map((one) => [one.firstChild?.textContent, one.dataset.won])).toEqual([
      ['Round 1 of 3, Ann 0, Sam 0', 'Ann'],
      ['Round 2 of 3, Ann 1, Sam 0', 'Sam'],
      ['Round 3 of 3, Ann 1, Sam 1', 'Ann'],
    ]);
    expect(screen.getByTestId('game-series-kits').textContent).toBe(
      'Ann played with the Bow kit; Sam played with the Sword kit (chose none).',
    );
    change('game-series-best-of', '5');
    expect(mechanic(data(), 'series').best_of).toBe(5);
    expect(rounds()).toHaveLength(5);
    expect(screen.getByTestId('game-series-words').textContent).toMatch(
      /^The first to win 3 of 5 rounds wins the match\./,
    );
    change('game-series-between', '12');
    expect(mechanic(data(), 'series').seconds_between).toBe(12);
    fireEvent.click(screen.getByTestId('game-series-stays'));
    expect(mechanic(data(), 'series').winner_stays).toBe(true);
    expect(screen.getByTestId('game-round-match').textContent).toBe(
      'Played as a match: the first player to win 3 of 5 rounds wins it, with 12 seconds between rounds; the winner stays on for the next match.',
    );
  }, 60_000);

  it('choosing a kit: the menu as players see it follows an edit, and the kits played with', async () => {
    const { data } = renderProject(duels());
    await find('game-studio');
    const menu = await within(screen.getByTestId('game-kit-choice-menu')).findByText(
      'Choose a kit',
      {},
      { timeout: LAZY_CHUNK_TIMEOUT_MS },
    );
    expect(menu).toBeTruthy();
    const shown = () => screen.getByTestId('game-kit-choice-menu').textContent ?? '';
    for (const name of ['Sword', 'Bow', 'Axe', 'Keep my kit']) expect(shown()).toContain(name);
    expect(screen.getAllByTestId('game-kit-choice-kit')).toHaveLength(3);
    expect(screen.getByTestId('game-kit-choice-words').textContent).toBe(
      'The menu opens for everyone before each round; the countdown lasts at least 10 seconds so they can choose. A player who chooses nothing gets the Sword kit.',
    );
    const played = await screen.findAllByTestId('game-kit-choice-player', {}, { timeout: 30_000 });
    expect(played.map((one) => one.textContent)).toEqual([
      'Ann played with the Bow kit',
      'Sam played with the Sword kit (chose none)',
    ]);
    change('game-kit-choice-name-2', 'Battle axe');
    expect((mechanic(data(), 'kit_choice').kits as { name?: string }[])[2]?.name).toBe(
      'Battle axe',
    );
    await waitFor(() => expect(shown()).toContain('Battle axe'), { timeout: 3000 });
    change('game-kit-choice-when', 'lobby');
    expect(mechanic(data(), 'kit_choice').when).toBe('lobby');
    expect(screen.getByTestId('game-kit-choice-words').textContent).toMatch(
      /^The menu opens in the lobby/,
    );
    fireEvent.click(screen.getByTestId('game-kit-choice-add'));
    expect((mechanic(data(), 'kit_choice').kits as Json[]).length).toBe(4);
    fireEvent.click(screen.getByTestId('game-kit-choice-remove-3'));
    expect((mechanic(data(), 'kit_choice').kits as Json[]).length).toBe(3);
  }, 60_000);

  it('players and rounds: the match beside its rounds, and what a round keeps in More options', async () => {
    const { data } = renderProject(duels());
    await find('game-studio');
    expect(screen.getByTestId('game-round-match').textContent).toBe(
      'Played as a match: the first player to win 2 of 3 rounds wins it, with 5 seconds between rounds.',
    );
    const keeps = screen.getByTestId('game-round-keeps');
    expect(keeps.closest('[data-more-options]')).not.toBeNull();
    expect(data().keeps).toBeUndefined();
    fireEvent.click(screen.getByTestId('game-round-keeps-spawn_points'));
    expect(data().keeps).toEqual(['spawn_points']);
    fireEvent.click(screen.getByTestId('game-round-keeps-border'));
    expect(data().keeps).toEqual(['border', 'spawn_points']);
    fireEvent.click(screen.getByTestId('game-round-keeps-border'));
    fireEvent.click(screen.getByTestId('game-round-keeps-spawn_points'));
    expect(data().keeps).toBeUndefined();
  });

  it('is in plain words with More options closed', async () => {
    window.msmMoreOptionsOpen = false;
    renderProject(duels());
    const studio = await find('game-studio');
    await within(studio).findByTestId('game-round-line', {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });
    expectPlain(studio);
    expect(screen.getByTestId('game-made-of-words').textContent).toMatch(/^Plays without mods: /);
  });
});

describe('the catalogue card', () => {
  it('reads a battle for two that plays without mods', () => {
    const needsMod = !loweredProject(duels(), bundle.target).files.every(
      (file) => file.layer === 'datapack' || file.layer === 'resourcepack',
    );
    expect(needsMod).toBe(false);
    const card = buildCatalogue({
      starters: libraryStarters,
      examples: [],
      target: null,
      exampleFor: () => undefined,
      needsMod: new Map([['duels', needsMod]]),
    }).types.find((one) => one.id === 'duels');
    expect(card).toMatchObject({
      comingSoon: false,
      category: 'battle',
      playersLabel: '2 players',
      mark: 'without-mods',
    });
  });
});

describe('the match in words', () => {
  it('reads the rounds, the kits and the winner from what the game said', () => {
    const words = matchOf([
      'To Ann: You will play with the Bow kit.',
      'To Sam: You chose no kit: you play with the Sword kit.',
      'Round 1 of 3 of the match: the first to win 2 rounds wins it.',
      'Ann has won 1 of the 2 rounds needed.',
      'Sam has won 0 of the 2 rounds needed.',
      'Round 2 of 3 of the match: the first to win 2 rounds wins it.',
      'Ann has won 2 of the 2 rounds needed.',
      'Sam has won 0 of the 2 rounds needed.',
      'Ann won the match of Duels!',
    ]);
    expect(words.winner).toBe('Ann');
    expect(words.over).toBe(true);
    expect([...words.kits]).toEqual([
      ['Ann', 'Bow'],
      ['Sam', 'Sword'],
    ]);
    expect(words.defaulted).toEqual(['Sam']);
    expect(words.matchRounds.map((one) => matchRoundWords(one, ['Ann', 'Sam']))).toEqual([
      'Round 1 of 3, Ann 0, Sam 0',
      'Round 2 of 3, Ann 1, Sam 0',
    ]);
    // Before a match is played, the strip names the rounds alone.
    expect(matchBoxes(3, null).map((one) => one.words)).toEqual([
      'Round 1 of 3',
      'Round 2 of 3',
      'Round 3 of 3',
    ]);
    expect(
      matchLine({ mechanics: [{ type: 'series', best_of: 7, by: 'teams', seconds_between: 0 }] }),
    ).toBe('Played as a match: the first team to win 4 of 7 rounds wins it.');
  });
});

describe.each(builtInTargets.map((one) => [one.target.id, one.target] as const))(
  'Duels on %s, from the starter’s real lowered files',
  (_id, target) => {
    // A game whose kill pairs or menus need the target's data forms (ADR 0132; none on an older
    // target, ADR 0158 D9).
    it.runIf(target.dataForms !== undefined)(
      'the round script: Ann chooses the bow, Sam nothing, and Ann wins the first round',
      () => {
        expect(roundScriptFor('duels')).toBe(DUELS_ROUND);
        const { run } = playStarter('duels', target);
        expect(run.won).toBe(true);
        expect(run.winners).toEqual(['Ann']);
        expect(run.lines).toContain('To Ann: You will play with the Bow kit.');
        expect(run.lines).toContain('To Sam: You chose no kit: you play with the Sword kit.');
        expect(run.lines).toContain(
          'Round 1 of 3 of the match: the first to win 2 rounds wins it.',
        );
        expect(run.lines).toContain('Ann won the round of Iron Pit!'.replace('Iron Pit', 'Duels'));
      },
    );

    // A game whose kill pairs or menus need the target's data forms (ADR 0132; none on an older
    // target, ADR 0158 D9).
    it.runIf(target.dataForms !== undefined)(
      'the match: three rounds, Ann wins it 2 to 1; Cid, who came late, only watches',
      () => {
        const { match, source } = playStarterMatch(target);
        expect(match.over).toBe(true);
        expect(match.winner).toBe('Ann');
        expect(match.rounds.map((one) => one.winners)).toEqual([['Ann'], ['Sam'], ['Ann']]);
        expect(match.lines).toContain('Ann won the match of Duels!');
        expect(source.functions.state.score('Ann', 'demo.msm_wins')).toBe(2);
        expect(source.functions.state.score('Sam', 'demo.msm_wins')).toBe(1);
        expect(match.matchRounds.map((one) => matchRoundWords(one, ['Ann', 'Sam']))).toEqual([
          'Round 1 of 3, Ann 0, Sam 0',
          'Round 2 of 3, Ann 1, Sam 0',
          'Round 3 of 3, Ann 1, Sam 1',
        ]);
        // A player who chose nothing gets the default kit, each round.
        expect(match.kits.get('Sam')).toBe('Sword');
        expect(match.defaulted).toEqual(['Sam']);
        expect(match.kits.get('Ann')).toBe('Bow');
        expect(match.lines.some((line) => /^Cid .*(won|has won)/.test(line))).toBe(false);
        expect(match.lines.some((line) => line.startsWith('To Cid: You chose no kit'))).toBe(false);
      },
    );
  },
);

/**
 * Seven practice players wait for a Duels game, standing still, for 130 seconds after the
 * countdown (two of them play the round); the sim's function engine counts the commands each tick
 * runs.
 */
function tickCost() {
  const target = bundle.target;
  const project = duels();
  const lowered = loweredProject(project, target);
  const facts = roundFactsOf(project.namespaces[0]?.elements ?? []);
  if (facts === undefined) throw new Error('no game');
  const names = ['Alex', 'Sam', 'Kai', 'Noor', 'Ravi', 'Mia', 'Leo'];
  const lobby = facts.lobbySpawn;
  const script: RoundScript = {
    ...DUELS_ROUND,
    players: names,
    steps: () =>
      names.map((who, n) => ({
        at: 0,
        action: {
          do: 'join' as const,
          who,
          ...(lobby === undefined
            ? {}
            : { at: { pos: [lobby[0] + (n % 5) - 2, lobby[1], lobby[2]] as const } }),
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
  const startAt = 15 * 20 + 40;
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
  it('Duels runs at most a few hundred commands a tick', () => {
    const cost = tickCost();
    expect(cost.playing).toBe(true);
    process.stderr.write(
      `B885 tick cost duels: mean ${cost.mean.toFixed(1)}, most ${cost.most} commands a tick\n`,
    );
    expect(cost.most).toBeLessThan(400);
  });
});
