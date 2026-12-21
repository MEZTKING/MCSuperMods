# Changelog

What changed in each MCSuperMods release, for people who use the app. The app shows the section for its version under **Help > What's New…**, and each GitHub release carries the same text.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow [Semantic Versioning](https://semver.org/); before 1.0, a minor version can change how projects behave.

## [Unreleased]

Nothing yet since 1.5.48.

## [1.5.48] - 2026-12-21

### Added

- **Bedrock only** settings for recipes, loot tables, spawn rules and functions, in a mod made for Bedrock or for both: under **More options** in their Studios, a recipe can be made at the stonecutter or a crafting table of your own and given a priority, a loot table can take Bedrock's own functions and conditions, a mob's spawn rules can take more conditions such as a light level, and a function can take lines added at its end that only Bedrock runs. The On Bedrock tab shows the file with them added, and a Java export lists them under **Bedrock only**.

## [1.5.47] - 2026-12-21

### Changed

- **Export for Bedrock…**: a furnace, blast furnace, smoker or campfire recipe that cooks something Minecraft's own Bedrock recipes already cook there is now left out, with a line saying so on **Left out** and in the report. Bedrock keeps only one such recipe for each thing it cooks, so the add-on's would have been skipped with an error. A crafting recipe with the same ingredients as one of Minecraft's still goes: Bedrock adds both.

## [1.5.46] - 2026-12-20

MCSuperMods' Bedrock add-ons checked on a real Bedrock Dedicated Server for the first time, with the user's agreement to Mojang's terms.

### Fixed

- **Export for Bedrock…**: shaped and shapeless recipes now load in Bedrock without errors. Bedrock refused the way the add-on said a recipe needs no unlocking and reported an error for each such recipe; it now gives the form Bedrock reads.
- **Export for Bedrock…**: a tool or weapon whose attack damage has a half (such as 5.5) now loads in Bedrock, with the nearest whole number, as Bedrock takes whole numbers only. Before, Bedrock refused the whole item.

## [1.5.45] - 2026-12-20

The user's answers to the questions left by the last six plans ("do all the recommended"), and one export note.

### Changed

- **Export as a mod…** on NeoForge for Minecraft 1.21.11 says when a liquid that behaves like water or lava will look like Minecraft's water or lava in the game: "Note: On NeoForge for this version your liquid looks like Minecraft's water in the game, not its own pictures and colour; it still flows and works as you made it." Nothing is left out and the file is the same. Plugin API 1.57.0 adds `ElementKind.neoforgeNote` and `NeoForgeFacts.vanillaFluidLooks` for it.

## [1.5.44] - 2026-12-17

A polish batch: loose ends of the last releases tied up, a faster start, and nothing new to learn.

### Added

- **Rename element…** (F2) now also changes a model's picture ids, language keys written with the id (such as `block.my_mod.ruby`) and a mob's model and animation set, in the same step. Ids inside a script's text or NBT text are not changed, and MCSuperMods names those places after the rename: "Ids inside scripts and NBT text were not changed: …".
- **Settings** lists each running plugin's own Settings pages by name, right after **Plugins**, with "From the plugin <name>." under the heading.
- **Get more**'s template cards and pages say how much of a template Bedrock leaves out, where the catalogue counted it: "On Bedrock, 3 of its 12 things are left out."
- Long lists inside the Game Studio (shops, what each shop sells, generators, team bases) and the Mob Studio (animations, and its parts from **Sounds** to **Boss bar**) are one Tab stop each: the arrow keys move along them, **Enter** or **F2** opens a row and **Escape** comes back.
- **Working together**: a friend who joins sees everyone already there at once, with what they have open and the text they are writing. **Your name** starts as your computer's user name until you change it. **Keep a copy…** credits the mod as one shared with you, and the licence lines and Publish read that credit.

### Changed

- **Mods made for Bedrock**: New project and Pack settings refuse a short name that is Minecraft's own ("“minecraft” is Minecraft's own; pick another short name."); **Move to another Minecraft version…** refuses a version that cannot make Bedrock add-ons ("This version cannot make Bedrock add-ons, so a mod for Bedrock cannot move to it. Make it a Java mod first."); the Add dialog starts on a template that goes to Bedrock; in a mod made for Bedrock alone, **Play** and **Reload** go to **Test in Bedrock**.
- A Java export of a mod made for both names what it leaves for Bedrock in one line of its report: "Bedrock only, so not in this export (Export for Bedrock takes them): …", kept Bedrock files included, rather than calling them skipped.
- **Try it**'s **What happened** says "Changed this mod's stored data." and "Changed a score." for those commands, with the game's own words and the id under the row's **More options**.
- Each game type's sentence comes from one place, so **Pick a game type**, the Game Studio's heading and Home's gallery say the same; point at a card's sentence for the longer description.
- **New project** and **the Creator** show a still of a flow's example, as Home does; the Weapon flow's own picture is a sword.
- **Share my mod**'s **Where is it?** for a mod made for both loaders opens the one folder that holds both files.
- NeoForge mods give villagers of a biome your own villager look for that biome, as Fabric mods do.
- Smaller fixes on screen: section headings in the world generation Studios, the Function editor filling the Studio's height, help lines' size and long template names.
- **The guide**: Older versions of Minecraft names what MCSuperMods has not measured on 1.21.11 (key names, game rules' values, the client side's limits, compost chances, plant soils and more) and says how to make an older version of your mod; lines for each change above.

### Fixed

- The app's first window draws a little sooner: more of the data it reads at the start is packed.
- **Convert a world** and the Bedrock world lists use one rule for whether a Bedrock world is open.

## [1.5.43] - 2026-12-17

Working together: work on one mod with friends, each on their own computer, and see each other's changes as they are made. The mod stays on the computer of the person who shares it; the two computers talk to each other directly, with no account and no server of MCSuperMods' own.

### Added

