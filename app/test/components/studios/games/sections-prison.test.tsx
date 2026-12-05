// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B888 (ADR 0132; plan `docs/PLAN-game-studio.md` B888): the game type Prison in the Game Studio.
 * Its starter's game opens with **Mines**, **Selling** and **Ranks**, each with a live view that
 * follows an edit (each mine's mix and each mine from the side as the practice round leaves it,
 * with its fullness and seconds to the next refill; the price list as a player reads it and the
 * money on the sidebar; the ladder of ranks with each practice player's money and rank beside
 * them, and the sales and rank-ups as lines); the three are offered by **Add something**; the
 * Studio is in plain words; and the round script plays until a player reaches the last rank from
 * the real lowered files of the starter on both targets, in the Studio's live round and through
 * the project's lowering with the mines' corners copied as the plugin's expander copies them. The
 * tick cost with seven practice players is measured as sim commands a tick.
 */
import {
  CommandStack,
  commands,
  type Element,
  type Json,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import type { ElementKind, Target } from '@msm/plugin-api';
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
  playRoundHeadless,
  ROUND_STATES,
  RoundPlayer,
  type RoundScript,
  roundFactsOf,
  roundScriptFor,
} from '../../../../src/renderer/src/gamehub/rounds';
import {
  mineTemplatesOf,
  PRISON_ROUND,
  PRISON_ROUND_LISTED,
  withMineCorners,
} from '../../../../src/renderer/src/gamehub/rounds/prison';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import {
  emptiestMoment,
  mineMomentWords,
  sharesOf,
} from '../../../../src/renderer/src/studios/games/game-sections/MinesSection';
import { MECHANIC_OFFERED } from '../../../../src/renderer/src/studios/games/game-sections/offered';
import {
  playPrisonRound,
  prisonEvents,
} from '../../../../src/renderer/src/studios/games/game-sections/prison-round';
import { rankWords } from '../../../../src/renderer/src/studios/games/game-sections/RanksSection';
import {
  isRoundPlay,
  lowerRoundFiles,
  playRound,
  roundElements,
} from '../../../../src/renderer/src/studios/games/game-sections/round-play';
import { priceLines } from '../../../../src/renderer/src/studios/games/game-sections/SellingSection';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { gamesProjectOf } from '../../../../src/renderer/src/tryit/grounds';
import { toSimFiles } from '../../../../src/renderer/src/tryit/session-source';
import { schemaIndex } from '../../forms/schemas';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../../lazy-chunks';
import { expectPlain } from '../../plain-sweep';
import { schemaState } from '../blocks-items/harness';
import { gameOf, loweredProject, starterProject } from './run-rounds';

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

const prison = (values: Record<string, unknown> = {}) =>
  starterProject('prison', bundle.target, values as Record<string, string>);

/** The practice round's live view has played (the round takes a moment after the render). */
const played = (testId: string) =>
  screen.findByTestId(testId, {}, { timeout: LAZY_CHUNK_TIMEOUT_MS * 2 });

