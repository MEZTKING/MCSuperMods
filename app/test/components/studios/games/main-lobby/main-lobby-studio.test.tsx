// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B889 (ADR 0132 D10; plan section 12): the Main lobby Studio through `ElementForm` over a command
 * stack, on a mod of three games made by the real starters and **Add it to this mod** (Spleef, TNT
 * run and Lifesteal behind one main lobby). The games as cards with their names and icons, moved
 * and taken out; the four ways players choose; **After a round**; the live view **The lobby,
 * played as you edit** playing the three-game visit on the real lowered files (TNT run chosen, its
 * round started and ended, everyone back) and following an edit; a pad picked on the view moving
 * the game's pad in the view; the default view in plain words; and, with every More options open,
 * every field of `msm:main_lobby` reachable (walked over the real mcdoc).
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
import gamesPlugin from '@msm/plugin-games';
import type { SchemaNode } from '@msm/schemas';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { type ReactNode, useEffect, useReducer } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChangeItem } from '../../../../../src/renderer/src/changeset/changeset';
import {
  type BlocksItemsStudioHost,
  BlocksItemsStudioHostContext,
} from '../../../../../src/renderer/src/studios/blocks-items/host';
import { ElementForm } from '../../../../../src/renderer/src/studios/ElementForm';
import { MAIN_LOBBY_NEW_HERE_KEY } from '../../../../../src/renderer/src/studios/games/MainLobbyStudio';
import type { SchemaContextState } from '../../../../../src/renderer/src/studios/use-schema-context';
import { element } from '../../../fixtures';
import { schemaIndex } from '../../../forms/schemas';
import { elementsOfProject, modOf } from '../../../gamehub/add-game-support';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../../../lazy-chunks';
import { expectPlain } from '../../../plain-sweep';
import { schemaState } from '../../blocks-items/harness';

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let schema: SchemaContextState;
let lobbySchema: SchemaNode;
let THREE: Project;
beforeAll(async () => {
  const index = await schemaIndex();
  schema = schemaState(bundle, index);
  lobbySchema = index.resolve('::msm::games::MainLobby');
  THREE = await modOf(['spleef', 'tnt-run', 'lifesteal'], bundle.target as never);
  await preloadChunks(
    () => import('../../../../../src/renderer/src/studios/games/MainLobbyStudio'),
  );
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
const LOBBY = 'demo:main_lobby' as ResourceLocation;

function Harness(props: { stack: CommandStack }) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useEffect(() => props.stack.subscribe(() => rerender()), [props.stack]);
  const subject = props.stack.state.namespaces[0]?.elements.find((entry) => entry.id === LOBBY);
  if (subject === undefined) return null;
  return (
    <ElementForm
      project={props.stack.state}
      element={subject}
      kind={kindOf(subject.kind)}
      problems={[]}
      schema={schema}
      onChange={(pointer, value, options) =>
        props.stack.execute(commands.setElementValue(LOBBY, pointer, value, options ?? {}))
      }
      focusPointer={null}
      onFocused={() => {}}
    />
  );
}

function renderLobby(
  project: Project = THREE,
  options: { wrap?: (form: ReactNode) => ReactNode } = {},
) {
  const stack = new CommandStack(project);
  const form = <Harness stack={stack} />;
  render(options.wrap === undefined ? form : options.wrap(form));
  const data = () =>
    stack.state.namespaces[0]?.elements.find((entry) => entry.id === LOBBY)?.data as {
      [key: string]: Json;
    };
  return { stack, data };
}

const find = (testId: string) =>
  screen.findByTestId(testId, {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });

/** The visit's sentence once the live view has played it. */
const visited = async (words: string) =>
  waitFor(() => expect(screen.getByTestId('main-lobby-view-now').textContent).toContain(words), {
    timeout: 20_000,
  });

describe('the Main lobby Studio', () => {
  it('shows the games as cards in order, with their names and icons', async () => {
    renderLobby();
    await find('main-lobby-studio');
    expect(screen.getByTestId('main-lobby-heading').textContent).toBe('Main lobby');
    expect(screen.getByTestId('main-lobby-new-here').textContent).toContain(
      'A main lobby is where players arrive when your mod has several games.',
    );
    expect(
      [0, 1, 2].map((n) => screen.getByTestId(`main-lobby-game-${n}-title`).textContent),
    ).toEqual(['1. Spleef', '2. TNT run', '3. Lifesteal']);
    expect(screen.getByTestId('main-lobby-game-1').dataset.gameId).toBe('demo:tnt_run');
    expect(screen.getByTestId('main-lobby-games-all').textContent).toContain(
      'Every game in your mod is listed.',
    );
    fireEvent.click(screen.getByTestId('main-lobby-new-here-dismiss'));
    expect(screen.queryByTestId('main-lobby-new-here')).toBeNull();
    expect(window.localStorage.getItem(MAIN_LOBBY_NEW_HERE_KEY)).toBe('true');
  });

  it('moves a game, names it and takes it out', async () => {
    const { data } = renderLobby();
    await find('main-lobby-studio');
    fireEvent.click(screen.getByTestId('main-lobby-game-2-up'));
    const games = () => (data().games as { game: string; name?: string }[]).map((one) => one.game);
    expect(games()).toEqual(['demo:spleef', 'demo:lifesteal', 'demo:tnt_run']);
    const name = within(screen.getByTestId('main-lobby-game-0')).getByRole('textbox', {
      name: 'Name players see',
    });
    fireEvent.change(name, { target: { value: 'Snow fight' } });
    fireEvent.blur(name);
    expect((data().games as { name?: string }[])[0]?.name).toBe('Snow fight');
    expect(screen.getByTestId('main-lobby-game-0-title').textContent).toBe('1. Snow fight');
    fireEvent.click(screen.getByTestId('main-lobby-game-2-remove'));
    expect(games()).toEqual(['demo:spleef', 'demo:lifesteal']);
    // Two games are the fewest: neither can be taken out now.
    expect((screen.getByTestId('main-lobby-game-0-remove') as HTMLButtonElement).disabled).toBe(
      true,
    );
    fireEvent.click(screen.getByTestId('main-lobby-add-game'));
    expect(games()).toEqual(['demo:spleef', 'demo:lifesteal', 'demo:tnt_run']);
    expect((data().games as { icon: string }[])[2]?.icon).toBe('minecraft:tnt');
  });

  it('offers the four ways in plain words, with the menu’s item and the vote’s time', async () => {
    const { data } = renderLobby();
    await find('main-lobby-studio');
    const ways = screen.getByTestId('main-lobby-ways');
    expect(within(ways).getAllByRole('radio')).toHaveLength(4);
    expect(ways.textContent).toContain('Walk onto a pad');
    expect(ways.textContent).toContain('Pick from a menu');
    expect(ways.textContent).toContain('Vote');
    expect(ways.textContent).toContain('Take turns');
    expect((screen.getByTestId('main-lobby-way-walk') as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByTestId('main-lobby-vote-seconds')).toBeNull();
    fireEvent.click(screen.getByTestId('main-lobby-way-menu'));
    expect(data().choose).toBe('menu');
    const item = screen.getByTestId('main-lobby-menu-name');
    fireEvent.change(item, { target: { value: 'Games' } });
    fireEvent.blur(item);
    expect(data().menu_item).toEqual({ name: 'Games', slot: 8 });
    fireEvent.click(screen.getByTestId('main-lobby-way-vote'));
    expect(data().choose).toBe('vote');
    const seconds = screen.getByTestId('main-lobby-vote-seconds');
    fireEvent.change(seconds, { target: { value: '400' } });
    fireEvent.blur(seconds);
    expect(data().vote_seconds).toBe(300);
    fireEvent.click(screen.getByTestId('main-lobby-way-in_order'));
    expect(data().choose).toBe('in_order');
  });

  it('sets what happens after a round, the board and the welcome', async () => {
    const { data } = renderLobby();
    await find('main-lobby-studio');
    fireEvent.change(screen.getByTestId('main-lobby-after-round'), {
      target: { value: 'next_in_order' },
    });
    expect(data().after_round).toBe('next_in_order');
    fireEvent.click(screen.getByTestId('main-lobby-board'));
    expect(data().board).toEqual({ title: 'Games' });
    const welcome = screen.getByTestId('main-lobby-welcome');
    fireEvent.change(welcome, { target: { value: 'Hello!' } });
    fireEvent.blur(welcome);
    expect(data().welcome).toBe('Hello!');
  });
});

describe('The lobby, played as you edit', () => {
  it('plays the three games’ visit: TNT run chosen, played and everyone back', async () => {
    renderLobby();
    await find('main-lobby-view');
    fireEvent.change(screen.getByTestId('main-lobby-pick'), { target: { value: '2' } });
    await visited('TNT run was chosen.');
    for (const phase of ['arrived', 'choosing', 'chosen', 'playing', 'played', 'back']) {
      expect(screen.getByTestId(`main-lobby-step-${phase}`).dataset.reached, phase).toBe('true');
    }
    expect(screen.queryByTestId('main-lobby-view-stuck')).toBeNull();
    expect(screen.getAllByTestId('main-lobby-scene-pad').map((one) => one.dataset.game)).toEqual([
      'Spleef',
      'TNT run',
      'Lifesteal',
    ]);
    // The view starts at the step a game is chosen: the four stand on TNT run's pad.
    expect(screen.getAllByTestId('main-lobby-scene-player')).toHaveLength(4);
    expect(screen.getByTestId('main-lobby-small-round-words').textContent).toContain('TNT run');
    // The last step: everyone is back in the main lobby.
    const slider = screen.getByTestId('main-lobby-view-slider') as HTMLInputElement;
    fireEvent.change(slider, { target: { value: slider.max } });
    expect(screen.getByTestId('main-lobby-step-back').className).toContain('bg-accent');
    expect(screen.getByTestId('main-lobby-view-line').textContent).toBe('Back in Main lobby.');
    expect(screen.getAllByTestId('main-lobby-scene-player')).toHaveLength(4);
  }, 40_000);

  it('plays again after an edit: taking turns starts the first game', async () => {
    renderLobby();
    await find('main-lobby-view');
    fireEvent.change(screen.getByTestId('main-lobby-pick'), { target: { value: '3' } });
    await visited('Lifesteal was chosen.');
    fireEvent.click(screen.getByTestId('main-lobby-way-in_order'));
    await visited('Spleef was chosen.');
  }, 40_000);

  it('a pad picked on the view moves the game’s pad in the view', async () => {
    const spare = element('demo:spare_pad' as ResourceLocation, 'msm:area', {
      name: 'Spare pad',
      dimension: 'minecraft:overworld',
      from: [0, 0, 0],
      to: [2, 0, 2],
    });
    // The spare pad lies on the main lobby's platform, beside the spawn.
    const lobby = elementsOfProject(THREE).find((one) => one.id === LOBBY) as Element;
    const [sx, sy, sz] = (lobby.data as { spawn: number[] }).spawn as [number, number, number];
    (spare.data as { from: number[]; to: number[] }).from = [sx + 4, sy, sz];
    (spare.data as { from: number[]; to: number[] }).to = [sx + 6, sy, sz + 2];
    const project: Project = {
      ...THREE,
      namespaces: THREE.namespaces.map((one) => ({
        ...one,
        elements: [...one.elements, spare],
      })),
    };
    const { data } = renderLobby(project);
    await find('main-lobby-view');
    const scene = screen.getByTestId('main-lobby-scene');
    const padOf = (name: string) =>
      screen.getAllByTestId('main-lobby-scene-pad').find((one) => one.dataset.game === name);
    const before = padOf('Spleef');
    expect(before?.dataset.x).not.toBe(String(sx + 4));
    // One scene block a pixel, the scene's corner at the page's.
    const left = Number(
      screen.getAllByTestId('main-lobby-scene-area').find(() => true)?.dataset.x ?? 0,
    );
    vi.spyOn(scene, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 48,
      height: 48,
    } as DOMRect);
    fireEvent.click(screen.getByTestId('main-lobby-game-0-pick-pad'));
    expect(scene.dataset.picking).toBe('true');
    const area = screen
      .getAllByTestId('main-lobby-scene-area')
      .find((one) => one.dataset.x === String(sx + 4));
    expect(area, `an area at x ${sx + 4} (first area at ${left})`).toBeTruthy();
    // The scene's corner, from the spare pad's place in the scene.
    const rect = area?.querySelector('rect');
    const sceneX = Number(rect?.getAttribute('x'));
    const sceneY = Number(rect?.getAttribute('y'));
    fireEvent.click(scene, { clientX: sceneX + 1, clientY: sceneY + 1 });
    expect((data().games as { pad: string }[])[0]?.pad).toBe('demo:spare_pad');
    expect(padOf('Spleef')?.dataset.x).toBe(String(sx + 4));
    expect(screen.getByTestId('main-lobby-message').textContent).toBe(
      'Spleef’s pad is now Spare pad.',
    );
  });

  it('a click on open floor moves the pad there, through the host, in one step', async () => {
    const applied: ChangeItem[][] = [];
    const host: BlocksItemsStudioHost = {
      thumbnail: async () => new Uint8Array(),
      revision: 0,
      paintTexture: () => {},
      applyChanges: async (items) => {
        applied.push([...items]);
      },
    };
    renderLobby(THREE, {
      wrap: (form) => (
        <BlocksItemsStudioHostContext.Provider value={host}>
          {form}
        </BlocksItemsStudioHostContext.Provider>
      ),
    });
    await find('main-lobby-view');
    const scene = screen.getByTestId('main-lobby-scene');
    vi.spyOn(scene, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 48,
      height: 48,
    } as DOMRect);
    fireEvent.click(screen.getByTestId('main-lobby-game-1-pick-pad'));
    // The scene's top left corner is open grass.
    fireEvent.click(scene, { clientX: 0.5, clientY: 0.5 });
    await waitFor(() => expect(applied).toHaveLength(1));
    const [item] = applied[0] ?? [];
    expect(item?.op).toBe('update');
    expect(item?.elementId).toBe('demo:main_lobby/pad_tnt_run');
    const pad = elementsOfProject(THREE).find((one) => one.id === item?.elementId);
    const after = item?.after as { from: number[]; to: number[] };
    const before = pad?.data as { from: number[]; to: number[] };
    expect((after.to[0] ?? 0) - (after.from[0] ?? 0)).toBe(
      (before.to[0] ?? 0) - (before.from[0] ?? 0),
    );
    expect(after.from[1]).toBe(before.from[1]);
    expect(after.from[0]).not.toBe(before.from[0]);
  });
});

