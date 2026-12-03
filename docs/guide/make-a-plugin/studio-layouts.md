# Studio layouts

Point `studioLayouts` (Tier 1, data; experimental). A Studio for one of the plugin's **own** kinds, drawn by MCSuperMods like its built-in Studios, in place of the generic form. **Every setting** and **Where it goes** stay below it, as in every Studio.

```ts
import type { StudioLayout } from '@msm/plugin-api';

export const studioLayouts: StudioLayout[] = [
  {
    kind: 'sample:welcome',
    sections: [
      {
        id: 'words',
        title: 'What it says',
        help: 'Every player reads this in the chat when the world loads.',
        items: [
          { type: 'field', path: '/title', label: 'Title', widget: 'text' },
          {
            type: 'list', path: '/lines', label: 'Lines', rowLabel: '{/text}', newItem: { text: '' }, max: 10,
            items: [{ type: 'field', path: '/text', label: 'Line', widget: 'text' }],
          },
          {
            type: 'field', path: '/colour', label: 'Colour', widget: 'choice',
            choices: { from: 'list', choices: [{ value: 'gold', label: 'Gold' }, { value: 'aqua', label: 'Aqua' }] },
          },
          { type: 'note', text: 'Players run /function {namespace}:welcome_{name} to read it again.' },
        ],
      },
    ],
  },
];
```

A layout is sections of parts. `path` is a JSON pointer into the element's data (inside a list, from the row).

| Part | What it draws |
|---|---|
| `field` | One value, with a `widget`: `text`, `number`, `slider`, `toggle`, `choice`, `colour`, `thing` (a picker of the mod's things, by `registry`) or `texture` (a picture, by `folder`). |
| `group` | A few parts together under an optional label. |
| `note` | A line of text; `{/a/b}` puts in a value, `{namespace}` and `{name}` the element's. |
| `list` | Rows of an array, with add and remove, `min` and `max`, the new row's data (`newItem`) and a `rowLabel`. |
| `oneOf` | One of several shapes: a choice that writes a whole value (`shapes`, each with what `matches` it). |
| `optional` | A toggle that adds an object from `template`, or removes it. |

Every part may have `help`, `moreOptions: true` (shown under the section's More options) and `shownWhen`, a condition on other values (`equals`, `oneOf`, `present`, and `all`, `any`, `not`). A field may have:

- `choices` from a fixed `list`, the target's `facts` (a dotted path such as `scoreboard.criteria`), the mod's `elements` of a kind, or the element's own `data`. A stored value that is not among them is kept and shown "as the game writes it".
- `display`: shown differently from stored: an `offset`, `ticks` as minutes and seconds, a `unit` with words, `defaultLeftOut` (the default is not stored) or `emptyRemoves` (emptying it removes an object).

A layout that names a path the kind does not have is refused with a line that names the path. What a layout cannot draw (a preview, a list worked out by code) is a coded Studio ([Views](views.md), place `studio`) or a [live view](live-views.md). A plugin cannot replace a built-in kind's Studio; use a [Studio section](studio-sections.md).
