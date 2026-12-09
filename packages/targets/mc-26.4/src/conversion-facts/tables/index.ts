/**
 * The measured block tables between this target's Java states and the paired Bedrock
 * version's (ADR 0146 A8), in a chunk of their own inside the conversion facts' chunk.
 * `measured.generated.ts` is written by `tools/measure-bedrock-blocks` and unpacked here on
 * first use (`unpack.ts`); the shape is `BedrockBlockTables` of the plugin API.
 *
 * A key of `toJava` is the Bedrock state's key and, for a block with a second layer (a
 * waterlogged block's water), a `+` and the second layer's key after it.
 */
import type { BedrockBlockTables } from '@msm/plugin-api';
import { BLOCK_ENTITY_KINDS } from '../block-entity-kinds';
import { MEASURED } from './measured.generated';
import { inflatePacked, unpackBlockTables } from './unpack';

let loaded: Promise<BedrockBlockTables> | undefined;

// The tables; every call resolves to the same object.
export function loadBlockTables(): Promise<BedrockBlockTables> {
  loaded ??= inflatePacked(MEASURED).then((packed) => {
    const { toBedrock, toJava } = unpackBlockTables(packed);
    return { toBedrock, toJava, blockEntityKinds: BLOCK_ENTITY_KINDS };
  });
  return loaded;
}
