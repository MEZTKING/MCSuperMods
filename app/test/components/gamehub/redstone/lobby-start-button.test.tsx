// @vitest-environment happy-dom
/**
 * B908: **A button that starts the round** on the Lobby tab. The Redstone showroom's Start button
 * goes into the lobby's building at a picked place (or into a small building of its own set as
 * the lobby's), as one undo step, its command block running the game's start function; **Try the
 * button** runs it on the signal engine; and from the real lowered files on both targets, the
 * button pressed in Try it's own area starts the game's round, while every file of the game
 * lowers the same as without the button (only the building changes).
 */
import {
  createEmptyProject,
  type Element,
  ElementKindRegistry,
  type Json,
  lowerProjectAsync,
  type Project,
  type ResourceLocation,
  registerPlugin,
} from '@msm/core';
import type { JsonObject, Target } from '@msm/plugin-api';
import { REDSTONE_CONTRAPTIONS } from '@msm/plugin-library';
import { readNbt, structureTemplateFromNbt } from '@msm/plugin-structures';
import {
  commandBlocksOf,
  START_BUTTON_BLOCKS,
  type StructureTemplateData,
} from '@msm/plugin-structures/command-blocks';
import { type BlockPos, LocalWorldSource, parseSnbt, parseTraceState } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChangeItem } from '../../../../src/renderer/src/changeset/changeset';
import {
  gameStartCommand,
  lobbyButtonPlan,
} from '../../../../src/renderer/src/gamehub/command-blocks-model';
import { LobbyTab } from '../../../../src/renderer/src/gamehub/tabs/LobbyTab';
import {
  type HubContextValue,
  HubProvider,
} from '../../../../src/renderer/src/gamehub/tabs/shared/hub-context';
import { builtInPlugins } from '../../../../src/renderer/src/plugins/built-in';
import {
  type BlocksItemsStudioHost,
  BlocksItemsStudioHostContext,
} from '../../../../src/renderer/src/studios/blocks-items/host';
import { expectPlain } from '../../plain-sweep';

afterEach(cleanup);

const TARGETS: readonly Target[] = builtInTargets.map((bundle) => bundle.target);
const T263 = TARGETS.find((target) => target.id === 'mc-26.3') as Target;

const element = (kind: string, id: string, data: Json, name?: string): Element => ({
  formatVersion: 1,
  id: id as ResourceLocation,
  kind,
  data,
  meta: { createdAt: '2026-12-06T00:00:00.000Z', ...(name === undefined ? {} : { name }) },
});

/** A lobby building: a smooth stone floor 6 by 3 under air, 3 high. */
function lobbyFloor(): Json {
  const blocks: number[][] = [];
  for (let x = 0; x < 6; x++) {
    for (let z = 0; z < 3; z++) {
      blocks.push([x, 0, z, 0]);
      blocks.push([x, 1, z, 1]);
      blocks.push([x, 2, z, 1]);
    }
  }
  return { size: [6, 3, 3], palette: ['minecraft:smooth_stone', 'minecraft:air'], blocks };
}

function gameData(building: boolean): Json {
  return {
    type: 'custom',
    name: 'Arena',
    players: { min: 1, max: 8 },
    round: {
      kind: 'rounds',
      start: 'command',
      countdown: 5,
      win: [{ type: 'last_standing', by: 'players' }],
      after: 'lobby',
    },
    lobby: {
      spawn: [3, 2, 1],
      teams: 'none',
      ...(building ? { building: { structure: 'demo:lobby', at: [0, 1, 0] } } : {}),
    },
    mechanics: [],
  };
}

function arenaMod(building = true): Project {
  return {
    ...createEmptyProject('Arena'),
    namespaces: [
      {
        name: 'demo',
        elements: [
          element('msm:game', 'demo:arena', gameData(building), 'Arena'),
          ...(building
            ? [element('minecraft:structure_template', 'demo:lobby', lobbyFloor(), 'Lobby')]
            : []),
        ],
        assets: [],
      },
    ],
  };
}

const gameOf = (project: Project): Element =>
  project.namespaces[0]?.elements.find((one) => one.kind === 'msm:game') as Element;

/** The mod with the plan's items applied (as the host's `applyChanges` does). */
function applied(project: Project, items: readonly ChangeItem[]): Project {
  const elements = [...(project.namespaces[0]?.elements ?? [])];
  for (const item of items) {
    const at = elements.findIndex((one) => one.id === item.elementId);
    if (item.op === 'create') {
      elements.push(element(item.kind as string, item.elementId as string, item.after as Json));
    } else if (item.op === 'update' && at >= 0) {
      elements[at] = { ...(elements[at] as Element), data: item.after as Json };
    }
  }
  return { ...project, namespaces: [{ name: 'demo', elements, assets: [] }] };
}

