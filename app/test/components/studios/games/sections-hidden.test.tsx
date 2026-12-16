// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B748 (ADR 0132; plan `docs/PLAN-game-studio.md` B748): the game types Hide and seek and Build
 * battle in the Game Studio and the hub. Their starters' games open with **Disguises**, **Build
 * plots**, **Themes** and **Voting**, each with a live view drawn from a practice round of the
 * real lowered files that follows an edit (the hiders as their disguise with a ring only the
 * Studio draws, the seekers' hold on the round strip and the finds as lines; the plots from above
 * with each builder and their points, the theme as the screen shows it, and the votes added up as
 * they came); with every More options open each field of the four mechanics has a place; the
 * four are offered by **Add something**; the catalogue cards read "Plays without mods"; and each
 * type's round script plays to a winner from the real lowered files of its starter on both
 * targets, in the Studio's live round too. The tick cost with seven practice players is measured
 * as sim commands a tick.
 */
import { CommandStack, commands, type Json, type Project, type ResourceLocation } from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';
import gamesPlugin from '@msm/plugin-games';
import { LocalWorldSource } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cornerFor,
  focusOf,
  gameHolder,
  gameObjective,
  ROUND_STATES,
  RoundPlayer,
  type RoundScript,
  roundFactsOf,
} from '../../../../src/renderer/src/gamehub/rounds';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import {
  isRoundPlay,
  lowerRoundFiles,
  playRound,
  roundElements,
} from '../../../../src/renderer/src/studios/games/game-sections/round-play';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { gamesProjectOf } from '../../../../src/renderer/src/tryit/grounds';
import { toSimFiles } from '../../../../src/renderer/src/tryit/session-source';
import { schemaIndex } from '../../forms/schemas';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../../lazy-chunks';
import { expectPlain } from '../../plain-sweep';
import { schemaState } from '../blocks-items/harness';
import {
  gameOf,
  HIDDEN_STARTERS,
  loweredProject,
  playStarter,
  starterProject,
} from './hidden-rounds';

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
const commit = (testId: string, value: string) => {
  const input = screen.getByTestId(testId);
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};
const mechanic = (data: { [key: string]: Json }, type: string) =>
  (data.mechanics as { [key: string]: Json }[]).find((one) => one.type === type) as {
    [key: string]: Json;
  };
/** Waits until the sections' practice round has played (the live views show what it said). */
const played = (testId: string, count: number) =>
  waitFor(() => expect(screen.getAllByTestId(testId).length).toBe(count), {
    timeout: LAZY_CHUNK_TIMEOUT_MS,
  });

const hide = () => starterProject('hide-and-seek', bundle.target);
const build = () => starterProject('build-battle', bundle.target);

