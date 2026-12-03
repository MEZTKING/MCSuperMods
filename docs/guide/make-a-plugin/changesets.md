# Changesets

A plugin never changes a mod itself. With `project:write` it **returns a changeset**: a title and a list of changes, which MCSuperMods checks whole and applies as **one undo step** named "<plugin>: <title>". Commands, view events, fixes, AI tools and hook suggestions all return them.

```ts
const changeset: Changeset = {
  title: 'Add a welcome',
  changes: [
    { op: 'add', id: 'my_mod:welcome', kind: 'sample:welcome', data: { title: 'Welcome!', lines: [] } },
  ],
};
```

| Change | What it does |
|---|---|
| `add` | Adds a new element (`id`, `kind`, `data`). The app fills in the format version and when it was made; an id that is taken is refused. |
| `set` | Sets a value at `path` (a list of keys and indexes) inside an element; missing parent objects are made. |
| `unset` | Removes a value at `path`: an object key or an array item. |
| `rename` | Gives an element a new id; references are updated as the user's own renames update them. |
| `remove` | Removes an element. |
| `write-asset` | Writes a picture, sound or model (`namespace`, `path`, `mediaType`, `bytes`), undoable like the app's own asset writes. |
| `remove-asset` | Removes an asset. |

**Not yet:** this version refuses `remove-asset` ("It removes a picture or sound, which this version cannot do yet.") and changes to the plugin's own bag on an element (`where: 'meta'`, `pluginMeta`) inside a changeset ("It keeps notes of its own on a thing, which this version cannot do yet."). A [Studio section](studio-sections.md) with `where: 'meta'` edits that bag through the Studio instead.

## How it is applied

- **Only as an answer to the user**: a command, a click or change in one of the plugin's views, a fix, a Try it tool or an AI helper card the user adds. A changeset any other time is refused with `plugin.change-not-asked`; a [hook](hooks.md) returns suggestions instead.
- **Shown first when large.** A changeset that touches more than the open thing, removes or renames anything, or touches more than ten things opens the sheet "<plugin> wants to change n things", with one line a thing, **See it** for its live view, **Do it** and **Not now**. Otherwise it is applied at once with Undo in the message.
- **Checked whole.** Unknown kinds, bad ids, paths outside the mod, data that does not validate, or more than 1,000 changes, and nothing is applied: `plugin.bad-request`, `plugin.too-large` or `plugin.permission-denied` without `project:write`. If the mod changed while the sheet was open, the changeset is checked again.
- **An edit of the open thing alone** from a Studio section or view is an ordinary edit, joined with the user's typing like any field.
