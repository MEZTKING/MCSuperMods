# The sample app plugin

**Welcome kit** (`sample.welcome`, in [`fixtures/sample-app-plugin`](https://github.com/MEZTKING/MCSuperMods/tree/main/fixtures/sample-app-plugin)) is the running example of these pages. Its content is one kind, `sample:welcome`: a bold title and lines every player reads in the chat when the world loads (a function of `tellraw` lines and an entry in the `minecraft:load` tag). Around it, it uses **all fifteen app points** and **each of the nine permissions once**; its README holds the full tables of which file does what.

| Point | What it adds |
|---|---|
| [commands](commands.md) | **Add a welcome**, **Open the welcome board**, **Copy the welcome text**, **Lines from a text file…**, **Get a welcome idea** |
| [shortcuts](shortcuts.md) | Ctrl+Alt+W (Cmd+Alt+W) opens the board |
| [homeRows](home-rows.md) | A row on Home: Add a welcome, Welcome board, Welcome example |
| [settingsPages](settings-pages.md) | The first word and the colour of a new welcome |
| [studioLayouts](studio-layouts.md) | The welcome's Studio: title, lines, colour and a note |
| [studioSections](studio-sections.md) | "In the welcome" on every item's Studio |
| [views](views.md) | The welcome board (a dialog) and the chat view |
| [liveViews](live-views.md) | A welcome is seen live as the chat |
| [fixes](fixes.md) | "This welcome has no title." with **Call it Welcome!** |
| [aiTools](ai-tools.md) | `add_welcome` for the AI helper |
| [themes](themes.md) | The look "Sunrise", light and dark |
| [tryItTools](try-it-tools.md) | **Welcome lantern**: says Welcome! and hangs a lantern |
| [exportSteps](export-steps.md) | Adds `welcome_everyone.mcfunction`, which runs every welcome |
| [hooks](hooks.md) | Counts the saves; warns before an export when the mod has no welcome |
| [text](text.md) | Its words in German |

It also gives `devState`, so in [dev mode](dev-mode.md) the ideas fetched so far survive each restart.

From a clone of the repository:

```sh
pnpm --filter @msm/sample-app-plugin build
pnpm --filter @msm/sample-app-plugin check
pnpm --filter @msm/sample-app-plugin run pack   # release/sample.welcome-1.0.0.msmplugin
pnpm --filter @msm/sample-app-plugin test
```

Add the package with **Add a plugin from a file…** (the question lists all nine permissions in plain words), or load its `dist/` folder with **Load a plugin I am building…**. The smaller sample `fixtures/sample-plugin` (**Greetings**) shows the content points alone with manifest version 1.
