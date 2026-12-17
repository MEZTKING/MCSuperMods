/**
 * The words of the five starters made for Bedrock (ADR 0160 D2, D9; B1440's starters, brief
 * B1443), by starter id: the words people type for a Bedrock block set, tool set, mob, crafting
 * set and building, and the devices Bedrock runs on. Kept apart from `keywords.ts`, which the
 * Redstone showroom's declarations bring into the window's first paint: this file is read only by
 * the lazy `search.ts`.
 */

/** Keywords by starter id, joined to the library's keywords in `search.ts`. */
export const BEDROCK_STARTER_KEYWORDS: Readonly<Record<string, string[]>> = {
  'bedrock-blocks': [
    'blocks for bedrock',
    'bedrock building blocks',
    'slate',
    'bricks',
    'tiles',
    'pillar',
  ],
  'bedrock-tools': [
    'tools for bedrock',
    'bedrock tool set',
    'bedrock sword',
    'bedrock pickaxe',
    'jade',
  ],
  'bedrock-creature': [
    'bedrock mob',
    'mob for bedrock',
    'bedrock animal',
    'bedrock creature',
    'spawn rules',
    'meadow hopper',
  ],
  'bedrock-crafting': ['bedrock crafting set', 'rope', 'twine', 'plant fibre'],
  'bedrock-structure': [
    'bedrock house',
    'bedrock building',
    'structure for bedrock',
    'bedrock hut',
  ],
};