function hubValue(project: Project): HubContextValue {
  const game = gameOf(project);
  return {
    project,
    game,
    selectedId: game.id,
    selectedPointer: '/lobby',
    studio: <p>The lobby section</p>,
    onOpen: vi.fn(),
    onMakeNew: vi.fn(),
    actions: {},
    library: { starters: [], examples: [], target: T263 },
  };
}

function show(project: Project, applyChanges: BlocksItemsStudioHost['applyChanges']) {
  const host = {
    thumbnail: vi.fn(),
    revision: 0,
    paintTexture: vi.fn(),
    applyChanges,
  } as unknown as BlocksItemsStudioHost;
  return render(
    <BlocksItemsStudioHostContext.Provider value={host}>
      <HubProvider value={hubValue(project)}>
        <LobbyTab />
      </HubProvider>
    </BlocksItemsStudioHostContext.Provider>,
  );
}

describe('A button that starts the round, on the Lobby tab', () => {
  it('puts the showroom’s Start button at the picked place in one step', async () => {
    const applyChanges = vi.fn(async () => {});
    show(arenaMod(), applyChanges);
    expect(screen.getByTestId('lobby-start-button-state').textContent).toBe(
      'The lobby’s building has no start button yet.',
    );
    const place = screen.getByTestId('lobby-start-button-place') as HTMLSelectElement;
    expect(place.options[0]?.textContent).toBe('On the floor at 0, 1, 0');
    expectPlain(screen.getByTestId('lobby-start-button'));
    fireEvent.change(place, { target: { value: '4' } });
    fireEvent.click(screen.getByTestId('lobby-start-button-add'));
    expect(applyChanges).toHaveBeenCalledTimes(1);
    const [items, label] = applyChanges.mock.calls[0] as unknown as [ChangeItem[], string];
    expect(label).toBe('Add a start button to the lobby');
    expect(items).toHaveLength(1);
    expect(items[0]?.op).toBe('update');
    expect(items[0]?.elementId).toBe('demo:lobby');
    const data = items[0]?.after as unknown as StructureTemplateData;
    const [block] = commandBlocksOf(data);
    expect(block?.pos).toEqual([4, 1, 1]);
    expect(block?.command).toBe('function demo:msm_games/game/arena/start');
    expect(block?.auto).toBe(false);
  });

  it('is the showroom’s own Start button, block for block', () => {
    const contraption = REDSTONE_CONTRAPTIONS.find(
      (one) => one.example.id === 'redstone_start_button',
    );
    const parts = contraption?.example.showroom?.parts.map((part) => part.pos) ?? [];
    expect(parts).toEqual([
      [0, 1, 0],
      [1, 1, 0],
      [3, 1, 0],
    ]);
    expect(START_BUTTON_BLOCKS.map(([dx]) => dx)).toEqual([0, 1, 2, 3]);
  });

  it('makes a lobby building holding the button when the lobby has none', () => {
    const applyChanges = vi.fn(async () => {});
    show(arenaMod(false), applyChanges);
    expect(screen.getByTestId('lobby-start-button-state').textContent).toBe(
      'Your lobby has no building yet.',
    );
    fireEvent.click(screen.getByTestId('lobby-start-button-make'));
    expect(applyChanges).toHaveBeenCalledTimes(1);
    const [items] = applyChanges.mock.calls[0] as unknown as [ChangeItem[]];
    expect(items.map((item) => [item.op, item.elementId])).toEqual([
      ['create', 'demo:arena_start_button'],
      ['update', 'demo:arena'],
    ]);
    const lobby = (items[1]?.after as { lobby: Json } | undefined)?.lobby;
    expect(lobby).toEqual({
      spawn: [3, 2, 1],
      teams: 'none',
      building: { structure: 'demo:arena_start_button', at: [4, 1, 1] },
    });
  });

  it('runs the button in its building: pressed, the command block gets the signal', async () => {
    const mod = arenaMod();
    const plan = lobbyButtonPlan(mod, gameOf(mod), T263, [1, 1, 1]);
    show(
      applied(mod, plan.items),
      vi.fn(async () => {}),
    );
    expect(screen.getByTestId('lobby-start-button-state').textContent).toBe(
      'The lobby’s building has a start button.',
    );
    fireEvent.click(screen.getByTestId('lobby-start-button-try'));
    await screen.findByTestId('lobby-start-button-run', undefined, { timeout: 10_000 });
    fireEvent.click(screen.getByTestId('lobby-start-button-run-step'));
    fireEvent.click(screen.getByTestId('lobby-start-button-run-use-1-1-1'));
    act(() => {
      for (let i = 0; i < 3; i++)
        fireEvent.click(screen.getByTestId('lobby-start-button-run-step'));
    });
    expect(screen.getByTestId('lobby-start-button-run-block-0').dataset.lit).toBe('true');
    expect(screen.getByTestId('lobby-start-button-run-status').textContent).toBe(
      'A signal reached the first command block once.',
    );
    expectPlain(screen.getByTestId('lobby-start-button'));
  }, 20_000);
});

