// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B887 (ADR 0132; plan `docs/PLAN-game-studio.md` E6): Skyblock and One block as game types in
 * the Game Studio and the hub. A Skyblock game shows **The world** (the mod's world setup, small,
 * with **Open its Studio**) and, with **Every player gets an island of their own**, **An island
 * each**, whose grid from above follows an edit and names who got each island in a practice
 * round; a One block game shows **The magic block**, its phases and its breaks ticking by. The
 * catalogue cards read the kind of game and the players from the starters, and the computed pill
 * reads "Plays without mods", or "Needs MSM’s mod" with Skyblock's own liquid. The round scripts
 * play the starters' real lowered files on both targets: four players, four islands, and Sam
 * leaves and comes back to the same island.
 */
import { CommandStack, commands, type Json, type Project, type ResourceLocation } from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';
import gamesPlugin from '@msm/plugin-games';
import { libraryStarters } from '@msm/plugin-library';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCatalogue } from '../../../../src/renderer/src/gamehub/catalogue-model';
import { roundScriptFor } from '../../../../src/renderer/src/gamehub/rounds';
import {
  islandCornerOf,
  islandGridOf,
  islandOwnersOf,
  islandSpawnOf,
} from '../../../../src/renderer/src/gamehub/rounds/skyblock';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import { islandWords } from '../../../../src/renderer/src/studios/games/game-sections/OwnIslandsSection';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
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

const ISLANDS = { islands: true } as unknown as Record<string, string>;
const skyblock = (values: Record<string, string> = {}) =>
  starterProject('skyblock', bundle.target, values);
const oneBlock = () => starterProject('one-block', bundle.target);

describe('Skyblock in the Game Studio', () => {
  it('shows the world setup small, with its start island, and opens its Studio', async () => {
    renderProject(skyblock());
    await find('game-studio');
    const world = screen.getByTestId('game-sky-world-live');
    expect(within(world).getByTestId('game-sky-world-words').textContent).toContain('Empty sky');
    expect(within(world).getByTestId('game-sky-world-start-picture')).toBeTruthy();
    expect(within(world).getByTestId('game-sky-world-spawn')).toBeTruthy();
    expect(within(world).getByTestId('game-sky-world-open').textContent).toBe('Open its Studio');
    // No island each: no section of it, and no word of a shared start.
    expect(screen.queryByTestId('game-own-islands')).toBeNull();
    expect(screen.queryByTestId('game-sky-world-shared')).toBeNull();
    expect(screen.queryByTestId('game-magic-block')).toBeNull();
    expect((await find('game-made-of-words')).textContent).toMatch(/^Plays without mods: /);
  });

  it('an island each: the grid from above follows an edit; the start is left out', async () => {
    const { data } = renderProject(skyblock(ISLANDS));
    await find('game-studio');
    expect(screen.getByTestId('game-sky-world-no-start')).toBeTruthy();
    expect(screen.queryByTestId('game-sky-world-shared')).toBeNull();
    const islands = () =>
      within(screen.getByTestId('game-own-islands-map')).getAllByTestId('game-own-islands-island');
    expect(islands()).toHaveLength(4);
    expect(screen.getByTestId('game-own-islands-words').textContent).toMatch(
      /^One island a player, 1,000 blocks apart, 10 to a row, the first at 0 64 0\./,
    );
    change('game-own-islands-step', '64');
    expect(mechanic(data(), 'own_islands').step).toBe(64);
    expect(screen.getByTestId('game-own-islands-words').textContent).toContain('64 blocks apart');
    change('game-own-islands-columns', '2');
    expect(mechanic(data(), 'own_islands').columns).toBe(2);
    // Island 3 starts the second row.
    const third = islands()[2];
    const first = islands()[0];
    expect(third?.querySelector('rect')?.getAttribute('y')).not.toBe(
      first?.querySelector('rect')?.getAttribute('y'),
    );
    change('game-own-islands-per', 'team');
    expect(mechanic(data(), 'own_islands').per).toBe('team');
    fireEvent.click(screen.getByTestId('game-own-islands-home'));
    expect(mechanic(data(), 'own_islands').home).toBe(false);
    expect(screen.getByTestId('game-own-islands-limit').textContent).toContain('48 by 48 blocks');
  });

  it('names who got each island in the live practice round', async () => {
    renderProject(skyblock(ISLANDS));
    await find('game-studio');
    const named = await screen.findByText(
      /got island 4\.$/,
      { selector: '[data-testid="game-own-islands-words"]' },
      { timeout: 30_000 },
    );
    expect(named.textContent).toContain(
      'In a practice round Ann got island 1, Sam got island 2, Kai got island 3, Lee got island 4.',
    );
    const owners = within(screen.getByTestId('game-own-islands-map'))
      .getAllByTestId('game-own-islands-island')
      .map((one) => one.dataset.owner);
    expect(owners).toEqual(['Ann', 'Sam', 'Kai', 'Lee']);
  }, 40_000);

  it('says so when the world setup still places a shared start', async () => {
    const project = skyblock(ISLANDS);
    const setup = project.namespaces[0]?.elements.find((one) => one.kind === 'msm:world_setup');
    (setup?.data as { [key: string]: Json }).start = {
      structure: 'demo:sky_survival/island',
      at: [0, 64, 0],
      spawn: [5, 3, 3],
    };
    renderProject(project);
    await find('game-studio');
    expect(screen.getByTestId('game-sky-world-shared').textContent).toContain(
      'shared start island',
    );
  });
});

