/**
 * How a chain starts and the lobby's start button (plan brief B908, F9): **Make a chain**'s starts
 * (always on, a button, a lever, a pressure plate, the comparator and observer clocks and the
 * repeater loop) are built from vanilla blocks beside the chain's first block, which then needs
 * redstone; the clocks' periods come from the target's redstone facts and are the B900 spike's
 * R17 (comparator 4, observer 6, repeater loop 16); the Redstone showroom's Start button is
 * placed into a building at a free place. On both targets every written block entity passes the
 * target's schema, every block state is one the block has, and every command line passes the
 * offline checker.
 */
import { readFile } from 'node:fs/promises';
import type { Json } from '@msm/plugin-api';
import { validateJson } from '@msm/schemas';
import { createMcfunctionService, type McfunctionService } from '@msm/schemas/mcfunction';
import { builtInTargets, readVendoredJson, type TargetBundle } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  CHAIN_CLOCKS,
  CHAIN_STARTS,
  type ChainClock,
  type ChainStart,
  CommandBlockError,
  chainStarter,
  chainStartOf,
  chainTemplateData,
  clockPeriodTicks,
  commandBlocksOf,
  commandChainsOf,
  everyWords,
  START_BUTTON_BLOCKS,
  START_BUTTON_LENGTH,
  startButtonFits,
  startButtonPlaces,
  startButtonTemplateData,
  withStartButton,
} from '../src/command-blocks';
import { parseSnbt, type StructureTemplateData } from '../src/index';
import { indexesFor } from './support';

const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);

const FIRST = (builtInTargets[0] as TargetBundle).target;

/** Every start, with each clock for `clock`. */
const STARTS: readonly (readonly [ChainStart, ChainClock | undefined])[] = [
  ...CHAIN_STARTS.filter((start) => start !== 'clock').map((start) => [start, undefined] as const),
  ...CHAIN_CLOCKS.map((clock) => ['clock', clock] as const),
];

/** The block name at a template position, or `undefined`. */
function nameAt(data: StructureTemplateData, pos: readonly number[]): string | undefined {
  const tuple = data.blocks.find(
    (one) => one[0] === pos[0] && one[1] === pos[1] && one[2] === pos[2],
  );
  return tuple === undefined ? undefined : data.palette[tuple[3]];
}

/** A lobby floor: smooth stone 6 by 1 by 3 under air, 2 high. */
function lobbyFloor(): StructureTemplateData {
  const blocks: [number, number, number, number][] = [];
  for (let x = 0; x < 6; x++) {
    for (let z = 0; z < 3; z++) {
      blocks.push([x, 0, z, 0]);
      blocks.push([x, 1, z, 1]);
    }
  }
  return {
    size: [6, 2, 3],
    palette: ['minecraft:smooth_stone', 'minecraft:air', 'minecraft:oak_planks'],
    blocks,
  };
}

