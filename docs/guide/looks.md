# Looks

**Settings → Looks** chooses the colours of MCSuperMods itself: its panels, text, buttons and lines. It does not change your mod, Minecraft or how things look in the game; previews of Minecraft things, Try it, the Showcase and the live views keep the game's own colours.

Open **More → Settings…** on the toolbar (or **File → Settings…**) and choose the page **Looks** in the list on the left. Under **Colours of MCSuperMods** choose one:

| Choice | What it does |
|---|---|
| **Follow my computer** | Light or dark, as your computer is set. This is where MCSuperMods starts. |
| **Light** | Always the light colours. |
| **Dark** | Always the dark colours. |
| A theme from a plugin | Its name, with "From <plugin>. Light or dark, as your computer is set." |

Each choice shows a strip of its colours. A choice applies at once, everywhere in the app, the text editor included; there is nothing to save or restart.

## Size of everything

Under **Size of everything** choose how big all text and pictures are: **Automatic**, **90 %**, **100 %**, **110 %**, **125 %** or **150 %**. **Automatic** is where MCSuperMods starts: 100 % on most windows, 110 % on a window at least 2,200 pixels wide and 125 % from 3,000, so a very wide window is not full of tiny text. The size changes at once and is kept for next time.

The **View** menu does the same a step at a time: **Bigger** (Ctrl+= or Ctrl+Plus; Cmd on a Mac), **Smaller** (Ctrl+-) and **Normal size** (Ctrl+0, back to Automatic).

## Software drawing

When your graphics card is blocked (by a driver, a remote desktop or a company's settings), Try it and the previews say "Preview unavailable: WebGL is disabled." with **Use software drawing**. The same switch is on this page: **Draw without the graphics card**. With it on, MCSuperMods draws Try it and every preview with your computer's processor: slower, but every preview works. Changing it restarts MCSuperMods. Under it, **In use now:** says how this run draws, for example "In use now: the graphics card." or "In use now: software drawing.".

Software drawing is always used once it is on, until you turn it off here, and MCSuperMods never turns it on by itself, because it is slower. **Smaller picture (faster)** in Try it is on while it is used.

## Themes from plugins

A plugin can bring colour themes (see [Plugins](plugins.md)). Each theme has a light and a dark set of colours, and **a theme follows your computer for light or dark**: on a computer set to dark it uses its dark colours. To have dark colours always, choose **Dark**.

MCSuperMods checks a theme before it offers it: every colour must be a plain colour such as `#1d1d1b`, text must be easy to read on the background and on panels, and the accent and error colours must stand out on panels, in both the light and the dark set. A theme that fails is not offered, and Looks says why under the choices: "<theme> from <plugin> cannot be used." with the reason, for example that some text would be too hard to read.

When the plugin of your chosen theme is off, removed, or MCSuperMods starts in safe mode, MCSuperMods uses its own look and keeps your choice: "<theme> is not available now: its plugin is off. MCSuperMods uses its own look until the plugin is back." Turn the plugin back on and the theme comes back.

How to make a theme is on the docs site's page [Themes](https://meztking.github.io/MCSuperMods/make-a-plugin/themes).
