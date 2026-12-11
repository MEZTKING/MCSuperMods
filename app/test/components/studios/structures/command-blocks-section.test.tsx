// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B743: the Structure Studio's "Command blocks" over the command stack and the real command tree
 * of 26.3 (read through a stand-in preload bridge, as the app reads it): each block's kind,
 * power, facing, "Only if the block behind it succeeded" and command written back as one undo
 * step each, the runtime fields dropped, the drawing following each edit, the offline checker's
 * problems on their block, Give me this block and Turn into a function, in plain words.
 */
import { CommandStack, commands, type Json, type Project, type ResourceLocation } from '@msm/core';
import {
  chainTemplateData,
  commandBlocksOf,
  commandChainsOf,
} from '@msm/plugin-structures/command-blocks';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  type BlocksItemsStudioHost,
  BlocksItemsStudioHostContext,
} from '../../../../src/renderer/src/studios/blocks-items/host';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import { checkCommandBlocks } from '../../../../src/renderer/src/studios/structures/CommandBlocksSection';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { vendoredBytes } from '../../command-builder/fixtures';
import { element } from '../../fixtures';
import { schemaIndex } from '../../forms/schemas';
import { PRELOAD_TIMEOUT_MS, preloadChunks } from '../../lazy-chunks';
import { expectPlain } from '../../plain-sweep';
import { schemaState } from '../blocks-items/harness';
import { kindOf } from './harness';

const bundle = builtInTargets.find(
  (entry) => entry.target.id === 'mc-26.3',
) as (typeof builtInTargets)[number];
const target = bundle.target;
let schema: SchemaContextState;

const check = vi.fn<
  (
    targetId: string,
    source: string,
    options: { uri: string; projectIds: Record<string, string[]> },
  ) => Promise<unknown[]>
>(async () => []);

beforeAll(async () => {
  schema = schemaState(bundle, await schemaIndex());
  (globalThis as { msm?: unknown }).msm = {
    targets: {
      readVendored: async (_targetId: string, key: string) =>
        vendoredBytes('mc-26.3', key === 'mcmetaCommands' ? 'commands.json' : 'registries.json'),
    },
    mcfunction: { check },
  };
  // The Structure Studio's sections are lazy chunks, and the command builder reads and parses
  // the target's command tree and registries once (kept per target). Left to the first test, the
  // cold imports, the parse and each `lazy`'s first reveal (held about 300 ms by React's fallback
  // throttle) fell inside its one-second `findBy`, which a loaded machine overran ("Unable to find
  // structure-command-blocks"). Loaded and rendered once here, each test's Studio renders the
  // section and its builder on its first commits and the tests wait only on their own edits.
  await preloadChunks(
    () => import('../../../../src/renderer/src/studios/structures/CommandBlocksSection'),
    () => import('../../../../src/renderer/src/studios/structures/RedstoneSection'),
    () => import('../../../../src/renderer/src/liveviews/structures/processors/OnTemplate'),
    () => import('../../../../src/renderer/src/studios/structures/building/PieceLines'),
  );
  await setup(PRELOAD_TIMEOUT_MS);
  cleanup();
  check.mockClear();
}, PRELOAD_TIMEOUT_MS);
afterAll(() => {
  delete (globalThis as { msm?: unknown }).msm;
});
afterEach(() => {
  cleanup();
  check.mockClear();
});

const ID = 'demo:chain' as ResourceLocation;

/** The Command chain template's building of two commands, the second block saved by the game. */
function chainData(): Json {
  const data = chainTemplateData(['say The chain starts here', 'say Then this runs'], target);
  const entities = data.block_entities ?? [];
  const second = entities[1];
  if (second === undefined) throw new Error('No second block entity.');
  // As a structure block saves a block that has run: its runtime fields are dropped on edit.
  second.nbt = second.nbt.replace('}', ',SuccessCount:1,LastExecution:120L,conditionMet:1b}');
  return data as unknown as Json;
}

const projectOf = (data: Json): Project => ({
  formatVersion: 1,
  name: 'Demo',
  targets: [],
  plugins: [],
  settings: {},
  namespaces: [
    { name: 'demo', elements: [element(ID, 'minecraft:structure_template', data)], assets: [] },
  ],
});

