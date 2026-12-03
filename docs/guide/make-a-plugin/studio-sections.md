# Studio sections

Point `studioSections` (Tier 1 from data, or Tier 3 with a view; experimental). A section at the end of a Studio, of the plugin's own kind or of a built-in kind, after the Studio's own parts and above **Every setting**, headed **From <plugin>**.

```ts
import type { StudioSectionContribution } from '@msm/plugin-api';

export const studioSections: StudioSectionContribution[] = [
  {
    id: 'sample.welcome.on-items',
    kind: 'msm:item',
    title: 'In the welcome',
    help: 'Name this item in the welcome board.',
    where: 'meta',
    items: [{ type: 'field', path: '/mention', label: 'Name it on the board', widget: 'toggle' }],
  },
];
```

- `items` are the parts of a [Studio layout](studio-layouts.md).
- `where: 'data'` (the default) edits existing fields of the element's own data.
- `where: 'meta'` edits the plugin's own bag on the element, `meta.plugins.<plugin id>`: notes of its own that do not change what the element lowers to. The plugin reads them back as `element.meta.plugins['<plugin id>']` (the sample's board lists the items marked "Name it on the board"). Empty bags are removed; a bag that is not JSON is dropped when the mod is opened.
- With `view` in place of `items`, the section is a coded view of place `section` ([Views](views.md)).
- An edit in a section is an ordinary edit of the open thing, joined with the user's typing and undone like it.
- A section on a built-in kind does not replace that kind's live view.
