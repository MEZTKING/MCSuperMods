/**
 * Fixes (app point `fixes`): Things to fix shows the plugin's own sentence and button for its
 * own problem codes, and the fix returns a changeset (`project:write`).
 */
import type { FixContribution } from '@msm/plugin-api';
import { NO_TITLE } from '../welcome';

export const fixes: FixContribution[] = [
  {
    code: NO_TITLE,
    sentence: 'This welcome has no title.',
    button: 'Call it Welcome!',
    fix: (problem, context) =>
      problem.elementId === undefined
        ? null
        : {
            title: 'Give the welcome a title',
            changes: [
              {
                op: 'set',
                elementId: problem.elementId,
                path: ['title'],
                value: `${context.text('Welcome')}!`,
              },
            ],
          },
  },
];
