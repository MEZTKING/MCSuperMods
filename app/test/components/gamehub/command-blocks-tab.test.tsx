// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B743: the hub's Command blocks tab: the sentence recommending functions, the mod's chains as
 * rows of blocks with each command's sentence (following the mod), and its three actions: Make
 * a chain (with the command builder, one new building in one step; without a host, the new-thing
 * dialog on buildings), Turn into a function (one new function; without a host, the chain's
 * building opened) and Give me this block (K29's exact line on both targets, Copy, the note).
 */
import type { Element, Json, Project, ResourceLocation } from '@msm/core';
import {
  chainTemplateData,
  commandBlocksOf,
  commandChainsOf,
  withCommandBlock,
} from '@msm/plugin-structures/command-blocks';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';
import { modChains } from '../../../src/renderer/src/gamehub/command-blocks-model';
import { CommandBlocksTab } from '../../../src/renderer/src/gamehub/tabs/CommandBlocksTab';
import {
  type HubContextValue,
  HubProvider,
} from '../../../src/renderer/src/gamehub/tabs/shared/hub-context';
import {
  type BlocksItemsStudioHost,
  BlocksItemsStudioHostContext,
} from '../../../src/renderer/src/studios/blocks-items/host';
import { testSources } from '../command-builder/fixtures';
import { expectPlain } from '../plain-sweep';

afterEach(cleanup);

const targetOf = (id: string) =>
  (builtInTargets.find((entry) => entry.target.id === id) as (typeof builtInTargets)[number])
    .target;
const T263 = targetOf('mc-26.3');
const T264 = targetOf('mc-26.4');

const thing = (id: string, kind: string, data: Json, name?: string): Element => ({
  formatVersion: 1,
  id: id as ResourceLocation,
  kind,
  data,
  meta: { createdAt: '2000-01-01T00:00:00.000Z', ...(name === undefined ? {} : { name }) },
});

function projectWith(commands: readonly string[]): Project {
  const data = chainTemplateData(commands, T263) as unknown as Json;
  return {
    formatVersion: 1,
    name: 'Demo',
    targets: ['mc-26.3'],
    plugins: [],
    settings: {},
    namespaces: [
      {
        name: 'demo',
        elements: [
          thing('demo:gate', 'minecraft:structure_template', data, 'Gate'),
          thing('demo:house', 'minecraft:structure_template', {
            size: [1, 1, 1],
            palette: [],
            blocks: [],
          }),
          thing('demo:announce', 'minecraft:function', { lines: ['say Hi'] }, 'Announce'),
        ],
        assets: [],
      },
    ],
  };
}

const PROJECT = projectWith(['say The gate opens', 'give @a bread 2']);

function hubValue(
  project: Project | null,
  target = T263,
): HubContextValue & {
  onOpen: Mock<HubContextValue['onOpen']>;
  onMakeNew: Mock<HubContextValue['onMakeNew']>;
} {
  return {
    project,
    game: null,
    selectedId: null,
    selectedPointer: null,
    studio: <p data-testid="fake-studio">The Studio</p>,
    onOpen: vi.fn<HubContextValue['onOpen']>(),
    onMakeNew: vi.fn<HubContextValue['onMakeNew']>(),
    actions: {},
    library: { starters: [], examples: [], target },
  };
}

function hostWith(addElement: BlocksItemsStudioHost['addElement']): BlocksItemsStudioHost {
  return {
    thumbnail: vi.fn(),
    revision: 0,
    paintTexture: vi.fn(),
    addElement,
  } as unknown as BlocksItemsStudioHost;
}

function show(
  value: HubContextValue,
  options: { host?: BlocksItemsStudioHost; copy?: (text: string) => Promise<void> } = {},
) {
  const tab = (
    <HubProvider value={value}>
      <CommandBlocksTab
        sources={testSources()}
        {...(options.copy === undefined ? {} : { copy: options.copy })}
      />
    </HubProvider>
  );
  const wrap = (node: ReactNode) =>
    options.host === undefined ? (
      node
    ) : (
      <BlocksItemsStudioHostContext.Provider value={options.host}>
        {node}
      </BlocksItemsStudioHostContext.Provider>
    );
  const result = render(wrap(tab));
  return {
    ...result,
    rerenderWith: (next: HubContextValue) =>
      result.rerender(
        wrap(
          <HubProvider value={next}>
            <CommandBlocksTab sources={testSources()} />
          </HubProvider>,
        ),
      ),
  };
}

describe('the Command blocks tab', () => {
  it('recommends functions and shows each chain as a row of blocks with their sentences', () => {
    const { rerenderWith } = show(hubValue(PROJECT));
    expect(screen.getByTestId('command-blocks-functions-first').textContent).toBe(
      'A function does everything a chain of command blocks does: try one first. Functions are easier to change and run the same way.',
    );
    const row = screen.getByTestId('command-blocks-row-0');
    expect(row.dataset.key).toBe('demo:gate#0');
    expect(screen.getByTestId('command-blocks-row-0-block-0').dataset.kind).toBe('impulse');
    expect(screen.getByTestId('command-blocks-row-0-block-0-sentence').textContent).toBe(
      'Says “The gate opens” in the chat.',
    );
    expect(screen.getByTestId('command-blocks-row-0-block-1-sentence').textContent).toBe(
      'Gives every player 2 bread.',
    );
    // The lists: the building with command blocks, not the one without; the functions.
    const list = screen.getByTestId('game-hub-list-command-blocks');
    expect(list.textContent).toContain('Gate');
    expect(list.textContent).toContain('2 command blocks');
    expect(list.textContent).not.toContain('House');
    expect(list.textContent).toContain('Announce');
    expectPlain(screen.getByTestId('game-hub-tab-command-blocks-view'));
    // Live: an edit of the building shows at once.
    rerenderWith(hubValue(projectWith(['say The gate shuts'])));
    expect(screen.getByTestId('command-blocks-row-0-block-0-sentence').textContent).toBe(
      'Says “The gate shuts” in the chat.',
    );
    expect(screen.queryByTestId('command-blocks-row-0-block-1')).toBeNull();
  });

  it('Make a chain: commands made with the builder, one new building', async () => {
    const addElement = vi.fn<NonNullable<BlocksItemsStudioHost['addElement']>>();
    show(hubValue(PROJECT), { host: hostWith(addElement) });
    fireEvent.click(screen.getByTestId('command-blocks-make-chain'));
    await screen.findByTestId('command-blocks-make-form-command-0-command');
    expect(screen.getByTestId('command-blocks-make-form-command-0-sentence').textContent).toBe(
      'Says “The chain starts here” in the chat.',
    );
    fireEvent.change(screen.getByTestId('command-blocks-make-form-name'), {
      target: { value: 'Bread for all' },
    });
    fireEvent.click(screen.getByTestId('command-blocks-make-form-add'));
    const second = await screen.findByTestId('command-blocks-make-form-command-1-command');
    fireEvent.change(second, { target: { value: 'give' } });
    expect(screen.getByTestId('command-blocks-make-form-command-1-line').textContent).toBe(
      'give @p bread',
    );
    expectPlain(screen.getByTestId('command-blocks-make-form'));
    fireEvent.click(screen.getByTestId('command-blocks-make-form-done'));
    expect(addElement).toHaveBeenCalledTimes(1);
    const made = addElement.mock.calls[0]?.[0];
    expect(made?.id).toBe('demo:bread_for_all');
    expect(made?.kind).toBe('minecraft:structure_template');
    const blocks = commandBlocksOf(made?.data as Json);
    expect(blocks.map((block) => [block.kind, block.command, block.auto])).toEqual([
      // B908: How it starts is Always on unless another start is picked.
      ['impulse', 'say The chain starts here', true],
      ['chain', 'give @p bread', true],
    ]);
    expect(commandChainsOf(blocks)).toHaveLength(1);
    expect(screen.queryByTestId('command-blocks-make-form')).toBeNull();
  });

  it('Make a chain without a host opens the new-thing dialog on buildings', () => {
    const value = hubValue(PROJECT);
    show(value);
    fireEvent.click(screen.getByTestId('command-blocks-make-chain'));
    expect(value.onMakeNew).toHaveBeenCalledWith('minecraft:structure_template');
    expect(screen.queryByTestId('command-blocks-make-form')).toBeNull();
  });

  it('Turn into a function: one new function; without a host, the building opens', () => {
    const addElement = vi.fn<NonNullable<BlocksItemsStudioHost['addElement']>>();
    show(hubValue(PROJECT), { host: hostWith(addElement) });
    expect(screen.getByTestId('command-blocks-row-0').textContent).toContain(
      'Functions are easier to change and run the same way.',
    );
    fireEvent.click(screen.getByTestId('command-blocks-row-0-function'));
    expect(addElement).toHaveBeenCalledWith({
      id: 'demo:gate_2',
      kind: 'minecraft:function',
      data: { lines: ['say The gate opens', 'give @a bread 2'] },
    });
    cleanup();
    const value = hubValue(PROJECT);
    show(value);
    fireEvent.click(screen.getByTestId('command-blocks-row-0-function'));
    expect(value.onOpen).toHaveBeenCalledWith('demo:gate', '/block_entities/0/nbt');
  });

  it.each([
    [T263, 'mc-26.3'],
    [T264, 'mc-26.4'],
  ])('Turn into a function keeps “only if the one before worked” on %s (B890)', (target) => {
    const plain = chainTemplateData(['say The gate opens', 'give @a bread 2'], target);
    const data = withCommandBlock(plain, [1, 0, 0], { conditional: true }, target);
    const project = {
      ...PROJECT,
      namespaces: [
        {
          ...(PROJECT.namespaces[0] as Project['namespaces'][number]),
          elements: [
            thing('demo:gate', 'minecraft:structure_template', data as unknown as Json, 'Gate'),
          ],
        },
      ],
    };
    const addElement = vi.fn<NonNullable<BlocksItemsStudioHost['addElement']>>();
    show(hubValue(project, target), { host: hostWith(addElement) });
    fireEvent.click(screen.getByTestId('command-blocks-row-0-function'));
    expect(addElement).toHaveBeenCalledWith({
      id: 'demo:gate_2',
      kind: 'minecraft:function',
      data: {
        lines: [
          'execute store result storage demo:msm_chain ok int 1 run say The gate opens',
          'execute unless data storage demo:msm_chain {ok:0} run give @a bread 2',
        ],
      },
    });
  });

  it.each([
    [T263, 'mc-26.3'],
    [T264, 'mc-26.4'],
  ])('Give me this block: K29’s exact line on %s, with Copy and the note', async (target) => {
    const copy = vi.fn(async (_text: string) => {});
    show(hubValue(PROJECT, target), { copy });
    fireEvent.click(screen.getByTestId('command-blocks-row-0-block-0-give'));
    const line =
      '/give @p minecraft:command_block[minecraft:block_entity_data={id:"minecraft:command_block",Command:"say The gate opens",auto:0b}]';
    expect(screen.getByTestId('command-blocks-give-line').textContent).toBe(line);
    expect(screen.getByTestId('command-blocks-give-note').textContent).toBe(
      'Only an operator in creative can place it.',
    );
    await act(async () => {
      fireEvent.click(screen.getByTestId('command-blocks-give-copy'));
    });
    expect(copy).toHaveBeenCalledWith(line);
    expect(screen.getByTestId('command-blocks-give-copied').textContent).toBe('Copied.');
    // The chain block: K29's line of a chain block, always on.
    fireEvent.click(screen.getByTestId('command-blocks-row-0-block-1-give'));
    expect(screen.getByTestId('command-blocks-give-line').textContent).toBe(
      '/give @p minecraft:chain_command_block[minecraft:block_entity_data={id:"minecraft:command_block",Command:"give @a bread 2",auto:1b}]',
    );
  });

  it('with no mod: no chains, and the lists say so', () => {
    show(hubValue(null));
    expect(screen.getByTestId('command-blocks-no-chains')).toBeTruthy();
    expect(screen.getByTestId('game-hub-group-chains-empty')).toBeTruthy();
    expect(modChains(null)).toEqual([]);
  });
});