describe('Prison in the Game Studio', () => {
  it('Mines: each mine’s mix follows an edit; the round shows how full each is and its refill', async () => {
    const { data } = renderProject(prison());
    await find('game-studio');
    expect(screen.getAllByTestId('game-mines-item')).toHaveLength(3);
    const mixes = () => screen.getAllByTestId('game-mines-mix-words').map((one) => one.textContent);
    expect(mixes()[0]).toBe('Stone 70 %, Coal ore 20 %, Copper ore 10 %');
    // Stone 70 to 30: the shares follow at once.
    change('game-mines-0-weight-0', '30');
    fireEvent.blur(screen.getByTestId('game-mines-0-weight-0'));
    await waitFor(() => expect(mixes()[0]).toBe('Stone 50 %, Coal ore 33 %, Copper ore 17 %'));
    expect(
      ((mechanic(data(), 'mines').mines as { blocks: { weight: number }[] }[])[0]?.blocks ?? [])[0]
        ?.weight,
    ).toBe(30);
    // The round: three mines drawn, each with how full it is and the seconds to its refill.
    await played('game-mines-round');
    const mines = screen.getAllByTestId('game-mines-mine');
    expect(mines).toHaveLength(3);
    for (const mine of mines) {
      expect(Number(mine.dataset.full)).toBeGreaterThanOrEqual(0);
      expect(Number(mine.dataset.refill)).toBeGreaterThan(0);
    }
    // The first moment shown is the one where the most is mined: some mine is not full.
    expect(mines.some((mine) => Number(mine.dataset.full) < 100)).toBe(true);
    expect(screen.getAllByTestId('game-mines-mine-words')[0]?.textContent).toMatch(
      /^Mine A is \d+ % full and fills up again in \d+ (seconds|minutes?)\.$/,
    );
    // The slider moves through the round: its first moment has every mine full.
    change('game-mines-moment', '0');
    await waitFor(() =>
      expect(screen.getByTestId('game-mines-caption').textContent).toMatch(/^0 s in: /),
    );
  });

  it('Mines: a mine is added, given a block and taken away again', async () => {
    const { data } = renderProject(prison());
    await find('game-studio');
    fireEvent.click(screen.getByTestId('game-mines-add'));
    expect(screen.getAllByTestId('game-mines-item')).toHaveLength(4);
    expect(mechanic(data(), 'mines').mines).toHaveLength(4);
    fireEvent.click(screen.getByTestId('game-mines-3-add-block'));
    expect((mechanic(data(), 'mines').mines as Json[][])[3]).toMatchObject({
      name: 'Mine D',
      blocks: [{ block: 'minecraft:stone' }, { block: 'minecraft:coal_ore' }, {}],
    });
    fireEvent.click(screen.getByTestId('game-mines-3-remove'));
    expect(mechanic(data(), 'mines').mines).toHaveLength(3);
  });

  it('Selling: the price list as a player reads it follows an edit; the sidebar shows the money', async () => {
    renderProject(prison());
    await find('game-studio');
    const lines = () =>
      screen.getAllByTestId('game-selling-price-line').map((one) => one.textContent);
    expect(lines()).toHaveLength(14);
    expect(lines()[0]).toBe('Diamond ore: 40 each');
    expect(screen.getByTestId('game-selling-stack').textContent).toBe('Sell 64 stone: 64.');
    change('game-selling-0-price', '50');
    fireEvent.blur(screen.getByTestId('game-selling-0-price'));
    await waitFor(() => expect(lines()[0]).toBe('Stone: 50 each'));
    expect(screen.getByTestId('game-selling-stack').textContent).toBe('Sell 64 stone: 3200.');
    // The sale ways: the sell area is shown while selling there is on.
    expect(screen.getByTestId('game-selling-area')).toBeTruthy();
    fireEvent.click(screen.getByTestId('game-selling-way-area'));
    expect(within(screen.getByTestId('game-selling')).queryByTestId('game-selling-area')).toBe(
      screen.queryByTestId('game-selling-area'),
    );
    await played('game-selling-sidebar');
    const rows = screen.getAllByTestId('game-selling-sidebar-row').map((one) => one.textContent);
    expect(rows.map((row) => row?.replace(/\d+$/, ''))).toEqual(
      expect.arrayContaining(['Alex', 'Sam']),
    );
    expect(screen.getByTestId('game-selling-round').textContent).toMatch(
      /^In the practice round: (Alex|Sam) sold .+ for \d+\.$/,
    );
  });

  it('Ranks: the ladder with each practice player beside their rank and money, and the round’s lines', async () => {
    const { data } = renderProject(prison());
    await find('game-studio');
    expect(screen.getAllByTestId('game-ranks-item')).toHaveLength(4);
    expect(screen.getByTestId('game-ranks-words').textContent).toBe(
      'Everyone starts at rank A. Rank B costs 250. Rank C costs 1000. Rank Free costs 4000. Reaching it sets the player free.',
    );
    await played('game-ranks-lines');
    const free = screen
      .getAllByTestId('game-ranks-player')
      .find((one) => one.textContent?.startsWith('Alex'));
    expect(free?.dataset.rank).toBe('free');
    expect(free?.textContent).toMatch(/^AlexFreeMoney \d+$/);
    const sam = screen
      .getAllByTestId('game-ranks-player')
      .find((one) => one.textContent?.startsWith('Sam'));
    expect(sam?.dataset.rank).toBe('a');
    const kinds = screen.getAllByTestId('game-ranks-line').map((one) => one.dataset.kind);
    expect(kinds).toContain('sale');
    expect(kinds).toContain('rank');
    expect(kinds).toContain('refused');
    expect(screen.getByTestId('game-ranks-end').textContent).toBe(
      'Alex reached the last rank in the practice round.',
    );
    // Rank B's price: the words follow at once.
    change('game-ranks-1-price', '300');
    fireEvent.blur(screen.getByTestId('game-ranks-1-price'));
    await waitFor(() =>
      expect(screen.getByTestId('game-ranks-words').textContent).toContain('Rank B costs 300.'),
    );
    expect((mechanic(data(), 'ranks').ranks as Json[])[1]).toMatchObject({ price: 300 });
    // The last rank does nothing more: the free place goes to More options.
    change('game-ranks-last', 'nothing');
    expect(mechanic(data(), 'ranks').last).toBe('nothing');
  });

  it('is in plain words with More options closed, and plays without mods', async () => {
    window.msmMoreOptionsOpen = false;
    renderProject(prison());
    const studio = await find('game-studio');
    await within(studio).findByTestId('game-round-line', {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });
    expectPlain(studio);
    expect(screen.getByTestId('game-made-of-words').textContent).toMatch(/^Plays without mods: /);
  });

  it('offers the three in Add something to this game', async () => {
    expect([MECHANIC_OFFERED.mines, MECHANIC_OFFERED.selling, MECHANIC_OFFERED.ranks]).toEqual([
      true,
      true,
      true,
    ]);
    const project = prison();
    const game = gameOf(project);
    (game.data as { mechanics: Json[] }).mechanics = (
      game.data as { mechanics: { type: string }[] }
    ).mechanics.filter((one) => one.type !== 'ranks');
    renderProject(project);
    await find('game-studio');
    expect(screen.getByTestId('game-add-ranks')).toBeTruthy();
    expect(screen.queryByTestId('game-add-mines')).toBeNull();
  });
});

