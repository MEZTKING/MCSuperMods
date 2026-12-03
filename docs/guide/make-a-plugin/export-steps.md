# Export steps

Point `exportSteps` (Tier 2; experimental; permission `game:hooks`). A step run on every export (and on Play's build of the jar) after the mod is lowered and before the check that blocks an export with errors, so everything it makes is checked too.

```ts
import type { ExportStepContribution } from '@msm/plugin-api';

export const exportSteps: ExportStepContribution[] = [
  {
    id: 'sample.welcome.everyone',
    kinds: ['sample:welcome'],
    step: ({ ownFiles, target }) => ({
      add: [
        {
          path: `data/my_mod/${target.folders.data.function}/welcome_everyone.mcfunction`,
          contents: new TextEncoder().encode('function my_mod:welcome_rules\n'),
          layer: 'datapack',
          language: 'mcfunction',
        },
      ],
    }),
  },
];
```

- `kinds` names the plugin's own kinds. The step sees every file and which of them its kinds made (`ownFiles`), and the target's facts.
- It may **add files** and problems, and **change only files its own kinds made**. A step that touches another kind's file or an unsafe path is refused whole: the warning `export.step-refused`, and its changes are left out.
- It has 30 seconds. A step that throws or runs over is skipped with the warning `export.step-failed`. Either way the export goes on: a broken plugin does not stop the user's export.

Test it with the test host's `runExportStep(id, input)`.
