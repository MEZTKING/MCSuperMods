// @vitest-environment happy-dom
/**
 * B908: **How it starts** on the Command blocks tab. **Make a chain** builds each start (always
 * on, a button, a lever, a pressure plate, a clock with its period from the target's facts) as
 * one new building in one step; each chain's row says how it starts; **Try how it starts** runs
 * the building on the signal engine (a plate stood on lights the chain); every start's run on
 * both targets reaches the chain's first block as the B900 spike measured (R17: comparator 4,
 * observer 6, repeater loop 16), and in Try it's own area a pressed button runs the chain's
 * commands.
 */
import type { Element, Json, Project, ResourceLocation } from '@msm/core';
import type { JsonObject, Target } from '@msm/plugin-api';
import {
  CHAIN_CLOCKS,
  type ChainClock,
  type ChainStart,
  chainStarter,
  chainTemplateData,
  commandBlocksOf,
} from '@msm/plugin-structures/command-blocks';
import { type BlockPos, LocalWorldSource, parseSnbt, parseTraceState } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clockChoices, modChains } from '../../../../src/renderer/src/gamehub/command-blocks-model';
import { StartRunModel } from '../../../../src/renderer/src/gamehub/redstone/start-run';
import { CommandBlocksTab } from '../../../../src/renderer/src/gamehub/tabs/CommandBlocksTab';
import {
  type HubContextValue,
  HubProvider,
} from '../../../../src/renderer/src/gamehub/tabs/shared/hub-context';
import {
  type BlocksItemsStudioHost,
  BlocksItemsStudioHostContext,
} from '../../../../src/renderer/src/studios/blocks-items/host';
import { testSources } from '../../command-builder/fixtures';
import { expectPlain } from '../../plain-sweep';

afterEach(cleanup);

const TARGETS: readonly Target[] = builtInTargets.map((bundle) => bundle.target);
const T263 = TARGETS.find((target) => target.id === 'mc-26.3') as Target;

const STARTS: readonly (readonly [ChainStart, ChainClock | undefined])[] = [
  ['button', undefined],
  ['lever', undefined],
  ['plate', undefined],
  ...CHAIN_CLOCKS.map((clock) => ['clock', clock] as const),
];

const building = (id: string, data: Json, name: string): Element => ({
  formatVersion: 1,
  id: id as ResourceLocation,
  kind: 'minecraft:structure_template',
  data,
  meta: { createdAt: '2000-01-01T00:00:00.000Z', ...{ name } },
});

function projectWith(elements: Element[]): Project {
  return {
    formatVersion: 1,
    name: 'Demo',
    targets: ['mc-26.3'],
    plugins: [],
    settings: {},
    namespaces: [{ name: 'demo', elements, assets: [] }],
  };
}

const PLATE_CHAIN = building(
  'demo:plate_chain',
  chainTemplateData(['say Someone stepped on the plate', 'give @a bread'], T263, {
    start: 'plate',
  }) as unknown as Json,
  'Plate chain',
);

function hubValue(project: Project): HubContextValue {
  return {
    project,
    game: null,
    selectedId: null,
    selectedPointer: null,
    studio: <p>The Studio</p>,
    onOpen: vi.fn(),
    onMakeNew: vi.fn(),
    actions: {},
    library: { starters: [], examples: [], target: T263 },
  };
}

function show(project: Project, addElement?: BlocksItemsStudioHost['addElement']) {
  const host = {
    thumbnail: vi.fn(),
    revision: 0,
    paintTexture: vi.fn(),
    ...(addElement === undefined ? {} : { addElement }),
  } as unknown as BlocksItemsStudioHost;
  return render(
    <BlocksItemsStudioHostContext.Provider value={host}>
      <HubProvider value={hubValue(project)}>
        <CommandBlocksTab sources={testSources()} />
      </HubProvider>
    </BlocksItemsStudioHostContext.Provider>,
  );
}

