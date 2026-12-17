/**
 * `@msm/plugin-bedrock`: built-in MSM plugin holding Bedrock's own things a project can hold
 * (ADR 0160 D4, B1433): Bedrock extras (`msm:bedrock_extras`) and a Bedrock file of your own
 * (`msm:bedrock_file`). Java lowers both to nothing; the Bedrock add-on's assembler merges the
 * extras into their element's Bedrock file and writes the files after its checks.
 *
 * This index is in the app's first paint (every built-in plugin's is): only the declarations
 * live here. The Bedrock lowering, the validators' work and the search words are lazy.
 */
import { definePlugin } from '@msm/plugin-api';
import { bedrockKinds } from './kinds/index';
import { bedrockTemplates } from './templates/index';
import { bedrockValidators } from './validators';

export * from './kinds/index';
export { bedrockTemplates } from './templates/index';
export { bedrockValidators } from './validators';

export default definePlugin({
  id: 'msm.bedrock',
  apiVersion: '^1.56.0',
  contributes: {
    elementKinds: [...bedrockKinds],
    elementTemplates: [...bedrockTemplates],
    validators: [...bedrockValidators],
    searchData: () => import('./search').then((m) => m.SEARCH),
  },
});
