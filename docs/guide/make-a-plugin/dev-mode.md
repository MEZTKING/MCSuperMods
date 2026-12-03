# Dev mode and the inspector

Dev mode runs the plugin you are building inside MCSuperMods and starts it again each time you build it, so you see a change in well under a second.

## Load a plugin you are building

1. Build it once (`pnpm build`), so its folder (usually `dist/`) holds `msm-plugin.json`.
2. In **Settings → Plugins**, open **More options** at the bottom and choose **Load a plugin I am building…** under **Plugins you are building**. Pick the folder that holds the manifest.
3. If the plugin asks for permissions, MCSuperMods asks once for each ("It may:" with **Allow** and **Not now**). Until you allow one, a call that needs it is refused, as it would be for a user who said no.

The plugin appears in the list and on its card with the badge **Being built**. MCSuperMods watches the folder: after each change (it waits about 50 ms for the build to finish writing) it starts the new plugin before it stops the old one, keeps the Studio you had open, the values in its fields and its views where they were, and asks only about permissions that are new. A plugin being built is never checked by MCSuperMods, never pinned in the lock file and never offered updates. At most eight folders can be loaded; the plugins folder itself and a second copy of an id are refused. **Stop loading it** removes it.

## Keep your plugin's own memory: devState

A restart gives your plugin a fresh worker, so anything it kept in variables is gone. To keep some of it across a restart in dev mode, give `devState` (plugin API 1.32.0; it is not one of the fifteen points):

```ts
import type { DevStateContribution } from '@msm/plugin-api';
import { ideas } from './commands';

export const devState: DevStateContribution = {
  save: () => [...ideas],
  restore: (value) => {
    if (!Array.isArray(value)) return;
    ideas.splice(0, ideas.length, ...value.filter((idea): idea is string => typeof idea === 'string'));
  },
};
```

`save` runs in the old worker and returns JSON; `restore` gets it in the new one, with one second for each. A failure is ignored and the plugin simply starts fresh. The app hands state over only when your plugin gives `devState`; in a normal start it is never called. The test host's `saveDevState()` and `restoreDevState(value)` test it.

## The inspector

**Open the inspector** beside a plugin being built opens **Plugin inspector**. It shows, for that plugin:

- **Contributions found** and **Contributions refused**, with the reason for each refusal;
- **Starts after a change**, with the time from your save to the new start;
- **Messages**: every call between the app and the plugin with its time against its deadline, marked slow (over 100 ms) or late (past the deadline);
- **Permissions used and denied**;
- **View trees**: the current tree of each view;
- **Storage**: what it keeps;
- **Problems**, with the lines of its hooks (a hook skipped for being late, for example);
- **Experimental and deprecated members used**.

**Copy as a report** copies all of it as text for a bug report; **Clear** empties it and **Close** closes it. The inspector records nothing while it is closed, and none of dev mode is loaded until you use it.
