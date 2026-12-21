/**
 * The kinds of `@msm/plugin-bedrock` (ADR 0160 D4, B1433): Bedrock's own things a project can
 * hold, which Java has nothing to say about. Both lower to nothing for Java and pass their data
 * to the Bedrock add-on's assembler, which merges or writes them after its own checks (the
 * exporter's `extras.ts` and `own-files.ts`).
 *
 * - `msm:bedrock_extras`: Bedrock components and values added to one block's, item's, mob's,
 *   recipe's, loot table's or function's Bedrock file: `for` (the element's id), `file` (which of
 *   its Bedrock files), `merge` (the JSON merged into it) and, for a function, `append` (lines
 *   added at its end, B1446). Java's element schemas stay as they are.
 * - `msm:bedrock_file`: a behaviour or resource pack file of the user's own, by `pack` and
 *   `path`, its whole `text` exported as written (so a brought-in file goes back byte for byte).
 *
 * The declarations are first paint (every built-in plugin's index is); the Bedrock lowering is a
 * lazy chunk.
 */
import type { BedrockLowerContext, BedrockLowering, Element, ElementKind } from '@msm/plugin-api';
import { MSM_SCHEMA_REFS } from '@msm/schemas';

/** Kind id of Bedrock extras. */
export const BEDROCK_EXTRAS_KIND = 'msm:bedrock_extras';
/** Kind id of a Bedrock file of the user's own. */
export const BEDROCK_FILE_KIND = 'msm:bedrock_file';

/** The Bedrock lowering of both kinds, loaded on first use. */
const lowerBedrock = (element: Element, context: BedrockLowerContext): Promise<BedrockLowering> =>
  import('../bedrock/index').then((m) => m.lowerBedrock(element, context));

/** Nothing for Java: these are Bedrock's own. */
const lower = () => [];

export const bedrockExtrasKind: ElementKind = {
  id: BEDROCK_EXTRAS_KIND,
  schema: MSM_SCHEMA_REFS.bedrockExtras,
  folder: 'bedrock_extras',
  // No game id: it may share its id with the thing it adds to.
  idSpaces: [BEDROCK_EXTRAS_KIND],
  defaultData: { file: 'block', for: '', merge: {} },
  lower,
  lowerBedrock,
  bedrockSupport: 'full',
};

export const bedrockFileKind: ElementKind = {
  id: BEDROCK_FILE_KIND,
  schema: MSM_SCHEMA_REFS.bedrockFile,
  folder: 'bedrock_file',
  idSpaces: [BEDROCK_FILE_KIND],
  defaultData: { pack: 'behaviour', path: '', text: '' },
  lower,
  lowerBedrock,
  bedrockSupport: 'full',
};

/** Every kind of this plugin (not frozen: the index is first paint, every byte counted). */
export const bedrockKinds: readonly ElementKind[] = [bedrockExtrasKind, bedrockFileKind];
