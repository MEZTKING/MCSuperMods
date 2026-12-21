/**
 * The checks of `@msm/plugin-bedrock`'s kinds that need no Bedrock facts (the checks against the
 * facts are the add-on assembler's, and reach Things to fix through its plan). The work is a
 * lazy chunk (`validate.ts`); every code is a warning, since neither kind goes into a Java mod.
 *
 * - `bedrock.extras-for`: Bedrock extras name no block, item, mob, recipe, loot table or function
 *   of the mod.
 * - `bedrock.extras-file`: the element they name has no Bedrock file of that type.
 * - `bedrock.extras-lines`: fields given for a function, or lines given for anything else
 *   (B1446).
 * - `bedrock.file-path`: a Bedrock file's place in its pack is not one a pack can hold.
 * - `bedrock.file-json`: a `.json` file's text is not JSON.
 */
import type { ProjectValidator } from '@msm/plugin-api';
import { BEDROCK_EXTRAS_KIND, BEDROCK_FILE_KIND } from './kinds/index';

/** The plugin's validators (the codes are `validate.ts`' `BEDROCK_PROBLEM_CODES`). */
export const bedrockValidators: readonly ProjectValidator[] = [
  {
    id: 'msm.bedrock.own',
    kinds: [
      BEDROCK_EXTRAS_KIND,
      BEDROCK_FILE_KIND,
      'msm:block',
      'msm:item',
      'msm:entity',
      'minecraft:recipe',
      'minecraft:loot_table',
      'minecraft:function',
    ],
    validate: (input) => import('./validate').then((m) => m.validate(input)),
  },
];