describe('the two types in the Game Studio', () => {
  it('Hide and seek: the hiders as their disguise with a ring, the hold and the finds', async () => {
    const { data } = renderProject(hide());
    await find('game-disguise');
    await played('game-disguise-hider', 2);
    const map = screen.getByTestId('game-disguise-map');
    expect(within(map).getAllByTestId('game-disguise-ring')).toHaveLength(2);
    expect(within(map).getAllByTestId('game-disguise-seeker').length).toBeGreaterThan(0);
    expect(within(map).getAllByTestId('game-disguise-find')).toHaveLength(2);
    const words = screen.getAllByTestId('game-disguise-find-words').map((one) => one.textContent);
    expect(words).toEqual([
      'Sam hid as oak leaves; Alex found them.',
      'Kai hid as oak leaves; Alex found them.',
    ]);
    const strip = screen.getByTestId('game-disguise-strip');
    expect(within(strip).getByTestId('game-disguise-hold')).toBeTruthy();
    expect(within(strip).getAllByTestId('game-disguise-strip-find')).toHaveLength(2);
    expect(screen.getByTestId('game-disguise-mod-note').textContent).toContain(
      'A true disguise needs MSM’s mod',
    );
    // An edit: arrows no longer find a hider.
    fireEvent.click(screen.getByTestId('game-disguise-found-by-arrow'));
    expect(mechanic(data(), 'disguise').found_by).toEqual(['hit', 'use', 'body_hit']);
    change('game-disguise-when-found', 'out');
    expect(mechanic(data(), 'disguise').when_found).toBe('out');
  });

  it('Build battle: the plots from above with each builder and their points', async () => {
    const { data } = renderProject(build());
    await find('game-plots');
    await played('game-plots-points', 2);
    const map = screen.getByTestId('game-plots-map');
    const plots = within(map).getAllByTestId('game-plots-plot');
    expect(plots).toHaveLength(16);
    expect(plots[0]?.textContent).toBe('Alex5 points');
    expect(plots[1]?.textContent).toBe('Sam2 points');
    expect(within(map).getByTestId('game-plots-lobby')).toBeTruthy();
    expect(screen.getByTestId('game-plots-words').textContent).toMatch(
      /^16 plots of 16 by 16, 24 high, 4 to a row\. In a practice round Alex built on plot 1 and Sam built on plot 2\. The theme was .+\.$/,
    );
    expect(screen.getByTestId('game-plots-limit').textContent).toContain('barrier blocks');
    commit('game-plots-count', '8');
    expect(mechanic(data(), 'plots').count).toBe(8);
    await waitFor(() =>
      expect(
        within(screen.getByTestId('game-plots-map')).getAllByTestId('game-plots-plot'),
      ).toHaveLength(8),
    );
  });

  it('Build battle: each theme’s chance and the theme picked, as a title or in the chat', async () => {
    const { data } = renderProject(build());
    await find('game-themes');
    await waitFor(() => expect(screen.getByTestId('game-themes-title')).toBeTruthy(), {
      timeout: LAZY_CHUNK_TIMEOUT_MS,
    });
    const chances = screen.getAllByTestId('game-themes-chance');
    expect(chances).toHaveLength(12);
    const picked = chances.filter((one) => one.dataset.picked === 'true');
    expect(picked).toHaveLength(1);
    const title = screen.getByTestId('game-themes-title').textContent ?? '';
    expect(picked[0]?.textContent).toContain(title);
    // The chances follow the weights.
    const before = chances[0]?.textContent;
    commit('game-themes-0-weight', '100');
    expect(
      ((mechanic(data(), 'themes').themes as Json[])[0] as { [key: string]: Json }).weight,
    ).toBe(100);
    expect(screen.getAllByTestId('game-themes-chance')[0]?.textContent).not.toBe(before);
    fireEvent.click(screen.getByTestId('game-themes-show-title'));
    expect(mechanic(data(), 'themes').show_title).toBe(false);
    await waitFor(
      () => expect(screen.getByTestId('game-themes-chat').textContent).toMatch(/^The theme is: /),
      { timeout: LAZY_CHUNK_TIMEOUT_MS },
    );
    fireEvent.click(screen.getByTestId('game-themes-add'));
    expect((mechanic(data(), 'themes').themes as Json[]).length).toBe(13);
  });

  it('Build battle: the vote dialog and the votes added up as they came', async () => {
    const { data } = renderProject(build());
    await find('game-voting');
    await played('game-voting-plot', 2);
    const options = () => screen.getByTestId('game-voting-options').children.length;
    expect(options()).toBe(5);
    const plots = screen.getAllByTestId('game-voting-plot');
    expect(plots.map((one) => one.textContent)).toEqual([
      'Alex’s plot: Sam 5 = 5 points',
      'Sam’s plot: Alex 2 = 2 points',
    ]);
    expect(screen.getByTestId('game-voting-won').textContent).toBe(
      'Alex won the round of Build battle!',
    );
    commit('game-voting-highest', '7');
    expect(mechanic(data(), 'voting').highest).toBe(7);
    expect(options()).toBe(7);
    fireEvent.click(screen.getByTestId('game-voting-skip-own'));
    expect(mechanic(data(), 'voting').skip_own).toBe(false);
  });

  it.each([
    ['Hide and seek', hide],
    ['Build battle', build],
  ])('%s is in plain words with More options closed', async (_name, make) => {
    window.msmMoreOptionsOpen = false;
    renderProject(make());
    const studio = await find('game-studio');
    await within(studio).findByTestId('game-round-line', {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });
    expectPlain(studio);
    expect(screen.getByTestId('game-made-of-words').textContent).toMatch(/^Plays without mods: /);
  });
});