describe('plain words and every field', () => {
  it('is in plain words with More options closed', async () => {
    window.msmMoreOptionsOpen = false;
    renderLobby();
    const studio = await find('main-lobby-studio');
    await visited('was chosen.');
    expectPlain(studio);
  }, 40_000);

  it('with every More options open, each field of the main lobby schema is reachable', async () => {
    window.msmMoreOptionsOpen = true;
    renderLobby();
    const studio = await find('main-lobby-studio');
    const fields = new Set(
      [...studio.querySelectorAll<HTMLElement>('[data-field]')].flatMap((node) =>
        (node.dataset.field ?? '').split(' '),
      ),
    );
    const paths = schemaFieldPaths(lobbySchema, '');
    expect(paths).toEqual(
      expect.arrayContaining(['games[].pad', 'menu_item.slot', 'board.title', 'building.at']),
    );
    const reached = (path: string) =>
      [...fields].some(
        (field) => path === field || path.startsWith(`${field}.`) || path.startsWith(`${field}[`),
      );
    expect(paths.filter((path) => !reached(path))).toEqual([]);
  });
});

/** A path to a schema field, as the Studio's `data-field` names them. */
function schemaFieldPaths(node: SchemaNode, prefix: string, depth = 0): string[] {
  if (depth > 12) return [prefix];
  if (node.kind === 'reference') return schemaFieldPaths(node.resolve(), prefix, depth + 1);
  const join = (key: string) => (prefix === '' ? key : `${prefix}.${key}`);
  if (node.kind === 'struct') {
    const named = node.fields.filter((field) => field.key !== '*');
    if (named.length === 0) return [prefix];
    return named.flatMap((field) => schemaFieldPaths(field.type, join(field.key), depth + 1));
  }
  if (node.kind === 'list' && node.primitiveArray === undefined) {
    const item = node.item.kind === 'reference' ? node.item.resolve() : node.item;
    if (item.kind === 'struct') return schemaFieldPaths(item, `${prefix}[]`, depth + 1);
  }
  return [prefix];
}
