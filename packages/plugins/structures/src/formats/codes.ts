/**
 * Every problem code the readers and writers of this folder raise, for the app's table of plain
 * words. `structures.newer-data-version` is the plugin importers' own code, raised here too.
 */
export const FORMAT_PROBLEM_CODES = Object.freeze([
  'structures.format-unreadable',
  'structures.format-wrong-kind',
  'structures.format-corrupt',
  'structures.format-unsupported-version',
  'structures.format-too-large',
  'structures.format-bad-blocks',
  'structures.format-needs-legacy-facts',
  'structures.format-legacy-names',
  'structures.format-unknown-legacy-name',
  'structures.format-legacy-unknown-block',
  'structures.format-legacy-block-entities',
  'structures.format-legacy-entities-left-out',
  'structures.format-block-entity-without-block',
  'structures.format-entity-without-position',
  'structures.format-entity-without-id',
  'structures.format-empty-region',
  'structures.format-random-palettes',
  'structures.format-biomes-dropped',
  'structures.newer-data-version',
] as const);

/** A problem code of this folder. */
export type FormatProblemCode = (typeof FORMAT_PROBLEM_CODES)[number];