describe('how a chain starts (B908)', () => {
  it('keeps today’s chain when no start is given, and Always on is today’s with auto set', () => {
    const plain = chainTemplateData(['say a', 'say b'], FIRST);
    expect(plain.size).toEqual([2, 1, 1]);
    expect(commandBlocksOf(plain).map((block) => block.auto)).toEqual([false, true]);
    const always = chainTemplateData(['say a', 'say b'], FIRST, { start: 'always' });
    expect(always.size).toEqual([2, 1, 1]);
    expect(commandBlocksOf(always).map((block) => block.auto)).toEqual([true, true]);
    expect(chainStartOf(always, commandBlocksOf(always)[0] as never)).toBe('always');
  });

  it.each(STARTS)(
    'builds %s %s beside the first block, which then needs redstone',
    (start, clock) => {
      const data = chainTemplateData(['say a', 'say b', 'say c'], FIRST, {
        start,
        ...(clock === undefined ? {} : { clock }),
      });
      const starter = chainStarter(start, clock);
      const blocks = commandBlocksOf(data);
      expect(blocks).toHaveLength(3);
      const chains = commandChainsOf(blocks);
      expect(chains).toHaveLength(1);
      const first = chains[0]?.blocks[0];
      expect(first?.pos).toEqual(starter.first);
      expect(first?.auto).toBe(start === 'always');
      expect(chains[0]?.blocks.slice(1).every((block) => block.auto)).toBe(true);
      const chainAt = new Set(blocks.map((block) => block.pos.join(',')));
      for (const [pos, state] of starter.blocks) {
        // The floor where the chain runs is the chain's own blocks.
        if (chainAt.has(pos.join(','))) expect(state).toBe('minecraft:smooth_stone');
        else expect(nameAt(data, pos)).toBe(state);
      }
      const seen = data.blocks.map(([x, y, z]) => `${x},${y},${z}`);
      expect(new Set(seen).size).toBe(seen.length);
      // The template's size holds every block; the chain runs east.
      for (const [x, y, z] of data.blocks) {
        expect(x).toBeLessThan(data.size[0]);
        expect(y).toBeLessThan(data.size[1]);
        expect(z).toBeLessThan(data.size[2]);
      }
      expect(blocks.map((block) => block.pos[0])).toEqual([
        starter.first[0],
        starter.first[0] + 1,
        starter.first[0] + 2,
      ]);
      if (starter.use !== null) expect(nameAt(data, starter.use)).toBeDefined();
      expect(chainStartOf(data, first as never)).toBe(start);
    },
  );

  it('reads a chain whose first block needs redstone from elsewhere as started by redstone', () => {
    const plain = chainTemplateData(['say a'], FIRST);
    expect(chainStartOf(plain, commandBlocksOf(plain)[0] as never)).toBe('redstone');
  });
});