function Harness(props: { stack: CommandStack; host: BlocksItemsStudioHost }) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useEffect(() => props.stack.subscribe(() => rerender()), [props.stack]);
  const subject = props.stack.state.namespaces[0]?.elements[0];
  if (subject === undefined) return null;
  return (
    <BlocksItemsStudioHostContext.Provider value={props.host}>
      <ElementForm
        project={props.stack.state}
        element={subject}
        kind={kindOf(subject.kind)}
        problems={[]}
        schema={schema}
        onChange={(pointer, value, options) =>
          props.stack.execute(commands.setElementValue(ID, pointer, value, options ?? {}))
        }
        focusPointer={null}
        onFocused={vi.fn()}
      />
    </BlocksItemsStudioHostContext.Provider>
  );
}

/** Renders the Studio and waits `timeout` ms (`findBy`'s one second unless given) for the section. */
async function setup(timeout?: number) {
  const stack = new CommandStack(projectOf(chainData()));
  const addElement = vi.fn<NonNullable<BlocksItemsStudioHost['addElement']>>();
  const host = {
    thumbnail: vi.fn(),
    revision: 0,
    paintTexture: vi.fn(),
    addElement,
  } as unknown as BlocksItemsStudioHost;
  render(<Harness stack={stack} host={host} />);
  const wait = timeout === undefined ? {} : { timeout };
  await screen.findByTestId('structure-command-blocks', {}, wait);
  await screen.findByTestId('command-block-0-builder-command', {}, wait);
  const data = () =>
    stack.state.namespaces[0]?.elements[0]?.data as unknown as ReturnType<typeof chainTemplateData>;
  const blocks = () => commandBlocksOf(data());
  return { stack, data, blocks, addElement };
}

const pick = (testId: string, value: string) =>
  act(() => {
    fireEvent.change(screen.getByTestId(testId), { target: { value } });
  });