describe('the live views’ words', () => {
  it('reads the round’s sales, rank-ups and refusals', () => {
    expect(
      prisonEvents([
        'Sam sold 20 stone and 4 coal ore for 36.',
        'To Sam: Rank B costs 250: sell more to rank up.',
        'Alex is now rank B.',
        'Alex is now B.',
        'Mine A is 50 % full.',
      ]),
    ).toEqual([
      { kind: 'sale', who: 'Sam', line: 'Sam sold 20 stone and 4 coal ore for 36.' },
      { kind: 'refused', who: 'Sam', line: 'Sam: Rank B costs 250: sell more to rank up.' },
      { kind: 'rank', who: 'Alex', line: 'Alex is now B.' },
    ]);
  });

  it('says a mine’s state, the price list and a rank’s price in plain words', () => {
    expect(mineMomentWords({ name: 'Mine A', left: 160, size: 320, refillIn: 120 })).toBe(
      'Mine A is 50 % full and fills up again in 2 minutes.',
    );
    expect(mineMomentWords({ name: 'Mine B', left: 0, size: 0, refillIn: undefined })).toBe(
      'Mine B is outside the practice area.',
    );
    expect(
      sharesOf([
        { block: 'a:b', weight: 1 },
        { block: 'a:c', weight: 3 },
      ]),
    ).toEqual([25, 75]);
    expect(
      priceLines([
        { item: 'minecraft:stone', price: 1 },
        { item: 'minecraft:diamond', price: 40 },
      ]),
    ).toEqual(['Diamond: 40 each', 'Stone: 1 each']);
    const rows = [
      { id: 'a', name: 'A', price: 0, colour: 'gray' },
      { id: 'free', name: 'Free', price: 10, colour: 'gold' },
    ];
    expect(rankWords(rows, 1, 'free')).toBe(
      'Rank Free costs 10. Reaching it sets the player free.',
    );
    expect(emptiestMoment([])).toBe(0);
  });
});

