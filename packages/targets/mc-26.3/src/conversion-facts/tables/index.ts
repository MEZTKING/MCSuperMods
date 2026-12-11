/**
 * The measured block and item tables between this target's Java states and items and the
 * paired Bedrock version's (ADR 0146 A8, ADR 0155 D7 and A4), in a chunk of their own inside
 * the conversion facts' chunk. `measured.generated.ts` and `items.generated.ts` are written by
 * `tools/measure-bedrock-blocks` and unpacked here on first use (`unpack.ts`,
 * `items-unpack.ts`); the shapes are `BedrockBlockTables` and `BedrockItemTables` of the plugin
 * API. The item pack names its items through the block pack, so both read one inflated block
 * pack.
 *
 * A key of `toJava` is the Bedrock state's key and, for a block with a second layer (a
 * waterlogged block's water), a `+` and the second layer's key after it.
 */
import type { BedrockBlockTables, BedrockItemTables } from '@msm/plugin-api';
import { BLOCK_ENTITY_KINDS } from '../block-entity-kinds';
import { ITEMS } from './items.generated';
import { inflatePackedItems, unpackItemTables } from './items-unpack';
import { MEASURED } from './measured.generated';
import { inflatePacked, type PackedBlockTables, unpackBlockTables } from './unpack';

let packed: Promise<PackedBlockTables> | undefined;
let blocks: Promise<BedrockBlockTables> | undefined;
let items: Promise<BedrockItemTables> | undefined;

// The inflated block pack, once a run for both tables.
function packedBlocks(): Promise<PackedBlockTables> {
  packed ??= inflatePacked(MEASURED);
  return packed;
}

// The block tables; every call resolves to the same object.
export function loadBlockTables(): Promise<BedrockBlockTables> {
  blocks ??= packedBlocks().then((pack) => {
    const { toBedrock, toJava } = unpackBlockTables(pack);
    return { toBedrock, toJava, blockEntityKinds: BLOCK_ENTITY_KINDS };
  });
  return blocks;
}

// The item tables; every call resolves to the same object.
export function loadItemTables(): Promise<BedrockItemTables> {
  items ??= Promise.all([inflatePackedItems(ITEMS), packedBlocks()]).then(([itemPack, pack]) =>
    unpackItemTables(itemPack, pack),
  );
  return items;
}
