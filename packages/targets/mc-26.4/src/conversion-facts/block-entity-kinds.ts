/**
 * The Bedrock states a block entity decides (ADR 0146 A8: banners, beds, shulker boxes, chests
 * and copper chests, heads, flower pots, note blocks, pistons, copper golem statues). A short
 * list written by hand from the candidates `tools/measure-bedrock-blocks` finds; empty until
 * that tool has run (brief B1143 of `PLAN-world-converter.md`).
 */
import type { BedrockBlockEntityKind } from '@msm/plugin-api';

export const BLOCK_ENTITY_KINDS: readonly BedrockBlockEntityKind[] = [];
