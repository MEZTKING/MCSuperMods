/**
 * "New element" templates of `@msm/plugin-bedrock` (ADR 0160 D4): one of each kind, in the
 * category "Bedrock". Bedrock extras start empty (the Studio's **Bedrock only** section fills
 * them for the element they belong to); a Bedrock file of your own starts as a trade table, a
 * behaviour pack file MSM has no element for.
 */
import type { ElementTemplate } from '@msm/plugin-api';
import { BEDROCK_EXTRAS_KIND, BEDROCK_FILE_KIND } from '../kinds/index';

/** Every template of the plugin. */
export const bedrockTemplates: readonly ElementTemplate[] = [
  {
    id: 'msm_bedrock_extras',
    kind: BEDROCK_EXTRAS_KIND,
    title: 'Bedrock only settings',
    description: 'Bedrock components added to a block, item or mob of this mod; Java ignores them.',
    category: 'Bedrock',
    data: () => ({ file: 'block', for: '', merge: {} }),
  },
  {
    id: 'msm_bedrock_file',
    kind: BEDROCK_FILE_KIND,
    title: 'A Bedrock file of your own',
    description: 'Any behaviour or resource pack file, exported as you write it; Java ignores it.',
    category: 'Bedrock',
    data: ({ namespace, path }) => ({
      pack: 'behaviour',
      path: `trading/${namespace}/${path}.json`,
      text: '{\n  "tiers": []\n}\n',
    }),
  },
];
