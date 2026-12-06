/**
 * The function the showroom's Start button brings (plan brief B905): its command block runs
 * `function <namespace>:redstone/start_round` on each new signal, so a map maker can swap the
 * function's lines for their round's start (B908 puts the button in a lobby running the game's
 * own start function instead).
 */

import type { BundleContext, ContentBundleElement, ResourceLocation } from '@msm/plugin-api';
import { element, KINDS, rl } from '../content/bundle';

/** The function's id in a namespace. */
export function startFunctionId(namespace: string): ResourceLocation {
  return rl(namespace, 'redstone/start_round');
}

/** The command block's command. */
export function startCommand(namespace: string): string {
  return `function ${startFunctionId(namespace)}`;
}

/** The function element. */
export function startFunction(context: BundleContext): ContentBundleElement[] {
  return [
    element(
      startFunctionId(context.namespace),
      KINDS.function,
      {
        lines: [
          "# Run by the Start button's command block on each press.",
          'say The round starts!',
        ],
      },
      'What the Start button runs: put the commands that start your round here.',
    ),
  ];
}
