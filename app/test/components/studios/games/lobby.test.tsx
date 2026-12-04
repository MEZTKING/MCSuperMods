// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * The Lobby section 2 (B745; ADR 0132 D10): the building picker, team areas, ready and the board
 * edit the game and undo; and its live view draws the lobby from above after the practice
 * players have played it on the game's own lowered files: the team areas in their colours, each
 * player on the team whose area they walked into, the ready count with the countdown running,
 * and the board as the sidebar shows it (times as `m:ss.cc`). Plain words throughout
 * (`expectPlain`), in the Game Studio and on the hub's Lobby tab.
 */
import {
  CommandStack,
  commands,
  type Element,
  type Json,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';
import gamesPlugin, { LOBBY_2_LISTED } from '@msm/plugin-games';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { type ReactNode, useEffect, useReducer } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { LobbyTab } from '../../../../src/renderer/src/gamehub/tabs/LobbyTab';
import {
  type HubContextValue,
  HubProvider,
} from '../../../../src/renderer/src/gamehub/tabs/shared/hub-context';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import {
  LOBBY_PLAYERS,
  readyCountOf,
} from '../../../../src/renderer/src/studios/games/game-sections/LobbySection';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { element } from '../../fixtures';
import { schemaIndex } from '../../forms/schemas';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../../lazy-chunks';
import { expectPlain } from '../../plain-sweep';
import { schemaState } from '../blocks-items/harness';

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let schema: SchemaContextState;
beforeAll(async () => {
  const index = await schemaIndex();
  schema = schemaState(bundle, index);
  await preloadChunks(() => import('../../../../src/renderer/src/studios/games/GameStudio'));
}, PRELOAD_TIMEOUT_MS);
beforeEach(() => {
  window.localStorage.clear();
  window.msmMoreOptionsOpen = false;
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
const projectOf = (...elements: Element[]): Project => ({
  formatVersion: 1,
  name: 'Demo',
  targets: [],
  plugins: [],
  settings: {},
  namespaces: [{ name: 'demo', elements, assets: [] }],
});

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

function renderGame(
  game: Element,
  others: Element[],
  wrap?: (form: ReactNode, stack: CommandStack) => ReactNode,
) {
  const stack = new CommandStack(projectOf(game, ...others));
  const form = <Harness stack={stack} id={game.id} />;
  render(wrap === undefined ? form : wrap(form, stack));
  const data = () =>
    stack.state.namespaces[0]?.elements.find((entry) => entry.id === game.id)?.data as {
      [key: string]: Json;
    };
  const lobby = () => data().lobby as { [key: string]: Json };
  return { stack, data, lobby };
}

const find = (testId: string) =>
  screen.findByTestId(testId, {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });

const area = (id: string, name: string, from: number[], to: number[]): Element =>
  element(id as ResourceLocation, 'msm:area', {
    name,
    dimension: 'minecraft:overworld',
    from,
    to,
  });

const PIECES: Element[] = [
  element('demo:red' as ResourceLocation, 'msm:team', { name: 'Red', colour: 'red' }),
  element('demo:blue' as ResourceLocation, 'msm:team', { name: 'Blue', colour: 'blue' }),
  area('demo:red_pad', 'Red pad', [3, 70, -2], [6, 72, 2]),
  area('demo:blue_pad', 'Blue pad', [-6, 70, -2], [-3, 72, 2]),
  element('demo:best_time' as ResourceLocation, 'msm:objective', {
    criterion: 'dummy',
    name: 'Best time',
    display: 'none',
    render: 'integer',
  }),
];

const game = (lobby: { [key: string]: Json }): Element =>
  element('demo:race' as ResourceLocation, 'msm:game', {
    type: 'custom',
    name: 'Race',
    players: { min: 2, max: 8 },
    round: {
      kind: 'rounds',
      start: 'command',
      countdown: 2,
      win: [{ type: 'last_standing', by: 'teams' }],
      after: 'lobby',
    },
    lobby: { spawn: [0, 70, 0], teams: 'auto', ...lobby },
    mechanics: [
      {
        type: 'team_base',
        bases: [
          { team: 'demo:red', bed: [12, 64, 0], spawn: [12, 65, 3] },
          { team: 'demo:blue', bed: [-12, 64, 0], spawn: [-12, 65, 3] },
        ],
        respawn_seconds: 3,
      },
    ],
  });

const LOBBY_2 = {
  team_areas: [
    { team: 'demo:red', area: 'demo:red_pad' },
    { team: 'demo:blue', area: 'demo:blue_pad' },
  ],
  ready: { by: 'trigger', needed: 'all' },
  board: { objective: 'demo:best_time', shows: 'time', slot: 'sidebar' },
};

const change = (testId: string, value: string) =>
  fireEvent.change(screen.getByTestId(testId), { target: { value } });

/** The plain `<select>` of a named-thing field (its id field is in More options). */
const selectOf = (testId: string): HTMLElement => screen.getByTestId(`${testId}-plain`);

describe('the Lobby section 2', () => {
  it('is listed', () => {
    expect(LOBBY_2_LISTED).toBe(true);
  });

  it('adds a team area, picks its team and area, and undoes', async () => {
    const { lobby, stack } = renderGame(game({}), PIECES);
    await find('game-lobby');
    fireEvent.click(screen.getByTestId('game-lobby-team-area-add'));
    expect(lobby().team_areas).toEqual([{ team: '', area: '' }]);
    fireEvent.change(selectOf('game-lobby-team-area-0-team'), { target: { value: 'demo:red' } });
    fireEvent.change(selectOf('game-lobby-team-area-0-area'), {
      target: { value: 'demo:red_pad' },
    });
    expect(lobby().team_areas).toEqual([{ team: 'demo:red', area: 'demo:red_pad' }]);
    expect(screen.getByText('Where players walk to join Red')).toBeTruthy();
    fireEvent.click(screen.getByTestId('game-lobby-team-area-0-remove'));
    expect(lobby().team_areas).toBeUndefined();
    stack.undo();
    expect(lobby().team_areas).toEqual([{ team: 'demo:red', area: 'demo:red_pad' }]);
  });

  it('asks for ready by all or by a number, and takes it away', async () => {
    const { lobby } = renderGame(game({}), PIECES);
    await find('game-lobby');
    change('game-lobby-ready', 'all');
    expect(lobby().ready).toEqual({ by: 'trigger', needed: 'all' });
    change('game-lobby-ready', 'count');
    expect(lobby().ready).toEqual({ by: 'trigger', needed: 'count', count: 2 });
    change('game-lobby-ready-count', '3');
    fireEvent.blur(screen.getByTestId('game-lobby-ready-count'));
    expect((lobby().ready as { count: number }).count).toBe(3);
    change('game-lobby-ready', 'none');
    expect(lobby().ready).toBeUndefined();
  });

  it('puts a board on a score, as a time, and picks a building at the spawn', async () => {
    const { lobby } = renderGame(game({}), PIECES);
    await find('game-lobby');
    fireEvent.change(selectOf('game-lobby-board'), { target: { value: 'demo:best_time' } });
    expect(lobby().board).toEqual({
      objective: 'demo:best_time',
      shows: 'number',
      slot: 'sidebar',
    });
    change('game-lobby-board-shows', 'time');
    expect((lobby().board as { shows: string }).shows).toBe('time');
    const building = selectOf('game-lobby-building');
    expect(building.closest('[data-more-options]')).toBeNull();
  });

  it('draws the lobby after the practice players walked to their teams and said ready', async () => {
    renderGame(game(LOBBY_2), PIECES);
    const scene = await find('game-lobby-scene');
    await waitFor(() => expect(screen.getAllByTestId('game-lobby-scene-player')).toHaveLength(4), {
      timeout: LAZY_CHUNK_TIMEOUT_MS,
    });
    const areas = within(scene).getAllByTestId('game-lobby-scene-area');
    expect(areas.map((one) => [one.dataset.team, one.getAttribute('fill')])).toEqual([
      ['Red', expect.any(String)],
      ['Blue', expect.any(String)],
    ]);
    expect(areas[0]?.getAttribute('fill')).not.toBe(areas[1]?.getAttribute('fill'));
    const teams = screen.getAllByTestId('game-lobby-scene-player').map((one) => one.dataset.team);
    expect([...teams].sort()).toEqual(['Blue', 'Blue', 'Red', 'Red']);
    expect(screen.getByTestId('game-lobby-ready-count').textContent).toBe(
      'Ready: 4 of 4, and the countdown runs.',
    );
    const numbers = screen.getAllByTestId('game-lobby-board-number').map((one) => one.textContent);
    expect(numbers).toHaveLength(LOBBY_PLAYERS.length);
    for (const one of numbers) expect(one).toMatch(/^\d+:\d\d\.\d\d$/);
    expect(screen.getByTestId('game-lobby-board-view').textContent).toContain('Best time');
    expectPlain(screen.getByTestId('game-lobby'));
  });

  it('says nobody is asked to say ready in a plain lobby, and still draws it', async () => {
    renderGame(game({}), PIECES);
    await find('game-lobby-scene');
    expect(screen.getByTestId('game-lobby-ready-none').textContent).toBe(
      'Nobody is asked to say ready.',
    );
    expect(screen.queryAllByTestId('game-lobby-scene-player')).toHaveLength(0);
    expectPlain(screen.getByTestId('game-lobby'));
  });

  it('shows the lobby and its live view alone on the hub’s Lobby tab', async () => {
    const subject = game(LOBBY_2);
    renderGame(subject, PIECES, (form, stack) => {
      const hub: HubContextValue = {
        project: stack.state,
        game: subject,
        selectedId: subject.id,
        selectedPointer: null,
        studio: form,
        onOpen: vi.fn(),
        onMakeNew: vi.fn(),
        actions: {},
      };
      return (
        <HubProvider value={hub}>
          <LobbyTab />
        </HubProvider>
      );
    });
    await find('game-hub-lobby-studio');
    await find('game-lobby-scene');
    expect(screen.queryByTestId('game-live')).toBeNull();
    expectPlain(screen.getByTestId('game-hub-tab-lobby-view'));
  });

  it('counts ready from what was said, a taken-back ready included', () => {
    expect(
      readyCountOf(
        ['Alex is ready.', 'Sam is ready.', 'Alex is not ready any more.', 'Kai is ready.'],
        LOBBY_PLAYERS,
      ),
    ).toBe(2);
  });
});