describe('the lobby’s start button (B908)', () => {
  it('fits only on a free floor 4 blocks long, inside the building', () => {
    const floor = lobbyFloor();
    expect(startButtonFits(floor, [0, 1, 0])).toBe(true);
    expect(startButtonFits(floor, [2, 1, 2])).toBe(true);
    expect(startButtonFits(floor, [3, 1, 0])).toBe(false); // runs out of the building
    expect(startButtonFits(floor, [0, 0, 0])).toBe(false); // no floor under the floor
    expect(startButtonPlaces(floor)).toEqual([
      [0, 1, 0],
      [1, 1, 0],
      [2, 1, 0],
      [0, 1, 1],
      [1, 1, 1],
      [2, 1, 1],
      [0, 1, 2],
      [1, 1, 2],
      [2, 1, 2],
    ]);
    const blocked: StructureTemplateData = {
      ...floor,
      blocks: floor.blocks.map((tuple) =>
        tuple[0] === 1 && tuple[1] === 1 ? ([1, 1, tuple[2], 2] as typeof tuple) : tuple,
      ),
    };
    expect(startButtonPlaces(blocked)).toEqual([
      [2, 1, 0],
      [2, 1, 1],
      [2, 1, 2],
    ]);
  });

  it('places the showroom’s Start button with its command block running the command', () => {
    const floor = lobbyFloor();
    const placed = withStartButton(
      floor,
      [1, 1, 2],
      'function demo:msm_games/game/spleef/start',
      FIRST,
    );
    START_BUTTON_BLOCKS.forEach(([dx, state]) => {
      expect(nameAt(placed, [1 + dx, 1, 2])).toBe(state);
    });
    const [block] = commandBlocksOf(placed);
    expect(block?.pos).toEqual([1 + START_BUTTON_LENGTH - 1, 1, 2]);
    expect(block?.command).toBe('function demo:msm_games/game/spleef/start');
    expect(block?.auto).toBe(false);
    expect(placed.blocks).toHaveLength(floor.blocks.length);
    // The old value is unchanged; a place that does not fit is refused.
    expect(commandBlocksOf(floor)).toEqual([]);
    expect(() => withStartButton(placed, [1, 1, 2], 'say no', FIRST)).toThrow(CommandBlockError);
  });

  it('makes a building of its own holding the button on a smooth stone floor', () => {
    const own = startButtonTemplateData('function demo:msm_games/game/spleef/start', FIRST);
    expect(own.size).toEqual([4, 2, 1]);
    for (let x = 0; x < 4; x++) expect(nameAt(own, [x, 0, 0])).toBe('minecraft:smooth_stone');
    expect(nameAt(own, [0, 1, 0])).toBe(
      'minecraft:stone_button[face=floor,facing=north,powered=false]',
    );
    expect(commandBlocksOf(own).map((block) => block.pos)).toEqual([[3, 1, 0]]);
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'starts and the start button on %s',
  (_id, bundle: TargetBundle) => {
    const facts = bundle.target;
    let service: McfunctionService;
    let blockStates: Record<string, [Record<string, string[]>, Record<string, string>]>;

    beforeAll(async () => {
      const [commands, blocks, registries, symbols] = await Promise.all(
        (
          ['mcmetaCommands', 'mcmetaBlocks', 'mcmetaRegistries', 'vanillaMcdocSymbols'] as const
        ).map((key) => readVendoredJson(bundle, key, nodeReadFile)),
      );
      blockStates = blocks as typeof blockStates;
      service = await createMcfunctionService(
        { commands, blocks, registries: registries as Record<string, string[]> },
        { mcVersion: facts.mcVersion, mcdocSymbols: symbols },
      );
    }, 120_000);

    it.runIf(facts.redstone !== undefined)(
      'times the clocks by the target’s facts as the B900 spike measured them (R17)',
      () => {
        expect(clockPeriodTicks('comparator', facts)).toBe(4);
        expect(clockPeriodTicks('observer', facts)).toBe(6);
        expect(clockPeriodTicks('repeater_loop', facts)).toBe(16);
        expect(everyWords(4)).toBe('every 0.2 seconds');
        expect(everyWords(16)).toBe('every 0.8 seconds');
        expect(everyWords(20)).toBe('every 1 second');
      },
    );

    it.runIf(facts.redstone === undefined)(
      'gives no clock period on a target without redstone facts (ADR 0158 D9)',
      () => {
        for (const clock of ['comparator', 'observer', 'repeater_loop'] as const) {
          expect(clockPeriodTicks(clock, facts)).toBeUndefined();
        }
      },
    );

    it('writes block entities the schema takes, block states the blocks have and checked commands', async () => {
      const indexes = await indexesFor(bundle);
      const node = indexes.schemaIndex.dispatch('minecraft:block_entity', 'command_block');
      expect(node).toBeDefined();
      const command = 'function demo:msm_games/game/spleef/start';
      const templates: StructureTemplateData[] = [
        ...STARTS.map(([start, clock]) =>
          chainTemplateData(['say The chain starts here', 'give @p bread'], facts, {
            start,
            ...(clock === undefined ? {} : { clock }),
          }),
        ),
        withStartButton(lobbyFloor(), [0, 1, 1], command, facts),
        startButtonTemplateData(command, facts),
      ];
      for (const data of templates) {
        for (const entity of data.block_entities ?? []) {
          const json = parseSnbt(entity.nbt).toSimplifiedJson() as Json;
          const problems = validateJson(json, node as never, {
            registries: indexes.registries,
          }).filter(
            (problem) =>
              problem.severity === 'error' &&
              !(
                problem.expected === 'boolean' &&
                [0, 1].includes((json as Record<string, unknown>)[problem.path.slice(1)] as number)
              ),
          );
          expect(problems, entity.nbt).toEqual([]);
        }
        for (const entry of data.palette) {
          const match = /^minecraft:([a-z_]+)(?:\[(.*)\])?$/.exec(entry);
          if (match === null) throw new Error(entry);
          const states = blockStates[match[1] as string];
          expect(states, entry).toBeDefined();
          if (match[2] === undefined) continue;
          for (const pair of match[2].split(',')) {
            const [key, value] = pair.split('=') as [string, string];
            expect(states?.[0][key], `${entry} ${key}`).toContain(value);
          }
        }
        const lines = commandBlocksOf(data).map((block) => block.command);
        const problems = await service.check(lines.join('\n'), {
          uri: 'file:///msm/data/demo/function/blocks.mcfunction',
          projectIds: { function: ['demo:msm_games/game/spleef/start'] },
        });
        expect(problems, lines.join('\n')).toEqual([]);
      }
    }, 60_000);
  },
);