describe('How it starts on the Command blocks tab', () => {
  it('offers the five starts and the three clocks with how often they run', async () => {
    show(projectWith([]), vi.fn());
    fireEvent.click(screen.getByTestId('command-blocks-make-chain'));
    await screen.findByTestId('command-blocks-make-form-command-0-command');
    const always = screen.getByTestId('command-blocks-make-form-start-always') as HTMLInputElement;
    expect(always.checked).toBe(true);
    expect(screen.getByTestId('command-blocks-make-form-start-sentence').textContent).toBe(
      'The chain runs once as soon as it is placed, with nothing to press.',
    );
    fireEvent.click(screen.getByTestId('command-blocks-make-form-start-clock'));
    const clock = screen.getByTestId('command-blocks-make-form-clock') as HTMLSelectElement;
    expect([...clock.options].map((option) => option.textContent)).toEqual([
      'Comparator clock, every 0.2 seconds',
      'Observer clock, every 0.3 seconds',
      'Repeater loop, every 0.8 seconds',
    ]);
    expect(screen.getByTestId('command-blocks-make-form-start-sentence').textContent).toBe(
      'A clock of vanilla redstone beside the first block runs the chain again and again. Switch its lever on to start it and off to stop it. Its first command block then needs redstone.',
    );
    expectPlain(screen.getByTestId('command-blocks-make-form'));
    expect(clockChoices(null).map((choice) => choice.words)).toEqual([
      'Comparator clock',
      'Observer clock',
      'Repeater loop',
    ]);
  });

  it.each([
    ['plate', undefined],
    ['clock', 'observer'],
  ] as const)('makes a chain started by %s %s as one new building', async (start, clock) => {
    const addElement = vi.fn<NonNullable<BlocksItemsStudioHost['addElement']>>();
    show(projectWith([]), addElement);
    fireEvent.click(screen.getByTestId('command-blocks-make-chain'));
    await screen.findByTestId('command-blocks-make-form-command-0-command');
    fireEvent.click(screen.getByTestId(`command-blocks-make-form-start-${start}`));
    if (clock !== undefined) {
      fireEvent.change(screen.getByTestId('command-blocks-make-form-clock'), {
        target: { value: clock },
      });
    }
    fireEvent.click(screen.getByTestId('command-blocks-make-form-done'));
    expect(addElement).toHaveBeenCalledTimes(1);
    const made = addElement.mock.calls[0]?.[0];
    const expected = chainTemplateData(['say The chain starts here'], T263, {
      start,
      ...(clock === undefined ? {} : { clock }),
    });
    expect(made?.data).toEqual(expected);
    const [first] = commandBlocksOf(made?.data as Json);
    expect(first?.auto).toBe(false);
    expect(first?.pos).toEqual(chainStarter(start, clock).first);
  });

  it('says how each chain starts and runs a plate’s chain when the plate is stood on', async () => {
    const project = projectWith([PLATE_CHAIN]);
    expect(modChains(project)[0]?.start).toBe('plate');
    show(project);
    const row = screen.getByTestId('command-blocks-row-0');
    expect(row.dataset.start).toBe('plate');
    expect(screen.getByTestId('command-blocks-row-0-start').textContent).toBe(
      'Starts from a pressure plate',
    );
    fireEvent.click(screen.getByTestId('command-blocks-row-0-try-start'));
    await screen.findByTestId('command-blocks-row-0-run', undefined, { timeout: 10_000 });
    // Hold it, so the test steps it.
    fireEvent.click(screen.getByTestId('command-blocks-row-0-run-step'));
    expect(screen.getByTestId('command-blocks-row-0-run-status').textContent).toBe(
      'Waiting for a signal.',
    );
    expect(screen.getByTestId('command-blocks-row-0-run-block-0').dataset.lit).toBe('false');
    const plate = screen.getByTestId('command-blocks-row-0-run-use-0-1-0');
    expect(plate.textContent).toBe('Stand on the stone pressure plate');
    fireEvent.click(plate);
    act(() => {
      fireEvent.click(screen.getByTestId('command-blocks-row-0-run-step'));
      fireEvent.click(screen.getByTestId('command-blocks-row-0-run-step'));
    });
    expect(screen.getByTestId('command-blocks-row-0-run-block-0').dataset.lit).toBe('true');
    expect(screen.getByTestId('command-blocks-row-0-run-block-1').dataset.lit).toBe('true');
    expect(screen.getByTestId('command-blocks-row-0-run-status').textContent).toBe(
      'A signal reached the first command block once.',
    );
    expect(screen.getByTestId('command-blocks-row-0-run-use-0-1-0').textContent).toBe(
      'Step off the stone pressure plate',
    );
    expectPlain(screen.getByTestId('command-blocks-row-0'));
  }, 20_000);
});

