# Templates

A template is something you made, kept to use again. Save a block with its item, recipe and pictures as a template, and add it to any of your mods in one step. Share it, and other people can get it from the catalogue.

A template is data only: the things of a mod, their pictures, sounds and models, and a card that says what it is. It never holds a program that MCSuperMods runs. These are not the ready-made templates of the **Add** dialog, which come with MCSuperMods (see [Templates, starters and examples](templates-and-examples.md)); they sit beside them.

## Save as a template

Choose what goes in it, then **Save as a template…**. There are three ways:

- **The element list's menu** (below).
- **The Studio's header.** **Save as a template…** beside **Edit in Creator** saves the thing you have open.
- **The palette or search** (Ctrl+K): type "save as a template", "make a template" or "reuse in another mod".

### The element list's menu

Right-click a thing in the element list for its menu: **Open**, **Rename…**, **Duplicate**, **Save as a template…**, any plugin's commands and **Remove**. The context menu key or Shift+F10 opens it too, and so does **More** (`…`) on the open thing's row. To put several things in one template, hold Ctrl (Cmd on a Mac) and click each row first; a picked row has a dashed outline.

### The dialog

The dialog **Save as a template** asks for:

- a **title** and **one sentence** that says what it is;
- a **category** (Blocks, Items, Tools and armour, Food, Plants, Mobs, World, Recipes and loot, Games, Sounds and music, Other);
- **Made by**: your mod's first maker unless you change it;
- the **licence**, in words (see [Licences and credit](#licences-and-credit));
- the tick **The pictures and sounds are my own, not Minecraft's**. A template may hold only what you made.

Under **Things it uses**, MCSuperMods offers what the chosen things need, each with a tick: "The recipe uses Amber, which is not in the template: include it?". Things that use them are offered too, unticked: "The recipe Amber from smelting uses Amber Ore, which is in the template: include it too?". **What goes in the template** shows each thing with its live view, and **Pictures and sounds** lists the files they use.

Press **Save**. MCSuperMods writes the template so its things take the names of the mod you add it to, then checks it: it adds it to an empty mod in memory on each of your mod's Minecraft versions and makes sure every name inside still points at something. A template that would break is not saved, and the dialog says why, for example "Ruby Ore refers to my_mod:ruby, which would not be found once the template is added to another mod." When it passes you see "<title> <version> is in My templates." with **Works on**.

Saving the same title again makes the next version (1.0.0, then 1.0.1).

## My templates

Your templates are kept on this computer, for every mod. They are in `%USERPROFILE%\.msm\templates\` on Windows and `~/.msm/templates/` on macOS and Linux, and show in two places:

- **The Add dialog**: a **My templates** group at the top, with each template's picture. The filter box finds them as it finds the rest.
- **Settings → Templates**: each template with its version and where it came from, **Save as a file…**, **Share it…** and **Remove**, and **Open a template…**. The palette's **My templates** opens this page.

## Add a template to your mod

Add a template from the Add dialog. Choose it under **My templates**, type a name and press **Create**. MCSuperMods:

- gives every thing of the template your mod's namespace and the name you typed (a template made from `ruby_ore` and named "Opal" adds `opal_ore`);
- renames a thing whose name your mod already has, as Bring in does, and says so: "Ruby Ore is called ruby_ore_2 in your mod, which already had a thing of its name.";
- leaves out a thing that does not work on your mod's Minecraft version, in one sentence, for example "Copper Lamp is not added: Minecraft 1.21.11 does not have it; it is new in a later version.";
- writes the maker into **Pack settings → Credit** for a CC BY template.

Everything is added as **one step** that Undo takes back, after a point "Before adding <title>" in [Project history](project-history.md). You then see "Added <title>: <n> things." and the first thing added opens.

## Open a template file

A friend can send you a template file. It ends in `.msmtemplate` (or `.zip`, when saved for the catalogue's form). Open it with **File → Open a template…**, by dropping it on the window, or with **Open a template…** in **Settings → Templates**. A `.zip` given to **Bring in a pack or mod…** is recognised as a template and opens the same way.

The card says **Not checked by MCSuperMods** at the top, then the picture, title and sentence, **What it adds** (each kind with its count), **Works on**, **Needs**, who made it, the licence in words and "Has scripts" when it has them. **Keep it** puts it in My templates; nothing is added to a mod until you add it.

## Share it

**Share it…** puts your template in the catalogue. It is in **Settings → Templates**, and goes through the community repository on GitHub. You need a GitHub account. MCSuperMods holds no GitHub password or token and sends nothing for you.

1. Press **Share it…**. MCSuperMods saves the template as `<id>-<version>.zip` and opens the form **Share a template** in your browser, with the title, the sentence and the licence filled in.
2. Do as the page says: "Drag the file MCSuperMods just saved into the form and press Submit."
3. The community repository checks it by itself and answers on your issue in plain words: refused (with why), waiting for a maintainer, or on its way in.

A maintainer looks at every first template from a new maker, any template that has scripts, and any template larger than 1 MB. Later versions without scripts go in once the checks pass. **The licence in the template file is the one that counts**: if the form says another, the template is refused, so choose the licence in **Save as a template…**.

Each version you share is kept as it is. To change a template, save it again (a new version) and share that.

**Save as a file…** saves the `.msmtemplate` file wherever you like, to send it another way.

## Get templates from the catalogue

The catalogue lists what other people shared. Its templates and plugins are checked before they are listed. Reach it from:

- **Settings → Plugins → Get more**, tab **Templates**;
- the Add dialog's **Get more templates…**;
- the palette's **Get more templates…**, and search, which also finds each listed template by its name ("Get: Ruby tools, a template").

**The catalogue is not open yet.** Until it opens, Get more says "The catalogue is not open yet" on both tabs and reads nothing from the internet; Settings → Plugins does not show **Get more** at all. Your own templates and files work without it. [Checking the catalogue](catalogue-check.md) lists what to try once it is open.

### A template's card

Each template has a card: its picture, title and sentence, **What it adds**, **Works on** ("Java" or "Java and Bedrock", and the Minecraft versions it was checked on), **Needs** (plugins, each with **Get it**, which opens that plugin's page on the **Plugins** tab), who made it and when, the licence in words, and "Has scripts" when it has them. **Find a template** filters the cards; **Order** is **Newest first** or **By name**. There are no download counts or ratings: the catalogue keeps none and MCSuperMods sends nothing back.

**Works on** says "Java and Bedrock" when [Export for Bedrock](export-for-bedrock.md) takes every thing of the template to Bedrock, and "Java" otherwise. When you save a template of your own that Bedrock takes only in part, the dialog also says how much, for example "On Bedrock, 3 of its 12 things are left out." A card and a template's page in the catalogue say the same where the catalogue counted it ("On Bedrock, <n> of its <m> things are left out."); a template with nothing left out, or not counted, says nothing more.

### A template's page

A card's page has:

- **See it**: MCSuperMods downloads the template (small, and checked against the catalogue's own fingerprint of it) and draws what it adds with each thing's live view, before anything is added to your mod.
- **Add to my mod**: keeps it in My templates and asks "What should it be called in your mod?". With no mod open: "Open a mod first to add it; Keep it puts it in My templates for later."
- **Keep it**: only puts it in My templates.
- **Versions and what changed**, **Talk about it** when the maker named a place to talk, and **Report a problem with it** (the community repository's issues).

The catalogue is read at most once a day while **Look for plugin updates** is on, and when you open Get more. The requests are the list, its signature, the pictures on screen and a template when you press **See it**, **Add to my mod** or **Keep it**; nothing about you or your mods is sent.

### Being updated

The list can lag behind for a few minutes. While the catalogue is being changed on GitHub, the list and its signature may not match. Get more then shows the last list it kept and says "The catalogue is being updated; try again in a few minutes."

### Updates

A newer version is offered, never added by itself. When the catalogue lists a newer version of a template in My templates, its card says **Update ready**, and its page says what changed since your version. Press **Keep it** or **Add to my mod** on its page when you want the newer one. The version you have stays in My templates.

### Recalled templates

The catalogue can recall a version that turns out wrong, for example one that held a picture that was not the maker's. Get more then turns it off and says why: "Turned off by MCSuperMods: <reason>". A recalled version is not offered, the Add dialog leaves it out, and **Settings → Templates** says "The catalogue turned this version off." with the reason. What you already added to a mod stays there.

MCSuperMods' catalogue also checks every listed template against each new release. A template that stopped working says "Does not work with MCSuperMods <version> yet", and an older version that works is offered instead.

## Has scripts

A template may hold functions and scripts. They, and rules, are things of a mod like any other. Its card then says **Has scripts**: "It has scripts, functions or rules: they run in your mod once you add it." Nothing of a template runs while you look at it, check it or see it; it runs only in your mod, in Minecraft or in Try it, after you add it. Add one only from people you trust, as with any pack or mod.

## Licences and credit

Each template has one licence, chosen in **Save as a template…**:

| Licence | What it lets others do |
|---|---|
| CC BY 4.0 (the default) | Use it in their mods, crediting you. MCSuperMods writes the credit for them. |
| CC0 | Use it as they like, with no credit needed. |
| MIT | Use it as they like, keeping your name and the licence with it. |

When you add a CC BY 4.0 template, MCSuperMods writes its maker into **Pack settings → Credit**, so Publish to Modrinth and your exports carry the credit. The licence written in the template file is the one that counts, everywhere.

## Asking the AI helper

The [AI helper](ai-helper.md) can name a template that fits. Ask "is there a template for a ruby sword?" and it looks in the catalogue's list the app keeps, without downloading anything. When one fits, it names it and points you to its **See it** in Get more's **Templates**. It never adds, keeps or downloads a template: you do. While the catalogue is not open it finds none.

## Limits

- Size: a template is at most 5 MB as a file, 16 MB unpacked and 2,000 files; its card picture at most 512 KB. A long song is usually what makes one big.
- A template holds things of a mod, their pictures, sounds and models. It never holds a mod's own settings or pack settings, and a template that needs a plugin needs that plugin to be added too.
- Get more's cards say "Java and Bedrock" but not yet how many things Bedrock leaves out of a listed template.
- Whole mods are not shared as templates; a finished mod goes to [Modrinth](publish-to-modrinth.md).
- Starters and Creator flows cannot be shared as templates yet.

## Where next

- [Checking the catalogue](catalogue-check.md): what to try once the catalogue is open.
- [Plugins](plugins.md): plugins, also from Get more.
- [Bring in a pack or mod](bring-in-a-pack-or-mod.md): a whole pack or mod made into one of yours.