describe('Command blocks in the Structure Studio', () => {
  it('shows each block and draws the chain in plain words', async () => {
    await setup();
    const section = screen.getByTestId('structure-command-blocks');
    expect(screen.getByTestId('command-blocks-diagram-block-0-0').dataset.kind).toBe('impulse');
    expect(screen.getByTestId('command-blocks-diagram-block-0-1').dataset.kind).toBe('chain');
    expect(screen.getByTestId('command-blocks-arrow-0-1')).toBeTruthy();
    expect((screen.getByTestId('command-block-0-auto') as HTMLSelectElement).value).toBe(
      'redstone',
    );
    expect((screen.getByTestId('command-block-1-auto') as HTMLSelectElement).value).toBe('always');
    expect((screen.getByTestId('command-block-1-facing') as HTMLSelectElement).value).toBe('east');
    expect(screen.getByTestId('command-block-0-builder-sentence').textContent).toBe(
      'Says “The chain starts here” in the chat.',
    );
    expectPlain(section);
  });

  it('writes each edit as one undo step, without the runtime fields', async () => {
    const { stack, data, blocks } = await setup();
    const before = JSON.stringify(data());
    await pick('command-block-1-auto', 'redstone');
    expect(blocks()[1]?.auto).toBe(false);
    const nbt = data().block_entities?.[1]?.nbt ?? '';
    expect(nbt).toBe('{id:"minecraft:command_block",Command:"say Then this runs",auto:0b}');
    act(() => stack.undo());
    expect(JSON.stringify(data())).toBe(before);

    await pick('command-block-0-kind', 'repeating');
    expect(data().palette).toContain(
      'minecraft:repeating_command_block[conditional=false,facing=east]',
    );
    // The old palette entry is taken out when no block uses it.
    expect(data().palette).not.toContain('minecraft:command_block[conditional=false,facing=east]');
    expect(screen.getByTestId('command-blocks-diagram-block-0-0').dataset.kind).toBe('repeating');
    act(() => stack.undo());
    expect(JSON.stringify(data())).toBe(before);
  });

  it('marks the behind side of a conditional block, and follows a turn of the chain', async () => {
    const { stack, data, blocks } = await setup();
    await act(async () => {
      fireEvent.click(screen.getByTestId('command-block-1-conditional'));
    });
    expect(blocks()[1]?.conditional).toBe(true);
    expect(data().palette).toContain('minecraft:chain_command_block[conditional=true,facing=east]');
    expect(screen.getByTestId('command-blocks-behind-0-1').dataset.reads).toBe('the block before');
    act(() => stack.undo());
    expect(screen.queryByTestId('command-blocks-behind-0-1')).toBeNull();

    // The first block turned south: the second is reached by nothing and never starts.
    await pick('command-block-0-facing', 'south');
    expect(commandChainsOf(blocks()).map((chain) => chain.starts)).toEqual([true, false]);
    expect(screen.getByTestId('command-blocks-diagram-chain-1').dataset.starts).toBe('false');
    expect(screen.getByTestId('structure-command-blocks').textContent).toMatch(/Never starts/);
  });

  it('changes a command through the builder, one undo step per pick', async () => {
    const { stack, blocks } = await setup();
    await pick('command-block-0-builder-command', 'give');
    expect(blocks()[0]?.command).toBe('give @p bread');
    expect(screen.getByTestId('command-blocks-diagram-block-0-0')).toBeTruthy();
    await pick('command-block-0-builder-step-1', '@a');
    expect(blocks()[0]?.command).toBe('give @a bread');
    act(() => stack.undo());
    expect(blocks()[0]?.command).toBe('give @p bread');
    act(() => stack.undo());
    expect(blocks()[0]?.command).toBe('say The chain starts here');
  });

  it('shows the offline checker’s problems on their block', async () => {
    check.mockImplementation(async (_target, source) =>
      source.split('\n').flatMap((line, at) =>
        line.startsWith('say Then')
          ? [
              {
                severity: 'warning',
                code: 'mcfunction.check',
                message: 'This line is checked.',
                line: at,
                start: 0,
                end: 3,
                offset: { start: 0, end: 3 },
              },
            ]
          : [],
      ),
    );
    await setup();
    await waitFor(() =>
      expect(screen.getByTestId('command-block-1-problems').textContent).toBe(
        'This line is checked.',
      ),
    );
    expect(screen.queryByTestId('command-block-0-problems')).toBeNull();
    expect(check).toHaveBeenCalledWith(
      'mc-26.3',
      'say The chain starts here\nsay Then this runs',
      expect.objectContaining({ projectIds: expect.any(Object) }),
    );
  });

  it('gives the exact /give line, and turns the chain into a function', async () => {
    const { addElement } = await setup();
    fireEvent.click(screen.getByTestId('command-block-0-give'));
    const panel = screen.getByTestId('command-block-0-give-line');
    expect(within(panel).getByTestId('command-block-0-give-line-line').textContent).toBe(
      '/give @p minecraft:command_block[minecraft:block_entity_data={id:"minecraft:command_block",Command:"say The chain starts here",auto:0b}]',
    );
    expect(within(panel).getByTestId('command-block-0-give-line-note').textContent).toBe(
      'Only an operator in creative can place it.',
    );
    fireEvent.click(screen.getByTestId('command-blocks-chain-0-function'));
    expect(addElement).toHaveBeenCalledWith({
      id: 'demo:chain_2',
      kind: 'minecraft:function',
      data: { lines: ['say The chain starts here', 'say Then this runs'] },
    });
  });
});

describe('Turn into a function keeps "only if the one before worked" (B903)', () => {
  it('stores the result of the line before a conditional one, as the hub does since B890', async () => {
    const { addElement } = await setup();
    fireEvent.click(screen.getByTestId('command-block-1-conditional'));
    fireEvent.click(screen.getByTestId('command-blocks-chain-0-function'));
    expect(addElement).toHaveBeenCalledWith({
      id: 'demo:chain_2',
      kind: 'minecraft:function',
      data: {
        lines: [
          'execute store result storage demo:msm_chain ok int 1 run say The chain starts here',
          'execute unless data storage demo:msm_chain {ok:0} run say Then this runs',
        ],
      },
    });
  });
});

describe('checkCommandBlocks', () => {
  it('points each problem at its block, on each target, with the version when there are two', async () => {
    const subject = element(ID, 'minecraft:structure_template', chainData());
    const found = await checkCommandBlocks(
      subject,
      [
        { id: 'mc-26.3', mcVersion: '26.3' },
        { id: 'mc-26.4', mcVersion: '26.4-snapshot-7' },
      ],
      {},
      async (targetId, source) =>
        targetId === 'mc-26.4'
          ? [
              {
                line: source.split('\n').length - 1,
                start: 0,
                end: 1,
                severity: 'error',
                code: 'mcfunction.parse',
                message: 'Unknown command.',
              },
            ]
          : [],
    );
    expect(found).toEqual([
      { block: 1, severity: 'error', message: 'On Minecraft 26.4-snapshot-7: Unknown command.' },
    ]);
  });
});