describe('One block in the Game Studio', () => {
  it('shows the magic block’s phases, its breaks ticking by, and opens its Studio', async () => {
    renderProject(oneBlock());
    await find('game-studio');
    const live = screen.getByTestId('game-magic-block-live');
    expect(within(live).getAllByTestId('game-magic-block-phase').length).toBeGreaterThan(1);
    const now = () =>
      within(screen.getByTestId('game-magic-block-run'))
        .getAllByRole('listitem')
        .findIndex((one) => one.dataset.now === 'true');
    const before = now();
    await waitFor(() => expect(now()).toBe(before + 1), { timeout: 3000 });
    expect(screen.getByTestId('game-magic-block-now').textContent).toMatch(/^Break \d+: /);
    expect(screen.getByTestId('game-magic-block-where').textContent).toMatch(/^At /);
    expect(screen.getByTestId('game-magic-block-open').textContent).toBe('Open its Studio');
    expect(screen.getByTestId('game-sky-world-live')).toBeTruthy();
    expect(screen.queryByTestId('game-magic-block-shared')).toBeNull();
  });

  it.each([
    ['Skyblock', () => skyblock(ISLANDS)],
    ['One block', oneBlock],
  ])('%s is in plain words with More options closed', async (_name, make) => {
    window.msmMoreOptionsOpen = false;
    renderProject(make());
    const studio = await find('game-studio');
    expectPlain(studio);
  });
});

describe('the catalogue cards', () => {
  /** Whether a starter's project, lowered by the real plugins, needs MSM's mod (the pill, D5). */
  const needs = (id: string, values: Record<string, string> = {}): boolean =>
    !loweredProject(starterProject(id, bundle.target, values), bundle.target).files.every(
      (file) => file.layer === 'datapack' || file.layer === 'resourcepack',
    );
  const cards = (needsMod: ReadonlyMap<string, boolean>) =>
    buildCatalogue({
      starters: libraryStarters,
      examples: [],
      target: null,
      exampleFor: () => undefined,
      needsMod,
    }).types;

  it('read the kind of game and the players from the starters, and the computed pill', () => {
    const computed = new Map([
      ['skyblock', needs('skyblock')],
      ['one-block', needs('one-block')],
    ]);
    for (const id of ['skyblock', 'one-block']) {
      expect(
        cards(computed).find((one) => one.id === id),
        id,
      ).toMatchObject({
        comingSoon: false,
        category: 'survival',
        playersLabel: '1-8 players',
        mark: 'without-mods',
      });
    }
    // With Skyblock's own liquid the lowered files need the mod, and the pill says so.
    const liquid = needs('skyblock', { generator: true } as unknown as Record<string, string>);
    expect(liquid).toBe(true);
    expect(cards(new Map([['skyblock', liquid]])).find((one) => one.id === 'skyblock')?.mark).toBe(
      'needs-mod',
    );
  });
});

describe('the island grid', () => {
  it('lays the islands in rows and reads who got which', () => {
    const grid = islandGridOf({ origin: [2, 100, 2], step: 16, columns: 2, spawn: [1, 2, 1] });
    expect(islandCornerOf(grid, 1)).toEqual([2, 100, 2]);
    expect(islandCornerOf(grid, 3)).toEqual([2, 100, 18]);
    expect(islandSpawnOf(grid, 4)).toEqual([19, 102, 19]);
    expect(
      islandOwnersOf([
        'Ann, this is your island: island 1.',
        'To Sam: Sam, this is your island: island 2.',
        'Kai, this is your team’s island: island 2.',
        'Something else.',
      ]),
    ).toEqual(
      new Map([
        [1, ['Ann']],
        [2, ['Sam', 'Kai']],
      ]),
    );
    expect(islandWords(1000, 10, [0, 64, 0], 'team')).toBe(
      'One island a team, 1,000 blocks apart, 10 to a row, the first at 0 64 0.',
    );
  });
});

describe.each(builtInTargets.map((one) => [one.target.id, one.target] as const))(
  'the round scripts on %s, from the starters’ real lowered files',
  (_id, target) => {
    it('Skyblock: four players, four islands; Sam leaves and comes back to his own', () => {
      expect(roundScriptFor('skyblock')).toBeDefined();
      const { run } = playStarter('skyblock', target, ISLANDS);
      expect(run.won).toBe(false);
      const owners = islandOwnersOf(run.lines);
      expect([...owners.entries()].sort(([a], [b]) => a - b)).toEqual([
        [1, ['Ann']],
        [2, ['Sam']],
        [3, ['Kai']],
        [4, ['Lee']],
      ]);
      // Told once: coming back gives no new island.
      expect(run.lines.filter((line) => /Sam, this is your island/.test(line))).toHaveLength(1);
      expect(run.lines).toContain('To Sam: You are back on your island.');
    });

    it('One block: four players join by the shared magic block and break it', () => {
      expect(roundScriptFor('one_block')).toBeDefined();
      const { run } = playStarter('one-block', target);
      expect(run.won).toBe(false);
      expect(islandOwnersOf(run.lines).size).toBe(0);
    });
  },
);
