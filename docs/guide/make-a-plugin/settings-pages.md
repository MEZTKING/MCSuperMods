# Settings pages

Point `settingsPages` (Tier 1; experimental). A page of the plugin's own settings, drawn under its card in **Settings → Plugins** as **Its settings**. MCSuperMods keeps the values on this computer and hands them to every request as `context.settings`.

```ts
import type { SettingsPage } from '@msm/plugin-api';

export const settingsPages: SettingsPage[] = [
  {
    id: 'sample.welcome.settings',
    title: 'Welcome kit',
    sentence: 'How a new welcome starts.',
    fields: [
      { key: 'word', label: 'The first word', type: 'string', default: 'Welcome', maxLength: 40 },
      { key: 'colour', label: 'Colour', type: 'choice', default: 'gold', choices: [{ value: 'gold', label: 'Gold' }, { value: 'aqua', label: 'Aqua' }] },
    ],
  },
];
```

- Field types: `boolean`, `number` (with `min`, `max`, `step`), `string` (with `maxLength`), `choice` and `colour`. A field may have `help`, and be shown under More options.
- In place of `fields`, `schema` names an mcdoc type of the plugin's own schemas, with `labels` and `defaults`.
- At most 4 pages and 50 fields a plugin; ids start with the plugin's namespace.
- A value no longer allowed (a choice removed in an update) falls back to its default.
- The values are kept outside the plugin's own `storage` and need no permission. **Remove** with "Also forget the settings it kept on this computer" clears them.
- A change reaches the plugin with its next request; there is no "changed" call.
