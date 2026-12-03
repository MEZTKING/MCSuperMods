# Live views

Point `liveViews` (Tier 1 or 3; experimental). MCSuperMods' rule is **everything visible live**: each kind a player can see or hear shows a live view in the Preview tab, the Creator's Live tab and the change sheet's **See it**, and follows every edit by itself. A plugin names one for each of its visible kinds:

```ts
import type { LiveViewContribution } from '@msm/plugin-api';

export const liveViews: LiveViewContribution[] = [
  { kind: 'sample:welcome', mode: 'view', view: 'sample.welcome.chat' },
];
```

| `mode` | What is shown |
|---|---|
| `fromFiles` | The default: MCSuperMods lowers the element and shows its own live views of the files it makes (models, pictures, sounds, loot, recipes, tags and the like), side by side. Free for a kind that lowers to files the app already knows. |
| `canvas` | The plugin draws on a canvas of `width` by `height` (at most 1,024 each) in `draw({ element, time }, canvas, context)`: one frame after each edit and, while shown, at most 30 a second; none while hidden. |
| `view` | One of the plugin's [views](views.md) with place `liveView`, rendered with the element. |
| `none` | Nothing a player sees or hears; `reason` says why ("Nothing to see or hear here: …"). |

A kind with no live view, or one that cannot be shown, says "No live preview" and is noted on the plugin's card (`plugin.no-live-view`); `msm-plugin check` warns (`kit.no-live-view`) and the catalogue labels the plugin. The app asks again after each edit, waits for the plugin's answer within its deadline, and says "Catching up…" or "This is slow" when it lags.