- **Work together…** (File, the toolbar's **Work together** button, the palette and search): **Invite someone** makes an invite code to send to a friend however you already talk; it works once and for 30 minutes. Your friend's answer code goes into **Their answer code**, and once the two computers have connected both screens show the same three words, so you can check that nobody changed a code on the way, before **Let them in** or **No**.
- **Join a mod…** (File, the palette and search): paste the invite code, send back your answer code, check the three words and the mod opens as your friend has it. Your copy is deleted when you leave, unless you choose **Keep a copy…**, which saves it as a new mod of your own with the host credited in Pack settings.
- While you work together: each person's coloured initial beside what they have open, at the head of the Studio and at the field they are editing, and the **Who is here** list; the status bar's "Working together with Ann and Ben"; **Can change things** or **Can only look** and **Send them out** for each guest; **Stop sharing** and **Leave**.
- Two people on one field at the same moment: the first change is kept and the other sees "Ann changed this at the same moment; your change was not kept" with **Put mine back**. Functions, scripts and the raw text view are written by one person at a time, with "Ann is writing here" for the others. A guest's big change (a rename with references, a version move, going back in history, the AI helper's changes) waits for the host's **Allow**.
- Undo takes back your own last change, and says so when someone has changed the same thing since. The host saves (and, while anyone is joined, a minute after a change); a guest's Save says "Saved on Ann's computer at 14:02"; history points name who changed what. Pictures and sounds a guest makes reach the host's mod folder.
- A dropped link is tried again by itself for five minutes, with **Try again**, without new codes.
- **Settings → Working together**: your name for others, **Finding each other** (a free address check run by Cloudflare, which sees each computer's public address and nothing of your mod, or **None**) and **A relay of your own** for networks that cannot reach each other, its password kept encrypted on your computer.
- **Search** finds the new doors by "work together", "share my mod with a friend", "edit together", "collaborate", "multiplayer editing", "invite" and "join a mod".
- **The guide** has two pages, Working together and Checking working together, with lines in Project history and Publish to Modrinth.
- **The AI helper** knows whether your mod is shared and with whom; it never invites anyone.

### Changed

- **Publish to Modrinth…** is the host's while a mod is shared: a guest sees "Only the person who shares the mod can publish it."

## [1.5.42] - 2026-12-17

Templates of your own: save something you made as a template and add it to any mod in one step, keep templates on this computer, send them as files and share them in the catalogue. Get more gains a **Templates** tab, ready for the day the catalogue opens: until its owner gives the key it is signed with, Get more says "The catalogue is not open yet", reads nothing from the internet and lists nothing, and your own templates and template files work without it.

### Added

- **Save as a template…** on any thing, or several picked with Ctrl and a click: in the element list's new menu (right-click, the context menu key, Shift+F10 or **More** on the open thing's row, with **Open**, **Rename…**, **Duplicate**, **Save as a template…**, plugins' commands and **Remove**), in the Studio's header and in the palette. The dialog asks for a title, one sentence, a category, who made it, the licence in words and the tick "The pictures and sounds are my own, not Minecraft's", offers what the things use with a tick each, shows what goes in with each thing's live view, and checks the template on each of the mod's Minecraft versions before it is kept.
- **My templates**: your templates on this computer, at the top of the Add dialog with their pictures, and in **Settings → Templates** with **Save as a file…**, **Share it…** and **Remove**. Adding one asks for a name, gives its things your mod's names, renames a thing your mod already has, leaves out and names what does not work on your mod's version, and is one step Undo takes back; a CC BY 4.0 template writes its maker into **Pack settings → Credit**.
- **Open a template…** (File menu, Settings → Templates, or a `.msmtemplate` dropped on the window; a template `.zip` given to Bring in opens the same way): the card says "Not checked by MCSuperMods", **What it adds**, **Works on**, **Needs**, the maker, the licence and "Has scripts", and **Keep it** keeps it.
- **Share it…**: saves the template as a `.zip` and opens the community repository's form **Share a template** in your browser, filled in; "Drag the file MCSuperMods just saved into the form and press Submit." MCSuperMods holds no GitHub token and sends nothing for you; the repository checks the template and answers on the issue.
- **Get more** has **Plugins** and **Templates** tabs, also opened by the Add dialog's **Get more templates…**, the palette and search ("Get: <name>, a template"): each template's card, **See it** (what it adds drawn with each thing's live view before anything is added), **Add to my mod**, **Keep it**, **Update ready**, recalls with their reasons and "Does not work with MCSuperMods <version> yet" from the catalogue's weekly check, which also marks plugins. A catalogue being changed on GitHub shows the last list with "The catalogue is being updated; try again in a few minutes."
- **Search** finds a listed plugin by its name ("Get: <name>, a plugin") from the list the app keeps, never asking the internet while you type; "template", "share a template", "get templates", "my templates" and "community" find the new doors.
- **The guide** has two pages, Templates and Checking the catalogue, with a line in Plugins.
- **The AI helper** can name a template from the catalogue's list when one fits what you ask, pointing to its **See it**; it never adds, keeps or downloads one.

## [1.5.41] - 2026-12-17

Bedrock projects: make a mod for Bedrock from the start, see what Bedrock takes while you build it, and test it in Minecraft Bedrock on Windows.

### Added

- **Which Minecraft is it for?** in New project and Pack settings (under **Made for**): **Java** ("Java: Windows, Mac and Linux computers, with mods"), **Bedrock** ("Bedrock: phones, tablets, consoles and Windows") or **Both** ("Both: a mod for Java and an add-on for Bedrock"). Java is chosen unless you choose otherwise, and every mod made before stays a Java mod exactly as it was. Bedrock and Both offer the versions that can make Bedrock add-ons and say the Bedrock version first ("For Bedrock 26.60, made with Minecraft Java 26.4"). **New project for Bedrock…** in the palette and Home's search starts one. Turning a Java mod into a Bedrock one lists first what Bedrock will leave out, and changes nothing in the mod. Home's cards say "Made for Bedrock" or "Made for Java and Bedrock".
- **Works on Bedrock**: in a mod made for Bedrock or both, New project lists the starters whose add-on leaves nothing out first; the Add dialog marks each template **Goes to Bedrock**, **Goes with changes** or **Java only** with the reason, Java-only ones in a last group and still addable; the Creator folds the flows Bedrock leaves out under **Java only** with why.
- **What Bedrock takes, as you build**: the status bar's count ("Bedrock: 41 things go, 3 with changes, 2 left out", opening Export for Bedrock), the **On Bedrock** tab first, notes at each field Bedrock leaves out or changes ("Bedrock leaves this out: …"), a **Java only** badge in the element list, Try it's line "Try it shows Java's behaviour; Bedrock can look and act a little differently.", and **Things to fix** with one warning a part left out and **Fix it: Give it a name Bedrock takes** for names Bedrock does not take. **Id on Bedrock** under the Name section's More options keeps an id to Bedrock's letters as you type.
- **Bedrock only**: under More options in the block, item and mob Studios, Bedrock's own components added to the thing's Bedrock file, by name from the Bedrock version's list (an unknown name a warning), with the mob's spawn rules and look; kept as **Bedrock only settings**, renamed with their thing and shown merged in the On Bedrock tab. Java ignores them.
- **A Bedrock file of your own**: any behaviour or resource pack file (trades, feature rules, animation controllers and more), exported exactly as you write it after the export's own checks; lists of pictures and sounds of your own merge with the add-on's.
- **Test in Bedrock** (Windows): puts your mod's packs into Bedrock's development pack folders and opens Minecraft Bedrock; **Reload** writes them again ("Leave the world and open it again in Bedrock."); **Put it in a Bedrock world…** switches them on in a closed world after keeping a copy of its pack lists; Settings > **Bedrock** chooses the folder. In a mod made for both, Play stays for Java beside it; on a Mac or Linux the toolbar has **Export for Bedrock…** instead.
- **Five starters made for Bedrock** with their examples in the gallery's group **Made for Bedrock**: Bedrock blocks, Bedrock tools, Bedrock creature, Bedrock crafting and Bedrock structure.
- **Bring in a Bedrock pack** makes a mod made for Bedrock: every behaviour pack file and the resource pack's own files come in whole as Bedrock files of your own and go back out with your add-on, and the pack's UUIDs and version are kept so the next export replaces it.
- **The guide** has two pages, Bedrock projects and Checking Bedrock projects, with lines in Export for Bedrock and Bring in a pack or mod; search finds them by "bedrock project", "works on bedrock", "bedrock only", "test in bedrock", "development packs" and the starters' words ("tools for bedrock", "bedrock house"), and "phone mod", "console mod" and "pocket edition add-on" find Export for Bedrock with New project for Bedrock… beside it.
- **The AI helper** knows which Minecraft a mod is made for, keeps new names to Bedrock's rule there, and its Bedrock check says the field of each line.

## [1.5.40] - 2026-12-16

NeoForge mods: make a mod for Fabric, NeoForge or both, export it, play it, test it, serve it, put it in a modpack and on Modrinth, and bring NeoForge mods and modpacks in. On Minecraft 26.3 (NeoForge 26.3.0.119), 26.4 (NeoForge's test build 26.4.0.34-beta) and 1.21.11 (NeoForge 21.11.48).

### Added

- **Which mod loader is it for?** in New project, New mod's More options and Pack settings (under **Made for**): **Fabric** ("Fabric: lighter, most mods for new versions"), **NeoForge** ("NeoForge: the big modpacks") or **Both** ("Both: one jar for Fabric and one for NeoForge"). Fabric is chosen unless you choose otherwise, and every mod made before stays a Fabric mod exactly as it was. On Minecraft 26.3 NeoForge 26.3.0.119; on 26.4 NeoForge's test build (26.4.0.34-beta), and the version picker says "NeoForge mods: made with NeoForge's test build". A version without NeoForge greys the choice with "NeoForge has no build for Minecraft <version> yet".
- **Export as a mod…** (was Export Fabric mod jar…): one row a mod loader of the mod's loaders. A NeoForge file holds the same blocks, items, mobs, pictures and rules as the Fabric one, byte for byte, with MCSuperMods' runtime (and GeckoLib, when mobs need it) inside, so "Players need NeoForge only: the file holds the rest." Nothing is left out of a NeoForge file. A mod made for one loader keeps its file name; one made for both gets `<mod id>-<version>+fabric.jar` and `+neoforge.jar`.
- **Play, Reload, Restart, Measure in Minecraft and Test in Minecraft on NeoForge**: on the mod's first loader, in the test instance **MCSuperMods Test NeoForge (<version>)** in Prism Launcher. **Play on NeoForge** (or **Play on Fabric**) in the Play menu for a mod made for both. Test in Minecraft can use the official launcher through NeoForge's own installer, downloaded once and checked; MultiMC and PolyMC are refused in words while their lists lack MCSuperMods' NeoForge build, and a Fabric instance or a CurseForge profile is refused for a NeoForge mod.
- **A NeoForge server** in **Play with friends**, beside the Fabric and Paper ones: NeoForge's server installer downloaded once and checked, and a start that fails or takes over five minutes stopped and said in words.
- **NeoForge modpacks**: a modpack's **Mod loader** is Fabric or NeoForge in the Modpack Studio; a NeoForge modpack builds your mods for NeoForge, asks Modrinth for NeoForge versions in **Add mod** and **Update mods**, refuses a mod of yours not made for NeoForge by name, lists no Fabric library in What players get, exports a `.mrpack` that names NeoForge and is tested in its own NeoForge instance in Prism Launcher.
- **Bring in a modpack…** takes NeoForge `.mrpack` files ("Made for Minecraft <version> with NeoForge <build>."), keeping the modpack's own NeoForge build. Quilt and Forge modpacks are still refused.
- **Publish to Modrinth**: a **NeoForge mod** way beside the Fabric one, ticked for a mod made for NeoForge, its own version in the same project with GeckoLib named where your mobs use it.
- **Brought-in NeoForge mods** get what Fabric mods get: they come in as mods made for NeoForge, play with **Play with it** in a NeoForge game, fill in **What it registers in the game** after a Play, and take **Make a changed copy for my game** with NeoForge's own files and packed jars kept exactly. **Add to my open mod** offers to add NeoForge to a mod made for Fabric only. Forge and Quilt mods say "Play runs Fabric and NeoForge mods only".
- **The guide** has a page, NeoForge mods, with lines in Playing and testing, Instances and servers, Modpacks, Bring in a pack or mod, Publish to Modrinth and Moving to a newer Minecraft; search finds it by "neoforge", "neo forge", "forge", "modpack loader", "curseforge modpack" and "make it work on neoforge".
- **The AI helper** knows a mod's loaders, the NeoForge file and Play on NeoForge.

### Changed

- **The guide** says **Export as a mod…** wherever it said Fabric mod (.jar)… or Export Fabric mod jar….

## [1.5.39] - 2026-12-16

Minecraft 1.21.11, an older version: make a mod for it, move a mod down to it and back up, and play it.

### Added

- **Minecraft 1.21.11 (older version)**: the last release of the 1.21 line, listed last in the version pickers and never chosen for you. New project from starter… makes a mod for it, and each thing it has not got is said under the picker as "<thing>: not on this older version" (Paper server plugins, Export as a Java project, GeckoLib models, Export for Bedrock, Try it's measured blocks and redstone, Put a building in my world, the World designer). It loads only when you choose it, with "Loading Minecraft 1.21.11 (older version)…" meanwhile and a failure said in words. The status bar says "For Minecraft 1.21.11 (older version)".
- **Data packs, resource packs and Fabric mods on 1.21.11**: pack formats 94.1 and 75.0, the folders and file formats 1.21.11 reads written for you, Fabric Loader 0.20.1 and Fabric API 0.141.7+1.21.11 with MCSuperMods' runtime built for it, and **Play**, **Test in Minecraft** and **Play without mods** on Java 21. Every game type plays there with the advancements and conditions 1.21.11 reads.
- **Moving a mod down to 1.21.11 and back up** through **Move to another Minecraft version…**: before the report, **What cannot come to Minecraft 1.21.11 (n)** lists each part the older version has not got, with **Show me**. Such a part stays in your mod and is left out only of what you export and play; moving back up puts it back. A setting 1.21.11 does not know is left out with a warning ("… is not on this older version of Minecraft (1.21.11), so it is left out."), a part it cannot take at all with an error ("… so this part cannot come and is left out of the mod.").
- **What 1.21.11 has not got, in words**: the newer kinds of files (dispense behaviours, trade sets, villager trades made as data, the mobs' sound sets, world clocks and the rest) say "Minecraft 1.21.11 has no …: they are new in a later version, so this one is left out of the mod."; traders and village jobs say their trades are left out; a potion says no brewing stand makes it there; Paper plugins and the Java project name the version that has them.
- **Change this mod** on a mod pinned to Modrinth lists the mod's files on a press of **List <mod>'s files from Modrinth**, checked against the pin's fingerprint.
- **The guide** has a page, Older versions of Minecraft, and search finds it by "older version", "1.21", "what cannot come" and "java 21".

### Fixed

- **New project…** is no longer found by "older Minecraft version": it makes a mod on the newest release, and the version picker is in New project from starter….

## [1.5.38] - 2026-12-15

GeckoLib models on Minecraft 26.4, on GeckoLib's own test build until it releases one.

### Added

- **GeckoLib on Minecraft 26.4**: mobs set to **Automatic (GeckoLib when present)** or **GeckoLib only** are drawn by GeckoLib in **Test in Minecraft** and the Fabric mod jar on 26.4, as on 26.3. It is GeckoLib's own test build for 26.4 (5.6-alpha-1) until GeckoLib releases one. The version picker no longer says 26.4 lacks GeckoLib models, and the mob starters draw their mobs with GeckoLib on both versions.
- **Export as a Java project** on 26.4 takes a mob set to **GeckoLib only**: such a project ejects as on 26.3, every mob drawn by GeckoLib. A 26.4 project without one still draws its mobs with a copy of the runtime's built-in renderer.

### Fixed

- **The guide** no longer says Minecraft 26.4 has no GeckoLib, on the versions page, the eject page, Entities and models, Mob behaviours, Getting started, the Creator and Templates and examples.
- **The AI helper** says when the Java project draws mobs with GeckoLib and when with MCSuperMods' own renderer.

## [1.5.37] - 2026-12-12

Modrinth modpacks and Bedrock packs brought in, a changed copy of a mod's jar for your own game, and the Java project on Minecraft 26.4.

### Added

- **Bring in a modpack…** in the Modpack Studio (also File > Bring in a modpack…, the palette, a dropped `.mrpack` and Find online's new chip **Modpacks**): a Modrinth modpack made for 26.3 or 26.4 with Fabric is reviewed as **What this modpack is made of**, its mods found on Modrinth in one question with their licences, files from GitHub or GitLab downloaded only when you press **Download them** and checked, and its settings and extras kept as they are by side. **Bring it in** makes it a modpack of yours; the kept files go into its own instance and back into the `.mrpack` when you export it, and **Bring this in** makes a pack inside one of your mods.
- **Bedrock packs brought in**: a `.mcpack`, an `.mcaddon` or a pack's folder through **Bring in a pack or mod…**, with **What this Bedrock pack is made of**: its pictures (TGA turned into PNG, flipbooks into Java's moving pictures, matched to Minecraft's own when your game is set up), its Ogg sounds and its words in Java's languages, what is left out and why, and a behaviour pack named but not brought in. **Add to my open mod** works for them too.
- **Open it in the Modpack Studio** when a modpack is given to Bring in a pack or mod.
- **CurseForge**: Bring in's card From another site says why CurseForge is not searched in the app (its rules for apps forbid keeping what is downloaded through them), and the guide explains it.
- **Make a changed copy for my game** on an add-on's page: a jar of the mod with your changes inside, its code and description exactly as they were, with **Play with it**, **Put it in my game…** (the mod's own file moved aside), **Put the original back**, and **Save it as a file…** only when the mod's licence allows it.
- **Export as a Java project** on Minecraft 26.4, from one generator shared with 26.3; mobs are drawn by a copy of the runtime's built-in renderer while 26.4 has no GeckoLib.
- **The guide** has Bedrock packs, A changed copy for my game and Bring in a modpack, three new checks in Checking Bring in a pack or mod, Mobs without GeckoLib on the eject page, and the limits: names with `/` back from Bedrock with `_` or `.`, a recipe taken out with the advancements that unlock it, a signed mod's copy unsigned, large-format (Zip64) jars refused, and Add to my open mod keeping your mod's own pack settings.
- **Search** finds them by the words people use ("import a modpack", "mrpack", "modrinth modpack", "import a bedrock pack", "import mcpack", "changed copy", "put the original back", "java project 26.4", "eject without geckolib").
- **The AI helper** knows the new doors: Bring in a modpack…, Bedrock packs, the changed copy's buttons, why CurseForge is not searched, and the Java project without GeckoLib.

### Fixed

- **The guide** says what Test in Minecraft and Reload do with a changed copy and how a changed copy is made from a mod pinned on Modrinth, that a Bedrock pack's TGA icon becomes the pack picture, that a brought-in modpack keeps its own Fabric Loader and that kept files you take out leave its instance, and that a map never carries Measure in Minecraft's pause pack; **search** finds them ("test in minecraft changed copy", "reload changed copy", "changed copy from modrinth", "modpack fabric loader").
- **Make a changed copy for my game** works for an add-on whose mod comes from Modrinth: the pinned file is downloaded on the press, checked against its SHA-512 and changed like a kept copy.
- **An exported modpack** asks for the pack's own Fabric Loader where it is not older than the one MCSuperMods uses for that Minecraft, and says so when it is older; files a modpack no longer keeps leave its instance, unless you changed them.
- **A Bedrock pack's TGA icon** becomes the mod's picture, and **Open it in the Modpack Studio** opens the modpack you chose without asking for it again.
- **Export as a Map** leaves out the pause pack a crash during **Measure in Minecraft** could leave in a world.
- **Test in Minecraft** with an add-on that plays with its changed copy installs that copy in place of the mod, and Reload waits for the next Play instead of laying the add-on's files over the copy.
- **The guide** no longer says Minecraft 26.4 has no Java project, on the versions page, the eject page, Getting started and the pages that named 26.3 only.
- **Bring in a pack or mod from a file…** says it takes a Bedrock pack too.

## [1.5.36] - 2026-12-12

Going back in your mod's history, comparing with any point, Git in the timeline, and a guide page for each of the new tools; pictures that showed blank now show.

### Added

- **Export for Bedrock in the guide.** A page of its own: what goes to Bedrock and what stays on Java, and why, the On Bedrock tab, the version number, UUIDs, names on Bedrock, the Bedrock version, how to put the add-on in Bedrock on Windows, phones and tablets, consoles and a server, and the limits; with **Checking Export for Bedrock**, the steps to try the sample add-on in Bedrock yourself.
- **Search** finds Export for Bedrock by the words people use for Bedrock and its devices ("bedrock edition", "pocket edition", "mcaddon", "mcpack", "xbox", "playstation", "tablet", "will my mod work on bedrock").
- **Bring in a pack or mod in the guide.** A page of its own: the four ways in (a file or folder, your game, Modrinth, another site), the review, what becomes what, files kept as they are, packs for other versions, Add to my open mod, **What this mod does** with what runs when, a mod's card and its code named in words, what a mod registers after a Play, changing a mod through an add-on, licences and credit, exports and the limits; with **Checking Bring in a pack or mod**, seven steps to try with real packs and mods.
- **Search** finds Bring in a pack or mod and What this mod does by the words people use ("import a data pack", "open a resource pack", "edit a mod", "change a mod's texture", "download from modrinth", "mod overview", "what runs every tick in my mod", "mixins").
- **Publish to Modrinth in the guide.** A page of its own: your Modrinth token, where it goes, what players get (the Fabric mod, the data pack, the resource pack, the Paper plugin), the page, pictures from Try it, your things and Play, the version and What changed, the checks, What will be sent, after publishing, Modrinth's rules in words and the limits; with **Checking Publish to Modrinth**, your first real publish step by step and what to look at on Modrinth.
- **Search** finds Publish to Modrinth and your Modrinth token by the words people use ("publish my mod", "upload to modrinth", "put my mod on modrinth", "new version on modrinth", "modrinth gallery", "modrinth token", "personal access token").
- **Go back to a point.** In File > **History…**, **Go back to this point** makes your mod as it was then, its things, pictures, sounds, settings and Minecraft version, as one step: what you had is kept as a point first, the mod is left unsaved, and Undo brings it all back. **Bring back one thing** brings back one thing, picture or sound from a point, also as one step.
- **Compare with now** and **Compare with…** set a point beside your mod or beside another point: what was added, changed, renamed and removed, in words with counts, and each changed thing drawn twice with its own live view (the preview, the world map, the picture, Play for a sound, or the file's changes).
- **Git in the timeline.** When your mod's folder is in a Git repository, its commits that changed the mod show as **From Git** rows among the points, and Compare works on them; MCSuperMods only reads the repository and never changes it. **Show Git's history** turns them off.
- **Settings > History** says what your mod's history takes, sets the most it may keep (250 MB, 1 GB, 4 GB or no limit), shows which old points would go before **Make it smaller** removes them, and has **Turn history off for this mod**. Old points are thinned out by themselves after a save; named points stay.
- **Project history in the guide.** A page of its own: what a point holds, the points made by themselves, named points, the timeline, compare, going back, bringing one thing back, Git, keeping it small, where it is kept and the limits.
- **Search** finds History, Save a point… and Compare with a point… by the words people use ("undo yesterday", "go back to before", "restore my mod", "older version of my mod", "roll back my mod", "compare with yesterday", "changes since yesterday", "history too big").
- **Will it slow the game? in the guide.** A page of its own: how often each function can run, every finding and what to do about it, Light, Busy and Heavy as MCSuperMods' estimate (never a time), Run it for ten seconds, the three Fix its, the warnings in Things to fix, Measure in Minecraft through Play and the commands to type without it, and the limits.
- **Search** finds Will it slow the game? and Run it for ten seconds by the words makers use for a slow data pack ("lag", "laggy data pack", "is my data pack slow", "my mod lags", "measure lag", "server tps", "benchmark my functions").
- **The AI helper** can read Will it slow the game?'s levels and findings of your mod, or of one function, with their lines, to explain them or suggest a lighter version. It never runs the check or the game and never gives times in milliseconds.

### Fixed

- **Publish to Modrinth** now shows the pictures you choose for the icon and the gallery, with their size in pixels; they were blank.
- **What this mod does** opens again: bringing in a pack, or opening the page from the palette or the element list, left the window blank.
- The pack picture in Pack settings, the pictures in **Before and after** when moving to a newer Minecraft, and the pictures on the **On Bedrock** tab show again; they were blank.

## [1.5.35] - 2026-12-11

Will it slow the game?, changing someone else's mod, your mod's history and safer publishing.

### Added

- **Will it slow the game?** A page (palette, What this mod does) that reads your functions and says which run every tick, the heaviest, and what could be lighter, with **Fix it** for three safe rewrites (one undo step each); a **How heavy it is** line under the Function editor; **Run it for ten seconds** in the preview, in an empty world, a busy one or your Try it area; and **Measure in Minecraft**, the game's own numbers with your mod running in Play. Heavy functions also show in Things to fix.
- **Change this mod.** On a brought-in mod's page: an add-on beside the mod, never changing its file, with **Change this in <mod>**, **Compare with <mod>'s** and **Put <mod>'s back**; Play puts the mod in with your changes above it.
- **History.** File > **History…** (also the status bar and the palette) lists every point your mod was saved at, by day, with what changed since the point before, **Save a point…** and **Name it**.
- **Publishing checks.** Publish to Modrinth asks whether AI made a large part of the mod, asks for the author's permission for brought-in files whose licence does not let them be shared, and refuses pictures made with Make with AI as the icon or in the gallery, as Modrinth's rules ask.
- **Bedrock in plain words.** Export for Bedrock's problems and the reasons things are left out read in plain sentences, and the AI helper can say what Bedrock gets of your mod.

## [1.5.34] - 2026-12-11

Everything 1.5.33 was to carry (its tag has no release: its Windows build stopped on a test reading a document with Windows line ends), and more of seeing what a mod does, Bedrock and publishing.

### Added

- **What runs when.** What this mod does lists a mod's functions by what starts them (when the world loads, every tick, when a player earns an advancement, an enchantment, a dialog button, a command block, later, another function), with loops marked, the functions nothing starts, **Open** and **Run in Try it**.
- **A mod's card and code.** For a mod brought in whole: **About this mod** (its description, authors, licence, links and what it needs, with **Find on Modrinth**), **Its blocks, items and mobs** with what each of its files says, and **Its code** named in words (where it starts, what of Minecraft its Mixins change), never decompiled.
- **On Bedrock.** A Studio's preview has **In Java** and **On Bedrock** for everything that goes to Bedrock: whether it goes, goes with changes or is left out and why, and what Bedrock gets drawn in the kind's own view.
- **Publish to Modrinth.** File > Export > **Publish to Modrinth…** (also the palette and the Fabric jar dialog) puts your mod on Modrinth as a new project or a new version, step by step, and shows exactly what will be sent before anything is; Settings > **Your Modrinth token** saves, checks or forgets the token. **Fill it in for me** drafts the page's description from What this mod does and the version's changes from the project's history.
- **Licences in plain words.** A brought-in pack or mod's licence says in one sentence what you may do with it, the export dialogs say when its licence asks something of you before you share (naming its author, the same licence, not for money), and the pack settings' **Credit** lists where brought-in files came from.

### Fixed

- The AI helper's **See it** no longer shows a thing's id in its buttons' tooltips.

## [1.5.33] - 2026-12-11

The 1.5.33 tag has no release; everything below is in 1.5.34.

Change anything in Minecraft, and the first of bringing in other people's packs and mods and of Bedrock. Any of Minecraft's own files that a pack can change (pictures, sounds and music, words in every language, recipes, drops, tags, buildings and the rest) can be your own thing's start, or changed so the game uses yours. MCSuperMods reads them from your own game when you ask, one file at a time, and ships none.

### Added

- **Change something in Minecraft.** One picker of Minecraft's own files from your game, in groups of plain words (Pictures, Sounds and music, Words, Crafting and smelting, Drops and chests, Lists of things, Buildings, World generation and more), with names in words, small pictures, a search, and the file's live view before anything is written. Home's tile **Change something in Minecraft** takes the place of **Change a Minecraft texture**; the command palette has **Change something in Minecraft…** and **Start from something in Minecraft…**.
- **Two ways in.** **Start from this…** copies a file into your mod as your own thing under a name you give; **Change this in Minecraft** changes Minecraft's own, so every world that uses your pack or mod gets yours. Each is one undo step and opens the thing in its Studio.
- **Every picture.** The texture picker offers every folder of Minecraft's pictures (sky and weather, screen effects, maps, grass and leaf colours, letters, effect icons, armour, trims, palettes, the title screen and the rest), and a changed picture keeps Minecraft's own `.png.mcmeta`, so a moving picture keeps its timing and a screen picture how it stretches.
- **Minecraft's sounds and music.** The Sounds Studio plays each of Minecraft's sounds of an event, with **Replace with my sound…**, **Add my sound…**, **Leave it out**, **Keep Minecraft's** and the subtitle in words. Minecraft's sound files are never copied into your mod.
- **Minecraft's words in every language.** **Minecraft's lines** in the Language Studio lists every line of the chosen language, searchable, with **Put Minecraft's back** per line; your change holds only the lines you changed, and **How it looks** draws a changed line in the game's own font beside Minecraft's. The title screen's splash lines open as a list, drawn as the title screen draws them.
- **Changes shown as changes.** Your changes sit under **Changes to Minecraft** (and **Adds to Minecraft's**) in the element list, are marked in the pictures list and My things, and show **This changes Minecraft itself** above their Studio with **Compare with Minecraft's** and **Put Minecraft's back**. Compare draws both side by side in the kind's own view: two pictures, two crafting pictures, Roll it on both loot tables, two advancement trees, both lists of a tag, two buildings that turn together and the live world map. The Fabric jar dialog says how many of Minecraft's files the mod changes, and Things to fix says when a change changes nothing, adds a file this Minecraft does not have, shapes only new land or takes entries out of a list.
- **Tags and taking things out.** The Tag Studio shows Minecraft's entries of a tag you change, each with **Take out** and **Put back**, and says what taking one out does to other mods' entries. A recipe, an advancement or a loot table can be taken out of the game (**Take it out of the game…**): a recipe goes with the advancement that unlocks it, an advancement with what follows it on its tree.
- **Buildings and worlds.** Minecraft's buildings open in the Structure Studio, and a changed world generation or dimension opens on the live world map with **Compare with vanilla** on.
- **The AI helper** can start from or change one of Minecraft's own files when you ask (a picture, a recipe, a tag, words, a sound); it waits in the tray like any proposal, and Undo takes it back.
- **Search** finds what you want to change in the game ("change a minecraft sound", "change minecraft's words", "remove a vanilla recipe"), and, with your Minecraft folder set up, Minecraft's own pictures, sounds, words, recipes, drops, tags and buildings by name; choosing one opens the picker on it.
- **The guide** has **Change anything in Minecraft**: the picker, both ways in, what each group opens, how each change reaches the game, Compare and Put back, taking things out, moving versions, exports, sharing copies of Minecraft's files, and the limits.
- **Bring in a pack or mod.** Home's tile **Bring in a pack or mod** (and File > Bring in a pack or mod…) reads a resource pack, data pack or Fabric mod from a file or folder, **From my game**, **Find online** or **From another site**, shows what it holds and its licence, and makes it a mod of your own you can change, or adds it to your open mod; **Make it editable**, **Put the original back** and **Where did this come from?** follow it.
- **What this mod does.** A page of what a mod adds and changes (blocks and items, changes to Minecraft and to other mods, recipes, world generation, looks, what was kept as it is and its credits), from the element list, My things and the palette; a brought-in mod opens on it, and after a Play it lists what each mod registered in the game.
- **Export for Bedrock.** File > Export > **Export for Bedrock…** (also the toolbar, the palette and Home's mod card) writes a Bedrock add-on of what Bedrock can take: pictures, words, sounds, recipes, loot tables, functions and buildings, with the card **What Bedrock gets**, **Left out** with Show, and More options for the layout and version. Mobs, scripts and Fabric-only things stay out, by name.
- **A recipe's live view.** Every recipe type the version has is drawn with its result and item pictures, and follows your edits.
- **Take a picture** in Try it (key K) keeps a picture of your mod for later.

### Changed

- **Moving to another Minecraft version** lists your changed pictures and their sidecars under **Minecraft changed these too**, and offers **Start again from the new one** for a changed file: Minecraft's newer file becomes your change, with your old one beside it. Buildings are not compared on a move.
- **Exports.** A change left out of a vanilla data pack says that Minecraft's own file stays there; the Paper plugin card says that changes to Minecraft's looks and sounds need the resource pack.
- **Try it** uses your changed recipes, leaves out the recipes you took out, and names vanilla things by your changed English words.

## [1.5.32] - 2026-12-11

Minecraft 26.4 is released, and MCSuperMods follows it: new mods start on 26.4, mods on 26.3 are told it is ready, and dispensers learn what to do with your items.

### Added

- **Dispense behaviours.** New in Minecraft 26.4: what a dispenser does with an item, as data. **Add** offers seven under **Dispensers** (places the block, shoots it, drops it, fills a bucket, pours a bucket, spawns a mob, lights a fire), and the example **Sprinkler dispenser** pours out a bucket. The **Dispense behaviour** editor lists the steps the dispenser tries in order, in words, with a preview of what happens with water, lava, a chest, TNT, a mob or a block in front. An item picks one in **When a dispenser uses it**, under the Item editor's **More options**.
- **Dispensers in Try it.** On 26.4 a powered dispenser plays the behaviour of the item it holds: it drops it, shoots arrows, places its block, lights a fire or TNT, fills and empties water and lava buckets, fills a bottle or puts the item into a chest in front, and says the rest once.

### Changed

- **Minecraft 26.4 is the release.** MCSuperMods' 26.4 follows Minecraft 26.4 as released on 8 December 2026, no longer its test version: the snapshot badge goes, packs carry the data pack format 129 and the resource pack format 104, and the mod jar needs Fabric API 0.169.3 for 26.4. A mod made on the test version follows without a move.
- **New mods start on 26.4.** The version picker says under it what the chosen version does not have yet: on 26.4, Paper server plugins, Java projects and GeckoLib models, which need 26.3 for now. **Export as a Java project…** and **Export as a Paper plugin…** on 26.4 say which version to move back to.
- **26.3 mods are told that 26.4 is ready**, in Things to fix and the status bar; **See what changes** shows the report and **Move my mod to Minecraft 26.4** moves it. A dispense behaviour moved back to 26.3 says that version does not have it.
- **The vehicles' Fire key is B**, on both versions: Minecraft 26.4 uses R to repeat a recipe or trade.
- **Measured again on the release.** Try it's blocks, sounds and redstone, the live world map, the World designer, Copy a building, Convert a world and the controls use facts measured on Minecraft 26.4 itself; fire now sounds like fire.
- **Update mods** in a modpack asks Modrinth about all the pack's mods at once.
- **Search** finds dispense behaviours by name and by what a dispenser does, and "update my mod" or "minecraft 26.4" finds **Move to another Minecraft version…** ahead of the app's own updates.
- **The guide** has **Dispense behaviours** (Adding to vanilla) and a **Minecraft 26.4** section in Moving to a newer Minecraft, with what waits and why, and no longer speaks of the 26.4 snapshot; **Playing and testing your mod** is the page's new title.
- **The AI helper** knows dispense behaviours, where new mods start and what 26.4 does not have yet.
- **Early parts of the next batches.** Some of changing Minecraft's own files (its sounds, taking a recipe or loot table out of the game, before and after views, and the AI helper starting from one of Minecraft's files) is already in the app, and your mod's history now keeps a point after each save and before big changes; the rest of these, a timeline to go back, and bringing in a pack or mod arrive in later versions.

## [1.5.31] - 2026-12-10

Plain everywhere: the editors that still showed ids and raw keys now speak in words, with the ids waiting under **More options**. **Add** asks only for a name, things without an editor of their own read in words, wolves get their own sounds back, and a mod's cauldron shows its liquid's colour.

### Added

- **Wolf sounds.** A wolf's barks, growls and whines are a set of their own again, as a cat's, pig's, cow's and chicken's are: the template **Wolf sounds**, the example **Wolf sound variant** (it growls like the angry wolf and whines like the sad one) and **Wolf sounds** in the list. Its preview has **Play** for each of the seven sounds, grown-up and pup. Search finds it by "wolf sounds" and "wolf bark".
- **A cauldron in its liquid's colour.** A mod's cauldron of a coloured liquid now shows the liquid in the liquid's colour at every level, in the mod and in the Java project, as a water cauldron shows its water.

### Changed

- **Add asks only for a name.** **Add to your mod** asks for a name in words ("Ruby block"); the id is made from it, and numbered when your mod already has one (`ruby_block_2`). The namespace, the id and "Creates …" are under the dialog's **More options**, where a new namespace says "This adds a new part to your mod." The name you type is also the name players see. Dialogs now open at three widths.
- **The worldgen editors in plain words.** The Biome, Placed feature, Tree and Dimension type editors start with **On the map** (See it on the map, Walk in it), then the parts most people change; Carvers, Decorators and Spawning show what they are for, with their settings under **More options**. Mobs, features and blocks show by name, their ids under **More options**, and the three editors open faster.
- **Recipes, tags, names and pack settings in plain words.** A recipe shows its **Crafting grid** (or **Ingredients**, or **Cooking**) and **Result**, with the **Recipe book** under More options. A tag shows **What is in it** by name with pictures, beside **Everything in it**. Names and translations shows **Names in English (US)**, each line by the thing it names ("Ruby, an item"). Pack settings shows **About the pack** and "Made for Minecraft 26.3.", with the formats and the raw file under More options.
- **Structures and template pools in plain words.** A structure shows its chests and containers, command blocks, redstone and processor view first; **What it is made of** and **Jigsaw blocks** show what they are for, with the rest under More options. A pool shows **See it assembled** first; **When nothing fits**, **Pieces**, **Connections** and **Used by** wait under their More options.
- **One Every setting.** The Recipe, Structure and Template pool editors lost their own switch: the shared **Every setting** below every editor shows the whole form.
- **Things without an editor speak in words.** An advancement, a loot table, a damage type and every other kind without an editor of its own label its fields in words ("Minimum inclusive"), read its choices as words, help with Minecraft's own description of each field, and show a thing a field names by name, with its id in that field's **More options**. A part kept as text says "This part is changed as raw text, under More options." Inside More options and in Every setting the fields keep their keys.
- **The Rule book and the Script Studio in words.** A **Run a command** step says what the command does ("run a command that moves the chosen mobs and things to whoever runs it"); the command line is in the step's editor and under the card's More options. The Script Studio's heading is the script's name, "Your own code, run in the game.", and its summary reads "When: Block interact" and "Action: Glow".
- **Messages without paths.** The lines after an export, an install, Test in Minecraft and a modpack export say what was done without the file's path, with **Show in folder** where a file was written, and say "Fabric's mod library" for Fabric API.
- **Vanilla block rules by name.** The preview of vanilla block rules names blocks, tools, drops and sounds in words ("Drops Moss Carpet once.").
- **Set up Minecraft folder** opens Settings at **Vanilla assets**, and "Loading the test area…" sits on its own background.
- **Bigger targets.** Small checkboxes, selects and buttons in the Block, Item and Mob editors, the preview, Home and the Game Studio are at least 24 pixels high; My things shows a cut name in full when you point at it, and the Block editor's see-through texture warning is in words.
- **Search finds the page.** "how do rules work", "tp to spawn", "how do I make a game" and "how do I make a machine" open the right page first; "add a block by name" and "every setting" find the guide's new sections.
- **The guide** says all of this: **Plain words and More options** has **Every setting**, **Add a block, an item or anything else by name**, **Every editor in plain words** and **Things without an editor of their own**; the Worldgen, Structures, Rules, Scripting, Fluids, Templates and Adding to vanilla pages follow.
- **The AI helper** knows that Add asks just a name and that kinds without an editor show their keys as words, and it can make wolf sound variants.

### Fixed

- The live world map redraws an edit promptly again: Home's world pictures stopped being made after you opened a mod, instead of running on for seconds.

## [1.5.30] - 2026-12-10

Try it comes much closer to the game: Minecraft's blocks take their real shapes, screens work, mobs follow their goals and can be hurt, light and night are drawn, Minecraft's sounds play, portals take you somewhere, and From my world reads any dimension of a save. In its Redstone group you hang and turn item frames by hand, and sculk sensors hear you, mobs and things as in the game.

### Added

- **Moving like the game.** Minecraft's blocks stop and hold you in their real shapes (stairs, slabs, carpets, fences and the rest, measured on the game for both versions); ice slides, slime and honey slow you, soul sand slows you. Sprint with R held or W twice, sneaking stops you at an edge, and you swim in water and lava, all about right.
- **Screens that work.** Your containers, bags and machines, and Minecraft's chest, barrel, hopper, dispenser, dropper, crafting table, furnace, smoker and blast furnace, move items by click, right click and Shift and click and keep them. Furnaces and machines cook with fuel over the recipe's time; a crafting table uses your recipes first, then Minecraft's (read from your game once). The **Mock-up** label stays only on merchants and the sign screen.
- **Mobs that follow their goals and can be hurt.** Mobs wander, look at you, follow you for their items, run away or chase you, about right, and their plate says what they do ("chases you, about right"). A hit deals what you hold, shows the mob's health ("14 of 20") and kills it at 0, and **What happened** lists what it would drop.
- **Light and night.** The **Light and night** switch draws light from lamps and the sky and darkens the area at night; the side panel says "Light here: 12 from blocks, 15 from the sky".
- **Minecraft's sounds.** With your Minecraft folder set up, blocks, steps, doors, containers and mobs make Minecraft's own sounds; the **Sounds** switch turns them off.
- **Portals take you there.** Light your portal's frame with its igniter, stand in it, and you arrive in a window of its dimension; **Back** brings you home.
- **From my world** reads the Nether, the End and a save's own dimensions, starts from **Where I last stood**, and brings chests' items, signs, banners, command blocks, item frames and your own mobs along.
- **Saplings grow into trees** with **Grow**, about right. Animated textures play and large pictures keep their size. The off hand (F swaps) and four armour slots run your held and worn items' events.
- **Software drawing.** When the graphics card is blocked, Try it and every preview offer **Use software drawing**; Settings → Looks has **Draw without the graphics card**. It is slower and never turns on by itself.
- **Item frames by hand.** Hang an **Item Frame** or a **Glow Item Frame** from the picker's **Redstone** group on a block, put the item you hold in, turn it an eighth of a turn a click and take it out, with the game's sounds. A comparator reading the frame through its block gives the turn plus one, one game tick after the click. A frame whose block goes stays up until its next check, up to five seconds later, then falls ("Nothing holds it up any more, so it falls."). On a block with a use of its own, sneak to hang a frame, as in the game. Where a frame may hang and when it falls are measured on Minecraft for both versions.
- **Sculk sensors that hear everything.** They hear your footsteps, landings and swimming (not while you sneak, and not when a command moves you), mobs walking, hurt and dying, items and arrows landing, chests, barrels and shulker boxes opened and closed, a bottle drunk, cake eaten, a bucket poured, a spawn egg used, item frames, TNT and lightning, with the game's distances and delays. Wool on the line stops a sound and walking on wool is not heard; an amethyst block beside a sensor rings on; a calibrated sensor hears only the frequency at its back. **What happened** says what each sensor heard ("The sculk sensor hears footsteps (strength 9)."), **Signal strength** shows the frequency it last heard in teal, and a comparator beside it reads that frequency while it is on.
- Search finds all this by words such as "footsteps", "sprint", "off hand", "armour slots", "mob health", "animated texture", "where I stood", "software drawing" and "graphics card"; the Try it guide page has a section for each.
- **The smaller fixes.** Torches, lanterns, vines, plants, rails, buttons and levers drop when the block holding them goes; scaffolding holds you and falls when nothing holds it within six blocks; doors age both halves together; opening a door, trapdoor or gate shows in **What happened**; the picker finds any Minecraft block.
- The guide's Redstone page has **Item frames by hand** and **What a sculk sensor hears**, and Try it's Limits say what stays only in the game (a creative player's hand, sculk shriekers, catalysts and the warden). Search finds them by "item frame", "turn item frame", "glow item frame", "sculk sensor", "vibration", "calibrated sculk sensor", "amethyst resonance", "footsteps sculk" and "sneak sculk".
- **The AI helper** knows that item frames are hung and turned by hand in Try it and that sculk sensors hear players and mobs, not a sneaking player.

## [1.5.29] - 2026-12-09

Rules on a Paper server: your game's rules now run on Paper servers, and some play from the data pack alone. Copy a building brings any building in from a schematic, a world, a 3D model or photos, and Convert a world turns worlds between Java and Bedrock.

### Added

- **Rules run on a Paper server.** **Export as a Paper plugin** carries your rules about players, the world, any block, item or mob, your commands and your games. The card **What your server gets** has a new part, **Your rules**: every rule with what your server does with it ("Runs on your server", "Plays from the data pack, even without the plugin" or "Left out on your server" with the reason), and a count above them. A plugin that runs a rule's script carries the script engine with its licence.
- **Rules from the data pack alone.** Rules made only of commands on your game's moments, and on a player joining, dying, respawning or every few seconds, play from the data pack: on any server, in a Map, and on Paper even without the plugin.
- **Your own scripts on Paper.** A script of your own goes into a Paper plugin when it uses only what a Paper server has. The Script Studio says so under **More options** ("On a Paper server: runs." or what it uses that a server lacks).
- **What this becomes** in the Rule book says for each rule "On a Paper server: …" and "In a data pack or a Map: …".
- Search finds all this by "rules on paper", "paper rules", "server rules" and "rules without mods"; the guide has **Rules on a Paper server** and **Your own scripts on Paper** on the Paper servers page and **Where rules run** on the Rules page.
- **Copy a building.** **File**, **Copy a building…** (also a tile on Home under Worlds, the palette and search) opens one dialog with four cards. **From a file** reads Litematica (`.litematic`), WorldEdit (`.schem`, `.schematic`), Minecraft's structure files (`.nbt`) and Bedrock's `.mcstructure`. **From one of my worlds** copies a box out of one of your worlds or a server's world folder, around a spot or between two corners, over a map of the land seen from above, with **Where I stood when the game last saved** and, while Play has the world open, **Where I am standing now**. **From a 3D model** turns glTF, OBJ, STL and Blockbench models into blocks at the size you choose, hollow or solid, matched to Minecraft's own colours. **From photos** gives a rough building (shape, size, roof and colours, not its details) from a plan you fix by hand beside the photos; **Read my photos** has the AI helper fill the plan in with your own key.
- **Check it before it is added.** Every copy ends on one step with the building drawn whole: **Turn**, **Mirror**, **Trim empty edges**, **Move the spot**, and **Blocks that change**, every block this Minecraft lacks with what is used instead and why, and **Use instead…** to pick another. **Add to project** adds it in one step that Undo takes back.
- **Buildings of any size.** A building is split into pieces of at most 32 blocks a side, folded under it in My things, each an ordinary structure. The **Building Studio** shows the whole building, **Where it came from** with **Make it again**, **Blocks that change**, **Walk in it**, and **Export this building…** as one WorldEdit schematic, one Litematica schematic, its pieces as structure files, or a Bedrock structure. Try it's **One of my buildings** lists buildings too.
- **Put it in my world.** From the Building Studio: pick a world, a spot and a turn, see the land around the spot with the building in it, and **Show what it replaces**. **In the game** asks Play's game to build it, or gives the line to type in any other world (every exported building has `build/` functions, so it needs no mod). **Straight into the save**, only with Minecraft closed, backs the world up first and offers **Take it back out**.
- The guide has **Copy a building** and **Checking Copy a building** (the steps to try with your own photos, Litematica, WorldEdit and a world); search finds Copy a building by "copy a building", "litematica", "worldedit", "mcedit", "import a build", "copy from my world", "paste build", "voxel", "photo of a building" and "put it in my world".
- **Convert a world.** **File**, **Convert a world…** (also Home's tile, Play's menu, the palette and search) turns a Java world into a Bedrock one, a Bedrock world (one of Bedrock's own worlds on Windows, a world folder or a `.mcworld` file) into a Java one, and a Java world into an older or newer Java version, 26.4 included (through 26.3, with what that costs said first). Before **Convert**, **What will not come along** lists what this world loses, with counts, and a server's world asks **Which player is you?**. While it runs, the steps fill in with a **Still working** sign, and **Cancel** leaves nothing behind. Afterwards the report shows the counts before and after, the blocks that became others and what was left out, and is saved beside the new world as `MSM conversion report.txt`. Your world is backed up first and never changed.
- The guide has **Convert a world** (what converts, that mobs are left behind, also when a Java world goes back a version, Java 26.4, the converter Chunker and its licence, backups, a building for Bedrock, and every limit) and **Checking Convert a world** (eight steps to try on your own computer, in Bedrock on Windows and on a phone); search finds Convert a world by "convert a world", "java to bedrock", "bedrock to java", "world converter", "mcworld", "chunker", "downgrade world", "upgrade world" and "old world".

### Changed

- **A rule that cannot run on a server no longer stops the plugin.** A rule about your own blocks, items or mobs, or one that shows something on the screen or plays an animation, is left out with a warning and named on the card and in the Test and share row ("Works on Paper servers, but one rule is left out: …"); the plugin is still made. The old sentence "Rules do not run on a Paper server yet" is gone.
- **Exporting a data pack** counts the rules that play from it and the ones that need MSM's Fabric mod.
- **The AI helper** knows that rules run on Paper servers and which play from a data pack alone.
- Mods on Fabric run their rules exactly as before.

### Fixed

- **Pictures you give the AI helper reach it.** Screenshots and pictures sent with a message, plugins' skills, and **Read my photos** in Copy a building were left behind on the way to the helper, so it never saw them and never offered its plan of a building.

## [1.5.28] - 2026-12-08

Redstone that behaves more like Minecraft's: pistons that carry slime and honey, flying machines, flowing water and lava, things on plates and sculk sensors.

### Added

- **Four new contraptions in the Redstone showroom.** **Flying machine**: play its note block and two sticky pistons, two slime blocks and two observers carry it along until it meets an obsidian wall. **Slime door**: a sticky piston pushes slime blocks and the planks stuck to them close a doorway. **Twelve and no more**: one lever, two pistons; the row of 12 moves, the row of 13 does not. **Powered from above**: a piston that only the space above it powers waits until a block next to it changes. Search finds them by "flying machine", "slime door", "push limit" and "quasi connectivity".
- **Water and lava flow.** Water and lava poured in Try it from Minecraft's buckets, and those in a building under **Run its redstone**, spread, fall and go again as in the game, at the game's speed, and wash away dust, torches and other parts in their way. Seas and lakes stay still: the land of a ground, and the land **My world generation** fills in stage by stage, is not a change, so its water does not start to flow.
- **Things in the redstone.** Items and arrows fall onto pressure plates, an arrow holds a wooden button down and gives a target block its signal, a minecart powers a detector rail, lit TNT explodes when its fuse runs out, a lightning bolt powers a lightning rod (the **Lightning** tool too), and a killed mob's body presses a plate. Try it draws them.
- **Sculk sensors** hear blocks placed and broken, levers, pistons, note blocks, doors and trapdoors, with the game's delay for the distance; wool stops the sound, and a calibrated sensor listens for what its back input picks.
- **Item frames and comparators.** A comparator reads an item frame through the block it hangs on, by how far its item is turned, in Try it and under **Run its redstone**. Frames in Minecraft's buildings and in your mod's own buildings are hung and read, turned or mirrored with the building too, and Try it draws them.
- **Plugin API 1.42.0**: the facts behind all of this (which blocks a piston pushes, breaks or cannot move, what sticks, power from above for droppers and dispensers, the water, lava, things and sculk numbers), measured on both versions of Minecraft.
- **Plugin API 1.43.0**: thirteen more command forms on both versions, the groundwork for rules that run on a Paper server. Mods on Fabric run their rules as before.

### Changed

- **Pistons move every block as Minecraft does.** Which blocks a piston pushes, breaks or cannot move now follows the game for every block of both versions, your own blocks included. A sign or banner on the face a piston pushes stops it.
- **Droppers and dispensers are powered from above** as pistons are, and act on it when a block next to them changes.
- **Commands act one at a time.** Several commands typed in Try it, or run from one function or command block chain in the same tick, now each change their blocks and wake the blocks around them before the next one runs, as in the game; a `/fill` still acts as one command.
- **Try it and Run its redstone say more.** Pointing at a piston says what its push would carry ("carries 3 blocks") or why it cannot move; a piston, dropper or dispenser that only the space above powers says "powered from the block above it"; a slime or honey block says it takes the blocks touching it along. A push or flow that reaches the edge of the area reads "Keeps going in Minecraft". On 26.3, a part put down on a honey block says it cannot stand there.
- **Redstone in this building** says when a piston, dropper or dispenser is powered from the block above it, and which blocks each slime or honey block carries.
- **The AI helper** knows about sticky pistons, the push limit, power from above, flowing water and lava, things and sculk sensors.

## [1.5.27] - 2026-12-08

A tidier, easier-to-read app.

### Added

- **Home's stage.** With no mod open, Home's header plays the Featured cards' clips one after another on a large picture, with **Make this** over it and five small pictures underneath to pick one. It stays still while you point at it, and shows a still picture when clips are off.
- **The Learn row.** **Redstone showroom** and **Your first mod** are two wide cards with a picture each.
- **Bigger, Smaller and Normal size in the command palette.** The same as **View > Bigger**, **Smaller** and **Normal size**.
- **Skip to the editor.** The first press of Tab jumps past the list of things straight to the editor, and the list itself is one Tab stop you move along with the arrow keys.
- **Show ids and files** in the **Problems** tab shows each problem's id, file and place; without it, problems are in plain words.

### Changed

- **Home's rows show whole cards.** Every row shows as many whole cards as fit the window and never scrolls sideways; **Show all** at the end of the row's heading shows the rest. The Make tiles are picture cards, and every card's sentence fits on two lines.
- **Card pictures tell things apart.** No two cards on one screen show the same picture any more, and blocks are drawn as small cubes rather than flat squares, on Home, in New project, in the Creator and in the game type picker.
- **New project, Examples and Add element** open as large windows with rows of whole cards; Examples and Add element name things in words and keep ids and file paths under **More options**.
- **The Creator** shows each kind of thing to make as a card with a picture, and its questions sit in a wider column beside the preview.
- **Settings is a list of pages.** Game locations, Vanilla assets, Updates, Looks, Showcase, Pictures, Search, World backups, the AI helper, AI pictures and Plugins are listed down the left; one page shows at a time.
- **One count of things to fix.** The status bar, **Things to fix** and the **Problems** tab count the same things, errors and warnings, with tips counted apart as **Tips (n)**. With nothing to fix the status bar says **Nothing to fix** and the band at the bottom goes away.
- **The editor's header.** The buttons read **Hide preview**, **Show preview** and **Ask about this**. While the preview is beside the form there is no second **Preview** tab on the right. The form is at most about 880 pixels wide and the preview takes the rest; a preview with nothing to show stays narrow.
- **Plain words in the Studios.** Recipes name their ingredients ("Gold nugget", "Any planks") and say "Pick what goes in each square."; a recipe's and a mob's **Category** and an item's **Rarity** (**Common (the usual)**, **Uncommon**, **Rare**, **Epic**) are in words; a structure's blocks are named. The ids are under **More options**.
- **The World designer** has one map and no preview beside it, its name is changed with **Rename…** like everything else, and each group's **Where it goes** lines are under its **More options**.
- **The game type picker** says once per section whether the games play without mods; a card shows its kind and players on one line, and says **Needs MSM's mod** only where it does.
- **Search** opens as a large window with a picture on every line, and a result for a flow shows that flow's own picture.
- **Try it's block picker** is a sheet along the left of the scene, and the side panel is wider.
- **The Modpack Studio** with no modpack offers one large **Make a modpack** button.
- **Easier to read everywhere.** Text is at least 12 pixels, small buttons are bigger, colours have more contrast (in the light look too), dialogs come in three sizes, long names wrap instead of being cut, and the keyboard always shows where it is with a clear outline. With **reduce motion** turned on in your system, nothing slides or moves.
- **Try it's pistons** act as in Minecraft in two more ways: a piston is also powered through the block above it, and a slime or honey block moves the blocks stuck to it, up to twelve in all. A lever or dust on a moved block drops off.
- **Cards keep one height.** On computers with a wider system font, **Make this** and **See the example** stay on one line, and **See the example** is shortened rather than making the card taller.

## [1.5.26] - 2026-12-07

World designer part 2.

### Added

- **Size of everything.** **Settings > Looks** has **Size of everything**: **Automatic** fits the app to your screen, a little bigger on wide screens, or pick a size from 90 % to 150 %. **View > Bigger**, **Smaller** and **Normal size** (Ctrl/Cmd and +, - or 0) change it too, and the app remembers it.
- **The Nether and the End in a world of your own.** The World designer's map has **Overworld**, **The Nether** and **The End**. A design can keep Minecraft's Nether, give it your own mix of the five Nether biomes, or make an **MCSuperMods Nether** with sliders for how open it is, the lava sea, the roof, the rock and the size of its biomes. The End can be **An End of my own**, with more or less land on the outer islands and your choice of outer biomes; the middle island and the dragon fight stay Minecraft's. **Walk in it** walks in the Nether or End you made. An MCSuperMods Nether gives each biome its own floor: nylium in the crimson and warped forests, soul sand and soul soil in the soul sand valley, basalt and blackstone in the basalt deltas, so fungi and soul fire can grow there. An MCSuperMods Nether draws on the map without the Minecraft folder.
- **Carved caves on the map.** The **Side cut** and Try it's **My world generation** now draw the caves and ravines that carvers cut, about right: the right amount and size, though the game carves them in other places. A **Carved caves** switch under the cut turns them off and on, and a carver shows a side cut of a world that uses it. The World designer's Side cut carves with your project's own carver files too, and when it carves nothing it says why and which files are missing.
- **Open any World Type in the World designer.** A World Type you made by hand, edited, or brought in from a data pack shows **Open in the World designer (nearest)**: a card finds the nearest preset, shows your map beside the design's, says how much stays the same and what changes, and only then makes the design. **Undo** puts your files back.
- **A Showcase card for the World designer.** Home's Featured row has a fourteenth card, **Design your own world**, with a look along a coast of Four Climes; **Make this** opens the World designer.
- **A new example, Crimson Isles**: the Islands world with a Nether of its own of crimson forest, soul sand valley and basalt deltas.

### Changed

- **Wider mountain ranges.** **How tall are the mountains** now reaches down to 60, and **How jagged** up to 16, so both change the land much more. Worlds made before keep their land.

## [1.5.25] - 2026-12-07

The client batch. 1.5.24 has a tag but no release: its Windows build stopped on a test that read source files with Windows line endings; 1.5.25 is the same with that test fixed.

### Added

- **Screens of your own.** Containers and machines can open a screen you design: the new Screen Studio draws it, and you place the slots, bars and words on it. **Run it** tries the screen with sample items, shift-clicks included, and the preview panel shows it as you edit. Storage crate and Machine flows ask **Give it its own screen**.
- **Bigger machines.** A machine can have up to four inputs and four outputs, recipes with several ingredients, and byproducts with a chance, all drawn in the recipe picture.
- **What it shows.** A block can show the items in its slots, or an animated model of its own, such as a chest whose lid opens. Try **Open**, **Working** and **Powered** in the preview.
- **Held items.** Mobs hold items at their hand bones, archers raise their bow or charge their crossbow, and the preview has **Aiming**. This works with GeckoLib mobs too.
- **Variants with their own look.** A mob's variant can have its own model, animations and size; rules and scripts can change it.
- **Particles everywhere.** Particles on mobs, at the hand of whoever holds an item, and as a thrown item's trail.
- **A liquid's own fog.** Choose the colour and distance of the fog under your liquid's surface (**Under the surface**).
- **A portal's own overlay.** Your portal's picture, tint, sound and wobble when a player stands in it, with **Play** in the preview.
- **Scripts in the Java project.** Scripts, and the rules that need one, now go into **Export Java project**, together with screens, displays, held items, variants, emitters, fog and the portal overlay. Key binds and the HUD are still left out, and the export says so.
- **Script API 1.9:** `Entity.variant`, `Entity.setVariant`, `World.playBlockAnimation` and `Container.role`, and new Rules steps **Change how the mob looks** and **Play the block's animation** with the condition **The mob looks like**.
- **A guide page, Screens and displays,** and new lines in the pages on containers, mobs, particles, liquids, portals, scripting and the Java project.
- Search finds the new things ("custom gui", "furnace with two inputs", "item on a pedestal", "mob holding a sword", "fog under the liquid" and more), and the AI helper knows about them.

### Changed

- A data pack export says which screens, displays and mob looks need the Fabric mod jar.

## [1.5.23] - 2026-12-06

### Added

- **The World designer.** Make a World Type of your own on one screen: plain controls on the left and the live world map on the right, which draws the world again as you drag. Players choose it under **More > World Type** when they create a world; it works in the Fabric mod jar and in a plain data pack.
- **Design my own world.** Home's **Make a world** now starts with **Design my own world**: two clicks to a new design. The Creator has a new flow **World designer** under **Worlds** (a name and where to start from), the palette has **Open the World designer**, and search finds it by "design a world", "bigger continents", "more caves" or "no structures".
- **The controls.** Start from Blank, Islands, Tall mountains, One biome everywhere, Caves only, Empty sky or Like Minecraft, then change how much land, how big the continents, the coastline, the sea level, how tall and jagged the mountains, how flat the lowlands, rivers, which biomes and how much of each, how big the biomes, warmer or colder, wetter or drier, how many caves, underground water (None, Normal or Wet), big ore veins, where the deepslate starts and the world's height. Each control says where it goes; the exact numbers are under **More options**. **Minecraft's land, reshaped** keeps the game's own land and shows only the controls it can honour, saying why the rest are hidden. **Land kinds of my own** change ores, structures and carved caves in this world type only.
- **The map follows your hands.** While you drag, the map draws a coarse picture about ten times a second, and the full map when you let go. **Walk in it** opens Try it on your world at the map's place, and Try it's **My world generation** lists your designs by name.
- **See the files and Make them my own files.** See every file a design writes, read only. **Make them my own files** turns the design into ordinary world generation files for the detailed Studios; it says first that this is one way, and **Undo** brings the design back.
- **Open in the World designer.** A world made by **Make a world** before this version shows a banner with **Open in the World designer**, which makes it one design that writes the same files (one step that **Undo** takes back).
- **A guide page, The World designer,** with the controls, Minecraft's land, the map, handing off to the detailed Studios, worlds made before, the game and the limits.
- Mob skins are drawn by Blockloom: **Draw…** beside the skin in the Mob Studio and **Draw it for me** on the Creator's skin fields paint a coat on the mob's own model, with a face on its head and the saddle in leather, and new mobs from flows, starters and examples get one. **Match my picture** now colours items, plants, worn pictures, the effect icon and particles too, and Make with AI checks a tool's colour on its head only, so a wooden handle no longer counts against it.

### Changed

- **Make a world's flows now write a world design.** Islands, Tall mountains, One biome everywhere, Caves only and Empty sky with a start island keep their questions and write exactly the same files as before, so a world made from them in Minecraft stays the same; open the design to change it in the World designer.
- **A world of your own design generates the land the map shows.** The game builds a designed world's land from the same recipe the World designer's map draws, with no shortcut that would change it. Such a world takes a little longer to generate than Minecraft's own land (about 1.4 times as long a chunk on average); worlds from the Make a world flows are as fast as before. The map of a design of your own needs your Minecraft folder set up, because it uses a few of Minecraft's own underground settings by name (the bedrock floor, big ore veins and underground water); the flows' presets draw without it.
- **Draw is back for far more pictures.** MCSuperMods now uses Blockloom 1.17.0, which draws 100 of the 101 kinds of picture: as well as block faces, **Draw…** works on items, tools and weapons, plants and crop stages, armour layers, banner, shield, trim and pot patterns, boats, the villager robe, the effect icon, particles (all four frames) and paintings, with the eight drawings to pick from, **I like this**, **Match my picture** and My style. The flows and examples draw these pictures too. Only the lucky block and a few finishes (such as the chest boat and the robe's sash) still get a plain placeholder, and mob skins still say "Blockloom can't draw this yet.".
- **Your own world designs draw without the Minecraft folder.** The World designer's map, **Walk in it** (Try it's **My world generation**) and the preview panel's world map now draw a design of your own without your Minecraft folder set up, approximately: the bedrock floor, the ore veins and the water underground use MCSuperMods' own stand-ins until the folder is set up, and a note says so.
- The AI helper uses version 1.12.0 of Anthropic's library, and the world map's engine uses deepslate 0.27.3; nothing you see changes.

### Fixed

- **A tall or deep designed world has the overworld's sky, fog and clouds.** A design with another lowest or highest block gets a dimension type of its own; its clouds were clear and its sky a shade off, and both now match the overworld's.

## [1.5.22] - 2026-12-06

This release carries everything prepared as 1.5.21, whose build stopped on Windows before it was published.

### Added

- **Export as a Paper plugin.** A game made in the Game and map Studio can become one plugin file for a Paper server, so players join and play it with no mods. Find it under **More > Export > Paper server plugin (.jar)…**, in the command palette and in search ("paper plugin", "server plugin", "spigot"), and on the Test and share tab, whose row says "Works on Paper servers." or why not. The card **What your server gets** shows the commands players can type, what the plugin adds, what stays as the data pack does it and anything good to know before anything is saved. Put the file in your server's `plugins` folder.
- **Five Paper settings.** Under More options in the Game Studio, each marked "Only on a Paper server with this game's plugin.": **Keep blocks safe**, **No death screen** and **A fresh world each round** (it puts the game's world back in place when a round ends) in Players and rounds, **Ban for real time** when someone has no hearts left, and **A chest menu** for each shop and for Choosing a kit. Without the plugin the game plays as it always did.
- **A Paper server on this computer.** Play with friends can start a Paper server for a game that exports as a Paper plugin, and **Join** opens Minecraft without any mods (press **Play without mods** once first). The first start downloads Paper 26.3 from papermc.io (about 55 MB), and Paper then downloads Minecraft's server from Mojang: about 220 MB in the download cache in all, once. The server has its own folder ending in `-paper`, and Paper's statistics (bStats) are off.
- **A guide page, Paper servers,** with what works where, the five settings, what is downloaded from where and the limits.
- **What a Paper plugin cannot carry.** A mod with blocks, items or mobs of its own, or other things only MSM's Fabric mod can carry, cannot be a Paper plugin: the card lists them by name, and nothing is left out quietly. Rules do not run on a Paper server yet. Resource pack files are left out of the plugin (export the resource pack too and set it as your server's), and 11 kinds of words after a command show as plain text in the player's Minecraft and are checked when the command runs. Paper exists only for released Minecraft versions, so a mod on the 26.4 test version cannot be a Paper plugin yet. Paper and servers built on it are supported; Spigot and Folia are not.

### Changed

- **Better block pictures.** Drawn leaves are a full leafy face (as with fast leaves) instead of a stray shape, bark keeps its shading when tinted, and a tinted grass side now matches its top while the dirt stays dirt. A storage block in gem or metal is drawn too.
- **The AI helper draws only block faces.** For items, armour layers, icons and particles it puts a plain placeholder of the right size and says so, and points to Make with AI, your own picture or Picture to texture. Older chats that asked for such a picture still work.
- **Draw uses Blockloom only.** **Draw…** is offered on block pictures Blockloom can draw (stone, bricks, ores, dirt, grass, sand, gravel, planks, logs, leaves and storage blocks of gem or metal). Item, armour, pattern, icon, particle, skin and villager pictures say "Blockloom can't draw this yet." beside the other ways to get one: Make it with AI, Choose picture… or Start from a Minecraft texture. **Draw a skin** and **Draw frames…** are gone.
- **Make it with AI starts from Blockloom's drawing** where Blockloom draws the picture, and from the plain placeholder elsewhere. Try it draws its ground with Blockloom; stripped logs and wood are plain-coloured there.
- **My style in Settings > Pictures.** Settings has a place for the picture style MSM will learn from your picks: on or off, how many picks, Forget my style, and saving or using a style file.
- **Draw shows eight drawings to pick from.** Press **I like this** on the ones you like and **More like these** for a new page around them; **Match my picture** takes the colours of a picture you choose, drop or paste; a picture Draw made offers **Draw again with my style**. The Draw dialog opens faster.
- **Block picture style is gone from Settings.** Every block picture is drawn by Blockloom; a style chosen in an earlier version is ignored.
- **Home uses the whole window when no mod is open.** The empty list on the left and the Problems panel are gone there, so Your mods shows several cards a row. A panel opened from Home (a problem after Play, an export that failed) appears beside it with **Close the side panel**.
- **The guide's Drawing pictures page is rewritten around Blockloom:** what Draw draws, the eight drawings, I like this, More like these, My style, Match my picture, what to do where "Blockloom can't draw this yet", and what was removed on 2026-12-06 (Draw a skin, particle frames, Block picture style). The pages on the Creator, AI pictures, blocks and items, Try it and the first mod say the same.
- **Search finds My style by the old words.** "blockloom" and "pixel art" find Settings > Pictures > My style again, and "block picture style" or "why can't I draw a skin" find the guide's line saying they were removed.

### Fixed

- A redstone check in MSM's own tests failed by chance on some runs: its stand-in player looked in a random direction, and a fence gate opens the way the player looks.

## [1.5.20] - 2026-12-06

### Added

- **Redstone in Try it.** Try it's picker has a **Redstone** group: levers, buttons, plates, dust, torches, repeaters, comparators, observers, pistons, lamps, doors, hoppers, droppers and more, placed the way the game places them, with or without your Minecraft folder. Signals travel as they do in the game, tick for tick: **Signal strength** writes each piece of dust's number, the side panel says the part you point at in words ("Redstone Repeater, set to 2, waits 4 game ticks, locked, on"), and **Pause** and **Step one tick** let you watch it happen. You can walk over dust and onto a pressure plate, and command blocks and your mod's own redstone blocks follow a real signal.
- **The Redstone showroom.** 25 working contraptions in seven groups (basics, timing, logic, movement, items, sound and light, and parts for map makers: a hidden piston door, a T flip-flop, an item sorter, a doorbell, a combination lock, an arrow trap, a start button and more), reached from **Help > Redstone showroom…**, Home's new row **Learn**, the command palette and search. **See how it works** runs one live: press its levers and buttons, step it one tick at a time or slow it down, and point at a part to hear what it does.
- **Put it in a building.** Copy a contraption into one of your mod's buildings at a place you pick from above or from the side, in one step you can undo, then **See it in Try it**. **Use this in my map** adds it as a building of its own, and **Open in Try it** plays it there without changing your mod. With no mod open, **Start a new mod with it**.
- **Run its redstone.** A building's preview in the Structure Studio can run its redstone (off until you turn it on): click its levers, buttons and plates in the view, see the signal on each piece of dust, **Show what powers what**, step and start again. **Redstone in this building** says each part in plain words and lets you change a repeater's delay, a comparator's mode or a lever's start without editing block states.
- **How it starts.** **Make a chain** in the Game and map Studio's Command blocks tab asks how the chain starts: always on, a button, a lever, a pressure plate or a clock, built from ordinary redstone beside the first block, with **Try how it starts**. The Lobby tab can put **A button that starts the round** into the lobby's building, and **Try the button** runs it.
- **Redstone in your map.** The Map tab lists the buildings that hold a contraption and their parts in words, with **Open it** and **Add a contraption**.
- Try it can show one of your buildings, or a showroom contraption, as the ground without a game (**See it in Try it**, **Open in Try it**).
- The guide has a new [Redstone](docs/guide/redstone.md) page, with what works differently in Minecraft.
- For mod makers: a redstone parity fixture plays 114 builds on the real game on both Minecraft versions in every CI run and checks the preview against them; the preview matches 98 of them tick for tick, and the rest are named with their reason. Plugin API 1.36.0 gives plugins the redstone facts of each version, and a plugin can add contraptions to the showroom.

### Changed

- The AI helper knows that redstone runs in Try it and in a building's preview, and finds the showroom's contraptions in the library.
- Search finds the contraptions and the redstone guide by the words people use ("piston door", "t flip flop", "item sorter", "how does redstone work"), and "choose a kit" finds Duels.
- **Make this** on a game type asks the starter's yes-or-no questions under the name, such as Prison's **Use MSM's mod for real /sell and /rankup commands and money on the screen**.

### Fixed

- A game a main lobby lists whose rounds never end now has a plain sentence in Things to fix.
- When an endless game such as Prison is stopped, the money and rank it showed on the screen go away.
- **Turn into a function** in the Structure Studio keeps "only if the one before worked".
- **An island each** uses the Skyblock starter's real island, written into your mod when you turn it on.
- Try it's visit to a main lobby places the lobby's building when it fits, and says in plain words which part is left out when it does not.
- Try it's game rules are put back to each version's own defaults after a round.

## [1.5.19] - 2026-12-06

### Added

- **Several games in one mod.** Make this on a game type now asks **Add it to this mod** or **Start a new mod**. Adding one makes a main lobby: players choose the game on pads, from a menu, by a vote or in turn, play its round and come back. The new Main lobby Studio lists the games, moves their pads on a view from above and plays the lobby as you edit. A row of your games sits above the Game and map Studio's tabs.
- **Six more game types.** Capture the flag, King of the hill, Duels and Prison are working games that play without mods, each with a finished example in Help > Examples…. Skyblock and One block now have a Game tab, and Skyblock can give every player an island of their own. Prison can also use MSM's mod for real /sell and /rankup commands and money on the screen.
- **A round hands the world back.** When a round ends, the border, the game rules, the scoreboard's display and the spawn points are put back as they were, unless the game keeps them. **What it is made of** says what a round puts back.
- **Try it** on a catalogue card plays that game type's example without adding it to your mod; **Back to my mod** puts your mod back.
- Search finds the new games and the main lobby by the words players use (ctf, 1v1, koth, game night, several games). The palette has **Main lobby: several games in one mod**, Things to fix explains every new problem in plain words, and the AI helper and the guide know all of it.

### Fixed

- **What it is made of** now says "Needs MSM's mod" when the mod's own commands, on-screen lines or scripts use the game, as in Prison with MSM's mod.
- **Watch a round** from a main lobby now brings in the practice players.

## [1.5.18] - 2026-12-05

### Added

- The Modpacks window is now the Modpack Studio: each mod in a modpack has a card like on Home, What players get shows the mods list players will see, and Home shows Your modpacks under Your mods.
- The Modpack Studio shows the modpack's own instance in your launcher, with Show in folder and Remove; the shared test instance is never touched.
- The guide's Modpacks page follows the Modpack Studio, and search finds it as "modpack studio" or "my modpacks".

## [1.5.17] - 2026-12-05

- The Creator has a Jigsaw structure flow (a small village of huts and lamp posts in forests); Make a building opens it straight away, and its Live tab shows the village put together (B643).
- The AI helper knows the structures live views: Assemble from here and See it assembled, Step and Play at a seed, Walk in it, Try a processor list on it, and their limits in plain words (B644).
- Guide: Structures has a new section, See it assembled (assembling a pool step by step, trying a processor list on a building, walking in a jigsaw building in Try it and on My world generation, and the limits); Live views has a section for buildings put together (B644).
- Murder mystery: when the murderer dies, the detective wins with the innocents, even after dying earlier (B753).
- TNT run: a stepped block now goes 6 ticks after it turns red, as the Studio says (it went after 5) (B753).
- Hide and seek: each tick costs less. Disguises find their hider by a numbered tag, and only a catch box that was hit or used is checked (B753).
- Walk in it: a jigsaw structure's assembly view opens it in Try it as the ground, cut around the start piece with "N of M pieces shown"; One of my buildings lists structures put together from your pools; on My world generation the nearest buildings stand on the land where their markers were (B642).
- Get more in Settings > Plugins, its search result and the "Get it" button on missing plugins now stay hidden until the plugin catalogue is open; adding a plugin from a file or a link is unchanged (B754).

## [1.5.16] - 2026-12-04

- **Eight more game types.** Pick a game type now makes Sky battles, Survival games, UHC, TNT run, Parkour, Hide and seek, Murder mystery and Build battle, each a working game that plays without mods, with one finished example of each in Help > Examples… (Cloud Brawl, Harvest Ring, Last Apple, Fuse Floor, Cloud Steps, Bush Village, Midnight Manor and Theme Builders). The Game Studio gains **Start spots**, **Loot chests**, **A safe start**, **Healing**, **A floor that disappears**, **Checkpoints**, **Secret roles**, **Disguises**, **Build plots**, **Themes** and **Voting**.
- **Stories.** The Story tab makes a story: steps players finish in order (talk to someone, go somewhere, find something), shown in its own tab of the advancements screen. The Story Studio plays the story as you edit, and **Play from here** opens Try it at any step.
- **Command blocks in plain words.** The Command blocks tab and the Structure Studio's **Command blocks** section build each command with pickers and say what it does; **Make a chain**, **Turn into a function** and **Give me this block**. Their problems show in Things to fix at the block, and Try it runs command blocks as the game does.
- **The lobby.** Players pick a team by walking into its area, say ready, and see a board; **The lobby from above** plays it as you edit.
- **Watch a round** in the Game and map Studio now starts the round in Try it at once, and practice players can say ready, vote, shoot, use things and place blocks.
- Search, the command palette and the AI helper know all of it, and the guide has a new [Command blocks](docs/guide/command-blocks.md) page.

## [1.5.15] - 2026-12-03

- **Plugins can change the app itself.** Besides new kinds of things to make, a plugin can now add commands (in the palette, **More**, **Help**, **More > Export** and a thing's menu on Home) with keyboard shortcuts, a row on Home, a page of its own settings, Studios and parts of Studios headed **From <plugin>**, panels in a new **Plugins** tab and windows, live previews of its kinds, fixes and suggestions in Things to fix, skills for the AI helper, colour themes, tools in Try it, and steps and checks when you export or press Play. Whatever a plugin adds carries its name. Its screens are drawn by MCSuperMods in its own look, so they follow your theme.
- **Get plugins, and see what each may do first.** **Settings > Plugins** has **Add a plugin from a file…** (or drop the `.msmplugin` file on the window), **Add from a link…** and **Get more**, MCSuperMods' catalogue of checked plugins. Before anything of a plugin runs, **Add <plugin>?** lists **What it adds** and **What it may do** in plain sentences, such as "See everything in the mod you have open" or "Send and get things from example.com", with "Not checked by MCSuperMods" for a file or a link. The catalogue is not open yet: until it is, Get more says so and reads nothing from the internet.
- **Turn plugins off your way.** Each plugin has **On**, **Off for this mod** and **Remove** (with **Also forget the settings it kept on this computer**), and **All plugins off** turns them all off at once. MCSuperMods starts in safe mode, with every plugin off, by itself after it could not start twice in a row with plugins on, or with `--safe-mode`; a bar says **Plugins are off.** with **Turn them back on**. A plugin whose files changed since you added it stays off.
- **Updates on your say.** With **Look for plugin updates** on, MCSuperMods looks at most once a day; **Update ready** shows what changed and only the new things an update may do, with **Agree and update**, and **Go back to the version before** undoes an update. A version the catalogue recalls is turned off with the reason, and nothing is removed. A mod that uses a plugin you do not have says so with **Get it**, and still opens; a mod never carries plugin code.
- **For plugin makers.** The plugin kit (`@msm/plugin-kit`: `msm-plugin build`, `check` and `pack`, and a test host that runs a plugin as the app does), `tools/new-plugin --external --with` with an example and a test for each point, **Load a plugin I am building…** under More options in Settings > Plugins, which starts your plugin again on every build and keeps what you had open, and the **Plugin inspector** with **Copy as a report**. Plugin API 1.32.0. The sample **Welcome kit** uses every point and every permission.
- **The guide** has a new [Plugins](docs/guide/plugins.md) page for people who use plugins (what a plugin can never do, and that checking does not find every bad plugin), a [Looks](docs/guide/looks.md) page, and a **Make a plugin** part on the docs site with a page for each point, the permissions, the kit, dev mode, the catalogue and stability. The AI helper knows that only you add or turn off plugins, and that a plugin's skills come to it as tools whose changes are cards marked **From <plugin>**.

## [1.5.14] - 2026-12-03

- **The Game and map Studio.** One place for a whole game: open it from **Open the Game and map Studio** at the head of Home's **Games and maps**, from **More > Make a game or map…**, from the command palette or from a game's row in the list. Its tabs are **Game**, **Teams and players**, **Timers and scores**, **Areas**, **Command blocks**, **Map**, **Story**, **Lobby** and **Test and share**; each lists your things beside the chosen one's Studio and says in one line what it is for. Command blocks and Story are still to come and say what to use meanwhile.
- **Pick a game type.** A mod with no game opens on a catalogue of 18 game types with chips for each kind of game, how many players each suits and whether it plays without mods. **Make this** asks only the game's name and adds a working game; Lifesteal, Manhunt, Bed Wars-style and Spleef are ready, Skyblock and One block come from their flows, and the rest say **Coming soon**. A mod holds one game, so with a game already **Make this** starts a new mod.
- **The Game Studio and the Kit Studio.** A game shows one part for each thing it does (for Lifesteal: **Hearts**, **When someone has no hearts left**, **Heart items**, **World and border**), with **Players and rounds** and **Add something to this game**. Its live view, **A round, played as you edit**, has practice players play a round on your game's own files after every change, and **What it is made of** says whether it plays without mods. Kits are things of their own: the Kit Studio draws the kit on a player, and a game gives it at the start of a round or when a player comes back.
- **Map and Test and share.** The **Map** tab walks from the world to the export as a checklist that shows what is done. **Test and share** gathers **Try it**, **Watch a round**, **Play my game**, **Play with friends**, **Export as a data pack** (offered only when the game plays without mods), **Export as a map** and **Add to a modpack**.
- **The AI helper knows the Game and map Studio**: where it opens, its tabs, the game types, kits and the rules for games, by the names the app shows. It can make a game type for you and change a game or a kit, and tells you which button to press for the rest.
- **Plugins that change your mod ask first.** When a plugin wants to change more than the thing you have open, remove or rename something, or change many things, a sheet lists each change in plain words with **See it**, **Do it** and **Not now**. Whatever a plugin changes is one step that Undo takes back, pictures included, and a change that would touch something outside your mod is refused whole. A plugin can explain its own problems in Things to fix and offer **Fix it**.
- **Plugins can shape Studios.** A plugin can now lay out the Studio of its own kind of thing, and add a section of its own to any Studio, headed with the plugin's name, without any code of its own running in the app.
- **Looks.** **Settings > Looks** offers **Follow my computer**, **Light**, **Dark** and the looks your plugins bring, applied as you pick them. A plugin's look that would make text hard to read is refused, saying which colours clash; with the plugin off the app goes back to its own look.

## [1.5.13] - 2026-12-03

- **Four new games to start from.** **Lifesteal**, **Manhunt**, **Bed Wars-style** and **Spleef** are new starters, each with its teams, timers, kits and an arena of Minecraft's own blocks, and an example to look at (Heart Thieves, Dragon Run, Two Beds and Snow Pit). All four play without mods.
- **Plugins in Settings.** **Settings > Plugins** shows each plugin with what it adds and what it may do in plain sentences, and lets you turn it on or off, turn it off for one mod, or remove it. **Add a plugin from a file…**, or dropping a plugin file on the window, asks first; nothing of the plugin runs until you say **Add it**. Changes take effect at once, without a restart.
- **Safer plugins.** A plugin can only reach the websites it names and you allowed, a changed plugin file is blocked, and a plugin that stops answering is stopped. If MCSuperMods fails to start twice in a row it starts with plugins off and says so in a bar at the top.
- **Plugin commands.** A plugin's commands show in the command palette, in More, in Help and Export, and on a thing's menu on Home, with the plugin's name. A command that takes too long can be stopped and leaves its plugin running. Plugins cannot take the app's own shortcuts.
- **Play with friends.** The Play menu can make a server for your mod on this computer: tick that you accept the Minecraft EULA, start it, copy the address for friends on the same network, join it yourself, restart it after a change and stop it. Friends outside your home network need your router set up; the server stops when MCSuperMods closes.
- **A modpack's and a map's own instance.** **Test modpack** now plays in its own instance, MCSuperMods Pack and the pack's name, and never clears the test instance. After **Export as a map**, **Open in my launcher** opens the map: in its own instance when it needs your mod, in the Plain instance when it does not.
- **MultiMC and PolyMC.** Without Prism Launcher, MCSuperMods makes its instances in a MultiMC or PolyMC folder you added in Settings, and never writes into a folder that is not that launcher's.
- The font view draws its sample line at once, never blank for a moment.

## [1.5.12] - 2026-11-25

- **Moving to a newer Minecraft.** When a newer Minecraft is ready for your mod, MCSuperMods tries the move on a copy first; the status bar shows a small mark and Things to fix says how much would change by itself and how much needs you, with **See what changes** and **Not now**. Home's Your mods says which Minecraft each mod is made for. Test versions of Minecraft are announced only with **Tell me about test versions of Minecraft** on in Settings.
- **The report of a move.** **Move to another Minecraft version…** now shows, in plain words, what changed in Minecraft for your mod, what MCSuperMods changes for you, what you need to change (each with **Show me**, **Ask the helper** and a hint on how), what your players need, what is new in the version, what to check in the game, and what the report cannot know. It follows your edits while it is open. **See it before and after** draws a changed thing as it is now and as it will be; Minecraft's own files your mod replaces that the new version changed are listed too.
- **Move my mod.** One button moves the mod as one step that Undo takes back, and keeps a copy of it as it was. What you still need to change stays in Things to fix under **After moving to Minecraft X** and leaves by itself once fixed; **What changed when I moved** opens the report again.
- **Moving back and other versions.** Moving back to an older Minecraft puts back what the move up took away, even over more than one move, and says first what cannot be put back and what you changed since. **Check on other versions** says for each Minecraft version whether your mod works as it is, works after a move, or how many things would break; it is also under More options when you save the mod as a file or export a Java project.
- **Modpacks and Java projects.** A mod in a modpack gets **Mods in this pack** in its report: **Check my mods** asks Modrinth which mods have a build for the new Minecraft, and those are updated in the same step as the move. A Java project you exported is never changed: the report can read its folder and **Save upgrade notes…** on what to change there.
- Search finds the move by words such as "new Minecraft version", "update Minecraft version", "port to a new version" or a version number such as "26.4", and the AI helper can read a move's report to explain or fix what it lists.
- **Safer plugins and a window that comes back.** Plugins from other people can no longer keep files between runs, take locks, show desktop notifications or reach USB, HID, serial or graphics devices, and the same goes for scripts in Try it. MCSuperMods now refuses notifications and devices for its window and keeps only what it uses (copying, pointer lock, full screen). If something stops the window, MCSuperMods starts it again and says so, names the plugins that were running and says that unsaved changes could not be kept; if it happens twice in a short time, plugins from other people stay off until the next start.
- Functions are checked correctly on Minecraft test versions: no more false warnings for settings that are new in that version.

## [1.5.11] - 2026-11-25

- **Play without mods.** A game made only of data packs can be played as players without mods have it: **Play without mods** in the Play menu opens a copy of your game's world, with your packs and without the test instance's extras, in a second Prism instance, **MCSuperMods Plain**, that has Minecraft and nothing else. A game that needs its mod is told so; a game with no world yet is told to press **Play my game** once first.
- **Practice players in Try it.** The games panel adds up to seven stand-in players with names, teams and hearts; tell each what to do (walk, hit, knock out, break the block under them, leave, join), and **Watch a round** plays a short round of each game type to a win with captions.
- **Dialogs in plain words.** Export, install, map export, modpacks, Test in Minecraft and the import dialogs each start with one plain line, with ids and paths under **More options**; "Export Fabric mod jar" is now **Save the mod as a file** and "Upgrade project target" is **Move to another Minecraft version**. Test in Minecraft asks before it makes an instance, as Play does, and the menu bar has **Help > Guide…**.
- The Particle, Creative tab, World addition, Extra drops and Vanilla block rules Studios show plain words first, with the rarer settings under **More options**; World addition shows **On the map**.

## [1.5.10] - 2026-11-25

- **Play asks before it makes an instance.** The first time Play or Play my game needs the test instance, a card says what MCSuperMods will make (its name, the Minecraft version and what goes in it) and waits for **Make it and play** or Cancel; tick **Do this by itself next time** to skip it. Settings, Game locations, **Instances MSM made** lists what MCSuperMods made, with **Show in folder** and **Remove** (to the recycle bin), and **Ask before making an instance**. When Prism Launcher is missing, its panel first names the MultiMC, PolyMC or CurseForge folders you added and what they can do.
- **Rules for games.** New triggers **A player dies** (with the killer), **The game starts** and **The game ends**; steps to set or add most hearts, give a kit, take a player out, start and end the game; and the condition **Only one is left**. Scripts get `killer` on a death (Script API 1.8).
- **Try it runs game commands:** game modes, most health, the world border, kits, triggers and more, and the player can die and respawn.
- Escape closes a dialog even when a notice appeared after it opened, and Tab after a click in the toolbar goes to the next button.

## [1.5.9] - 2026-11-24

- **Richer drawn blocks.** Stone, ores, dirt, grass, sand, wood, leaves and more are now drawn by Blockloom's recipes, built in and offline, and **Draw it for me** has **Describe it** for words such as "mossy cobblestone with cyan crystals"; **Settings > Pictures > Block picture style** brings back the Classic look.
- The toolbar is one row: Home, Undo, Redo, Save, Try it, Play, Share my mod, search, AI helper, Help and More; the menu bar uses the same words.
- The lists of things in your mod and the status bar speak plain words.
- More ideas cards match the gallery's cards; vehicle and mob cards no longer show the flat skin picture.
- On a slow computer a clip draws a little less sharply so it stays smooth.

## [1.5.8] - 2026-11-23

### Added

- **See a structure's processors.** A processor list's live view shows a building you pick before and after its processors, with a swipe line, and how many blocks each one changed; the Structure Studio has **Try a processor list on it**. Every kind of thing you can see or hear now has a live view.
- **Structures draw every part.** A pool entry made of several building files draws all of them, and the step list says how many parts a piece has.
- **Everything you can make, on Home.** Home now opens with a header (Start a new mod, Open a mod, Surprise me and a picture), Your mods, then a row for each kind of thing: Featured (the moving showcase cards), then Gear, Blocks, Food, Mobs, Vehicles, Magic, Scripts, Worlds, Games and Whole mods and packs. Every guided flow and starter has a card with a picture, a sentence, **Make this** and, where there is one, **See the example**. Rows scroll sideways; **Show all** shows a whole group, and the buttons at the top jump between the groups. The gallery is on Home, with a mod open or not.
- Draw on Minecraft's own textures (ADR 0129 D4): **Start from a Minecraft texture** in New texture, the texture painter and the Block, Item, Mob and Particle Studios' picture fields opens a picker of the textures in your own Minecraft (by name, in folders, with search), and **Change a Minecraft texture** (a Home tile and a palette command) paints one and saves it as a resource pack override at the same path. The pictures come from your own game; MCSuperMods ships none.
- **More options in every part.** Each part of a thing's editor now says in one line what it is for, keeps the settings most people need in view and ends in **More options**, which opens in place with the rest of that part: the rarer settings, the names Minecraft uses inside, and raw values. It remembers whether you left it open. A first-time **New here?** tip says what each kind of thing needs and how to try it.
- **Name, Every setting and Where it goes.** Every thing has a **Name** part (its id and **Change id…** under More options), **Every setting** (every field in one list) and **Where it goes**: what uses it, and under More options the files it becomes and **Edit as raw text**.

### Changed

- **One mode.** Very easy, Easy and Advanced are now one way of working: plain words for everyone, with nothing taken away (everything Advanced offered is under More options in the part it changes, or in Every setting). The mode switch, View > Mode, the Welcome's question and the mode commands are gone; a mode chosen in an earlier version is forgotten. The list on the left shows names, never ids (search still finds ids, and `@`, `#`, `>` and `?` work for everyone). The toolbar is one toolbar with Home, Share my mod and Help beside New, Open, Save and the exports; New asks only for the mod's name, with **Choose a folder…** under its More options. **Raw JSON** is now **Edit as raw text**, and **Advanced (all fields)** is **Every setting**. The AI helper, the search and Things to fix speak one set of plain words; the helper's run limits and the cost in figures are under its More options.

### Fixed

- Try it's ground picker fits small windows (every ground and setting can be reached), and **Run in Try it** always runs in Try it's own area.

## [1.5.7] - 2026-11-23

### Added

- **More ideas on Home.** Under See what you can make, an endless list of mods to scroll through: each card is a mod Surprise me makes from its own number, with a picture, a moving clip when you point at it and **Make this**, which makes exactly that mod. The list is the same each time you come back; **Shuffle** gives you new ones.
- **Your mods as cards.** Your mods now sit at the top of Home as cards with the mod's picture, how many things it has and when you last opened it, with **Open**, **Show in folder** and **Remove from this list**, and **See all my mods** past eight. A mod whose folder has gone says so.
- **See a structure put together.** A template pool's live view (and **See it assembled** in the Template Pool Studio) builds a structure from your pools piece by piece: **Step** adds one piece and lights the two jigsaw blocks that met, and the list says why a piece did not fit. A jigsaw structure shows its whole building. Minecraft's own pieces come from your Minecraft folder.

### Changed

- **Sharper previews.** The cards' clips draw at your screen's own sharpness, and their pictures are drawn pixel for pixel, no longer blurred.
- **Search finds more.** An exact id such as `minecraft:stone` comes first, "very easy mode" and "whats new" find their own entries, "how does try it work" is read as a question, swapped letters ("tnak") are forgiven, a misspelt name is corrected ("a blue swrod" makes Blue Sword), and Set on fire, Never wears out, Starts enchanted and Frost Walker can be found.

### Fixed

- The world cards (a world of islands, of tall mountains) no longer show an empty grey frame: when not playing, each shows a picture of its own land.

## [1.5.6] - 2026-11-23

Everything since 1.5.4. (1.5.5 was never released: its Windows build stopped on a test that checked the wrong mob, now fixed.)

### Added

- **Lists forgive spelling.** The element list, New element, Examples and the pickers now find "armor" for "armour", plurals and small typos, after the exact matches; with the Minecraft folder set up, the pickers show and find Minecraft's own names.
- **Play in more places.** A damage type's live view plays the hurt sound it gives a player, and a sound picked in a rule has a small Play button beside it.
- **Search everything.** A bar headed "What do you want to make?" on Home and in the empty editor, a "Search or make anything" field on the toolbar, and Edit > Search… (Ctrl+K, Cmd+K on a Mac) find flows, starters, examples, your own things, Minecraft's things, settings, commands and guide pages, even misspelt or in American spelling. A result can be made at once (**Make this**), added to your mod, opened or shown in the guide; the palette (Ctrl+Shift+P) is ranked by the same search.
- **The AI helper searches the library first.** It finds the starter or flow that fits your words, with the answers your words gave, before it builds; **Ask the AI helper** in search opens it with your words ready to send.
- **Adventure mode lists for items.** The Item Studio has an **Adventure mode** section with **Can break** and **Can place on**: pick the blocks (your own or Minecraft's) or whole groups of blocks a player in Adventure mode may break with the item or use it on, for adventure maps. The item's tooltip shows the lines the game adds.
- **Pick game pieces by name in the Rule book.** A rule's loot table, structure, team, score, timer, area or magic block now opens a picker with your things and Minecraft's, by name; **Make a new one** makes the piece and puts it in the rule in one step you can undo.
- **Plugins can be found by search.** A plugin's own search words are checked when it loads; Settings > Plugins says whether they passed.
- **The AI helper's panel says chats are not saved**, and See it names things and renames the way the cards do.
- **Set on fire** in Rules: a new step in the Mobs group sets a mob on fire for the seconds you give ("set the mob on fire for 5 seconds"). Players are not lit, as no Minecraft command can do that.
- **Items that start enchanted or never wear out.** The Item Studio's **Tool and durability** section has **Never wears out** and **Starts with enchantments** (any enchantment, Minecraft's or your own, with its level), and shows the item's tooltip as the game will. The Weapon and Gear set flows ask the same: **Never wears out**, **Starts with an enchantment** and **Enchantment level**.
- **Frost Walker's ice path for your own enchantments.** The Enchantment flow can make boots enchantments (**Goes on: Boots**) and has the effect **Freeze water under the wearer (as Frost Walker)**; the new example **Frost boots enchantment** shows how it is written.

- **The AI helper says what it is doing and what it costs.** One state line tells you what is happening ("Thinking… (4 s)", "Making it…", "Your turn: choose what to do with the plan.") and offers at most one button. There is no Chat or Build switch any more, and an empty panel offers four example asks. A first-time **Set up the AI helper** card has three steps (**1. Get a key**, **2. Paste it here**, **Save and check**), says what a first question costs on your model, and checks the key at once; the same card is in Settings. A big ask shows a plan with **Make all of it**, **One at a time**, **Change the plan** and **Leave this out**.
- **Look before you add.** What the helper makes waits in a tray as cards, one for each thing, with a picture and a **Keep** tick (Easy adds **Files behind this**; Advanced keeps the file list, **Before and after**, **Apply** and **Discard**). **Add to my mod** puts it in, **Show me** opens it, **Undo** takes it out again and **Put back** returns it. **See exactly what is sent** shows what goes with a question.
- **Ask the helper** on a line of Things to fix attaches that problem in plain words, and failures are one sentence with one button (**Check my key**, **Try again**, **Keep going**, **New chat**). The guide page is rewritten around these screens, with a table of what each sentence means.
- **AI pictures are exact now.** Make with AI no longer sends a bare description: it names what the thing is (a helmet, a chestplate, a sword, an ore…), how Minecraft draws it and your colour, starts Retro Diffusion from MCSuperMods' own drawing of that thing, and checks every picture's outline and colour before you see it. A picture that does not look like the thing is tried once more, and then you get MCSuperMods' drawing with a plain line instead of a wrong picture. The pieces of a set (a gear set's armour, a wood set) are made with one seed and one palette so they match. The words sent and the price of each request show before anything is made, with **Try again** and **Use MSM's drawing** beside the results.
- **Make with AI everywhere you make a picture**: mob skins (**Make a skin with AI** beside **Draw a skin**), villager looks, paintings, armour layers, banner, shield and pot patterns, particle frames and every picture field of the Creator, and **New texture…** can start **Made with AI**. In Very easy mode, **Draw it for me** offers **Make it with AI instead** once a key is set. Retro Diffusion is the recommended service; the guide says where to get a key and what it costs.
- **Your data shows live.** Loot tables, predicates, item modifiers, enchantments, advancements, dialogs, damage and chat types, tags, functions, block transformers and rules for vanilla blocks now have a live view in the **Preview** tab, drawn again a moment after every edit. Each is tagged **Preview** and says how close it is to the game (**As in the game, checked**, **About right** or **Only in the game**), and names every part it could not work out.
- **Roll it** for loot tables: one roll at a **Seed** (**Roll again** for another) and **The odds** of every item over many rolls, for a situation you pick under **What happens to it?** ("Mining a block with a Fortune III pickaxe", "A mob killed by a player" and more, with **Advanced** for the details). Extra drops roll Minecraft's table **Without your additions** and **With your additions** side by side (also in the Extra drops Studio's **With and without**); enchantment providers and trial spawners roll too. A roll is MCSuperMods' own; the odds are checked against the game.
- **Try it on** for predicates (**Yes**, **No** or **Only the game knows**, beside every part) and item modifiers (the item **Before** and **After**); enchantments show their tooltip, **Levels**, **The enchanting table**, **What it goes on**, **Cannot be combined with** and **What it does**; advancements their **Advancement tab** as a tree with the criteria as a checklist; dialogs their screen, where each button says what it would do; damage types their death lines and chat types a chat line.
- **Everything in it** for tags, beside the Tag Studio's list: every member with tags inside tags opened up, optional and missing entries marked, and **What changed** against Minecraft's own tag.
- **Functions in Try it**: the Function editor marks each line **Runs in Try it** or **Only in the game** with the reason, and **Run in Try it** (with **Values for the macro lines**) runs the function at you in Try it. Try it's chat box runs `/function` and many of the game's own commands (`/give`, `/setblock`, `/fill`, `/summon`, `/execute`, `/scoreboard` and more), and your load and tick functions run there.
- **Block transformers and vanilla block rules** show the block before and after with the tool; the Vanilla block rules Studio's **Try it here** tells you how to try them in Try it, where the vanilla block is a prop that changes as your rules say.
- **The Creator's Live tab** draws the live view of each thing a flow makes, and mobs, vehicles, particles, liquids, effects, potions, traders, blocks, items and mob skins as their Studios show them; flows whose main thing is not a block or item open on it. **See it** in the AI helper's review shows the same for what the helper proposes, before anything is added.
- **The AI helper** knows which data has a live view, tells you to look at its **Preview** (or **See it**) to check what it made, and tells the views' limits in plain words. It never claims to have seen a view.
- User guide: a new page, **Live views of your data**, and the Try it page covers the game's own commands and your functions in the chat box.
- **Hear every sound.** A **Play** button beside every sound you pick (the Studios' sound fields, the Block Studio's **How it sounds**, the sound slots of Rules, the Creator's song field, the sounds form) and on every event and file of a **Sounds** element's **Preview** plays it as the game picks it: the files by their weights, at the event's volume and pitch, one sound at a time (**Stop**). Minecraft's own sounds are read from your Minecraft folder when you press it, never copied; without the folder the button offers **Find my Minecraft**.
- **Looks live.** Fonts (a line you type under **Type to try it**, at GUI scales 1 to 4), particle sprites, waypoint styles on the locator bar, timelines and world clocks as a **Day strip**, paintings on a wall beside a player, banner patterns **On a banner** and **On a shield** in the colours you pick, armour trims on the armour figure, pot patterns on a pot's four sides, music disc songs (**Play**, a time line and the stated length against the file's) and goat horn calls (**Play the call** and the range as a circle) now draw in the **Preview** tab.
- **Mob variants on bodies.** Wolf, cat, pig, cow, chicken and frog variants are drawn on MSM's own stand-in bodies, turning (**Wild**, **Tame** and **Angry** for wolves, **Grown-up** and **Baby**), with where they appear in words; the zombie nautilus shows its picture flat with its parts named. Sound variants play each sound, and a **Sulfur cube** is drawn at **Small**, **Middle** or **Big** with the path of a hit. The **Villager look Studio** and **Profession Studio** dress a villager at each level from **Novice** to **Master**.
- **Potions, effects and creative tabs** draw in their Studios' **Preview**: the bottles and tipped arrow in the potion's colour, the effect's icon frame and swirl, and the tab as a creative inventory page with its things in order.
- **Shaders and post effects**: a shader program says whether it compiles for the app's graphics, with the compiler's lines against yours, and where it does, runs **Before** and **After** on MSM's own test picture; a post effect shows its passes as a diagram and runs on the same picture. Minecraft's core shaders are a compile check only.
- **Particles and sounds** in My things (Very easy): a card for each particle and sound of your mod, with **Play**, each opening its view. The Creator's **Live** tab shows the looks for the Music disc, Goat horn, Banner pattern, Armour trim, Pot pattern, Creative tab and Villager look flows.
- **The AI helper** knows which looks and sounds have a live view, sends you to **Preview** (or **See it**) to check them and tells their limits in plain words.
- User guide: **Live views of your data** gains **Looks and sounds** and its limits; Block sounds gains **Hear a sound**; Very easy mode covers **Particles and sounds**.
- **Make a game.** A new tile on Home (under **Games**) and a **Games** group in the Creator with eight flows: **Skyblock** (a start island in empty sky with its chest, extra wandering trader trades, recipes for sand and gravel, goals, and if you like a generator of your own), **One block** (a magic block that turns into the next block phase after phase), **Sky islands**, **Lucky block**, **Adventure map** (start mode, a welcome, game rules, checkpoints and goals), **Arena game** (teams, defeats on the sidebar, a round timer and an arena rebuilt each round), **Race** and **Goals**. Each has a finished example under **Games** in Help > Examples…. Everything but the lucky block works in a plain data pack.
- **The pieces of a game** have Studios of their own, each with a live view: how the world starts (**Empty sky**, **Floating islands**, **Flat**, **As normal** or **My own world type**, a start island placed when the first player joins, the game mode, difficulty, game rules and what new players get, with the map of the world), one blocks, teams, scores on the sidebar, timers on the boss bar or above the hotbar, and areas that can be rebuilt. The Structure Studio's **Chests and containers** sets a chest's loot table and items.
- **Rules for games**: steps to give or drop from a loot table, place a structure, **Pick one at random**, join and leave teams, set and add to scores, start and stop timers, reset an area, set the world spawn, a player's spawn point and the world border; checks and readings for areas, teams, scores and timers; and the moments **A player enters the area**, **A player leaves the area**, **A timer ends** and **The one block is broken**.
- **Play my game** in the Play menu plays your game in a world of its own (its World Type, game mode and difficulty, commands on, the seed beside the chip); **Start over** makes a fresh one. Minecraft's experimental settings screen is answered for you there.
- **Export as a Map…** (File) saves a world as a map with your packs inside, players' data left out unless you choose **Keep my player data**, or as a `.mrpack` with the mod when the project needs it. **Bring builds from my test worlds** (Import Structure…) imports what you saved with a structure block in the worlds of Play and Play my game.
- **Try it** has two grounds for games, **Empty sky** (your start island, holding what new players get) and **One of my buildings**, and a **Your game** panel with the boss bar, the sidebar, your team, the magic block's phase and **Rebuild now**; your game's functions run there.
- **The AI helper** knows the games kinds, the eight game flows, Play my game, maps and their limits.
- User guide: new pages **Game modes** and **Maps**; Rules, Playing and testing, Try it, Structures, Worldgen, the Creator and Very easy mode cover games.

### Fixed

- An item's `minecraft:enchantments` in `msm:components` (Advanced) is now applied in the game; before, the mod left it out with a load error.
- AI pictures' clean-up no longer turns a flat area into stripes or speckles of different shades.
- The AI pictures' outline check now fails a round blob for every armour piece, tool, bow, ingot and gem: it also compares the corners, points and gaps where MCSuperMods' drawing differs from a plain oval. MCSuperMods' drawn leggings now have a clear gap between the legs (the Gear set and Glowshard leggings icons change with them).
- An item can carry `minecraft:block_transformer` through `msm:components` (naming a block transformer of your data pack, or Minecraft's `minecraft:axe`, `shovel` or `hoe`): using it changes blocks as the transformer says. Before, the game refused it at load.
- Try it's first-run card no longer says commands do not run there: it says your functions and most of the game's own commands run in the chat box, and that `/spreadplayers` and the forms Try it does not know run only in the game.

- Five data pack forms that stop a real Minecraft server from starting are now refused before export, with plain words: a predicate or item modifier file that is a list or a bare id, a time check without its clock, a damage tag named without `#`, and a block transformer state in the old `{Name}` form.
- The function checker no longer breaks on valid lines that use a fake player name such as `#count` in a score (`execute if score`, `scoreboard players get` and `operation`, `team join`, a score in `tellraw`), a named random sequence, a `place jigsaw` target, or a block or particle from your own mod; these lines now check cleanly, and if the checker ever stops early it says so as a note instead of failing.
- Structures made in MCSuperMods now appear in the game. Before, every exported structure template (in data packs, mod jars and `.nbt` exports) loaded without an error but placed nothing but air, because its blocks were written in an older form that this Minecraft no longer reads. Structures you imported keep working, and old structure files still import.

## [1.5.4] - 2026-11-22

A test build: everything since 1.5.3, with the Showcase, the rest of vanilla parity 3 batch 2's work, and live world generation: the world map, value maps, Scatter and Compare with vanilla, the Creator's Map tab, the Studios' **See it on the map** and **Walk in it**, Try it's **My world generation** ground, the **Make a world** flows and three world cards in the Showcase.

### Added

- **The Creator draws your world while you answer**: the world flows and the Dimension flow open their live preview on a new **Map** tab, which shows the world your answers make (biomes, height, a side cut, the climate) and follows every answer, before anything is added to your mod.
- **See it on the map** and **Walk in it** in the Biome, Placed Feature, Tree and Dimension Type Studios: the live map of a world of yours that uses the element (**Seen in** when there are several), and Try it's **My world generation** ground on it.
- **Walk in it** under the world map in the preview panel opens Try it on your world at the map's seed and place.
- **See what you can make** has three new cards, now thirteen: **A world of islands**, **A world of tall mountains** and **A world of caves**, with clips that look round land made from the Coral Isles, Frost Peaks and Ember Caverns examples; **Make this** opens the Islands, Tall mountains or Caves only flow.
- **Minecraft's own biomes on the live map**: after you have pressed **Play** once, the world map, **Compare with vanilla** and Try it's **My world generation** show the biomes of Minecraft's own overworld and Nether where a world uses them (before that, their land is drawn in one colour and the notes say "Vanilla's biomes show here after you have pressed Play once."). The list is read from your own game on your computer and is never exported or sent anywhere.
- **The AI helper** knows the five Make a world flows and their answers, says that the map and the ground show its changes, and tells the limits of the preview in plain words. It never receives Minecraft's own world files.
- User guide: a new page, **The live world map**, and the worldgen, Try it, Creator, Very easy and See what you can make pages cover the world flows, the map and the ground.
- **Every kind of world generation now shows live** in the preview panel: noises and density functions as a **Value map** (**From above** at a chosen **Height**, or a **Side cut**); features, placed features, block providers and world additions as **Scatter** on a small patch of land (**From above**, **From the side**, with a count, and **The addition is on** to compare); **Structures** marks where spread-out structures may start; **Compare with vanilla** draws vanilla's world beside yours. Carvers say that carved caves show only in the game.
- **Try it: My world generation**: walk in a window of your own world (48 by 48 blocks, 32 high) around a place and seed you choose. It comes in stages (land, surface, then trees, plants and ores, which are about right) and is made again in place when you edit, keeping your placed blocks where it can. **Move up**, **Move down**, **Make the land around me** and **Show on the map**.
- **Make a world** on Home: five flows (**Islands**, **Tall mountains**, **One biome everywhere**, **Caves only**, **Empty sky with a start island**) each make a world type to choose in Minecraft's Create New World, with five examples (Coral Isles, Frost Peaks, Endless Blossom, Ember Caverns, Cloud Realm). The empty sky's start island comes with Skyblock; until then, play it in Creative.
- **Live world map** (a preview): a dimension, world preset, noise setting, biome, biome list, flat preset or surface rule now shows a map in the preview panel, worked out from your files the way the game does it and redrawn as you edit: **Biomes**, **Height**, **Side cut** and, for dimensions and presets, **Climate**. Choose the **Seed** (type one, **Roll a new seed**, or **Seed of one of my worlds**), move with **X**, **Z**, **Go to spawn**, zoom, drag or the keys, and hover for the biome and height. **Seen in** shows a part inside one of your dimensions or a plain world built around it; a biome lights up with its share of the view and **Find it**. Minecraft's own world files are read from your game and never exported. Notes say what is only about right (the End, and biome borders on 26.4-snapshot-7) and what is not drawn yet (carved caves, buildings, trees and ores on the map).
- **See what you can make**: ten cards that show what a mod can do, each with a short moving picture: a set of wood, a pet, plants that grow, a machine, a vehicle, a portal, sparkles, a trader, a liquid of your own and a lucky block made with Rules. They are on **Home** in Very easy mode (with no mod open, and in a new mod until it has things; after that behind **Show what you can make**), in a strip at the top of **New project**, and in **Help > Examples…** beside a showcased example (**What it looks like**). The palette has "Showcase: see what you can make". See [See what you can make](docs/guide/showcase.md).
- **Make this** on a card opens the Creator on the flow that makes that thing, so you make your own with your own name and colour; with no mod open in Very easy it first asks **What is your mod called?**, already filled in ("Elm Mod"). **See the example** opens the finished example as a new mod, or copies it into the open one.
- The moving pictures are drawn live by **Try it** from the examples themselves: nothing is filmed or downloaded, every clip carries a **Preview** tag, plays no sound and says in its caption what only happens in the game. Minecraft's own blocks in a clip are MCSuperMods' drawings and plain cubes.
- Only one clip moves at a time: the card under the mouse or with keyboard focus, else the first one in view. Press a card's picture to play or pause it; **Pause clips** stops them all. If your computer asks for reduced motion, or with the new setting **Play showcase clips** (Help > Settings, **Showcase**) off, cards show still pictures until you press one. A computer without WebGL shows drawn pictures and "This computer cannot show moving pictures here.", and both buttons still work.
- The Java project export now also includes traders (their levels, restocks, reputation, demand, work sites and **On trade** event) and shoulder pets, so no mob part is left out of it any more.
- **The AI helper** knows vanilla parity 3 batch 2: trader reputation, demand and work sites, villager looks and homes, fish buckets, hovering and phasing flight, the six habits and the dash, both shoulders, liquid mixing, cauldrons and bottles, boats, the 44 command argument types, hand-ordered tabs, game rules, statistics, the new Rules triggers, steps, checks and **What the player typed**, Script API 1.7, the **Villager look** and **Game rule** flows and every new answer, and the limits in plain words. Its schema reading of a mob now shows the fields of every goal and event action.
- User guide: a new **Boats** page, and the villagers and traders, fluids, mob behaviours, commands and tabs (with game rules and statistics), rules, scripting (Script API 1.7), eject, Creator, Try it and templates pages cover batch 2.
- The sample project `fixtures/sample-mobs-and-commands` (a merchant that remembers you, a villager look, two liquids with cauldrons and a bottle, eleven mobs with the new habits, larch boats, two commands, game rules, statistics and a hand-ordered tab) has an in-game checklist, and the guide now says that a colour code is typed without the `#`, where a boat can be placed and what a roosting mob saves.

### Changed

- A roosting mob that hangs when idle now always roosts within about eight seconds under a ceiling (still at a random moment before that).
- A yes-or-no game rule with lowest or highest values is now an error (the game refuses it), not a warning.
- The download is about 5 MB smaller: the Minecraft facts MCSuperMods carries are stored compressed.
- The AI helper no longer says that prices never change, that fluids cannot mix or fill cauldrons, that a player carries one shoulder pet, or that traders, storage, shoulder pets and fluids are left out of the Java project.

### Fixed

- **Upgrade project target** to 26.4-snapshot-7 now removes `default_block` from noise settings (as elements and written inside dimensions and world presets), which that version does not have; before, the upgraded project's export stopped on it.

- Java project export: the warning about events it leaves out now names all six such events, not two.
- The Command Studio's colour argument says "such as ff8800, without the #".
- Java project export: a command now checks every typed value before it runs, as in the Fabric mod jar, so a dimension that does not exist is refused instead of the command running anyway.

## [1.5.3] - 2026-11-22

A test build: everything since 1.5.2, with the drawn pictures and vanilla parity 3 (the Showcase on Home and New project comes in a later build).

### Added

- **Drawn pictures in a Minecraft-like style**: every picture the Creator, the starters, the examples and Surprise me make is now drawn by MCSuperMods in a style close to Minecraft's: a few shades of each colour that lean warm in the light and cool in the shadow, light from the top left, clumpy texture, a dark outline round items, and bricks, planks, bark, leaves, ores, tools and armour that look like what they are. The pictures are MCSuperMods' own drawings, never copied or recoloured from Minecraft's textures. They need no key and no internet. See [Drawing pictures](docs/guide/pictures.md).
- **Draw…** beside **Make with AI** (Very easy mode: **Draw it for me**) on the Creator's picture fields, the Block and Item Studios' pictures and texture slots, the texture painter and **New texture…**: pick what it is, a **Colour**, a **Second colour**, a **Finish** and the **Detail**, look at six variations, press **New looks** for six more and **Use this picture**. One **Undo** puts the old picture back. In the Creator it starts on the colour you chose for the thing (**The thing's colour**). The Particle Studio's **Draw frames…** draws all four frames at once, and **New texture…** can **Start from** a **Drawn picture**.
- **Draw a skin** in the Entity Studio (Very easy mode: **Draw its skin**) draws a skin on the boxes of the mob's own model, as **Fur**, **Scales**, **Smooth**, **Stone** or **Slime**. It is greyed out, with the reason, for a model whose faces are mapped one by one.
- The AI helper draws its textures with the same recipes (it can ask for any of 80 kinds of picture, a second colour, a finish and a seed), and AI pictures' clean-up uses the same shades as drawn pictures.
- **Try it** draws Minecraft's terrain (stone, dirt, grass, sand, gravel, cobblestone) and wood (planks, logs, leaves) as MCSuperMods' own pictures when your Minecraft folder is not set up, instead of plain coloured cubes. Other blocks stay plain cubes, and the panel still says so.
- **Plants that grow**: four new block types in the Block Studio's **Type** section (group **Plants**): **Grows in long strands** (like kelp, weeping, twisting and cave vines, with glowing berries if you like), **Grows tall like sugar cane** (a cane, a cactus that hurts or a bamboo-like stalk with leaves and a shoot), **Spreads over any side** (like glow lichen) and **Tips when you stand on it** (a big and a small dripleaf). They grow with random ticks and bone meal, need the ground they grow on and drop as vanilla's do. The Creator's new **Cave plants** and **Desert plants** flows and Very easy's **Grows in long strands** and **Grows tall like sugar cane** make them. See [Growing and climbing plants](docs/guide/block-types-and-plants.md#growing-and-climbing-plants).
- **Flower pots of your own**: **A flower pot** takes the vanilla and project plants it lists (**Plants it takes**); vanilla's own pot is not changed, and a potted plant can name your pot. The Creator's **Flower pot** flow and Very easy's **A flower pot** make one.
- **More blocks age like copper**: rods (a lightning rod), buttons, pressure plates, fences, fence gates, walls and containers, which keep their items as they age. Lightning now scrapes project blocks back as it scrapes copper. The **Copper set** flow offers the six new pieces and a chest that joins into a double chest.
- **Storage 2**: a chest can be a **Double chest** (two side by side join into one of six rows), **Different for every player** (each player's own contents, like an ender chest), and containers and machines can **Hold water**. The **Storage crate** flow asks for the first two. See [Containers and machines](docs/guide/containers-and-machines.md).
- **Block sounds of your own**: the Block Studio's **How it sounds** section gives a block its own breaking, walking, placing, mining and landing sounds (Minecraft's or your own), with volume and pitch, and doors, trapdoors, buttons and plates their own open, close, press and release sounds and rules (**Own door sounds**). The **Sound type** list holds every sound type of the Minecraft version. The **Wood set** flow asks for **Door and trapdoor sounds** and takes an **Own door sound** file. On Minecraft 26.4 a change shows after the world is opened again. See [Block sounds](docs/guide/sounds.md).
- **Shovels and hoes on your blocks**: the components `msm:flattenable` (a shovel makes a path) and `msm:tillable` (a hoe tills it), beside stripping.
- **Rules for vanilla blocks**: a new **Vanilla block rules** Studio says what an axe, a shovel, a hoe and honeycomb turn Minecraft's own blocks into, how they age and how they burn, and warns when a rule replaces one Minecraft already has. It needs the Fabric mod jar; ageing vanilla blocks works on Minecraft 26.3 only. See [Rules for vanilla blocks](docs/guide/adding-to-vanilla.md#rules-for-vanilla-blocks).
- **Four flows that work in plain vanilla packs**: **Banner pattern** (a pattern for the loom with its banner and shield pictures and the pattern item), **Armour trim** (a trim drawn in greys the game recolours, its smithing template and copy recipe), **Glider** (wings to glide with, as an elytra) and **Pot pattern** (a decorated pot face and its sherd). Very easy's **Make a painting** is now **Make a painting or pattern**, **Make armour** offers the trim and **Make an item** the glider.
- **More data and resource pack files**: pot patterns, block transformers, test environments and test instances, sulfur cube kinds, whole-number and decimal-number providers, screen effects (post effects), shader programs and waypoint styles, each with a template and an example. **Import assets** has a **Shaders** folder for `.vsh`, `.fsh` and `.glsl` files, which are copied as they are and not checked.
- **Templates and examples**: 15 more block templates (the plants, a flower pot, a double chest, a chest for every player, a block and a door with their own sounds, a copper-like rod, rules for vanilla blocks) and 22 more examples (274 templates, 67 starters, 186 examples in all). The sample project `fixtures/sample-plants-and-storage` has an in-game checklist.
- **Try it**: the new plants grow with **Grow** (one bone meal), pots take their plants, double chests open as one 54-slot mock-up, own sounds show as captions, and a new **Lightning** tool scrapes blocks that age.
- **The AI helper** knows the new plant types, pots, storage options, own sounds and set types, rules for vanilla blocks, the new data kinds and the seven new flows, and draws 14 more kinds of picture (94 in all: strands, stalks, lichens, dripleaves, pots, pattern items, sherds, gliders, banner and shield patterns, trim layers, glider wings and pot faces).
- The Java project export includes the new plants, pots, the six new ageing types, lightning, the storage options, own sounds and set types, and flattening and tilling. Rules for vanilla blocks are not in it yet.
- Plugin API 1.19.0: `BlockFacts.soundTypes`, `soundModel`, `vanillaPairs`, `plantSoils` and `soundSetEvents`.
- **Traders that remember you**: a trader can keep a standing with each player (**Remembers how you treat it**): hits raise its prices for that player, trades and gifts lower them, and it forgets slowly each day. **Prices rise with demand** after heavy trading, and **Restocks at** sends it to a work site block to restock. Villagers sleep in your own beds, and a **Villager look** (a new Studio) dresses villagers born in the biomes you list.
- **Liquids that mix, fill cauldrons and go into bottles**: a liquid can have **Mixing** rules (what its source and flowing blocks become next to water, lava or another of your liquids, so you can make your own cobblestone-like generators), a **Cauldron** that fills in levels and a **Bottle** you drink, with food and effects.
- **Mobs 2**: fish and other swimmers can be **caught in a bucket** (it keeps the name and health); two pets per player can ride on the shoulders; mobs can **hover**, **fly through walls while charging**, **swoop** and **roost** upside down; and six habits: **Collects items** (for its owner or to a note block), **Digs up items**, **Plays dead**, **Barters**, and a **Dash** for mounts. New sections **Bucket** and **Habits** in the Mob Studio.
- **Boats of your own**: an item can be **A boat** (or a **Raft**) with **Has a chest boat**, drawn and steered like Minecraft's boats, crafted from your planks and placed by dispensers.
- **Commands, game rules and statistics**: commands take 44 kinds of argument (dimensions, times, colours, biomes, items, loot tables and more); a mod can have its own **game rules** (on or off, or a number) and **statistics** (a count, a distance or a time), each with its own Studio; creative tabs can list their items **In your own order**.
- **Rules 2**: six new triggers (**A player crafts**, **picks up**, **eats**, **goes to sleep**, **wakes up**, **gets an advancement**), the steps **Open a dialog**, **Add to a statistic** and **Set a game rule**, the conditions **The game rule is** and **The statistic is at least**, and **What the player typed** for a command's arguments. Events can **open a dialog** too.
- **Try it** draws slabs, stairs, doors, fences, gates, trapdoors, buttons, pressure plates, crops, leaves, walls, panes, cauldrons, glass and more with MCSuperMods' own shapes when your Minecraft folder is not set up, instead of the missing-picture pattern.
- **New Creator flows and answers**: **Villager look** (new clothes for the villagers of a biome) and **Game rule** (a world setting of your own, which can greet joining players and count it); the Wandering merchant can remember how you treat it, raise prices with demand, restock at its work site and barter for gold; the Pet can sit on either shoulder, bring you items and dig things up; the Water mob can be caught in a bucket and play dead; the Flying mob can float like a ghast or fly through walls like a vex, swoop and roost; the Mount can dash; a Fluid can fill cauldrons and bottles and mix with water; the Wood set has boats; a Custom command can have its own game rule; a Creative tab can be in your own order. 9 more examples (195 in all), 57 flows, 98 kinds of drawn picture (boats and villager clothes).
- **Try it** shows trader prices that follow your standing and demand, fish buckets, shoulder pets, hovering mobs, boats, cauldrons and bottles, and liquids mixing, and draws Minecraft's vanilla block pictures as plain colours instead of the missing-picture pattern.
- The Java project export also includes village jobs, liquids with mixing, cauldrons and bottles, villager looks, game rules, statistics, rules for vanilla blocks, all 44 command argument types, hand-ordered tabs, opening dialogs, boats, fish buckets, mount storage, hovering, phasing, the dash, the six habits and project beds as villager homes. Traders and shoulder pets are not in it yet.
- Script API 1.7 (`World.gameRule`, `setGameRule`, `Player.stat`, `addStat`, `openDialog`, the events `item.crafted`, `item.picked_up`, `player.ate`, `player.slept`, `player.woke`, `player.advancement`, and `args` on a command's own event) and plugin API 1.20.0.

### Changed

- Projects you made before keep the pictures they have: nothing is redrawn by itself. Only what flows, starters and examples make from now on is drawn. Paintings keep their placeholder landscape, vanilla mob variant skins get an even coat, and drawn pictures are 16 by 16.
- **Ages over time, like copper** in the Block Studio is now **Ages like copper (over time)**.
- A double chest has no **Holds water** switch: it always holds water, as Minecraft's chests do, and says so.
- Limits that stay: a project pot holds only the plants it lists, and plants vanilla pots with a model of their own look flat in it; copper golems do not wax or scrape project blocks; project rods do not attract lightning; a chest for every player is one store per block id; machines cannot age; new block types, pots and companions need a game restart (Play says **Restart needed**), and none of this is in vanilla packs.

## [1.5.2] - 2026-11-21

### Added

- **Vehicles**: make cars, tanks, planes, helicopters, hovercraft and boats. Players place one from its item, get in, drive with W, A, S and D and pick it up by hitting it while sneaking. A vehicle can need fuel, hold ammunition, fire a cannon from a turret that follows the look (R and V), take damage and be repaired, carry a chest's worth of items, be painted and sound a horn (H). The Creator's **Car**, **Tank**, **Plane** and **Boat** flows (group **Vehicles**), **Make a vehicle** in Very easy mode, eight templates and the **Vehicle Studio** make them. A vehicle needs the Fabric mod jar and a restart the first time. It is not in a Java project or a vanilla pack. See [Vehicles](docs/guide/vehicles.md).
- **Keys of your own**: a **Key bind Studio** adds a key to Minecraft's **Controls** screen that runs events when pressed, held or let go. G is "Quick actions" in Minecraft 26.3, so a key on G warns about the clash. See [Keys and the screen](docs/guide/keys-and-hud.md).
- **Things on the screen**: a **HUD Studio** makes bars, rows of icons and numbers (mana, stamina, a score, coordinates, a vehicle's fuel) with a preview of a drawn screen, shown and changed from events, Rules and scripts. Vehicles show a small dashboard of their own.
- **Rules for keys, vehicles and the screen**: **A player presses a key**, **lets go of a key**, **holds a key**, **Someone gets in the vehicle**, **gets out**, **The vehicle fires**, **is destroyed**, **Every few seconds while the vehicle is driven**, **Show on screen**, **Hide from the screen**, **Show a number on screen**, and readings for a vehicle's fuel, damage and ammunition. **Make an explosion** is now a plain step.
- **Script API 1.5**: `player.showHud`, `hideHud` and `setHud`, `entity.vehicle`, `passengers`, `isVehicle` and `asVehicle()`, a `Vehicle` type (fuel, damage taken, ammunition, driver), and the events `key.pressed`, `key.released`, `vehicle.mounted`, `vehicle.dismounted`, `vehicle.fired` and `vehicle.destroyed`.
- **Try it** drives your vehicles and presses your keys, and draws your on-screen elements. Weapons, storage, paints, explosions and sounds are said as "Only in Minecraft".
- The events editor gains **Explode**, **Show / Hide a HUD element** and **Set a HUD element's value**.
- Plugin API 1.16.0 and 1.17.0: `TargetFacts.controls` and `TargetFacts.vehicles`, and Creator groups.
- **Twenty more block types**: beds (sixteen colours, bed or sleeping bag rule), cakes eaten a slice at a time, berry bushes, tall plants, potted plants, vines, sea pickles, carpets, snow-like layers, cocoa-like pods, candles, ladders, torches (with their wall form), lanterns, chains, rods, signs and hanging signs, stems that grow a fruit and scaffolding. Pick them in the Block Studio's **Type** section, from 25 new templates, or from the Creator's new **Lights**, **Bed**, **Cake** and **Copper set** flows. The **Wood set** also makes signs and hanging signs, the **Stone set** can age like copper and the **Crop** flow can make a **Bush with berries**. Villagers do not use project beds, and project layers never melt. See [Block types, families and plants](docs/guide/block-types-and-plants.md).
- **Waterlogging, ageing like copper and waxing**: a block can hold water, and a block can age through four stages with a waxed copy that honeycomb makes and an axe undoes. The Block Studio has **Can stand in water** and **Ages over time, like copper** with **Make the next stage**, **Make a waxed copy** and **Make the whole set**.
- **Bags and bundles**: an item can be **A bag that holds things** (a chest, hopper or dispenser window that opens from the hand and keeps its contents in the item) or **Works like a bundle**. The Creator has a **Backpack** flow and Very easy mode a pick, **A bag that holds things**. Bags never go into other bags or shulker boxes. See [Bags and bundles](docs/guide/blocks-and-items.md#bags-and-bundles).
- **Commands and creative tabs of your own**: a **Command Studio** (the name and other names, the words after it, who can use it, an event or a function to run, a message back) and a **Creative Tab Studio**, with the Creator's **Custom command** and **Creative tab** flows, three templates and two examples. In Very easy mode, **Make your mod do something**. A command named like a vanilla command is not registered, text typed by players reaches a function as it is, and functions run with operator rights. See [Commands and creative tabs](docs/guide/commands-and-tabs.md).
- **Rules for placing, explosions, commands and riding**: **A player places a block** with **Stop the placing**, **Something explodes** with **Stop the explosion** and **Keep the blocks safe**, **A player types the command**, **A player gets on something** and **gets off something**, the steps **Ride something** and **Get off**, the checks **Someone is riding**, **Something is facing a way** and **What caused it**, **The way it faces** and the place **In front of here**.
- **Script API 1.6**: the events `block.place`, `world.explosion` and `command`, `entity.ride` and `dismount`, `world.itemsNear` with `DroppedItem`, and `item.contents`. Placing and explosions need two small hooks into Minecraft's code (the first Mixins of the runtime). See [Script API 1.6](docs/guide/scripting.md#script-api-16).
- **A sample for all of it**: `fixtures/sample-vanilla-blocks` has one block of each new type, ageing sets, bags, a bundle, two commands, two creative tabs, a script and a rule book.
- Plugin API 1.17.0: target facts for bed rules, dye colours, stem tags, the vanilla block model templates, command names and argument types, and the vanilla placed feature order. Worldgen reports `worldgen.vanilla-feature-order` when two vanilla features are the wrong way round.

- **Surprise me**: not sure what to make? The new first tile on Home (also a button on Home with no mod open, **File > Surprise Me…** and the command palette) makes a small random mod in a theme such as Ruby, Frost or Void: an ore or a set of tools and armour, then a few of a block, a weapon, a food, a mob or pet, a potion or effect, a plant, sparkles and a portal, and sometimes a rule. You see it all first, with pictures, then **Make it**, **Roll again** or **Change theme**. The seed is shown, so the same seed always gives the same mod. It is one step, so **Undo** takes it all back; with no mod open it starts a new one named after the theme.
- **AI pictures**: make textures from a description with **Make with AI** (in Very easy mode **Make it with AI**) on the Block, Item and Particle Studios' pictures, the Creator's picture fields and the texture painter. Pick an image service in **Settings > AI pictures** (Retro Diffusion, made for pixel art, or OpenAI) and paste your own key; it is stored encrypted and only the description you type is sent, never your project files. Each round makes four pictures, shown as drawn and cleaned up into Minecraft style (16 or 32 pixels, a few shades a colour, a clear background and an outline for items); pick one, and one **Undo** takes it back. The Creator and **Surprise me** gain a **Use AI pictures** switch (off by default) that makes each new block and item picture when you press **Create** or **Make it**, keeping the built-in picture where a request fails. The service bills your account for each picture.
- **Pick for me** in the Creator fills in every question with random answers that work.
- **More Home tiles**, now under headings: **Make a chest or machine**, **Make a recipe**, **Make sparkles**, **Make a magic wand**, **Make a world or biome**, **Make a building**, **Change drops and trades**, **Change how Minecraft looks**, **Make a painting** and **Make a sound or music**. Every Creator page can now be reached from Home, and the recipe, building, biome and resource pack starters are added to your mod in one click.

- **Try it shows what happens**: your rules and events run when you use, break and step on your blocks, mobs spawn and wander, particles and portals show, and **What happened** lists each step, with what only Minecraft can do said as "Only in Minecraft".
- **Scripts run in Try it**: your project's scripts answer clicks, breaking, placing, commands and chat in the preview, in a closed-off sandbox. What only the game can do is said as "Only in Minecraft", and a script that runs for more than 2 seconds (an endless loop) is stopped and started again. Rules with checks, chances, repeats and waits now say each step under the rule's name in **What happened**, and an error names the rule and the step it stopped at.
- **Try it worlds**: start the test area on a **Grid**, a **Flat world**, a **Quick world** you shape yourself, or a piece of one of your own saved worlds (**From my world**, read only, never changed).
- A **Try it** page in the user guide: how to open it, the keys, the tools and the clock, mobs, particles and portals, **What happened**, and the full list of what Try it cannot show. The link on Try it's first-run card opens it.
- **Skies and rules of your own**: a **Dimension Type Studio** sets a dimension's sky picture and sky, fog, cloud and sunrise colours (with a small preview of the sky), the sun, moon and stars, light, a fixed time of day or the day and night clock, the rules (beds, respawn anchors, piglins, monsters burning, fast lava, water evaporating, raids) and the height. The **Dimension** flow's new answer **Give it its own sky and rules** copies the chosen sky into a dimension type of your own with your sky and fog colours, time of day and beds. Templates **Moon dimension type** and **Nether-like dimension type**. Plugin API 1.18.0.
- **Traders**: a mob can sell things through the villager trading screen. The Entity Studio's **Trader** section (**Trades with players**, **Levels**, **Restocks**, **On trade**, **Trade sound**, **Trades from**) and its trade editor (**Price**, **Product**, **Uses before restocking**, **Trading XP**) set the trades of each of up to five levels, or borrow a vanilla villager's list. The Creator's **Wandering merchant** flow and the Very easy tile **Make a trader** make one from a few questions. The merchant levels up as you trade and restocks twice a day or never.
- **Village jobs**: a new profession for vanilla villagers, with a job site block of your own, the apron villagers and zombie villagers wear, trades for five levels and its own work sound. The **Profession Studio** edits it and the Creator's **Village job** flow makes one, with its workbench block. In Very easy mode My things shows a **Village job** card.
- **Mobs that carry things**: the **Storage** section gives a mob a chest's worth of slots (**Size**, **Needs a chest put on it first**), opened by sneaking and using it or with the inventory key while riding. The Mount flow gains **Carries a chest**.
- **Shoulder pets**: the **Shoulder** section makes a tamed small animal jump onto its owner's shoulder, and off again when the owner is hurt, sneaks, sleeps, rides, swims or flies. The Pet flow gains **Rides on your shoulder**.
- **Fluids**: liquids of your own with a bucket. The **Fluid Studio** (**Preview**, **Liquid**, **Flow**, **Pictures**, **Something inside**) and the Creator's **Fluid** flow make a liquid that behaves like water, lava or neither, with a colour, vanilla's moving pictures or your own, a flow speed and reach, new sources from two pools, an effect on whoever is in it, a bucket and, if you choose, lakes. Works on Minecraft 26.3 and the 26.4 snapshot, the second through a small runtime hook. In Very easy mode **Make a block** offers **Fluid** and My things a **Liquid** card.
- **Try it** shows a merchant screen for your traders (nothing is paid or given), pours your fluids from their buckets (they do not flow), and has a **Sky** choice that shows a dimension type's sky colour. Storage, shoulder pets and village jobs are said as "Only in Minecraft".
- New templates **Wandering merchant**, **Pack mule**, **Shoulder pet**, **Village job**, **Water-like fluid** and **Lava-like fluid**, the examples **Village blacksmith job**, **Oil well** and **Roadside merchant**, and a sample, `fixtures/sample-villagers-and-fluids`. See [Villagers, traders and pets that carry things](docs/guide/villagers-and-traders.md), [Fluids](docs/guide/fluids.md) and [A sky and rules of your own](docs/guide/worldgen.md#a-sky-and-rules-of-your-own-dimension-types).
- Plugin API 1.18.0 also adds trade sounds, vanilla job sites and trade sets, and the fluid model and tags to the target facts.
- Not in the Java project export or the vanilla packs: traders, village jobs, storage, shoulder pets and fluids need the Fabric mod jar.

- **World backups**: before MCSuperMods installs a data pack into one of your worlds, it saves a copy of the whole world first and keeps the last five for each world. **Settings > World backups** turns it off or on, sets how many to keep, and restores a backup next to the world (never over it).
- **A warning before renaming or removing something you already exported**: MCSuperMods remembers which blocks, items, mobs and other things have left it in an export, an install, Test in Minecraft or Play. Renaming or removing one of them now warns that worlds already using it lose those blocks, items or mobs; you can still go on.

### Changed

- **Updates install when you close MCSuperMods.** A downloaded update now also installs quietly the next time you close the app, so the new version is there when you start it again. **Restart to update** still installs it straight away. Unsaved changes are asked about first, and **Cancel** keeps the app open without installing.
- Plugin API 1.18.0 declares the command and creative tab definitions a Java project generator receives (`JavaProjectInput.commands` and `creativeTabs`).

## [1.5.1] - 2026-11-14

### Added

- **Try it** (F6, or the Try it button next to Play): a small test area inside MCSuperMods. Walk or fly around, place and break your blocks and see every state (stairs, doors, fences, slabs), open doors and press buttons, grow crops with **Grow**, light blocks with **Power**, hatch your mobs from their spawn eggs and watch them wander, and see your particles and portals. It needs no Minecraft, changes as you edit, and lists under **What happened** what only the real game can show. It is a preview, not the game: press **Play in Minecraft** for the real check.
- The AI helper knows the block types, their textures and loot presets, seeds with their own item id, and the Wood set, Stone set, Crop and Tree flows.
- **Your own sounds work in the game**: every key of a project's `sounds.json` is now a registered sound event, so in MCSuperMods' own fields (the **Play sound** action, an effect's or throwable's sound, mob sounds, `world.playSound` in scripts) you write the plain key, and the pickers list the project's sounds before the vanilla ones. In vanilla fields keep writing `{ "sound_id": "..." }`. A new sound key needs a game restart.
- **Mob sounds**: the Mob Studio's new **Sounds** section sets the **Ambient sound**, **Hurt sound**, **Death sound** and **Step sound** of a mob, and the **Ambient interval (ticks)**.
- **Blocks that react to mobs**: the actions of an **On step** event now apply to whatever stepped on the block, mob or player (`self` is the stepper, `run_function` runs as it), so a jump pad launches pigs too. The step cooldown is counted per dimension.
- **Script commands**: `world.runCommand` and `world.runFunction` accept a position and run there (without one, at the world spawn point), and `entity.runCommand` and `entity.runFunction` run as and at the entity.
- The Java project export writes `ModSounds.java` for the project's sounds and the mob sound overrides.
- Plugin API 1.7.0: `JavaProjectInput.soundEvents`, the project's sound event keys for Java project generators.
- **Block shapes**: the Block Studio's new **Shape** section gives a block an outline and collision other than a full cube. Pick a preset (**Bottom half**, **Top half**, carpet, pillar, **Plant (cross)**) or **Custom boxes** (up to 16 boxes in pixels), or use **From model** to read the boxes from the block's model in one undoable step; the picture beside the section draws them. **Walk-through** lets players and mobs pass through (like plants) and **See-through** lets light and the view through like glass: no suffocation, no hidden neighbour faces, no mob spawns on top. How a texture draws (solid, cut-out or see-through) still comes from its pixels. Templates **Half block**, **Plant (cross)** and **Glass-like block**, and the sample mod's `ruby_slab`, `ruby_sprout` and `ruby_glass`. Two new warnings in **Problems**: `blocks-items.model-not-cube` (a block with a non-cube model of your own but no shape) and `blocks-items.transparent-texture-on-solid-block` (a see-through texture on a block that is not see-through). The Java project export writes the shapes too. Rotation, stairs, real slabs, doors, fences and crops are not part of this yet; the guide's **Block shapes** section lists them.
- **Villager trades**: new data kinds `villager_trade`, `trade_set` and the villager trade tag, and the Creator's **Villager trade** flow (group **Worlds**) add a trade to a profession of the vanilla villagers, with four trade templates, an example for each of the three kinds and a fletcher trade in the sample data pack. A new trade is a candidate that villagers can offer, not a guarantee.
- **Ore that generates**: the Custom ore flow and starter have a new **World** step. With **Generate in the world** (on by default) the ore generates underground in every overworld biome of newly generated chunks, with your **Vein size**, **Veins per chunk**, **Lowest height** and **Highest height**; the Scripted ore starter's ruby ore generates too. Projects made before are unchanged until you reopen them with **Edit in Creator**. The ore replaces stone and deepslate.
- **World additions**: a new element kind (sidebar **World additions**, template **Ore in the overworld**) adds placed features and natural mob spawns to vanilla biomes and biome tags without replacing any vanilla file, edited in the **World addition** Studio (**Biomes**, **Features** with their step, **Spawns**). Only newly generated chunks get the features.
- **Extra drops**: a new element kind (sidebar **Extra drops**, template **Extra mob drop**) adds drops to vanilla mob, block and chest loot tables on top of their usual drops, edited in the **Extra drops** Studio (tables suggested by **Mobs**, **Blocks** or **Chests**, simple drop rows with a count, a chance and **Only when a player kills it**), and the Creator's new **Extra drop** flow (group **Worlds**). Extra drops come back after `/reload`; a world data pack that replaces the whole table wins.
- **Fuel and compost**: the Item Studio's new **Fuel and compost** section (and the Block Studio's **Block item** section) makes your items burn in a furnace (**Burns in a furnace**, **Burn time (seconds)**) and go in a composter (**Compost chance**, 30% to 100%).
- **Ten new triggers** in a **Triggers** part of the Events editor: for items **On hit**, **On use on a block**, **While held** and **While worn**; for blocks **On break**, **On place**, **On random tick** and **On entity inside**; for mobs **On tick** and **On spawn**. Repeating triggers run at most every 5 ticks, and together at most 2,000 times per server tick. Scripts reach every trigger through `run_script`.
- **Saved data for scripts**: `entity.data` (so `player.data`) and `msm.storage` keep values across `/reload`, closing the world, death and travel between dimensions, separately for each namespace (keys up to 64 characters, 16 KiB per entity and 1 MiB per world for each namespace).
- Templates **Fuel item**, **Life-steal sword (item triggers)**, **Bounce pad (block triggers)**, **Ore in the overworld** and **Extra mob drop**, and the examples **Ore that generates**, **Zombie drops a ruby**, **Fuel log**, **Life-steal sword**, **Night-vision helmet** and **Script: kill counter**.
- **Problems** checks the new content: a spawn whose largest group is below its smallest, a placed feature that would generate twice in a biome, an extra drop's item that does not exist, a pool that is not a valid loot pool (every pool is checked against the vanilla loot pool of the project's Minecraft version), **While worn** on an item that is not armour, **On entity inside** on a full solid block, and a note when a fast repeating trigger runs a function or a script.
- The Java project export writes world additions (`ModWorldgen.java`), extra drops (`ModLoot.java`), components on block items and the ten triggers.
- Plugin API 1.8.0: the data folders `villager_trade` and `trade_set`, biome and loot additions and compost providers for plugins.
- **Potions and brewing**: a new element kind (sidebar **Potions**) adds real potions to the game, of your own status effects or vanilla ones, with a brewing ingredient and base potion, a longer version (redstone dust, id `long_<name>`) and a stronger one (glowstone dust, id `strong_<name>`), and splash and lingering bottles; tipped arrows come with the lingering potion. Your potions are in the creative inventory and work with `/give`, loot tables and potion tags. The export writes up to 15 brewing recipes and the four item names. Potions need the Fabric mod jar: the vanilla packs leave them and their brewing recipes out (a brewing recipe naming a potion the game does not know would stop the whole data pack loading) and warn once (`blocks-items.potion-needs-jar`). New guide chapter **Potions and brewing**.
- **Potion Studio**: the potion's names and ids, its effects (time, level, faint, particles, icon), the brewing ingredient, the longer and stronger versions, splash and lingering, and the brewing chain as steps. The Effect Studio's new **Potion** section lists the potions of the effect and has **Make a potion**, one undoable step. **Problems** reports a potion naming an effect that does not exist, two potions brewed from the same ingredient and base, and a version id that another potion already has.
- **Creator flows**: **Potion** (group **Magic**), with a new effect of its own or a vanilla one, its brewing ingredient and its versions; the **Status effect** flow's **How players get it** gains **A brewed potion**; **Mob skin** (group **Mobs**) gives a wolf, cat, pig, cow, chicken or frog a new skin with placeholder textures of the right size, in a biome you pick or everywhere; **Goat horn** (group **Gear**) adds a goat horn call with a vanilla sound or your own `.ogg`, its length and range, a recipe and, if you like, goats dropping it. Mob skins and goat horns work in vanilla packs.
- **New data kinds**: skins for wolves, cats, pigs, cows, chickens, frogs and zombie nautiluses; sound variants for cats, pigs, cows and chickens; goat horn instruments; enchantment providers; timelines and world clocks; fonts and texture atlases in the resource pack; and tags for banner patterns, dialogs, instruments, points of interest, potions, timelines, features and superflat presets. Each has a sidebar heading of its own and an example in the gallery. Wolf sound variants and trial spawners are left out until the schema data they are checked against is updated.
- **Script API 1.1** (runtime 1.5.0 or later): `player.inventory` (read, set, count, find and remove items, change item components), `entity.equipment` and `setEquipment`, item names, durability and components, experience, hunger and game mode, titles and the action bar, boss bars (`msm.bossBars`, 32 per namespace), damage of a type with an attacker, raycasts up to 128 blocks, teleports to other dimensions, `msm.players()` and `msm.getWorld()`, and six events: `player.tick` (with an interval of at least 5 ticks), `player.respawn`, `player.leave`, `player.changeDimension`, `player.chat` (cancellable) and `entity.damaged` (the health actually lost, after armour; it fires once for a killing blow too, before `entity.death`); `entity.hurt` gains `source` and `direct`. A block placed event, changing damage amounts, commands and creative tabs of your own are not possible yet.
- Templates **Potion of a custom effect**, **Potion with longer and stronger versions**, **Brewing recipe**, **Brewing recipe: splash potion**, **Wolf variant**, **Cat variant**, **Goat horn instrument**, **Icon font**, **Full set bonus** and **Boss bar countdown**, and 30 new examples, among them **Potion of the custom effect**, **Brewed with your own item**, **Snowy wolf skin**, **Custom goat horn**, **Script: full set bonus**, **Script: teleport staff** and **Script: boss fight bar**.
- The Java project export writes potions (`ModPotions.java`).
- Plugin API 1.9.0: `JavaProjectInput.potions` and the data folders of the new data kinds.
- **Block types**: the Block Studio's new **Type** section turns a block into a log or pillar, a block that faces the player (four or six ways), a slab, stairs, wall, fence, fence gate, door, trapdoor, button, pressure plate or pane, each a real vanilla block class that connects, turns, opens and stacks like vanilla's. **Textures** name each face in words and the Studio draws the generated models; **Own models (instead of the made ones)** replaces them. Doors, trapdoors, buttons and plates take a **Set type** (wood, cherry, bamboo, crimson, warped, iron, copper, gold, stone, polished blackstone) and fence gates a **Wood type**; a block can burn (`msm:flammable`) and an axe can strip it (`msm:strippable`).
- **Crops, saplings and leaves**: crops with 1 to 15 growth stages, seeds of their own, produce and villager farming; saplings that grow a tree of your project through bone meal, a two-by-two tree and a tree near flowers; leaves that decay, drop saplings, sticks and an extra item, and take a biome foliage, grass, dry foliage or one-colour tint (shown in the game only). A block's item can have its own id (a crop's seeds).
- **Tree Studio**: the worldgen feature of type `minecraft:tree` opens in a Studio with **Trunk**, **Leaves**, **Below the trunk** and **Decorators** sections, and a new template **Tree for a sapling**.
- **Creator flows** **Wood set**, **Stone set**, **Crop** and **Tree** (group **Blocks**) make whole families with recipes, tags, stripping, burning, composting and, if you choose, trees and wild crops that generate in newly generated chunks; the Simple block flow has **When placed**. The Creator previews a set as a row of blocks.
- 18 templates (a block of each type, plus **Tree for a sapling**), 4 starters, 6 examples (a wood set, a stone set, a crop, a tree, a machine-like block and a vault door) and 15 new placeholder patterns; **Problems** checks the new types (18 `blocks-items` codes).
- The Java project export writes the block types, crops, saplings and leaves, stripping, a client entrypoint for tinted leaves and block item ids of their own.
- Plugin API 1.10.0: `TargetFacts.blocks` (`BlockFacts`: the set type and wood type names).
- **Mob bases and movement**: the Entity Studio's new **Kind of mob** section (**Creature**, **Farm animal**, **Pet**, **Monster**, **Flying creature**, **Water creature**, **Fish**, **Ambient**) and **Base** (plain mob, animal or monster), and a **Movement** section: **Walks**, **Flies** (with **Flying speed** and **Hovers in place when idle**), **Swims (lives in water)** (with **Dries out after (ticks)** and **Breathes air**) or **Walks and swims**. A new spawn rule for animals and one for water animals.
- **Ranged attacks**: the **Ranged attack** section (**Shoots projectiles**: arrows, snowballs, fire charges, wind charges, eggs or a throwable of your project) and the **Ranged attack** goal, with **Circles its target**; new goals **Tempted by items**, **Panic when hurt** and **Leap at target**.
- **Pets, babies and mounts**: **Taming** (food, chance, **Health once tamed**, sit, follow, defend, **On tame**), **Breeding** (food, **Baby size**, **Grows up after (ticks)**, **On breed**) and **Riding** (saddle, **Who can steer**, **Ridden speed**, **Jump strength**, **Riders**, **Saddle bone**, **Set the seat position**, **On mount**). A mob that can be tamed breeds only once it is tamed, as wolves and cats do.
- **Variants and boss bars**: **Variants** gives a mob several skins picked at random by weight or by biome (inherited by babies), and **Boss bar** shows a bar with a colour, a style, a range and sky and fog effects; boss music plays only in the End. The preview has a **Variant** switcher and **Show as a baby**.
- **State animations**: **Sit animation**, **Fly animation**, **Swim animation** and **Shoot animation** in the Entity Studio's **Appearance**.
- **Mobs without GeckoLib, and mobs on 26.4**: the new **Renderer** setting (**Automatic (GeckoLib when present)**, **GeckoLib only**, **Built-in renderer**) lets the runtime draw a mob itself from the same model and animation files. Mobs now export, register and render on the 26.4 snapshot; a project whose mobs all use the built-in renderer needs no GeckoLib download. It plays plain numbers with linear or smooth keyframes; Molang, other easings and sound or particle keyframes are left out (a warning names them).
- **Creator flows** **Pet**, **Farm animal**, **Mount**, **Flying mob**, **Water mob** and **Boss** (group **Mobs**), six preset models (four-legged, bird, fish, round flyer, two-legged and cube creature) with animations and placeholder skins, **Extra variants** (and a **Hostile archer** behaviour for the **Custom mob** flow). Every mob flow is available on both Minecraft versions.
- 7 mob templates (**Pet**, **Farm animal**, **Mount**, **Flying creature**, **Fish**, **Archer**, **Boss**), 6 starters, 7 examples (a tameable pet, a rideable flying mount, an archer with a throwable, a fish school with biome variants, a boss with a boss bar and a mob drawn without GeckoLib) and the sample project `fixtures/sample-creatures` with an in-game checklist for 26.3 and 26.4.
- The Java project export writes all of the above for 26.3: bases, movement, ranged attacks, taming, breeding, riding, variants and boss bars.
- The AI helper knows the bases, movement, the new components and goals, the renderer and the six mob flows.
- Plugin API 1.11.0: `TargetFacts.entities` (`EntityFacts`: the projectile items a mob may fire and the saddle tag).
- **Containers**: the Block Studio's new **Inventory** section (**Holds items**: **Storage**) gives a block slots: a **Chest** of 1 to 6 rows, a **Hopper (5 slots)**, a **Dispenser (3 by 3)** or a holder without a window (**No screen (holder)**), with **Keep contents when broken** for a 3-row chest (a shulker-box crate), **Hoppers can use it**, **Comparators read it**, open and close sounds and the events **On open** and **On close**. Players get the vanilla windows; a container fills from a loot table on its first opening.
- **Machines**: **Holds items** **Machine** makes a block with an input, a fuel and an output slot and a **Recipes** table of its own (ingredient, count, result, time, experience), or one that uses **Smelting**, **Blasting**, **Smoking** and **Campfire cooking** recipes faster or on a redstone signal. **Power** (**Fuel**, **Redstone signal**, **Always**), **Speed**, **Default time (seconds)**, **Screen**, **Comparator**, **Light while working** and the events **On start** and **On finish**. The textures **Front when open** and **Front when working** and the `open` and `lit` models change the look.
- **Creator flows** **Storage crate** and **Machine** (group **Blocks**), 8 templates (**Storage crate**, **Small crate (1 row)**, **Item holder**, **Hopper box**, **Dispenser box**, **Grinder machine**, **Fast furnace**, **Redstone machine**), 2 starters, 3 examples (**Loot crate in a structure**, **Ore crusher**, **Shulker crate**) and the sample project `fixtures/sample-machines`.
- **Script API 1.2** (runtime 1.6.0 or later): `world.getContainer(pos)` returns a container with `size`, `get`, `set`, `count` and `add`, for MCSuperMods containers and machines and for vanilla chests, barrels, hoppers and furnaces.
- **Problems** checks the new content: a layout field on the wrong layout, keep contents on anything but a 3-row chest, an event the block does not declare, a block with both a container and a machine, an unknown recipe type or item, and machine recipes on a block that is no machine. Machine recipes and the crafting recipes and loot tables of these blocks stay out of vanilla data packs. New guide page [Containers and machines](docs/guide/containers-and-machines.md).
- The Java project export writes containers and machines for 26.3 (`ModBlockEntities.java`, `ModRecipes.java`, block entity classes and the machine recipe classes). The AI helper knows the new components and flows.
- Plugin API 1.12.0: `BlockFacts.containerSounds` and `BlockFacts.machineRecipeTypes` in `TargetFacts.blocks`.
- **Portals**: the Block Studio's new block type **Portal** (section **Portal**: **Frame**, **Travel**, **Looks**) makes a portal like the Nether's: players build a frame of a block or tag you choose, light it with an item of your choice (flint and steel by default) or by an event, and step in to reach a dimension of your own, the Nether or the End, and back. It has a **Scale** (**8:1 like the Nether** or any number), **Arrive** (**In a linked portal**, which finds or builds an exit portal, or **On the ground**), a delay and cooldown, **Players only**, **Wobble and overlay**, particles (coloured dust in a colour of your choice), sounds and an **On travel** event. The new action **Light a portal (light_portal)** lights a portal from any event.
- **Creator flows**: the **Portal** flow (group **Worlds**) makes the portal, its frame block with a recipe and, if you like, a new dimension with a travel function; the **Dimension** flow gains **A portal (needs the Fabric mod jar)** under **How to get there**, and its **Key colour** is now **Key or portal colour**.
- 3 templates (**Portal to the Nether**, **Portal to the End**, **Trigger-lit portal**), 1 starter, 1 example (**Two-way sky portal**), 2 new placeholder patterns and the sample project `fixtures/sample-portals`; **Problems** checks portals (ten `blocks-items` codes). Portals need the Fabric mod jar: the vanilla packs keep the dimension and the travel function, and leave out the frame block's recipe and loot. New guide chapter **Portals**.
- The Java project export writes portals for 26.3. The AI helper knows the Portal flow and templates.
- Plugin API 1.13.0: `BlockFacts.portal` in `TargetFacts.blocks` (the Nether portal's sounds and particle).
- **Particles of your own**: a new element kind (sidebar **Particles**) adds a particle type to the game, drawn from one to 64 frame pictures with its size, lifetime, movement, tint, fade, spin, glow and collision. It works anywhere a particle can be named: the **Spawn particle** action, a block's ambient particles, an effect's particle, a portal's particles, leaves, scripts and `/particle`. Particles need the Fabric mod jar on the client and the server.
- **Particle Studio**: **Pictures** (reorder, paint, add a frame, **Split a strip into frames** as one undoable step, **Animation**), **Life and size**, **Movement**, **Colour and light** and a live **Preview** (**Burst**, **Stream**) that follows the game's rules.
- **Ambient particles**: the Block Studio's new **Ambient particles** section makes a block show a particle by itself, with a chance, a count, a place, a velocity and optional block states, on every type except portals.
- **Better Spawn particle**: a **Kind** (**A particle**, **Coloured dust**, **Block pieces**, **Item pieces**), **Motion X/Y/Z** for an exact velocity and **Show from far away**; up to 1000 particles per action. Project particles come first in every particle picker.
- **Retexture a vanilla particle**: a resource pack template (sidebar **Particle pictures**) gives a vanilla particle a picture of your own, in a plain resource pack.
- **Creator flow** **Particle** (group **Magic**): a spark, orb, puff, leaf or your own picture, with its size, life, movement, glow and fade, shown around a new block, sent by a new item or made alone.
- 5 templates (**Glowing spark**, **Falling petal**, **Smoke puff**, **Block with ambient particles**, **Retexture a vanilla particle**), 1 starter, 3 examples (**Blue flame**, **Drifting ember**, **Firefly jar**), 4 placeholder patterns and the sample project `fixtures/sample-particles`. **Problems** checks particles (lifetime range, clashing descriptions, particle types that need options, unknown or invalid options, a frame picture that is missing).
- **Script API 1.3** (runtime 1.7.0 or later): `world.spawnParticle` takes vanilla particle options objects (dust, block and item particles) and the options `motion` and `force`.
- **Script API 1.4** (runtime 1.8.0 or later): `world.dayTime`, `world.isRaining`, `world.isThundering`, `world.setWeather`, `world.explode`, `world.dropItem`, `world.breakBlock` and `entity.remove()`. Time 0 is sunrise, 6000 noon, 13000 nightfall and 18000 midnight; weather is server-wide and reads `false` in the Nether and the End.
- The Java project export writes particles for 26.3. The AI helper knows the particle kind, the flow, ambient particles and the two new Script API levels.
- Plugin API 1.14.0: `TargetFacts.particles` (`ParticleFacts`: the 22 particle types that take options and the description and picture folders) and `JavaProjectInput.particles`.
- **Rules**: behaviour without code. A new element kind, the rule book (`msm:rules`), holds rules written as sentences: **When** something happens (43 moments for blocks, containers, machines, portals, items, thrown items, mobs, effects, players, the world and "any" block, item or mob), **Only if** conditions hold (16, including chances, counters, the time and the weather), **Do** steps (36: give and take items, heal, hurt, teleport, launch, titles and messages, effects, place and remove blocks, spawn mobs, drop items, explosions, weather, sounds, particles, boss bars, counters, and **If ... otherwise ...**, **Repeat**, **For each player** and **Wait**). Rules compile to ordinary events when plain and to a generated script when they need logic, and need the Fabric mod jar. Exporting a vanilla pack says so (`rules.needs-jar`); the Java project export lists rules that need a script (`rules.not-in-eject`).
- **Rule book Studio** with sentence cards, counters, a thing picker with your things first and Minecraft's pictures, and, in Advanced mode, **What this becomes**. A **Rules** section in the Block, Item, Mob and Effect Studios shows and adds the rules of the thing; the Events editor shows **From rules** and offers **Turn into rules** for a hand-made event, as one undo step.
- Six templates in the category **Rules** (**Welcome message**, **Jump pad**, **Lucky block**, **Healing spring**, **Click counter**, **Mob drops a reward**), the examples **Rules: a lucky block** and **Rules: a guard mob**, the sample project `fixtures/sample-rules`, and the AI helper writes rule books.
- **Very easy mode**, a third mode beside Easy and Advanced and the start for a new install: Home with 13 "Make something" tiles, **My things** (Edit in Creator, Rename, Duplicate, Delete), **Things to fix** in plain words with **Show me** and **Fix it**, a new mod that asks only for a name, and **Share my mod**. The Welcome asks **How do you want to work?**
- **Play and Reload**: **Play** (F5) saves, builds the mod and starts it in a managed Prism instance, in a flat Creative test world with a test area and chests of everything you made; **Reload** (Ctrl+R) sends changes to the running game; **Restart needed** lists in words what only a restart can read, and **Restart** does it. The menu has **New test world** and **Open the test instance's folder**. The runtime has a dev mode for the managed instance only; it is off on servers and in your other instances.
- New guide pages **Rules**, **Very easy mode** and **Playing and testing**; the first mod, Creator, scripting and Java project pages mention them.
- Plugin API 1.15.0: `PluginContributions.projectExpanders` (plugins can patch elements before lowering) and `TargetFacts.dev` (the game rules and world data folders the test world uses).

### Changed

- **Reload in Game** is Ctrl+R (Cmd+R on a Mac) and **Play** is F5. The app window's own reload moved to Ctrl+Shift+R (**View > Reload Window**).
- Mob events run `run_function` as the mob when no player is involved (**On tick**, **On spawn**, and **On hurt** and **On death** without a player), so `@s` in those functions is the mob; before, they ran as the server and had no `@s`.
- The AI helper writes plain sound keys inside MCSuperMods' own data, `{ "sound_id" }` in vanilla data, and uses `entity.runCommand` to run something "as" a creature.
- The guide chapters on blocks and items, entities, scripting and the Java project export describe the above, including the new **Block shapes** and **Triggers** sections, and a new chapter, **Adding to vanilla**, covers world additions, extra drops, fuel and compost and villager trades with their limits.
- The AI helper knows world additions, extra drops, fuel and compost, the new triggers and saved script data.
- The guide chapters on status effects, the Creator, adding to vanilla, scripting, the Java project export and templates and examples describe potions, the new flows, the new data kinds and Script API 1.1.
- A new guide chapter, **Block types, families and plants**, and updated chapters on blocks and items, the Creator and templates and examples describe the types, the four flows, burning and stripping, what the vanilla packs leave out and the limits (no signs or boats, sounds of door sets are vanilla's, stripping only by players, leaf tint only in the game, villagers farm only on farmland, tree shapes are vanilla's).
- A new guide chapter, **Mob behaviours**, and updated chapters on entities and models, the Creator, Minecraft versions, the Java project export and templates and examples describe the mob parts, the renderer choice, mobs on 26.4 and the limits (ridden mobs move on the rider's game, the built-in renderer plays fewer animation features, mobs with a brain are out of reach, there is no held bow pose, spawn caps are shared with vanilla mobs, boss music only in the End, and the base needs a restart to change).
- A new guide chapter, **Particles**, and updated chapters on blocks and items, the Creator, status effects, portals, scripting and templates and examples describe the particle kind, the Studio, the flow, ambient particles, what the vanilla packs leave out, the limits and Script API 1.3 and 1.4.

### Fixed

- A crop (and any other block whose generated models stand in for a texture) no longer reports a false `blocks-items.type-needs-appearance` error.
- **Vanilla data packs of mixed projects load**: a vanilla server refuses a whole data pack when one of its recipes, loot tables, advancements, tags, worldgen or other files names a block, item, effect, potion or mob that only the Fabric mod jar adds (a block's own loot table was enough). The vanilla data pack and the data half of **Both packs into a folder…** now leave such files out and say which in **Problems** (`export.mod-only-reference`), make tag entries naming them optional, and keep functions with a warning (`export.mod-only-function`); the Fabric mod jar keeps everything. Work in progress (ADR 0066).
- In the Studios, clearing a value inside a row of a list (for example turning a potion effect's **Particles** switch back on) now removes it; before, the old value stayed.
- The Java project export of a walk-through block (**Block shapes**) wrote a block properties line that did not compile.
- After a script cancels an interaction, the game sends the player's inventory, the six neighbours of a placement and a broken block's block entity again, and clears an item cooldown, so the client no longer shows results the server refused.

## [1.4.0] - 2026-11-13

### Added

- **Status effects of your own**: the Creator's **Status effect** flow (new **Magic** group) makes an effect with its name, colour, icon, stat changes and what it does every few seconds (heal, hurt, particles or a function), plus a drink or a throwable flask that gives it. The new **Effect Studio** edits effects by hand: category, colour, particle, sound, stat changes per level and events when the effect starts, while it is active and when it ends. Three effect templates; paint the 18 by 18 icon with **Paint icon** or **New texture…** and the kind **Effect icon**. Custom effects work in drinks, food, totems, **Apply effect** and `/effect`; they cannot be brewed.
- **Throwables**: the Creator's **Throwable** flow (under **Gear**) makes a ball, a knife you pick up again, a boomerang that comes back to your inventory or a bomb, with its damage, speed, weight and what happens on a hit. Any item can be thrown through the Item Studio's new **Throwable** section (damage, speed, gravity, hold to throw, what happens after the throw, hit events); dispensers throw them too. A **Throwable item** template and the **Frost bomb** and **Script: scripted effect** examples.
- **Hurt** and **Heal** actions for every event, and scripts can check and remove effects (`hasEffect`, `effectLevel`, `removeEffect`) and see the entity a thrown item hit (`e.other`).
- The Creator's **Card** tab previews a status effect (icon, name in its colour, a table per level) and a throwable (its picture, a sketch of the throw, damage and what happens after).
- The Java project export writes status effects (`ModEffects.java`) and throwables (`ThrownItemEntity.java`).
- The AI helper knows status effects and throwables and the new placeholder pictures (ball, knife, boomerang, flask, effect icon).
- **Dimensions** in the Creator (new **Worlds** group): pick the terrain, the biome and the sky, and travel there and back with a key item or a command.
- **Drag and drop textures**: drag a texture from the assets onto an item, block or model in the sidebar or onto the live preview to use it (one Undo puts the old one back); drop pictures from your computer on the window to open Picture to texture with them.
- **Picture to texture** has more options: turn and mirror, fit the whole picture instead of cropping, brightness, contrast, colourfulness and hue, and a dark or coloured outline; several pictures go in a tray where one click switches between them.
- **Wishlist** (Help menu): when the AI helper cannot build something exactly, it builds the closest version, says what is missing and adds it to the project's Wishlist; add your own wishes and copy the open ones to ask for them.
- **Real pushes**: scripts can read an entity's `velocity` and `look` and call `setVelocity` and `addVelocity`, and events have a **Launch (push)** action, so launchers, jump pads and dashes move you smoothly instead of in small teleports.
- Functions can name the project's own dimensions (`execute in`) without a warning.
- **Problems** reports a sound of your project's `sounds` element written as a plain string in a vanilla sound field (such as a jukebox song's sound), which the game cannot load, and says to write it as `{ "sound_id": "..." }`.
- Exporters from plugins are also under **File → More Exports**, as in the toolbar's **More exports**.
- Plugin API 1.5.0: the Creator group `worlds`. Plugin API 1.6.0: the Creator group `magic` and the status effects of a project for Java project generators.

### Changed

- Worldgen: a placed feature used in different steps of a biome is now a warning, not a feature order cycle error; only a real cycle inside one step is an error, as in the game.

### Fixed

- **Test in Minecraft** loaded the mods of every project tested before in the same instance; now only the project you test (and Fabric API) runs. Mods you added yourself stay.
- The Music disc flows' discs with your own song failed to load in the game: the song now names its sound in the form the game accepts.
- The Java project export left out `Actions.java` for a project whose only events were on items or blocks; it is now written whenever a definition declares events.

## [1.3.0] - 2026-11-07

### Added

- **Your own song on a music disc**: the Music disc flow's **Song file** takes an `.ogg`; the disc plays it and the jukebox's playing time comes from the file.
- Custom armour materials take an optional `body` armour value for horse and wolf armour (it was always the chestplate value).
- The Creator's **Stats** tab shows the real numbers of a vanilla-tier tool: attack damage, attacks per second, durability, mining speed and enchantability.
- **Problems** warns about an `msm:components` entry (such as `minecraft:enchantments`) that names a data pack entry the game cannot apply when it loads items.
- Plugin API 1.4.0: `audio` starter parameters (`AudioStarterParameter`), `ItemFacts.dataPackComponents` and `ItemFacts.vanillaTools`.

## [1.2.0] - 2026-11-07

### Added

- **New texture…**: paint a texture from a blank picture, sized for an item, a block, an armour layer or a painting. Undo removes it again.
- **Picture to texture** (File menu, palette, and the picture button by a namespace's assets): paste a screenshot, drop or choose any picture (PNG, JPEG, GIF, BMP, WebP), crop it, scale it smooth or sharp, make the background transparent and reduce the colours, then add it as an item, block, armour, mob skin or painting texture, or touch it up in the painter first. Old 64 by 32 player skins become the 64 by 64 layout.
- **Player skins on mobs**: the Custom mob's new **Skin** field wears a player skin (64 by 64 with its hat and sleeves layer, or an old 64 by 32 one), and **Arms** offers slim 3-pixel arms.
- **Screenshots for the AI helper**: paste, drop or attach up to four pictures to a message, or to **New project with the AI helper…**, and the helper builds what it sees.

### Changed

- Better placeholder art: thicker pickaxe, axe, shovel and hoe heads with two-tone wooden handles, a panelled storage block, a shaded ingot and grain on the worn armour layers.

## [1.1.0] - 2026-11-06

Easier to use, a live preview beside the form, painting, and modpacks. Projects from 1.0.0 open unchanged; your current view stays as it was until you switch to Easy mode.

### Added

- **Easy and Advanced mode**: Easy mode (the default for new installs) lists what you made first, sets from the Creator under their own names, and folds the technical files away; Advanced mode shows everything and Raw JSON. Switch on the toolbar or under **View**.
- **Easier navigation**: search the element list, fold groups, and read plain group names such as Items, Recipes and Armour looks.
- **Live preview beside the form** for items, blocks, armour (on a figure, with parts you can show, hide and jump to), recipes, models, structures and mobs, redrawn as you edit.
- **New project with the AI helper…**: describe your mod and the AI helper builds it in a new project.
- **Paint textures** inside MCSuperMods: the brush on a texture's row opens a pixel editor with pencil, eraser, fill, colour picker, zoom and undo; saving is one undoable step.
- Custom bows and crossbows show the pull while drawn or charged, as vanilla ones do, and the Creator draws the frames. A warning names any pulling model a bow or crossbow of your own is missing.
- **Modpacks** (**File → Modpacks…**): group your projects into modpacks, add mods from Modrinth by name or link, export a modpack as a Modrinth `.mrpack` for Prism Launcher or the Modrinth app, and test all its mods together in Minecraft. Projects stay in their own folders; one project can be in several modpacks. **Update mods** fetches the right version of each Modrinth mod after you change the modpack's Minecraft version.
- Plugins can say which Minecraft versions their templates, starters and examples work on, and MCSuperMods hides them on the others.

## [1.0.0] - 2026-11-06

MCSuperMods 1.0: everything from 0.7.0, with the plugin platform and the second Minecraft version finished and documented. Projects from 0.7.0 open unchanged.

### Added

- **Your first mod**: a welcome on the first start that walks you through making a ruby tools and armour mod and testing it in Minecraft, with a matching guide page. Open it again with **Help → Your First Mod…**.
- Guide pages for plugins and for Minecraft versions (including Upgrade Project Target), and automated tests that load a sample plugin and upgrade a project to the snapshot target.
- Exporters from third-party plugins are offered under **More exports** in the menu next to **Export .zip** and in the command palette; one with options asks for them first.

### Fixed

- Copying an example now says when it merged entries into language files or tags the project already had.
- Building a plugin made with `tools/new-plugin --external` on Windows failed with "the mcdoc export has no types"; the build steps now work on any drive.

## [0.7.0] - 2026-11-06

### Added

- **AI helper.** An optional assistant in a third tab next to **Preview** and **Problems** (toolbar **AI helper**, **View → AI Helper** or Ctrl+Shift+A). It uses your own Anthropic API key, which you add under **Settings → AI helper**; MCSuperMods keeps it encrypted and usage is billed to your Anthropic account. In **Chat** it answers questions about your project and proposes small edits; in **Build** it makes whole content from one prompt, showing a plan first (**Build all**, **Step through** or **Revise**). Nothing changes until you review the proposed changes, keep or drop each one, and press **Apply**; one Undo takes everything back. Each run has limits you can change under **Run limits**, a **Stop** button and a line with the tokens used and the approximate cost. **Explain** on a problem and **Ask AI** in the editor start a question with the context filled in. The app works as before without a key. See the new guide page "AI helper".
- **The Creator.** **Create…** on the toolbar (also **File → Create…**) makes a finished piece of content from a few questions, with a live preview of the items, blocks, recipes, worn armour and stats as you type: a **Gear set** of tools and armour from one material, a **Weapon**, a **Consumable**, a **Totem**, an **Enchantment**, a **Painting** (with your own picture), a **Music disc**, a **Simple block**, a **Food**, **Custom ore**, a **Custom mob** or a **Scripted behaviour** item. **Create** adds everything in one undoable step. **Edit in Creator** reopens a set with the same answers and keeps the pieces you changed by hand unless you choose **Overwrite**.
- **Armour.** Helmets, chestplates, leggings and boots with a vanilla or your own armour material, and the new **equipment** element for how armour looks when worn.
- **Custom tool materials.** Tools with your own durability, mining speed, attack bonus and enchantability, mining like a chosen vanilla tier, and optional attack damage and speed.
- **Weapons, consumables and totems.** Spears, maces, bows, crossbows and shields; food and drinks with effects, items with a cooldown, and totems that save their holder from death; horse and wolf armour. The Events editor has a new **Apply effect** action. These, and other vanilla item components, are set in the Item Studio's **Advanced (all fields)** or **Raw JSON**, or made by the Creator.
- **Starter wizards.** **Custom ore**, **Custom mob** and the new **Custom sword** starter ask a few questions (name, colour, tier and more) in a step-by-step **New project** dialog before they create the project.
- **A second Minecraft version.** New projects can target Minecraft 26.4 (a snapshot) as well as 26.3: choose it under **Minecraft version** in the **New project** dialog. **File → Upgrade Project Target…** moves a project to another version and shows what changes first; the status bar shows the project's version. Mobs cannot be exported for 26.4 yet, because GeckoLib has no build for it.
- **Plugins made by other people.** MCSuperMods loads plugins from `.msm/plugins` in your home folder, in a sandbox without network or file access. **Settings → Plugins** lists them as loaded, refused or failed, with **Open plugins folder**; changes take effect after restarting MCSuperMods. Each release now carries the plugin API package (`msm-plugin-api-1.2.0.tgz` for this one) for plugin authors.
- More content: 125 element templates (armour, weapons, drinks, totems, equipment and painting variant tags among them), 24 project starters and 71 examples.

### Changed

- **Help → Examples…** and starters copied into a project now add missing lines to language files and tags that already exist, instead of skipping them, and never add a second `pack.mcmeta` or mod element.
- The toolbar buttons Undo, Redo, Add namespace, Import assets, AI helper and Settings show icons only (their names appear as tooltips), so the toolbar fits on one line.

### Fixed

- A project whose only data pack content comes from a plugin's element (for example the sample **Greeting**) can now export its data pack; before, **Export** said the project had no data pack content.

## [0.6.1] - 2026-11-05

### Added

- **What's new.** After an update, MCSuperMods shows what changed in the new version once. You can open it again at any time from **Help > What's New…** or the command palette ("What's new…"), and from the update banner before you restart.
- **Update notifications.** With **Check for updates automatically** on (Settings > Updates), MCSuperMods checks a few seconds after it starts and then every six hours. A new version shows the banner "Version X is available, downloading…" on its own, then "Version X is ready" with **Restart to update**, plus a Windows notification once the download has finished.

### Changed

- **New project**, **New from starter**, **Open project** and **Open as new project** in the Examples gallery now open their folder picker where you last chose a project folder, instead of the default folder every time.

### Fixed

- A new version published while MCSuperMods was already open was only found by **Help > Check for Updates…**; the app now looks again every six hours and tells you without a click. Copies of 0.6.0 and older still check only once at start-up, so restart the app (or use **Help > Check for Updates…**) to get this version.

## [0.6.0] - 2026-11-05

### Added

- **Scripting with TypeScript.** Add a script from a template under **Scripts** (or start from the **Scripted ore** starter) and edit it in the **Script Studio**, a TypeScript editor that completes the `msm` API as you type and checks each script as you go. Scripts react to block, item and mob events, schedule work and define new actions.
- A block, item or mob event can call a script with the new `run_script` action.
- Scripts travel in the Fabric mod jar and run on the server in a sandbox: no access to Java, files or the network, and at most two seconds per call.
- **Export Java project (eject).** **File > Export Java Project…** writes your blocks, items and mobs as a standalone Fabric Gradle project with generated Java, which builds with `./gradlew build` and JDK 25. It is one-way, and scripts are not included.
- The ejected projects are tested to behave the same as the Fabric mod jar (parity tests).
- More content: 116 element templates, 13 starters and 69 examples.

## [0.5.0] - 2026-11-05

### Added

- **Custom mobs.** A new entity kind with health, speed, goals (wander, melee attack, flee, follow and more), natural spawning in chosen biomes, a spawn egg and events, including `play_animation`.
- **Blockbench import.** **File > Import Blockbench Model…** reads a `.bbmodel` project (Blockbench 4 and 5) or Blockbench's `.geo.json` and `.animation.json` exports; the model, its animations and texture appear under **Models and animations**.
- **Entity Studio** to set up a mob: model, texture, animations, stats, goals, spawning and events.
- **Animated preview.** The **Preview** tab plays the model's animations.
- Mobs export in the same Fabric mod jar, which carries GeckoLib (downloaded once on the first export with mobs).
- **Separate runtime and GeckoLib (for modpacks)** leaves both out of the jar for modpacks that already have them.
- The **Custom mob** starter (an animated Ruby Golem).

## [0.4.0] - 2026-11-05

### Added

- **Custom blocks and items.** New blocks and items with behaviour (components and events such as dropping items, playing sounds or giving effects), edited in the **Block Studio** and **Item Studio**.
- **Export Fabric mod jar.** **File > Export Fabric Mod Jar…** (or **Fabric mod (.jar)…** in the Export menu) makes one jar with your blocks, items, resources and data, plus the small `msm_runtime` mod that runs them.
- **Test in Minecraft.** **File > Test in Minecraft…** copies the jar into a Prism Launcher or MultiMC instance with Fabric, adds Fabric API when missing and starts the game. **Create test instance** makes a ready instance when you have none.

### Changed

- The **Custom ore** starter now adds a real Ruby Ore block, a Ruby item and a Block of Ruby, instead of reusing vanilla blocks.

## [0.3.0] - 2026-11-05

### Added

- **Structures.** **File > Import Structure…** reads `.nbt` structure files and Sponge `.schem` schematics; **More Exports** writes them back out. The **Structure Studio** shows a 3D preview and edits size, palette and jigsaws; the **Template Pool Studio** edits jigsaw pools.
- **Worldgen.** Custom biomes (with colour pickers in the **Biome Studio**), configured and placed features, structure sets, dimensions, World Types, noise settings and the other worldgen kinds, plus a climate map.
- Project checks that find broken references between elements before you export.
- Worldgen starters: **Custom biome**, **Jigsaw village-style structure** and **Custom biome with a jigsaw structure**.
- **Install Data Pack…** shows each world's real name.
- **File > Open Recent** and a recent projects list on the start screen.

### Fixed

- **Help > Check for Updates…** says when no release has been published yet, instead of claiming the app is up to date.

## [0.2.2] - 2026-11-04

### Added

- **Templates and examples.** A template for every element kind in **Add element**, grouped by category with a filter box.
- Project starters under **New from starter…**, such as **Custom ore**, **Recipe pack**, **Custom music disc** and **Functions**.
- An examples gallery under **Help > Examples…** that opens an example as a new project or copies it into yours in one undoable step.

## [0.2.1] - 2026-11-04

### Fixed

- The **Game locations** list in Settings no longer hides rows or scrolls sideways with long paths.
- A hint now appears when the official launcher folder is really a launcher instance, with a button to select that instance.

## [0.2.0] - 2026-11-04

### Added

- **Data Pack Studio.** Recipes (with the **Recipe Studio**), loot tables, advancements, predicates, item modifiers and tags (with the tag editor), and more data kinds as forms.
- A **function editor** for `.mcfunction` files that shows problems and completes commands as you type.
- Export a data pack, or both packs together, and install a data pack into a world.
- **References and renaming.** Go to definition, find usages and rename an element everywhere in one step (F2).
- A command palette (Ctrl+Shift+P).
- Animated texture preview.
- **Prism Launcher, MultiMC and CurseForge support.** Install packs into a launcher instance and read preview textures from any launcher's copy of the game.
- **In-app updates.** The installed Windows app downloads new versions in the background and installs them when you choose **Restart to update**.

### Fixed

- **Help > Check for Updates…** gives a short, friendly message instead of a long technical error.

## [0.1.0] - 2026-11-04

### Added

- First release: the **Resource Pack Studio**. Import textures, edit block and item models, blockstates, language files, sounds and `pack.mcmeta` in guided forms or as Raw JSON, with a live 3D preview.
- Export a resource pack as a `.zip`, or install it straight into your Minecraft `resourcepacks` folder.
- Windows installer (unsigned, so Windows SmartScreen warns on the first run).

[Unreleased]: https://github.com/MEZTKING/MCSuperMods/compare/v0.7.0...HEAD
[0.7.0]: https://github.com/MEZTKING/MCSuperMods/releases/tag/v0.7.0
[0.6.1]: https://github.com/MEZTKING/MCSuperMods/releases/tag/v0.6.1
[0.6.0]: https://github.com/MEZTKING/MCSuperMods/releases/tag/v0.6.0
[0.5.0]: https://github.com/MEZTKING/MCSuperMods/releases/tag/v0.5.0
[0.4.0]: https://github.com/MEZTKING/MCSuperMods/releases/tag/v0.4.0
[0.3.0]: https://github.com/MEZTKING/MCSuperMods/releases/tag/v0.3.0
[0.2.2]: https://github.com/MEZTKING/MCSuperMods/releases/tag/v0.2.2
[0.2.1]: https://github.com/MEZTKING/MCSuperMods/releases/tag/v0.2.1
[0.2.0]: https://github.com/MEZTKING/MCSuperMods/releases/tag/v0.2.0
[0.1.0]: https://github.com/MEZTKING/MCSuperMods/releases/tag/v0.1.0
