/**
 * Export steps (app point `exportSteps`, permission `game:hooks`): a step between lowering and
 * the validation gate. It sees every file and which of them its own kinds made, and may add
 * files or replace its own; anything else is refused whole.
 */
import type { ExportStepContribution } from '@msm/plugin-api';
import { WELCOME_KIND } from '../welcome';

/** One function that runs every welcome again: `data/<ns>/<function folder>/welcome_everyone.mcfunction`. */
export const exportSteps: ExportStepContribution[] = [
  {
    id: 'sample.welcome.everyone',
    kinds: [WELCOME_KIND],
    step: ({ ownFiles, target }) => {
      const functions = target.folders.data.function;
      const byNamespace = new Map<string, string[]>();
      for (const path of ownFiles) {
        const match = new RegExp(`^data/([^/]+)/${functions}/(welcome_[^/]+)\\.mcfunction$`).exec(
          path,
        );
        if (match === null) continue;
        const [, namespace = '', name = ''] = match;
        byNamespace.set(namespace, [
          ...(byNamespace.get(namespace) ?? []),
          `function ${namespace}:${name}`,
        ]);
      }
      return {
        add: [...byNamespace].map(([namespace, lines]) => ({
          path: `data/${namespace}/${functions}/welcome_everyone.mcfunction`,
          contents: new TextEncoder().encode(`${lines.sort().join('\n')}\n`),
          layer: 'datapack' as const,
          language: 'mcfunction' as const,
        })),
      };
    },
  },
];
