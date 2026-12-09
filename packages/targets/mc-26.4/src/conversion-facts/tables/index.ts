/**
 * The measured block tables between this target's Java states and the paired Bedrock
 * version's (ADR 0146 A8), in a chunk of their own inside the conversion facts' chunk: they
 * are the large part. Empty until `tools/measure-bedrock-blocks` has measured them (brief
 * B1143 of `PLAN-world-converter.md`), which then owns this folder; the shape is
 * `BedrockBlockTables` of the plugin API and does not change with it.
 */
import type { BedrockBlockTables } from '@msm/plugin-api';
import { BLOCK_ENTITY_KINDS } from '../block-entity-kinds';

const TABLES: BedrockBlockTables = {
  toBedrock: {},
  toJava: {},
  blockEntityKinds: BLOCK_ENTITY_KINDS,
};

// The tables; every call resolves to the same object.
export async function loadBlockTables(): Promise<BedrockBlockTables> {
  return TABLES;
}
