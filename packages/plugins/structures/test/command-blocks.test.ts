/**
 * Command blocks in structure templates (B743; K29, K34): what is written is what the B740 spike
 * placed and read back on both targets, every block entity passes the target's schema and every
 * command the offline function checker, a structure saved by the game is read without its
 * runtime fields, the chains run along each block's facing, and the `/give` lines are K29's.
 */
import { readFile } from 'node:fs/promises';
import type { Element, Json, ResourceLocation, TargetFacts } from '@msm/plugin-api';
import { validateJson } from '@msm/schemas';
import { createMcfunctionService, type McfunctionService } from '@msm/schemas/mcfunction';
import { builtInTargets, readVendoredJson, type TargetBundle } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  behindOf,
  COMMAND_BLOCK_RUNTIME_FIELDS,
  CONDITIONAL_COMMENT,
  CommandBlockError,
  chainFunctionLines,
  chainTemplateData,
  commandBlockBehind,
  commandBlockEntitySnbt,
  commandBlockGiveLine,
  commandBlocksOf,
  commandChainsOf,
  withCommandBlock,
} from '../src/command-blocks';
import {
  importStructureFile,
  lowerStructureTemplate,
  parseSnbt,
  readNbt,
  type StructureTemplateData,
  structureTemplateFromNbt,
  structureTemplateToNbt,
  structureValidators,
  writeNbt,
} from '../src/index';
import { COMMAND_CHAIN_COMMANDS, commandChainTemplate } from '../src/templates/command-chain';
import {
  COMMAND_BLOCK_PROBLEM_CODES,
  commandBlockCheckProblems,
  commandBlockProblems,
} from '../src/validators-command-blocks';
import { indexesFor } from './support';

const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);

const FIRST = (builtInTargets[0] as TargetBundle).target;

const element = (
  id: string,
  data: StructureTemplateData | Json,
  kind = 'minecraft:structure_template',
): Element => ({
  formatVersion: 1,
  id: id as ResourceLocation,
  kind,
  data: data as Json,
  meta: { createdAt: '2026-01-01T00:00:00.000Z' },
});

/** K29's two exact `/give` lines. */
const K29_GIVE_PLAIN =
  'give @p minecraft:command_block[minecraft:block_entity_data={id:"minecraft:command_block",Command:"say hi",auto:1b}]';
const K29_GIVE_CONDITIONAL =
  'give @p minecraft:chain_command_block[minecraft:block_entity_data={id:"minecraft:command_block",Command:"say hi",auto:1b},minecraft:block_state={conditional:"true"}]';

/** A chain that turns: east, then up, then west; the last block is conditional. */
function turningChain(): StructureTemplateData {
  return {
    size: [3, 2, 1],
    palette: [
      'minecraft:command_block[conditional=false,facing=east]',
      'minecraft:chain_command_block[conditional=false,facing=up]',
      'minecraft:chain_command_block[conditional=true,facing=west]',
      'minecraft:stone',
    ],
    blocks: [
      [0, 0, 0, 0],
      [1, 0, 0, 1],
      [2, 0, 0, 3],
      [1, 1, 0, 2],
      [0, 1, 0, 3],
    ],
    block_entities: [
      { pos: [0, 0, 0], nbt: '{id:"minecraft:command_block",Command:"say one",auto:0b}' },
      { pos: [1, 0, 0], nbt: '{id:"minecraft:command_block",Command:"say two",auto:1b}' },
      {
        pos: [1, 1, 0],
        nbt: '{id:"minecraft:command_block",Command:"say three",auto:1b,CustomName:\'"Third"\'}',
      },
    ],
  };
}

