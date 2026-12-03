# Hooks

Point `hooks` (Tier 2; experimental). The plugin is told when something happens.

```ts
import type { HookContribution } from '@msm/plugin-api';

export const hooks: HookContribution[] = [
  {
    id: 'sample.welcome.before-export',
    on: 'beforeExport',
    run: async (_event, context) => {
      const page = await context.project.list({ kinds: ['sample:welcome'], limit: 1 });
      return page.total > 0
        ? undefined
        : { problems: [{ severity: 'warning', code: 'sample.welcome.none', message: 'This mod has no welcome, so players are not greeted.' }] };
    },
  },
];
```

| `on` | When | Waited for |
|---|---|---|
| `opened` | A mod was opened. | Never. |
| `saved` | The mod was saved. | Never. |
| `elementChanged` | Things of the kinds in `kinds` (required) changed, 500 ms after the last edit, with their ids. | Never. |
| `beforeExport` | Before an export (`game:hooks`). | At most 2 seconds. |
| `exported` | After an export, with whether it worked (`game:hooks`); also after Play builds the jar. | Never. |
| `beforePlay` | Before Play starts the game (`game:hooks`). | At most 2 seconds. |
| `playStarted` | Once the game has started (`game:hooks`). | Never. |

- `beforeExport` and `beforePlay` may return `problems`, shown with the plugin's name; an error blocks the export or Play as a check's error does. A hook that misses its 2 seconds is skipped, with a line in the [inspector](dev-mode.md#the-inspector).
- Any hook may return `suggestions`: a sentence and a [changeset](changesets.md). Things to fix lists each as "<plugin> suggests …" with **Do it** and **No thanks**; it is never applied by itself. A hook is not a user action, so it cannot change the mod, use the file window or the clipboard.
- A hook can never stop or delay opening or saving.

Test it with the test host's `fire(hook)`.
