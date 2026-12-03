# Commands

Point `commands` (Tier 1 and 2; plugin API 1.31.0, experimental). A command is something people run: from the command palette, a menu, **More** on the toolbar or a thing's own menu.

```ts
import type { Command } from '@msm/plugin-api';

export const commands: Command[] = [
  {
    id: 'sample.welcome.add',
    title: 'Add a welcome',
    description: 'Adds a welcome every player reads when the world loads.',
    words: ['welcome message', 'join message', 'motd'],
    placement: ['palette', 'toolbar-more'],
    run: async (context) => {
      if (context === undefined) return undefined;
      const info = await context.project.info();
      return { changeset: addWelcome(info.namespaces[0] ?? 'my_mod', 'welcome', { title: 'Welcome!', lines: [] }) };
    },
  },
  { id: 'sample.welcome.open-board', title: 'Open the welcome board', placement: ['palette', 'menu:help'], run: () => ({ openView: 'sample.welcome.board' }) },
];
```

## Where it appears

| `placement` | Where |
|---|---|
| `palette` | The command palette, with the plugin's name beside the title. Every command is there whatever else it names. |
| `toolbar-more` | **More** on the toolbar. |
| `menu:help` | The **Help** menu. |
| `menu:export` | **More → Export**. |
| `element-menu` | The menu of a thing's card under **My things** on Home, for the kinds named in `kinds`. |

Only the `help` and `export` menus exist; a command that names another menu or place is shown in the palette only, with a line on the plugin's card. A plugin may add at most 50 commands. Search finds commands by their title, `description` and `words`. Titles are translated with the plugin's [text](text.md).

## What `run` gets and gives

`run(context)` gets the `PluginContext` with `elementId` (the thing the command was run on, for `element-menu`), `selection`, `language`, `settings` (its [Settings page](settings-pages.md)'s values) and a fresh user action, so it may use the file window and the clipboard ([Permissions](permissions.md)).

It returns nothing, `{ changeset }` (needs `project:write`; applied by the rules of [Changesets](changesets.md)) or `{ openView: '<view id>' }` to open one of its dialogs ([Views](views.md)).

## Time

A command has 10 seconds of the plugin's own time (time spent waiting for the app's answers does not count). After one second the app shows "<command> (from <plugin>): Working…" with **Stop**. At the deadline, or on Stop, the request is dropped and the plugin stays on: "<plugin>: <command> was stopped. <plugin> is still on." One command runs at a time.

Test it with the test host's `runCommand(id, { elementId, settings, action })`.
