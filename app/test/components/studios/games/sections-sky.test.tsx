// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B746 (ADR 0132; plan `docs/PLAN-game-studio.md` B746): the game types Sky battles, Survival
 * games and UHC in the Game Studio and the hub. Their starters' games open with **Start spots**,
 * **Loot chests**, **A safe start**, **Healing** and the border's damage and warning, each with a
 * live view that follows an edit (the spots and islands from above, the chests full or emptied
 * with the time to the next refill, the safe start on the round strip, health under names, the
 * border's wall and warning band); with every More options open each field of the four mechanics
 * and the border's new fields has a place; the four are offered by **Add something**; the
 * catalogue cards read "Plays without mods"; and each type's round script plays to a winner from
 * the real lowered files of its starter on both targets, in the Studio's live round too. The
 * tick cost with seven practice players is measured as sim commands a tick.
 */
import { CommandStack, commands, type Json, type Project, type ResourceLocation } from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';
import gamesPlugin from '@msm/plugin-games';
import { LocalWorldSource } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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
import { gameOf, loweredProject, playStarter, SKY_STARTERS, starterProject } from './sky-rounds';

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
const mechanic = (data: { [key: string]: Json }, type: string) =>
  (data.mechanics as { [key: string]: Json }[]).find((one) => one.type === type) as {
    [key: string]: Json;
  };

const sky = () => starterProject('sky-battles', bundle.target, { size: 'small' });
const survival = () => starterProject('survival-games', bundle.target);
const uhc = () => starterProject('uhc', bundle.target);

describe('the three types in the Game Studio', () => {
  it('Sky battles: the start spots and islands from above follow an edit', async () => {
    const { data } = renderProject(sky());
    await find('game-studio');
    const map = screen.getByTestId('game-start-spots-map');
    expect(within(map).getAllByTestId('game-start-spots-spot')).toHaveLength(4);
    expect(within(map).getAllByTestId('game-start-spots-island')).toHaveLength(4);
    expect(within(map).getByTestId('game-start-spots-border')).toBeTruthy();
    expect(screen.getByTestId('game-start-spots-words').textContent).toBe(
      '4 spots, one for each player; 4 islands are placed again when a round starts.',
    );
    // An island is drawn the size of the mod's own island building (5 by 5).
    const [island] = within(map).getAllByTestId('game-start-spots-island');
    expect(island?.getAttribute('width')).toBe('5');
    fireEvent.click(screen.getByTestId('game-start-spots-add'));
    expect((mechanic(data(), 'start_spots').spots as Json[]).length).toBe(5);
    expect(
      within(screen.getByTestId('game-start-spots-map')).getAllByTestId('game-start-spots-spot'),
    ).toHaveLength(5);
    change('game-start-spots-per', 'team');
    expect(mechanic(data(), 'start_spots').per).toBe('team');
    expect(screen.getByTestId('game-start-spots-words').textContent).toContain('one for each team');
  });

  it('Sky battles: the chests are full at the start and empty as the round goes on', async () => {
    renderProject(sky());
    await find('game-studio');
    const chests = () =>
      within(screen.getByTestId('game-loot-refill-map')).getAllByTestId('game-loot-refill-chest');
    expect(chests()).toHaveLength(8);
    expect(chests().every((chest) => chest.dataset.full === 'yes')).toBe(true);
    expect(screen.getByTestId('game-loot-refill-words').textContent).toBe(
      '8 of 8 full; they are filled only when a round starts.',
    );
    change('game-loot-refill-moment', '100');
    expect(chests().filter((chest) => chest.dataset.full === 'no').length).toBeGreaterThan(0);
  });

  it('Survival games: the time to the next refill and the safe start on the round strip', async () => {
    const { data } = renderProject(survival());
    await find('game-studio');
    expect(screen.getByTestId('game-loot-refill-words').textContent).toBe(
      '12 of 12 full; filled again in 2:00.',
    );
    change('game-loot-refill-moment', '30');
    expect(screen.getByTestId('game-loot-refill-words').textContent).toMatch(
      /full; filled again in 1:30\.$/,
    );
    change('game-loot-refill-every', '60');
    expect(mechanic(data(), 'loot_refill').every_seconds).toBe(60);
    expect(screen.getByTestId('game-loot-refill-words').textContent).toMatch(/in 30 s\.$/);

    const parts = () =>
      screen.getAllByTestId('game-grace-strip-part').map((part) => part.textContent);
    expect(parts()).toEqual(['Countdown 10 s', 'Safe start 30 s', 'Fighting 1:00']);
    change('game-grace-seconds-count', '45');
    expect(mechanic(data(), 'grace').seconds).toBe(45);
    expect(parts()).toEqual(['Countdown 10 s', 'Safe start 45 s', 'Fighting 1:00']);
    expect(screen.getByTestId('game-grace-words').textContent).toContain(
      'Nobody can hurt another player for the first 45 seconds of a round',
    );
  });

  it('UHC: health under names and in the list, and healing turned back on', async () => {
    const { data } = renderProject(uhc());
    await find('game-studio');
    expect(screen.getAllByTestId('game-healing-under-name')).toHaveLength(3);
    expect(screen.getByTestId('game-healing-list')).toBeTruthy();
    expect(screen.getByTestId('game-healing-words').textContent).toContain(
      'health does not come back by itself',
    );
    fireEvent.click(screen.getByTestId('game-healing-under-names'));
    expect(mechanic(data(), 'healing').under_names).toBe(false);
    expect(screen.queryAllByTestId('game-healing-under-name')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('game-healing-natural'));
    expect(mechanic(data(), 'healing').natural).toBe(true);
    expect(screen.getByTestId('game-healing-words').textContent).toContain(
      'Health comes back by itself',
    );
  });

  it('UHC: the border’s wall, the size it closes to, its warning band and where it hurts', async () => {
    const { data } = renderProject(uhc());
    await find('game-studio');
    const map = screen.getByTestId('game-border-map');
    for (const part of [
      'game-border-wall',
      'game-border-shrink-to-line',
      'game-border-warning-band',
      'game-border-hurt-line',
    ]) {
      expect(within(map).getByTestId(part), part).toBeTruthy();
    }
    const words = () => screen.getByTestId('game-border-live-words').textContent;
    expect(words()).toBe(
      '1,000 blocks across; from 10 minutes into a round it closes to 50 across over 50 minutes. Players more than 2 blocks past it lose 0.5 health a second for each block further. The screen turns red within 20 blocks of it or 1 minute before it reaches them.',
    );
    change('game-border-damage-amount', '2');
    expect(mechanic(data(), 'border').damage).toEqual({ amount: 2, buffer: 2 });
    expect(words()).toContain('lose 2 health a second');
    change('game-border-warning-distance', '8');
    expect((mechanic(data(), 'border').warning as { distance: number }).distance).toBe(8);
    fireEvent.click(screen.getByTestId('game-border-warns'));
    expect(mechanic(data(), 'border').warning).toBeUndefined();
    expect(
      within(screen.getByTestId('game-border-map')).queryByTestId('game-border-warning-band'),
    ).toBeNull();
    fireEvent.click(screen.getByTestId('game-border-hurts'));
    expect(mechanic(data(), 'border').damage).toBeUndefined();
    fireEvent.click(screen.getByTestId('game-border-hurts'));
    expect(mechanic(data(), 'border').damage).toEqual({ amount: 0.2, buffer: 5 });
  });

  it.each([
    ['Sky battles', sky],
    ['Survival games', survival],
    ['UHC', uhc],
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
    it('Sky battles: each starts on an island of their own; the last one standing wins', () => {
      const { run } = playStarter('sky-battles', target, { size: 'small' });
      expect(run.won).toBe(true);
      expect(run.lines).toContain('Kai was slain by Sam');
      expect(run.lines).toContain('Sam was slain by Alex');
      expect(run.winners).toEqual(['Alex']);
      expect(run.lines).toContain('Alex won the round of Sky battles!');
    });

    it('Survival games: a hit in the safe start is refused; after it the last one standing wins', () => {
      const { run } = playStarter('survival-games', target);
      expect(run.won).toBe(true);
      const refused = run.lines.indexOf(
        'Players cannot hurt each other: the game rule pvp is off.',
      );
      const over = run.lines.indexOf('The safe start is over: players can hurt each other now.');
      expect(refused).toBeGreaterThan(run.lines.indexOf('Survival games: the round has started.'));
      expect(over).toBeGreaterThan(refused);
      expect(run.lines.indexOf('Sam was slain by Alex')).toBeGreaterThan(over);
      expect(run.winners).toEqual(['Kai']);
      expect(run.lines).toContain('Kai won the round of Survival games!');
    });

    it('UHC: no healing, health shown; the last one standing wins', () => {
      const { run, source } = playStarter('uhc', target);
      expect(run.won).toBe(true);
      expect(run.lines).toContain('Alex hit Kai.');
      expect(run.lines).toContain('Sam was slain by Kai');
      expect(run.winners).toEqual(['Alex']);
      expect(run.lines).toContain('Alex won the round of UHC!');
      // The round is over: the game rule is back to normal, read at the target's value on a new
      // world (`gameRules.defaults`; none on an older target, ADR 0158 D9).
      if (target.gameRules?.defaults !== undefined) {
        expect(source.functions.state.games.rule('natural_health_regeneration')).not.toBe(false);
      }
    });

    it('plays in the Studio’s live round on the games files alone', async () => {
      for (const id of SKY_STARTERS) {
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
    });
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
  // The steps join everyone at once; the round then ticks for a minute after the countdown.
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
  it.each([
    ['sky-battles', { size: 'medium' }],
    ['survival-games', { size: 'small' }],
    ['uhc', {}],
  ] as const)('%s runs at most a few hundred commands a tick', (id, values) => {
    const cost = tickCost(id, values);
    expect(cost.playing, id).toBe(true);
    // Reported in the brief's report: the mean and the most commands in one tick of 130 seconds’
    // play, seconds and refills included.
    process.stderr.write(
      `B746 tick cost ${id}: mean ${cost.mean.toFixed(1)}, most ${cost.most} commands a tick\n`,
    );
    expect(cost.most).toBeLessThan(400);
  });
});
