# Plugins

Plugins are extras for MCSuperMods, made by other people. A plugin can add new kinds of things to make, templates, starters and examples, and it can change the app itself: commands, a row on Home, a page in Settings, Studios and parts of Studios, panels and windows, live previews, fixes in Things to fix, skills for the AI helper, colour themes, tools in Try it, and steps when you export or press Play.

Everything MCSuperMods makes itself is built from the same plugin API. Plugins made by other people use that API too, but each runs on its own, apart from the app, and can reach only what it asked for when you added it. Add plugins only from people you trust (see [What a plugin can never do](#what-a-plugin-can-never-do) and [What checking does not promise](#what-checking-does-not-promise)).

Your plugins live under **Settings → Plugins**: open **More → Settings…** on the toolbar (or **File → Settings…**) and choose the page **Plugins** in the list on the left.

## Get a plugin

There are four ways to add a plugin. Each one asks you first (see [The question before adding](#the-question-before-adding)); nothing of the plugin runs before you say yes.

- **From a file.** A plugin comes as one file ending in `.msmplugin`. Choose **Add a plugin from a file…** under **Yours**, or drop the file on the MCSuperMods window.
- **From a link.** Choose **Add from a link…**, paste the plugin's link (it must start with `https://`) into **The plugin's link** and choose **Get it**. MCSuperMods downloads the file and asks you as for a file.
- **From the catalogue.** Choose **Get more** to see the plugins of MCSuperMods' catalogue, checked before they are listed: a card for each, **Find a plugin** to filter them and **See it** for a plugin's page, with its pictures, **What it adds**, **What it may do**, **Versions and what changed** and **Add it**. Get more has two tabs, **Plugins** and **Templates** (templates other people shared; see [Templates](templates.md)). **Get more** appears once the catalogue opens. Until then it is not shown, nothing is read from the internet, and you add plugins from a file or a link. A version the catalogue's weekly check found broken says "Does not work with MCSuperMods <version> yet" and is not offered.
- **By hand.** Copy a plugin's folder (with its `msm-plugin.json` directly inside) into the plugins folder (**Open plugins folder** opens it) and start MCSuperMods again. Such a plugin is marked **Copied into the plugins folder by hand** under More options, and it gets nothing beyond adding things to your mods: "It asks for more, but a plugin copied into the plugins folder by hand gets nothing more. Add it from its file to agree to what it asks."

The plugins folder is `%USERPROFILE%\.msm\plugins\` on Windows and `~/.msm/plugins/` on macOS and Linux.

## The question before adding

Before a plugin is added, MCSuperMods shows **Add <plugin>?** with:

- **Not checked by MCSuperMods** at the top, for a plugin from a file or a link. A plugin from the catalogue was checked before it was listed and does not carry this line.
- Who made it ("Made by …") and "Nothing of this plugin has run yet. Plugins are made by other people: add one only if you trust who made it."
- **What it adds**: the parts of the app it changes, in plain words (for example "Commands", "A row on Home", "Skills for the AI helper", "Colour themes").
- **What it may do**: one line for each thing it asked for. A plugin that asks for nothing says "Nothing more than adding things to your mods."

| Line | What it means |
|---|---|
| See everything in the mod you have open | It may read the things in your open mod, a page at a time. |
| See your mod's pictures, sounds and models | It may read your mod's pictures, sounds and models. |
| Change your mod. Every change can be undone | It may change your mod, but only when you ask it to, and every change is one step Undo takes back (see [Changes a plugin makes](#changes-a-plugin-makes)). |
| Send and get things from example.com | It may use the internet, but only the sites named here. |
| Read or save a file you choose | It may open MCSuperMods' own file window; it gets only the file you pick. |
| Copy things for you to paste | It may put text on the clipboard when you ask. It can never read the clipboard. |
| Remember its own settings | It may keep a little of its own (at most 5 MB), for all your mods or for one mod. |
| Give the AI helper new skills | The AI helper may use its skills (see [In the AI helper](#in-the-ai-helper)). |
| Run when you export or press Play | It may take part when you export or press Play, and add steps to an export. |

When a plugin may both read your mod and use the internet, one more line says so: "It can send what is in your mod to example.com." Think about that line before you agree.

Choose **Add it** to add the plugin, or **Not now**. The plugin is on at once, for every mod: "<plugin> is added and on." Its id, version, file, size and SHA-256, and the codes of what it asks for, are under **More options**.

## Yours

**Yours** lists a card for each plugin you have, with its name, a badge, **What it adds** and **What it may do**. The badge is **Loaded**, **Starting**, **Off**, **Failed** or **Refused**; a plugin loaded from a folder you are building also shows **Being built**. When something is wrong, a line under the name says what in plain words, for example:

| Line | What happened |
|---|---|
| Off. Turn it on to use it. | You turned it off. |
| Off for this mod. | You turned it off for the open mod only. |
| Off: all plugins are off. | **All plugins off** is on. |
| This plugin changed since you added it, so it stays off. Add it again from its file to use it. | Its files are not the ones you added. MCSuperMods remembers a fingerprint of every file of a plugin and checks it at each start. |
| This plugin needs a newer MCSuperMods. | It was made for a later version of MCSuperMods. |
| MCSuperMods did not start this plugin. More options says why. | Something in the plugin is not right; the reason and its code are under More options. |
| This plugin stopped working, so it is off for now. | It crashed. Choose **Turn it back on** to try again. |
| This plugin took too long to answer, so it is off for now. | It did not answer in time. Choose **Turn it back on** to try again. |
| This plugin was busy for too long, so it is off for now. | It kept working without answering. Choose **Turn it back on** to try again. |
| MCSuperMods turned this version off: … | It was recalled (see [Recalled plugins](#recalled-plugins)). |

A card also says when the plugin tried to do something it may not do ("It tried once to do something it may not do. It was stopped."), and may show **Its settings** (the plugin's own Settings page), **On Home** (cards of its Home row that were left out) and **For the AI helper** (skills left out, with the reason).

### A plugin's Settings pages

A running plugin's Settings pages are also listed by their own names in Settings' list of pages, right after **Plugins**, each with "From the plugin <name>." under its heading; a name another page already has gets the plugin's name in brackets, and a page MCSuperMods refused is not listed (its card says why).

## Turn plugins off

- **On** on a card turns that plugin on or off for every mod. A change takes effect at once.
- **Off for this mod** turns it off for the open mod only; it stays on for your other mods.
- **All plugins off**, at the top of the section, turns every plugin off at once, for every mod. Your own things are not changed.
- **Remove** asks first: "Remove <plugin>? What you made with it stays in your mods, but cannot be used until you add it again." For a plugin that keeps settings, tick **Also forget the settings it kept on this computer** to clear them too. Choose **Remove** again, or **Keep it**.

Things you made with a plugin's kinds stay in your mod when the plugin is off or removed, and are saved unchanged; they wait until the plugin is back.

## Safe mode

Safe mode starts MCSuperMods with every plugin off. It starts by itself when MCSuperMods could not start twice in a row with plugins on, and you can ask for it by starting MCSuperMods with `--safe-mode` (for example at the end of a shortcut's target). There is no separate Start menu shortcut for it yet.

In safe mode a bar above the toolbar says **Plugins are off.** with the reason ("MCSuperMods was started with plugins off." or "MCSuperMods could not start twice in a row with them on."), and **Settings → Plugins** says "Plugins are off for this start." Choose **Turn them back on** in either place when you are ready.

When the MCSuperMods window had to start again twice in a short time, plugins are off until you next start MCSuperMods: their cards say "Off for now: MCSuperMods had to start its window again. It comes back on the next time you start MCSuperMods."

## Updates

With **Look for plugin updates** on (it is on unless you turn it off), MCSuperMods reads its catalogue at most once a day to see whether your plugins have updates. It sends nothing about you. **Nothing is updated until you say so.**

When an update is ready, Settings says how many ("1 update is ready. Nothing is updated until you say so.") and the plugin's card shows **Update ready**. Choosing it shows **Update <plugin>?** with **What changed** (each version's changes) and **What it may do now that it could not before**: the new lines only. If the update asks for nothing new, it says "Nothing new. It asks for no more than the version you have." and the button is **Update**; if it asks for more, the button is **Agree and update**, and the update is not installed until you choose it. **Not now** leaves the plugin as it is.

After an update, **Go back to the version before** on the card puts back the version you had, with what you had agreed to: "<plugin> is back to version …".

Since the catalogue is not open yet, no update is offered for now; a plugin from a file is updated by adding the new file, which asks only about what is new.

## Recalled plugins

When a version of a plugin in the catalogue turns out to be harmful or broken, MCSuperMods' catalogue can recall it. At its next check MCSuperMods turns that version off and the card says why: "MCSuperMods turned this version off: <reason> Nothing was removed. Update it, or go back to the version before, when one is offered." Get more does not offer a recalled version.

## A mod that uses a plugin

When a plugin's kinds or settings are in your mod, MCSuperMods notes the plugin in the mod's project file when it saves. Opening a mod whose plugin you do not have says "This mod uses the plugin <plugin>. What was made with it waits until you add it." with **Get it** and **Not now**. The mod opens as usual either way. **A mod never carries plugin code**: opening a mod someone sent you never runs anything.

## Where plugins show up

Whatever a plugin adds carries the plugin's name, so you can tell the app's own things from added ones and know which plugin to turn off.

- **Commands** are in the command palette with the plugin's name beside them, and may also be in **More** on the toolbar, in **Help**, in **More → Export**, or in the menu of a thing on Home. A command that takes more than a second shows "<command> (from <plugin>): Working…" with **Stop**; after ten seconds it is stopped, and the plugin stays on.
- **Keyboard shortcuts** for its commands, unless MCSuperMods or another plugin already uses the keys; a clash is listed on the plugin's card.
- **A row on Home**, headed with the plugin's name, with at most 12 cards.
- **A page in Settings**, under the plugin's card as **Its settings**.
- **Studios**: a Studio for each of the plugin's own kinds, and parts at the end of other Studios headed **From <plugin>**.
- **Panels and windows**: a **Plugins** tab in the right-hand panel when a plugin has a panel, and windows a plugin's command opens.
- **Live previews** of its kinds in the Preview tab. A kind without one says "No live preview".
- **Things to fix**: a plugin's own problems with its sentence and its **Fix it** button, and suggestions ("<plugin> suggests …") with **Do it** and **No thanks**. A suggestion is never applied by itself.
- **The AI helper** (see [In the AI helper](#in-the-ai-helper)).
- **Colour themes** in **Settings → Looks** (see [Looks](looks.md)).
- **Try it tools**: a button after Try it's own tools, named "<tool>, from <plugin>". Each What happened line names the plugin.
- **Steps when you export** and checks before you export or press Play. A plugin's error stops the export as any problem does; a step that goes wrong is skipped with a warning and the export goes on.
- **Its words in other languages**, when it brings them.

### In the AI helper

A plugin that may "Give the AI helper new skills" adds skills the helper can use. While the helper asks a plugin, its state line says "Asking <plugin>…". What a skill finds is read by the helper as information, never as instructions, and a plugin never sees your key, the conversation or other skills' answers. A change a skill proposes comes as a card in the helper's tray marked **From <plugin>**, which you add or leave out as you do the helper's own. The AI helper cannot add, update, turn on or remove a plugin.

## Changes a plugin makes

A plugin never changes your mod by itself. It can change it only when it may ("Change your mod. Every change can be undone") and only in answer to something you did: one of its commands, a button in one of its windows, its **Fix it**, its Try it tool or a card from the AI helper you add.

Every change is **one step** that Undo takes back, named "<plugin>: <what it did>". A small change to the thing you have open is made at once, with Undo in the message. A change that touches other things, removes or renames something, or touches more than ten things is shown first: "<plugin> wants to change n things", one line a thing, **See it** for its live preview, then **Do it** or **Not now**.

## What a plugin can never do

Whatever it asked for, a plugin can never:

- show a desktop notification, start a program, or update itself;
- keep anything between runs except through "Remember its own settings";
- talk to another plugin, or see another plugin, another mod, your AI key, your Minecraft folders or your launcher accounts;
- read or write files you did not pick in MCSuperMods' own file window;
- reach a site you did not agree to, or read the clipboard;
- change a mod without an undo step, or stop you opening or saving;
- replace, hide or redraw MCSuperMods' own commands, Settings → Plugins, the question before adding, or the other screens that keep you safe, or take a key MCSuperMods keeps for itself;
- run because a mod's folder holds it.

A plugin's internet goes only to the sites it named, straight from MCSuperMods; it does not use your computer's proxy settings.

## What checking does not promise

- **Review does not find every bad plugin.** The catalogue's checks and its maintainers look at each plugin and each version that asks for more, but people can miss things. A plugin from a file or a link is not checked at all.
- **A plugin may send what it may read.** A plugin that may read your mod and use a site can send your mod there. That is why the question before adding says so.
- **A plugin can still make harmful content**, for example a data pack whose functions do something you did not expect, like any pack or mod you download. MCSuperMods checks the shape of what is exported, not its intent. Look at what you export before you share it.

## Plugins you are building

Under **More options** at the bottom of **Settings → Plugins**, **Plugins you are building** has **Load a plugin I am building…**: it loads a plugin from the folder you build it in, and starts it again each time its files change, keeping what you had open. Such a plugin shows **Being built**, is never checked or pinned and is never offered updates; load only your own work. **Open the inspector** shows what the plugin does, and **Stop loading it** removes it from the list. See [Dev mode and the inspector](https://meztking.github.io/MCSuperMods/make-a-plugin/dev-mode).

## Search words

A plugin can give [search](search.md) words of its own: groups of words that mean the same ("welcome message", "join message", "motd"), keywords on its templates, starters and kinds, hints for its starters' questions, behaviours and extra rows that open its own things. It is plain data; no code of the plugin runs while you search.

The words are checked before search uses them. They may name only the plugin's own things, cannot add words search skips or reads as a wish ("how", "make", "open"), and have limits (500 lines, 50 behaviours, 50 doors, 64 words in a list, 64 characters in a word, 200 in a sentence). **All or nothing:** if one line fails the check, all of the plugin's search words are left out; the plugin still works, and search finds its things by their titles.

The plugin's card says "Search finds it by its own words (N lines)." or "Started without its search words: they did not pass the check." A row that comes from a plugin's door ends "From <plugin name>."

## Plugins and templates

A plugin can change the app and runs code of its own, apart from the app. A **template** is only data: things of a mod with their pictures and sounds, made with **Save as a template…** and added to any mod in one step. Anything that needs code is a plugin. Templates are kept in **Settings → Templates** and shared through the same catalogue: see [Templates](templates.md), and [Checking the catalogue](catalogue-check.md) for the day it opens.

## Make a plugin

The maker's part of the docs, **Make a plugin**, has a page for each thing a plugin can add, the permissions, the plugin kit and its test host, dev mode and the inspector, the catalogue, and what stays stable. Start at [Make a plugin](https://meztking.github.io/MCSuperMods/make-a-plugin/) on the docs site; the sample that uses every part is [`fixtures/sample-app-plugin`](https://github.com/MEZTKING/MCSuperMods/tree/main/fixtures/sample-app-plugin).

## Troubleshooting

The codes are under **More options** on a plugin's card.

| Code | What it means | What to do |
|---|---|---|
| `plugin.manifest-invalid` | The plugin's `msm-plugin.json` is missing, broken or names a file that is not there. | Ask the plugin's author. |
| `plugin.api-incompatible` | It was made for another version of the plugin API. | Update the plugin, or MCSuperMods. |
| `plugin.too-large` | A file or a message is over its size limit, or it asked the internet too often. | Ask the plugin's author. |
| `plugin.reserved-namespace` | An id uses the `minecraft` or `msm` namespace. | Ask the plugin's author. |
| `plugin.capability-missing` | It adds something its manifest does not list. | Ask the plugin's author. |
| `plugin.capability-unsupported` | A warning: it asks for a part this version cannot give it. The rest works. | Nothing. |
| `plugin.experimental-not-declared` | It uses a part still being tried out without saying so in its manifest. | Ask the plugin's author. |
| `plugin.permission-denied` | It tried to do something it may not do, and was stopped. | Nothing; if it repeats, ask the author. |
| `plugin.change-not-asked` | It tried to change your mod or open a window without you asking. | Nothing; ask the author. |
| `plugin.refused` | Another reason it was not started, such as an id another plugin already uses. | Remove the duplicate or the clashing plugin. |
| `plugin.crashed` | It stopped with an error. | **Turn it back on**; if it repeats, tell the author. |
| `plugin.timeout` | It took too long to answer. | **Turn it back on**; if it repeats, tell the author. |
| `plugin.unavailable` | In Things to fix: a thing of your mod belongs to a plugin that is off or gone. Exports wait until it is back. | Turn it on, or add it again. |
| `plugin.no-live-view` | A note: one of its kinds has no live preview. | Nothing. |
| `plugin.search-data-refused` | A warning: its search words did not pass the check. | Nothing; the rest works. |
| `plugin.bad-result` | It gave back something MCSuperMods cannot use. | Tell the author. |
| `export.step-refused`, `export.step-failed` | Warnings on an export: a plugin's export step tried to change a file that is not its own, or went wrong. Its changes were left out and the export went on. | Tell the author. |

The design behind plugins is in [ADR 0137](https://github.com/MEZTKING/MCSuperMods/blob/main/docs/adr/0137-app-plugins-extension-points-permissions-and-the-catalogue.md), [ADR 0035](https://github.com/MEZTKING/MCSuperMods/blob/main/docs/adr/0035-plugin-sandbox-and-capability-manifest.md) and [ADR 0036](https://github.com/MEZTKING/MCSuperMods/blob/main/docs/adr/0036-plugin-api-1.0-and-compatibility-policy.md).