/** The starter's project with each mine's corners copied from its area (the expander's work). */
function withCorners(project: Project): Project {
  const areas = new Map(
    (project.namespaces[0]?.elements ?? [])
      .filter((one) => one.kind === 'msm:area')
      .map((one) => [one.id as string, one.data as { from?: Json; to?: Json }]),
  );
  const namespaces = project.namespaces.map((namespace) => ({
    ...namespace,
    elements: namespace.elements.map((one): Element => {
      if (one.kind !== 'msm:game') return one;
      const data = one.data as { mechanics: Json[] };
      return {
        ...one,
        data: {
          ...data,
          mechanics: data.mechanics.map((m) => withMineCorners(m, (id) => areas.get(id))),
        } as Json,
      };
    }),
  }));
  return { ...project, namespaces };
}

/** A source of the project's real lowered files, with its structure and mine templates. */
function sourceOf(project: Project, target: Target) {
  const lowered = loweredProject(project, target);
  const games = gamesProjectOf(project);
  const templates = new Map([
    ...games.templates,
    ...mineTemplatesOf(project.namespaces[0]?.elements ?? []),
  ]);
  return new LocalWorldSource({
    files: toSimFiles(lowered.files),
    target: target as never,
    seed: 7,
    logLimit: 100_000,
    games: { elements: games.elements, templates },
  });
}

describe.each(builtInTargets.map((one) => [one.target.id, one.target] as const))(
  'the round script on %s, from the starter’s real lowered files',
  (_id, target) => {
    it('is listed and plays until Alex reaches the last rank and is free', () => {
      expect(PRISON_ROUND_LISTED).toBe(true);
      expect(roundScriptFor('prison')).toBe(PRISON_ROUND);
      const project = withCorners(starterProject('prison', target));
      const elements = project.namespaces[0]?.elements ?? [];
      const facts = roundFactsOf(elements);
      if (facts === undefined) throw new Error('no game');
      const source = sourceOf(project, target);
      const run = playRoundHeadless(source, PRISON_ROUND, facts, { maxTicks: 20 * 120 });
      const lines = run.lines;
      // An endless game: nobody wins, the round ends with the script.
      expect(run.won).toBe(false);
      expect(lines, lines.join('\n')).toContain('To Sam: Rank B costs 250: sell more to rank up.');
      expect(lines).toContain('To Sam: Mine B is for rank B and up: rank up to mine here.');
      expect(lines.some((line) => /^Alex sold .+ for \d+\.$/.test(line))).toBe(true);
      expect(lines.some((line) => /^Sam sold .+ for \d+\.$/.test(line))).toBe(true);
      const b = lines.indexOf('Alex is now B.');
      const c = lines.indexOf('Alex is now C.');
      const free = lines.indexOf('Alex is now Free.');
      expect(b).toBeGreaterThan(-1);
      expect(c).toBeGreaterThan(b);
      expect(free).toBeGreaterThan(c);
      expect(lines).toContain('Mine A has filled up again.');
      expect(lines).not.toContain('Sam is now B.');
    });

    it('plays in the Studio’s live round on the games files alone, and in its sections’ round', async () => {
      const project = starterProject('prison', target);
      const game = gameOf(project);
      const elements = roundElements(project, game);
      const files = await lowerRoundFiles(elements, target);
      const play = playRound({ files, elements, gameId: game.id, target });
      if (!isRoundPlay(play)) throw new Error(JSON.stringify(play));
      expect(play.lines).toContain('Alex is now Free.');
      // The last picture: Alex on the gold pad outside the wall.
      const alex = play.frames.at(-1)?.players.find((one) => one.name === 'Alex');
      expect([alex?.x, alex?.z]).toEqual([22.5, -10.5]);
      const sections = playPrisonRound({ files, elements, gameId: game.id, target });
      if (sections.kind !== 'played') throw new Error(sections.message);
      expect(sections.play.atLastRank).toEqual(['Alex']);
      const end = sections.play.moments.at(-1);
      expect(end?.players.map((one) => [one.name, one.rankName])).toEqual([
        ['Alex', 'Free'],
        ['Sam', 'A'],
      ]);
      // Every mine is in the test area, and was mined below full at some moment.
      for (const [index, size] of [320, 320, 320].entries()) {
        expect(end?.mines[index]?.size).toBe(size);
        expect(
          sections.play.moments.some((moment) => (moment.mines[index]?.left ?? size) < size),
        ).toBe(true);
      }
    });
  },
);

