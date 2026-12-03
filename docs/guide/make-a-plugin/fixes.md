# Fixes

Point `fixes` (Tier 2; experimental). For a problem code of the plugin's own (from one of its validators), **Things to fix** shows the plugin's sentence and its button, as it does for MCSuperMods' own problems, with **Show me** beside it.

```ts
import type { FixContribution } from '@msm/plugin-api';

export const fixes: FixContribution[] = [
  {
    code: 'sample.welcome.no-title',
    sentence: 'This welcome has no title.',
    button: 'Call it Welcome!',
    fix: (problem, context) =>
      problem.elementId === undefined
        ? null
        : { title: 'Give the welcome a title', changes: [{ op: 'set', elementId: problem.elementId, path: ['title'], value: 'Welcome!' }] },
  },
];
```

- `code` must be one of the plugin's own codes (its namespace).
- `fix(problem, context)` runs when the user chooses the button, so it is a user action; it returns a [changeset](changesets.md) (needs `project:write`) or `null` when one step cannot fix it ("<plugin> cannot fix this in one step.").
- Without a fix, Things to fix still shows the sentence, so the problem reads in plain words.

Test it with the test host's `runFix(code, problem)`.
