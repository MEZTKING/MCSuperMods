/**
 * Structures on Bedrock (B1310; ADR 0155 D6, D8, A3's structures row, A8): made-up templates and
 * buildings to `.mcstructure` jobs, with each built-in target's add-on facts.
 */
import type {
  BedrockAddonFacts,
  BedrockLowerContext,
  BedrockStructureJob,
  Element,
  Json,
  TargetFacts,
} from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { lowerStructure } from '../src/bedrock/structures';

const TEMPLATE = 'minecraft:structure_template';
const BUILDING = 'msm:building';

function elementOf(kind: string, id: `${string}:${string}`, data: Json): Element {
  return { formatVersion: 1, id, kind, data, meta: { createdAt: '2026-12-11T00:00:00.000Z' } };
}

async function factsOf(index: number): Promise<BedrockAddonFacts> {
  const target = builtInTargets[index]?.target;
  const facts = await target?.loadBedrockAddonFacts?.();
  if (facts === undefined) throw new Error('no add-on facts');
  return facts;
}

function contextOf(
  facts: BedrockAddonFacts,
  bedrockId: string,
  elements: readonly Element[] = [],
): BedrockLowerContext {
  return {
    facts,
    target: {} as TargetFacts,
    bedrockId,
    pictureOf: () => undefined,
    projectElement: (kind, id) => elements.find((one) => one.kind === kind && one.id === id),
  };
}

/** The one structure job of a lowering. */
function jobOf(files: readonly { contents: object }[]): BedrockStructureJob {
  const contents = files[0]?.contents as { structure?: BedrockStructureJob } | undefined;
  if (contents?.structure === undefined) throw new Error('no structure job');
  return contents.structure;
}

const HUT: Json = {
  size: [2, 2, 1],
  palette: ['minecraft:stone', 'minecraft:oak_stairs[facing=east,half=bottom]'],
  blocks: [
    [0, 0, 0, 0],
    [1, 0, 0, 0],
    [0, 1, 0, 1],
  ],
};

describe.each(
  builtInTargets
    .map((bundle, index) => [bundle, index] as const)
    // Export for Bedrock is a fact of the target (`loadBedrockAddonFacts`; ADR 0158 D9).
    .filter(([bundle]) => bundle.target.loadBedrockAddonFacts !== undefined)
    .map(([, index]) => index),
)('structures on target %i', (index) => {
  it('makes a job of a made-up template in the facts folder, by its Bedrock identifier', async () => {
    const facts = await factsOf(index);
    const lowering = lowerStructure(
      elementOf(TEMPLATE, 'ruby_mod:huts/small-hut', HUT),
      contextOf(facts, 'ruby_mod:huts_small_hut'),
    );
    expect(lowering.leftOut).toEqual([]);
    expect(lowering.entries).toEqual([]);
    expect(lowering.files.map((file) => [file.pack, file.path])).toEqual([
      [
        'behaviour',
        `${facts.paths.behaviour.structures}/ruby_mod/huts_small_hut${facts.paths.extensions.structure}`,
      ],
    ]);
    const job = jobOf(lowering.files);
    expect(job.size).toEqual([2, 2, 1]);
    expect(job.palette).toEqual([
      'minecraft:stone',
      'minecraft:oak_stairs[facing=east,half=bottom]',
    ]);
    // (x * sizeY + y) * sizeZ + z; -1 where the template has nothing.
    expect([...job.blocks]).toEqual([0, 1, 0, -1]);
  });

  it('lays a two-piece building into one job of its whole box', async () => {
    const facts = await factsOf(index);
    const left = elementOf(TEMPLATE, 'ruby_mod:castle/part_0', {
      size: [1, 1, 1],
      palette: ['minecraft:stone'],
      blocks: [[0, 0, 0, 0]],
    });
    const right = elementOf(TEMPLATE, 'ruby_mod:castle/part_1', {
      size: [2, 1, 1],
      palette: ['minecraft:oak_planks', 'minecraft:stone'],
      blocks: [
        [0, 0, 0, 1],
        [1, 0, 0, 0],
      ],
      entities: [{ pos: [0.5, 0, 0.5], block_pos: [0, 0, 0], nbt: '{id:"minecraft:pig"}' }],
      block_entities: [{ pos: [1, 0, 0], nbt: '{id:"minecraft:chest"}' }],
    });
    const building = elementOf(BUILDING, 'ruby_mod:castle', {
      size: [3, 1, 1],
      origin: [0, 0, 0],
      pieces: [
        { structure: 'ruby_mod:castle/part_0', offset: [0, 0, 0] },
        { structure: 'ruby_mod:castle/part_1', offset: [1, 0, 0] },
      ],
    });
    const lowering = lowerStructure(
      building,
      contextOf(facts, 'ruby_mod:castle', [left, right, building]),
    );
    const job = jobOf(lowering.files);
    expect(job.size).toEqual([3, 1, 1]);
    expect(job.palette).toEqual(['minecraft:stone', 'minecraft:oak_planks']);
    expect([...job.blocks]).toEqual([0, 0, 1]);
    expect(lowering.leftOut).toEqual([
      {
        element: { id: 'ruby_mod:castle', kind: BUILDING },
        part: 'what its blocks hold',
        reason: 'not-yet',
        words:
          "What a block holds (a chest's items, a sign's words, a jigsaw's links and the like) does not go to Bedrock yet.",
      },
      {
        element: { id: 'ruby_mod:castle', kind: BUILDING },
        part: 'its entities',
        reason: 'structure-entity',
        words: 'Its entity (a mob, an armour stand or the like) does not come along.',
      },
    ]);
  });

  it('leaves out a structure larger than Bedrock takes, by name', async () => {
    const facts = await factsOf(index);
    const [mx, my, mz] = facts.structures.maxSize;
    const lowering = lowerStructure(
      elementOf(BUILDING, 'ruby_mod:wall', {
        size: [mx ?? 0, (my ?? 0) + 1, mz ?? 0],
        origin: [0, 0, 0],
        pieces: [],
      }),
      contextOf(facts, 'ruby_mod:wall'),
    );
    expect(lowering.files).toEqual([]);
    expect(lowering.leftOut).toEqual([
      {
        element: { id: 'ruby_mod:wall', kind: BUILDING },
        reason: 'too-large',
        words: `It is ${mx} by ${(my ?? 0) + 1} by ${mz} blocks, and Bedrock takes structures of at most ${mx} by ${my} by ${mz}.`,
      },
    ]);
  });

  it('leaves out a building whose piece is not in the project', async () => {
    const facts = await factsOf(index);
    const lowering = lowerStructure(
      elementOf(BUILDING, 'ruby_mod:castle', {
        size: [2, 1, 1],
        origin: [0, 0, 0],
        pieces: [{ structure: 'ruby_mod:gone', offset: [0, 0, 0] }],
      }),
      contextOf(facts, 'ruby_mod:castle'),
    );
    expect(lowering.files).toEqual([]);
    expect(lowering.leftOut.map((line) => [line.reason, line.words])).toEqual([
      [
        'missing-name',
        'It needs its piece ruby_mod:gone, which is not a structure of the project.',
      ],
    ]);
  });
});