describe.each(
  TARGETS
    // The signal engine runs on the targets with redstone facts (ADR 0158 D9).
    .filter((target) => target.redstone !== undefined)
    .map((target) => [target.id, target] as const),
)('each start on the signal engine on %s', (_id, target) => {
  const facts = target.redstone;
  if (facts === undefined) throw new Error('no redstone facts');

  it.each(STARTS)('%s %s reaches the chain’s first block', (start, clock) => {
    const data = chainTemplateData(['say a', 'say b'], target, {
      start,
      ...(clock === undefined ? {} : { clock }),
    });
    const starter = chainStarter(start, clock);
    const model = new StartRunModel({ facts, data, watch: starter.first });
    for (let i = 0; i < 5; i++) model.step();
    if (clock !== 'observer') expect(model.starts).toBe(0);
    const before = model.starts;
    if (starter.use !== null) expect(model.use(starter.use)).toBe(true);
    for (let i = 0; i < 48; i++) model.step();
    const starts = model.starts - before;
    // One start for a button, lever or plate; one each turn of a clock (R17).
    const expected =
      start !== 'clock'
        ? 1
        : clock === 'comparator'
          ? 48 / 4
          : clock === 'observer'
            ? 48 / 6
            : // The loop's pulse first comes round after its first repeaters.
              Math.floor(48 / 16);
    expect(starts).toBe(expected);
    expect(model.said).toEqual([]);
  });
});

describe('a chain started from its starter in Try it’s own area', () => {
  it.each(
    TARGETS
      // The button's signal is Try it's redstone: the targets with redstone facts (ADR 0158 D9).
      .filter((target) => target.redstone !== undefined)
      .map((target) => [target.id, target] as const),
  )('runs its commands when the button is pressed on %s', (_id, target) => {
    const data = chainTemplateData(['say The button was pressed'], target, {
      start: 'button',
    });
    const area = new LocalWorldSource({ files: new Map(), target, seed: 3 });
    const corner = { x: 10, y: 1, z: 10 };
    const at = (pos: readonly number[]): BlockPos => ({
      x: corner.x + (pos[0] as number),
      y: corner.y + (pos[1] as number),
      z: corner.z + (pos[2] as number),
    });
    for (const [x, y, z, index] of data.blocks) {
      const state = parseTraceState((data.palette[index] as string).replace(/^minecraft:/, ''));
      if (state !== null) area.world.set(at([x, y, z]), state);
    }
    for (const entity of data.block_entities ?? []) {
      area.world.setBlockEntity(at(entity.pos), parseSnbt(entity.nbt) as JsonObject);
    }
    area.tick();
    for (let i = 0; i < 3; i++) area.tick();
    expect(area.lines.some((line) => line.text.includes('The button was pressed'))).toBe(false);
    const use = chainStarter('button').use as readonly number[];
    area.act({ type: 'use', pos: at(use), face: 'up', hit: { x: 0.5, y: 0.1, z: 0.5 } });
    for (let i = 0; i < 3; i++) area.tick();
    expect(area.lines.some((line) => line.text.includes('The button was pressed'))).toBe(true);
  });
});