describe.each(builtInTargets.map((one) => [one.target.id, one.target] as const))(
  'the round scripts on %s, from the starters’ real lowered files',
  (_id, target) => {
    // A game whose kill pairs or menus need the target's data forms (ADR 0132; none on an older
    // target, ADR 0158 D9).
    it.runIf(target.dataForms !== undefined)(
      'Hide and seek: the seeker is held, then finds both hiders; the seekers win',
      () => {
        const { run } = playStarter('hide-and-seek', target);
        expect(run.won).toBe(true);
        const held = run.lines.indexOf('Seekers: wait 30 seconds while the others get away.');
        const go = run.lines.indexOf('Go! Seekers can move.');
        expect(held).toBeGreaterThan(run.lines.indexOf('Hide and seek: the round has started.'));
        expect(go).toBeGreaterThan(held);
        expect(run.lines).toContain(
          'To Sam: You are in disguise: hide, and keep still when a seeker comes near.',
        );
        // Sam's disguise is hit, Kai is shot; each found hider seeks too.
        expect(run.lines.indexOf('Alex hit the interaction.')).toBeGreaterThan(go);
        expect(run.lines.indexOf('Sam was found!')).toBeGreaterThan(go);
        expect(run.lines).toContain('To Sam: You were found: now you seek the others.');
        expect(run.lines).toContain('Kai was found!');
        expect(run.lines).toContain('Alex shot Kai.');
        expect(run.lines).toContain('Every hider was found.');
        expect(run.winners).toEqual(['Alex', 'Sam', 'Kai']);
        expect(run.lines).toContain('Alex, Sam, Kai won the round of Hide and seek!');
      },
    );

    it('Build battle: each builds on a plot of their own, the votes are added up; the most points win', () => {
      const { run } = playStarter('build-battle', target);
      expect(run.won).toBe(true);
      expect(run.lines).toContain('To Alex: This is your plot: build here. It is plot 1.');
      expect(run.lines).toContain('To Sam: This is your plot: build here. It is plot 2.');
      expect(run.lines.some((line) => /^The theme is: .+$/.test(line))).toBe(true);
      expect(run.lines).toContain('Building is over: now everyone judges each plot in turn.');
      const alex = run.lines.indexOf('Judging the plot of Alex: vote from 1 to 5.');
      const sam = run.lines.indexOf('Judging the plot of Sam: vote from 1 to 5.');
      expect(alex).toBeGreaterThan(0);
      expect(run.lines.indexOf('Sam picked 5.')).toBeGreaterThan(alex);
      expect(run.lines.indexOf('Alex got 5 points for their plot.')).toBeGreaterThan(alex);
      expect(sam).toBeGreaterThan(alex);
      expect(run.lines.indexOf('Alex picked 2.')).toBeGreaterThan(sam);
      expect(run.lines).toContain('Sam got 2 points for their plot.');
      // A builder's own vote is left out.
      expect(run.lines).not.toContain('Alex picked 5.');
      expect(run.winners).toEqual(['Alex']);
      expect(run.lines).toContain('Alex won the round of Build battle!');
    });

    // A game whose kill pairs or menus need the target's data forms (ADR 0132; none on an older
    // target, ADR 0158 D9).
    it.runIf(target.dataForms !== undefined)(
      'plays in the Studio’s live round on the games files alone',
      async () => {
        for (const id of HIDDEN_STARTERS) {
          const project = starterProject(id, target);
          const game = gameOf(project);
          const elements = roundElements(project, game);
          const play = playRound({
            files: await lowerRoundFiles(elements, target),
            elements,
            gameId: game.id,
            target,
          });
          expect(isRoundPlay(play) && play.won, id).toBe(true);
        }
      },
    );
  },
);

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
  // Each tick's count, the ticks that ran no command as 0.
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
  it.each(['hide-and-seek', 'build-battle'])(
    '%s runs at most a few hundred commands a tick',
    (id) => {
      const cost = tickCost(id);
      expect(cost.playing, id).toBe(true);
      // Reported in the brief's report: the mean and the most commands in one tick of 130
      // seconds’ play, the disguises following their hiders and the plots' walls included.
      process.stderr.write(
        `B748 tick cost ${id}: mean ${cost.mean.toFixed(1)}, most ${cost.most} commands a tick\n`,
      );
      expect(cost.most).toBeLessThan(400);
    },
  );
});
