# Views

Point `views` (Tier 3; experimental; `viewKit: 1` in the manifest). A screen of the plugin's own: a whole Studio of its own kind, a Studio section, a panel in the right-hand **Plugins** tab, a dialog, or a live view. The plugin never gets HTML or a page: `render` returns a **view tree**, plain data from a fixed kit of parts, and MCSuperMods draws it with its own components, in its own look and theme, with its keyboard and screen-reader behaviour.

```ts
import type { ViewContribution } from '@msm/plugin-api';

export const views: ViewContribution[] = [
  {
    id: 'sample.welcome.board',
    place: 'dialog',
    title: 'Welcome board',
    render: ({ values }) => ({
      type: 'Column',
      children: [
        { type: 'Heading', text: 'Welcome board', level: 1 },
        { type: 'TextField', id: 'filter', label: 'Find', value: String(values.filter ?? '') },
        { type: 'Button', id: 'add', label: 'Add a welcome', tone: 'accent' },
      ],
    }),
    onEvent: async ({ nodeId }, context) =>
      nodeId === 'add' ? { changeset: await newWelcome(context), close: true } : undefined,
  },
];
```

`newWelcome` stands for the plugin's own function that builds the [changeset](changesets.md); the sample's board also reads the welcomes (`project:read`), a picture's bytes (`assets:read`) and its save count (`storage`).

## Places

| `place` | Where |
|---|---|
| `studio` | The whole Studio of the plugin's own kind (`kind`); it wins over a [layout](studio-layouts.md). A built-in kind's Studio cannot be replaced. |
| `section` | A [Studio section](studio-sections.md) named by its `view`. |
| `panel` | A panel in the right-hand **Plugins** tab, kept while the plugin restarts. |
| `dialog` | A window opened by the plugin's own command (`{ openView }`), only as an answer to the user, one at a time, never over another window or the question before adding. |
| `liveView` | The [live view](live-views.md) of one of its kinds. |

## The kit

`Column`, `Row`, `Section`, `Heading`, `Text`, `Notice`, `Button`, `Toggle`, `TextField`, `NumberField`, `Slider`, `Select`, `ColourField`, `ThingPicker`, `TexturePicker`, `List`, `Table`, `Tabs`, `Picture`, `Canvas`, `LiveView`, `MoreOptions` and `Link`. Tone is a name (`accent`, `muted`, `error`, `warning`), never a colour or a class. `Picture` takes the plugin's own PNG bytes (at most 64 KB and 2,048 pixels); `Canvas` hands the worker an `OffscreenCanvas` to draw on (2D, or WebGL 2 where the app's own works); `LiveView` shows the app's live view of a thing; `Link` opens only `https:` addresses, in the browser, after a line that names the site. An unknown part is drawn as text.

## The loop

- **The app holds field values.** A field paints the user's typing at once and tells the plugin after; a tree never overwrites a field while it has focus. `render` and `onEvent` receive the current `values` by node id, and `state`, the view's own JSON (`initialState`, then what `onEvent` returns).
- `onEvent({ nodeId, event })` gets a `click` or a `change` with its value, and may return a new `state`, a [changeset](changesets.md) and, for a dialog, `close`. The app renders again afterwards. A changeset that edits only the open thing is an ordinary edit.
- After the first tree, the app sends only what changed. A `render` or event past 100 ms three times in a row shows "This is slow"; a plugin that stopped shows "This plugin stopped" with **Turn it back on**.
- Limits: 2,000 parts, 32 deep, 4,096 characters a string, 256 KB a message.

Test it with the test host's `render`, `send` and `view`, which hold field values as the app does.