describe('command blocks in a template (B743)', () => {
  it('reads each block with its kind, facing, condition, command and auto', () => {
    const blocks = commandBlocksOf(turningChain());
    expect(
      blocks.map((block) => [
        block.kind,
        block.facing,
        block.conditional,
        block.command,
        block.auto,
      ]),
    ).toEqual([
      ['impulse', 'east', false, 'say one', false],
      ['chain', 'up', false, 'say two', true],
      ['chain', 'west', true, 'say three', true],
    ]);
    expect(commandBlocksOf({ size: [1, 1, 1] } as Json)).toEqual([]);
    expect(commandBlocksOf('nothing')).toEqual([]);
  });

  it('follows a chain along each block’s facing, turning where a block faces another way', () => {
    const blocks = commandBlocksOf(turningChain());
    const chains = commandChainsOf(blocks);
    expect(chains).toHaveLength(1);
    expect(chains[0]?.starts).toBe(true);
    expect(chains[0]?.blocks.map((block) => block.command)).toEqual([
      'say one',
      'say two',
      'say three',
    ]);
    // The conditional block faces west: it reads the block behind it, east of it, not the one
    // that reached it (K29).
    const third = blocks[2];
    if (third === undefined) throw new Error('no third block');
    expect(behindOf(third)).toEqual([2, 1, 0]);
    expect(commandBlockBehind(blocks, third)).toBeUndefined();
    expect(chainFunctionLines(chains[0] as never)).toEqual([
      'say one',
      'say two',
      '# In the chain, this ran only if the line before worked.',
      'say three',
    ]);
  });

  it('keeps chain blocks nothing leads into as a chain that never starts', () => {
    const data = chainTemplateData(['say a', 'say b', 'say c'], FIRST);
    const orphan = withCommandBlock(data, [0, 0, 0], { kind: 'chain' }, FIRST);
    const chains = commandChainsOf(commandBlocksOf(orphan));
    expect(chains.map((chain) => [chain.starts, chain.blocks.length])).toEqual([[false, 3]]);
  });

  it('writes one block’s change as a new template, keeping its other fields and no runtime field', () => {
    const before = turningChain();
    const frozen = structuredClone(before);
    const after = withCommandBlock(
      before,
      [1, 1, 0],
      {
        kind: 'repeating',
        facing: 'down',
        conditional: false,
        command: '/say changed',
        auto: false,
      },
      FIRST,
    );
    expect(before).toEqual(frozen);
    const changed = commandBlocksOf(after).find((block) => block.pos.join() === '1,1,0');
    expect(changed).toMatchObject({
      kind: 'repeating',
      facing: 'down',
      conditional: false,
      command: 'say changed',
      auto: false,
    });
    expect(after.block_entities?.[2]?.nbt).toBe(
      '{id:"minecraft:command_block",Command:"say changed",auto:0b,CustomName:"\\"Third\\""}',
    );
    // The chain block's old entry is no longer used and has gone; the indexes moved with it.
    expect(after.palette).toEqual([
      'minecraft:command_block[conditional=false,facing=east]',
      'minecraft:chain_command_block[conditional=false,facing=up]',
      'minecraft:stone',
      'minecraft:repeating_command_block[conditional=false,facing=down]',
    ]);
    expect(after.blocks.map((tuple) => tuple[3])).toEqual([0, 1, 2, 3, 2]);
    // Runtime fields a game-saved block kept are dropped on the next write.
    const saved: StructureTemplateData = {
      ...before,
      block_entities: [
        {
          pos: [0, 0, 0],
          nbt: '{id:"minecraft:command_block",Command:"say one",auto:0b,LastExecution:12L,SuccessCount:1,conditionMet:1b,powered:0b,TrackOutput:1b}',
        },
      ],
    };
    const rewritten = withCommandBlock(saved, [0, 0, 0], { auto: true }, FIRST);
    expect(rewritten.block_entities?.[0]?.nbt).toBe(
      '{id:"minecraft:command_block",Command:"say one",auto:1b,TrackOutput:1b}',
    );
    expect(() => withCommandBlock(before, [2, 0, 0], { auto: true }, FIRST)).toThrow(
      CommandBlockError,
    );
  });

  it('gives a block that has none a block entity, and quotes commands as the game prints them', () => {
    const data: StructureTemplateData = {
      size: [1, 1, 1],
      palette: ['minecraft:command_block[conditional=false,facing=north]'],
      blocks: [[0, 0, 0, 0]],
    };
    const after = withCommandBlock(
      data,
      [0, 0, 0],
      { command: 'tellraw @a {"text":"Hi \\\\ there"}' },
      FIRST,
    );
    expect(after.block_entities).toEqual([
      {
        pos: [0, 0, 0],
        nbt: '{id:"minecraft:command_block",Command:"tellraw @a {\\"text\\":\\"Hi \\\\\\\\ there\\"}",auto:0b}',
      },
    ]);
    expect(parseSnbt(after.block_entities?.[0]?.nbt ?? '').getString('Command')).toBe(
      'tellraw @a {"text":"Hi \\\\ there"}',
    );
  });

  it('refuses a target without command block facts', () => {
    const bare = {
      ...FIRST,
      commands: { ...FIRST.commands, fragments: undefined },
    } as unknown as TargetFacts;
    expect(() => commandBlockEntitySnbt('say hi', true, bare)).toThrow(CommandBlockError);
    expect(() => chainTemplateData([], FIRST)).toThrow(CommandBlockError);
  });

  it('reads a structure saved by the game back without the runtime fields (K29)', () => {
    const saved: StructureTemplateData = {
      ...turningChain(),
      block_entities: [
        {
          pos: [0, 0, 0],
          nbt: '{id:"minecraft:command_block",Command:"say one",auto:0b,LastExecution:4721L,SuccessCount:1,conditionMet:1b,powered:1b,TrackOutput:1b,UpdateLastExecution:1b,components:{}}',
        },
        // Written without an id: the block decides (K29), and the fields still go.
        { pos: [1, 0, 0], nbt: '{Command:"say two",auto:1b,SuccessCount:0,powered:0b}' },
      ],
    };
    const bytes = writeNbt(structureTemplateToNbt(saved, FIRST.dataVersion), 'gzip');
    const result = importStructureFile({ name: 'saved.nbt', bytes }, 'demo', 'nbt', {
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    const data = result.elements[0]?.data as unknown as StructureTemplateData;
    for (const entity of data.block_entities ?? []) {
      const nbt = parseSnbt(entity.nbt);
      for (const field of COMMAND_BLOCK_RUNTIME_FIELDS) expect(nbt.has(field), field).toBe(false);
    }
    expect(data.block_entities?.[0]?.nbt).toBe(
      '{id:"minecraft:command_block",Command:"say one",auto:0b,TrackOutput:1b,UpdateLastExecution:1b,components:{}}',
    );
    expect(data.block_entities?.[1]?.nbt).toBe('{Command:"say two",auto:1b}');
  });

  it('keeps other block entities as they are when reading a structure', () => {
    const data: StructureTemplateData = {
      size: [1, 1, 1],
      palette: ['minecraft:chest[facing=north,type=single,waterlogged=false]'],
      blocks: [[0, 0, 0, 0]],
      block_entities: [{ pos: [0, 0, 0], nbt: '{id:"minecraft:chest",powered:1b}' }],
    };
    const bytes = writeNbt(structureTemplateToNbt(data, FIRST.dataVersion), 'gzip');
    const result = importStructureFile({ name: 'chest.nbt', bytes }, 'demo', 'nbt');
    const read = result.elements[0]?.data as unknown as StructureTemplateData | undefined;
    expect(read?.block_entities).toEqual(data.block_entities);
  });
});

describe('command block checks (B743)', () => {
  const target = FIRST;
  const registry = { has: () => true, ids: () => [] };

  it('reports each problem at its block', () => {
    const data: StructureTemplateData = {
      size: [4, 1, 1],
      palette: [
        'minecraft:command_block[conditional=true,facing=east]',
        'minecraft:chain_command_block[conditional=false,facing=east]',
        'minecraft:chain_command_block[conditional=false,facing=west]',
      ],
      blocks: [
        [0, 0, 0, 0],
        [1, 0, 0, 1],
        [3, 0, 0, 2],
      ],
      block_entities: [
        { pos: [0, 0, 0], nbt: '{id:"minecraft:command_block",Command:"dance now",auto:0b}' },
        { pos: [1, 0, 0], nbt: '{id:"minecraft:command_block",Command:"",auto:1b}' },
        { pos: [3, 0, 0], nbt: '{id:"minecraft:command_block",Command:"say' },
      ],
    };
    const problems = commandBlockProblems({
      elements: [element('demo:chain', data)],
      target,
      registry,
    });
    expect(problems.map((problem) => [problem.code, problem.severity, problem.path])).toEqual([
      ['structures.command-block-unknown-command', 'warning', '/block_entities/0/nbt'],
      ['structures.command-block-alone', 'warning', '/block_entities/0/nbt'],
      ['structures.command-block-empty', 'warning', '/block_entities/1/nbt'],
      ['structures.command-block-unreadable', 'error', '/block_entities/2/nbt'],
      ['structures.command-block-never-starts', 'info', '/block_entities/2/nbt'],
    ]);
    for (const problem of problems) {
      expect(COMMAND_BLOCK_PROBLEM_CODES as readonly string[]).toContain(problem.code);
      expect(problem.elementId).toBe('demo:chain');
    }
  });

  it('knows the mod’s own commands and the plugin runs the checks', async () => {
    const data = chainTemplateData(['spawn_boss', 'say hi'], target);
    const command = element('demo:spawn', { name: 'spawn_boss' }, 'msm:command');
    expect(
      commandBlockProblems({ elements: [element('demo:chain', data), command], target, registry }),
    ).toEqual([]);
    const all = (
      await Promise.all(
        structureValidators.map((validator) =>
          validator.validate({ elements: [element('demo:chain', data)], target, registry }),
        ),
      )
    ).flat();
    // Without the mod's command, the plugin's own validator finds the unknown first word.
    expect(all.map((problem) => problem.code)).toEqual([
      'structures.command-block-unknown-command',
    ]);
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'command blocks on %s (K29, K34)',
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

    const check = (source: string) =>
      service.check(source, {
        uri: 'file:///msm/data/demo/function/blocks.mcfunction',
        projectIds: {},
      });

    it('writes K29’s block entity and /give lines', () => {
      expect(commandBlockEntitySnbt('say hi', true, facts)).toBe(
        '{id:"minecraft:command_block",Command:"say hi",auto:1b}',
      );
      expect(
        commandBlockGiveLine(
          { kind: 'impulse', command: 'say hi', auto: true, conditional: false },
          facts,
        ),
      ).toBe(K29_GIVE_PLAIN);
      expect(
        commandBlockGiveLine(
          { kind: 'chain', command: '/say hi', auto: true, conditional: true },
          facts,
        ),
      ).toBe(K29_GIVE_CONDITIONAL);
    });

    it('writes /give lines the offline checker accepts', async () => {
      for (const kind of ['impulse', 'chain', 'repeating'] as const) {
        for (const conditional of [false, true]) {
          const line = commandBlockGiveLine(
            { kind, command: 'tellraw @a {"text":"Hello"}', auto: kind !== 'impulse', conditional },
            facts,
          );
          expect(await check(line), line).toEqual([]);
        }
      }
    }, 60_000);

    it('writes block entities the target’s schema takes and block states the blocks have', async () => {
      const indexes = await indexesFor(bundle);
      const node = indexes.schemaIndex.dispatch('minecraft:block_entity', 'command_block');
      expect(node).toBeDefined();
      const data = withCommandBlock(
        withCommandBlock(
          chainTemplateData(
            ['say a', 'tp @s ~ ~1 ~', 'scoreboard players set @s points 3'],
            facts,
            {
              repeating: true,
            },
          ),
          [2, 0, 0],
          { conditional: true, facing: 'up' },
          facts,
        ),
        [1, 0, 0],
        { auto: false },
        facts,
      );
      for (const entity of data.block_entities ?? []) {
        const json = parseSnbt(entity.nbt).toSimplifiedJson() as Json;
        // NBT has no boolean: a byte 0 or 1 is one (as `validateJson` itself allows below the
        // block entity dispatcher, which the dispatched member node alone does not carry).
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
        expect(Object.keys(json as object).sort()).toEqual(['Command', 'auto', 'id']);
        expect(problems, entity.nbt).toEqual([]);
      }
      for (const entry of data.palette) {
        const match = /^minecraft:([a-z_]+)\[(.*)\]$/.exec(entry);
        if (match === null) throw new Error(entry);
        const states = blockStates[match[1] as string];
        expect(states, entry).toBeDefined();
        for (const pair of (match[2] as string).split(',')) {
          const [key, value] = pair.split('=') as [string, string];
          expect(states?.[0][key], entry).toContain(value);
        }
      }
    });

    it('turns a chain into lines that keep “only if the one before worked” (B890), all checked', async () => {
      const chain = {
        starts: true,
        blocks: [
          { conditional: false, command: 'say one' },
          { conditional: true, command: '/tp @s ~ ~1 ~' },
          { conditional: true, command: 'give @p minecraft:bread 2' },
          { conditional: false, command: 'say four' },
          { conditional: true, command: 'say five' },
        ],
      };
      const lines = chainFunctionLines(chain as never, { facts, storage: 'demo:msm_chain' });
      expect(lines).toEqual([
        'execute store result storage demo:msm_chain ok int 1 run say one',
        'execute unless data storage demo:msm_chain {ok:0} run execute store result storage demo:msm_chain ok int 1 run tp @s ~ ~1 ~',
        'execute unless data storage demo:msm_chain {ok:0} run give @p minecraft:bread 2',
        'execute store result storage demo:msm_chain ok int 1 run say four',
        'execute unless data storage demo:msm_chain {ok:0} run say five',
      ]);
      expect(await check(lines.join('\n')), lines.join('\n')).toEqual([]);
      // Without the forms (or a storage) the comment stays, as before.
      expect(chainFunctionLines(chain as never)).toEqual([
        'say one',
        CONDITIONAL_COMMENT,
        'tp @s ~ ~1 ~',
        CONDITIONAL_COMMENT,
        'give @p minecraft:bread 2',
        'say four',
        CONDITIONAL_COMMENT,
        'say five',
      ]);
    }, 60_000);

    it('checks each block’s command with the offline checker, at its block', async () => {
      const good = element(
        'demo:good',
        chainTemplateData([...COMMAND_CHAIN_COMMANDS, 'give @p bread 2'], facts),
      );
      expect(await commandBlockCheckProblems(good, check)).toEqual([]);
      const bad = element(
        'demo:bad',
        chainTemplateData(['say fine', 'give @p minecraft:bread banana', 'tp @s ~ ~ ~'], facts),
      );
      const problems = await commandBlockCheckProblems(bad, check);
      expect(problems.length).toBeGreaterThan(0);
      for (const problem of problems) {
        expect(problem.elementId).toBe('demo:bad');
        expect(problem.path).toBe('/block_entities/1/nbt');
        expect(problem.message).toMatch(/^The command block at 1, 0, 0: /);
      }
    }, 60_000);

    it('lowers the Command chain template to a structure that reads back the same', async () => {
      const data = (await commandChainTemplate.data({
        id: 'demo:chain',
        namespace: 'demo',
        path: 'chain',
        projectNamespace: 'demo',
        namespaces: ['demo'],
        kindDefault: undefined,
        target: facts,
      })) as unknown as StructureTemplateData;
      expect(commandBlocksOf(data).map((block) => [block.kind, block.command, block.auto])).toEqual(
        [
          ['impulse', 'say The chain starts here', false],
          ['chain', 'say Then this runs', true],
          ['chain', 'say And this runs last', true],
        ],
      );
      const [file] = lowerStructureTemplate(element('demo:chain', data), facts);
      const back = structureTemplateFromNbt(readNbt(file?.contents as Uint8Array).root);
      expect(back.data).toEqual(data);
      // `place template` reads exactly K29's block entity.
      expect(data.block_entities?.[0]?.nbt).toBe(
        '{id:"minecraft:command_block",Command:"say The chain starts here",auto:0b}',
      );
    });
  },
);