let registry: ElementKindRegistry | null = null;
function theRegistry(): ElementKindRegistry {
  if (registry === null) {
    registry = new ElementKindRegistry();
    for (const plugin of builtInPlugins) registerPlugin(registry, plugin);
  }
  return registry;
}

async function lowered(
  project: Project,
  target: Target,
): Promise<Map<string, string | Uint8Array>> {
  const out = await lowerProjectAsync(project, theRegistry(), target, {
    plugins: [...builtInPlugins],
  });
  expect(out.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
  const files = new Map<string, string | Uint8Array>();
  for (const file of out.files) {
    files.set(
      file.path,
      typeof file.contents === 'string' || file.contents instanceof Uint8Array
        ? file.contents
        : JSON.stringify(file.contents),
    );
  }
  return files;
}

describe.each(
  TARGETS
    // The button runs in Try it's signal engine: the targets with redstone facts (ADR 0158 D9).
    .filter((target) => target.redstone !== undefined)
    .map((target) => [target.id, target] as const),
)('the lobby’s start button from the real lowered files on %s', (_id, target) => {
  it('starts the game’s round when pressed in Try it’s area; the game lowers the same', async () => {
    const mod = arenaMod();
    const game = gameOf(mod);
    const plan = lobbyButtonPlan(mod, game, target, [1, 1, 1]);
    const withButton = applied(mod, plan.items);
    const before = await lowered(mod, target);
    const files = await lowered(withButton, target);
    // Nothing of the game changes: only the lobby building's structure file.
    const changed = [...files.keys()].filter((path) => {
      const a = files.get(path);
      const b = before.get(path);
      if (a instanceof Uint8Array && b instanceof Uint8Array) {
        return a.length !== b.length || a.some((byte, i) => byte !== b[i]);
      }
      return a !== b;
    });
    expect(changed).toEqual(['data/demo/structure/lobby.nbt']);
    expect(new Set(files.keys())).toEqual(new Set(before.keys()));

    const bytes = files.get('data/demo/structure/lobby.nbt');
    if (!(bytes instanceof Uint8Array)) throw new Error('no lobby building');
    const { data } = structureTemplateFromNbt(readNbt(bytes).root);
    const [block] = commandBlocksOf(data);
    expect(block?.command).toBe(gameStartCommand(game));

    const area = new LocalWorldSource({ files, target, seed: 3, logLimit: 10_000 });
    const corner = { x: 12, y: 1, z: 12 };
    const at = (pos: readonly number[]): BlockPos => ({
      x: corner.x + (pos[0] as number),
      y: corner.y + (pos[1] as number),
      z: corner.z + (pos[2] as number),
    });
    for (const [x, y, z, index] of data.blocks) {
      const state = parseTraceState((data.palette[index] as string).replace(/^minecraft:/, ''));
      if (state !== null && state.name !== 'minecraft:air') area.world.set(at([x, y, z]), state);
    }
    for (const entity of data.block_entities ?? []) {
      area.world.setBlockEntity(at(entity.pos), parseSnbt(entity.nbt) as JsonObject);
    }
    for (let i = 0; i < 3; i++) area.tick();
    const state = () =>
      area.functions.state.objectives.get('demo.msm_game')?.scores.get('#arena.state');
    expect(state() ?? 0).toBe(0);
    area.act({ type: 'use', pos: at([1, 1, 1]), face: 'up', hit: { x: 0.5, y: 0.1, z: 0.5 } });
    for (let i = 0; i < 3; i++) area.tick();
    expect(state(), target.mcVersion).toBe(1);
    expect(area.lines.some((line) => line.text.includes('Arena starts in 5 seconds.'))).toBe(true);
  }, 60_000);
});