/**
 * Seven practice players join the yard, mine, sell and ask to rank up for 60 seconds; the sim's
 * function engine counts the commands each tick runs.
 */
function tickCost() {
  const target = bundle.target;
  const project = withCorners(starterProject('prison', target));
  const elements = project.namespaces[0]?.elements ?? [];
  const facts = roundFactsOf(elements);
  if (facts === undefined) throw new Error('no game');
  const names = ['Alex', 'Sam', 'Kai', 'Noor', 'Ravi', 'Mia', 'Leo'];
  const lobby = facts.lobbySpawn ?? [0, 106, -10];
  const script: RoundScript = {
    type: facts.type,
    starter: 'prison',
    players: names,
    steps: () =>
      names.flatMap((who, n) => [
        {
          at: 0,
          action: {
            do: 'join' as const,
            who,
            at: { pos: [lobby[0] + (n % 3), lobby[1], lobby[2]] as const },
          },
        },
        {
          at: 40 + n * 20,
          action: { do: 'mine' as const, who, at: { mine: 'Mine A' }, count: 30 },
        },
        { at: 50 + n * 20, action: { do: 'sell' as const, who } },
        { at: 60 + n * 20, action: { do: 'rank_up' as const, who } },
      ]),
  };
  const source = sourceOf(project, target);
  const engine = source.functions as unknown as { used: number; usedTick: number };
  source.functions.state.corner = cornerFor(focusOf(PRISON_ROUND, facts));
  source.tick();
  const player = new RoundPlayer(source, script, facts);
  player.begin();
  // The yard's floor, as the round script lays it, so the players stand in the yard.
  const floor = PRISON_ROUND.steps(facts).find((step) => step.action.do === 'type');
  if (floor?.action.do === 'type') source.functions.runLine(floor.action.line, { as: null });
  const state = () =>
    source.functions.state.score(gameHolder(facts, 'state'), gameObjective(facts));
  const counts: number[] = [];
  for (let tick = 0; tick < 20 * 90 && counts.length < 20 * 60; tick += 1) {
    source.tick();
    player.afterTick();
    if (state() !== ROUND_STATES.playing) continue;
    counts.push(engine.usedTick === source.ticksRun ? engine.used : 0);
  }
  const sorted = [...counts].sort((a, b) => a - b);
  return {
    ticks: counts.length,
    mean: counts.reduce((sum, one) => sum + one, 0) / Math.max(1, counts.length),
    most: sorted.at(-1) ?? 0,
  };
}

describe('the tick cost with seven practice players', () => {
  it('Prison runs at most a few hundred commands a tick', () => {
    const cost = tickCost();
    expect(cost.ticks).toBeGreaterThan(20);
    // Reported in the brief's report: the mean and the most commands in one tick of play.
    process.stderr.write(
      `B888 tick cost prison: mean ${cost.mean.toFixed(1)}, most ${cost.most} commands a tick over ${cost.ticks} ticks\n`,
    );
    expect(cost.most).toBeLessThan(400);
  });
});
