# One mode audit

ADR 0130 folds Very easy, Easy and Advanced into one mode: plain by default, the rest under **More options** at the bottom of each Studio section. This page lists where that is done and what is left. Update it when a Studio is split or a surface is swept. **Since the close of Plain everywhere (B1205, 2026-12-10, [ADR 0148](adr/0148-plain-everywhere.md)) every Studio with sections is split**, the Rule book and the kinds without a Studio are plain without a list, and only the Script and Function editors stand by decision.

## How a Studio is split

- A Studio entry's `common` list (`StudioEntry.common`, `app/src/renderer/src/studios/plain.ts` and the area `studios.tsx` files) names the sections of its main area. A section on it shows its title, its one-line why (`studios/section-why.ts`) and its common settings, with a **More options** at its bottom for the id fields (sent there by `InMore`) and anything the section passes as `more`. A section not on it shows its title, its why and a More options holding all of it.
- A Studio without a list shows every section in the main area (never hidden), each with its why and its More options for ids.
- Every Studio ends with **Every setting** (the kind's whole schema form, before ADR 0130 the Studio's "Advanced (all fields)"), and every open thing with **Name** (id and Change id in More options) and **Where it goes** (Used by, the lowered files and Edit as raw text in More options).
- The default view of every split Studio is swept with `forbiddenIn` over a real example by `app/test/components/studios/plain-no-ids.test.tsx`; the blocks and items Studios split by B705 also by `app/test/components/studios/blocks-items/plain-split.test.tsx`, which checks that no field was lost with every More options open; the Studios split by ADR 0148 by `studios/worldgen/plain-split.test.tsx` (B1193), `studios/plain-split-built-in.test.tsx` (B1194) and `studios/structures/plain-split.test.tsx` (B1197), each over library examples on both targets with the fields recorded on its base commit.

## Split (a list of common sections)

| Studio | Kind | Main area |
|---|---|---|
| Block | `msm:block` | Rules, Type, Preview, Appearance, Textures, Mining, Light and sound, Drops, the plant, pot, portal, inventory, cake, weathering and sound sections |
| Item | `msm:item` | Rules, Item, Food, Tool and durability, Throwable, Inventory, Boat, Adventure mode |
| Effect | `msm:effect` | Rules, Effect, Icon, Preview, Potion |
| Potion | `msm:potion` | Preview, Potion, Effects, Brewing |
| Fluid | `msm:fluid` | Preview, Liquid, Flow, Pictures, Mixing, Cauldron and bottle |
| Mob | `msm:entity` | Rules, Identity, Kind of mob, Appearance, Stats, Movement, Attack, Taming, Breeding, Riding, Storage, Shoulder, Trader, Bucket, Habits, Boss bar, Spawning, Spawn egg |
| Vehicle | `msm:vehicle` | Rules, Preview, Basics |
| Village job | `msm:villager_profession` | Job, Pictures, Trades |
| Villager look | `msm:villager_type` | Biomes, Pictures |
| Key bind | `msm:key_bind` | Name and group, Default key, When it works, Rules |
| On screen | `msm:hud` | Preview, What it looks like, What it shows, Where on screen, Colours and pictures |
| Command | `msm:command` | Rules, How it is typed, Name, What the player types after it, Who can use it, What it does, Message back |
| Game rule | `msm:game_rule` | Game rule |
| Statistic | `msm:stat` | Statistic |
| Particle | `msm:particle` | Pictures, Life and size, Movement, Colour and light, Preview (B705; the strip splitter, the lifetime range, the size at the end, the exact gravity, drag, spin, stopping on blocks, the end tint, opacity, see-through and far away in More options) |
| Creative tab | `msm:creative_tab` | Preview, Tab, Your own order, What is in it (B705; the order choice in the Tab section's More options) |
| World addition | `msm:biome_addition` | On the map (new: the live map through the worldgen map line), Biomes, Features, Spawns (B705; each feature's step and Make my own copy, each spawn's category and group sizes in More options) |
| Extra drops | `msm:loot_addition` | Loot tables, Drops, With and without (B705; the table suggestions and Only when a player kills it in More options) |
| Vanilla block rules | `msm:vanilla_block_rules` | Axe, shovel, hoe, Burns, Try it here (B705; honeycomb and Ages like copper all in More options). Fully plain since B1203: its live view (`liveviews/data/block-rules/BlockRules.tsx`, also shown for block transformers) names blocks, tools, tags, drops and sounds by name (Minecraft's language file when the folder is set up, else words made from the id; a sound by its subtitle), `KNOWN_LEAKS` empty, and it is in `plain-no-ids.test.tsx` with World addition and Extra drops |
| How my world starts | `msm:world_setup` | every section |
| One block | `msm:one_block` | every section |
| Team, Score, Timer, Area | `msm:team`, `msm:objective`, `msm:timer`, `msm:area` | every section |
| Game | `msm:game` | every section (B732, `studios/games/game-sections/common.ts`): A round, played as you edit, then the game's mechanics in a fixed order (Lifesteal: Hearts; When someone has no hearts left; Heart items; World and border), Roles, Lobby, Players and rounds, Add something to this game; each section's rarer settings in its More options. Batch 2's sections (B745 to B748): Start spots, Loot chests, A safe start, Healing, the border's hurt and warning, A floor that disappears, Checkpoints, Secret roles, Disguises, Build plots, Themes, Voting, and the Lobby's team areas, ready and board. Swept with `expectPlain` by `app/test/components/studios/games/game-studio.test.tsx`, `sections-sky.test.tsx`, `sections-run.test.tsx`, `sections-hidden.test.tsx` and `lobby.test.tsx`. Batch 3's sections (B884, B885, B887, B888): Flags, Hills, A match of several rounds, Choosing a kit, Mines, Selling, Ranks, An island each, The world and The magic block, each with its rarer settings in its More options; the Round section's `keeps` (what a round does not put back) in its More options (B885); `behind` read-only in Players and rounds (B889). Swept with `expectPlain` by `sections-team.test.tsx`, `sections-duel.test.tsx`, `sections-prison.test.tsx` and `sections-islands.test.tsx` |
| Kit | `msm:kit` | every section (B732): The kit on a player, Kit, Items, Armour and off hand, Effects; swept by `kit-studio.test.tsx` |
| Main lobby | `msm:main_lobby` | every section (B889, `studios/games/MainLobbyStudio.tsx` and `studios/games/main-lobby/`): The lobby, played as you edit, the games as cards (name, icon, pad, up, down, remove), How players choose (four ways in plain words), After a round (with the board and the welcome line), New here?; ids, the area, the other ways' settings and each game's id in More options; swept with `expectPlain` and an mcdoc walk with every More options open (no field unreachable) by `app/test/components/studios/games/main-lobby/main-lobby-studio.test.tsx` |
| Story | `msm:story` | every section (B742, `STORY_COMMON_SECTIONS` in `game-sections/common.ts`): The steps (the chart, lit by the step played), What the player sees, Start and tab, People, Steps; ids and rarer settings in each section's More options; swept by `app/test/components/studios/games/story/story-studio.test.tsx` and the Story tab by `story-tab.test.tsx` |
| Biome | `minecraft:worldgen/biome` | On the map (See it on the map, Walk in it), Climate, Colours, Features, Spawns; Carvers, spawn costs and ambient particles in More options (B1193, lazy). A spawn's mob by name, the id in the section's More options |
| Placed feature | `minecraft:worldgen/placed_feature` | On the map, Feature, Placement modifiers (each modifier's settings in a More options of its own, "Its settings"), Used in (the biomes by name) (B1193, lazy) |
| Tree | `minecraft:worldgen/configured_feature` (trees) | On the map, Trunk, Leaves, Below the trunk; Decorators and a block's state in More options (B1193, lazy). Placer and decorator types as words |
| Dimension type | `minecraft:dimension_type` | On the map, Sky, Light, Time, Rules, Height ("Lowest block"); Spawning in More options; the clock and timelines by name (B1193) |
| Recipe | `minecraft:recipe` | Crafting grid (or Ingredients, or Cooking) and Result; Recipe book in More options; ingredients by name. Its own Every setting switch gone for the shared one (B1194) |
| Tag | `minecraft:tag/*` | **What is in it** (members by name with pictures, move, remove, Add through the picker) and Everything in it; Replace, the entries by id and each entry's Optional in More options (B1194, lazy). The live view **Everything in it** still names ids in its rows (ADR 0148 F6) |
| Names and translations | `minecraft:lang` | **Names in English (US)**, each line by the thing it names ("Ruby, an item"); the language code, search, Add key and the map form in More options (B1194, lazy) |
| Pack settings | `minecraft:pack_mcmeta` | **About the pack** (name, description, picture shown) and **Made for** ("Made for Minecraft 26.3."); the target id, both pack formats and the whole `pack.mcmeta` form in More options (B1194, lazy) |
| Structure | `minecraft:structure_template` | Chests and containers, Command blocks, Redstone in this building, Try a processor list on it; **What it is made of** (size, counts, the palette by name) and **Jigsaw blocks** as title, why and More options; the 3D view in the preview dock; its own Every setting switch gone (B1197). The Command blocks and Redstone sections as before (B743, B906) |
| Template pool | `minecraft:worldgen/template_pool` | See it assembled (Assemble from here) only; **When nothing fits**, **Pieces**, **Connections** and **Used by** as title, why and More options; its own Every setting switch gone (B1197). Pieces and What it is made of under More options are a vetoable default (ADR 0148 "Vetoable defaults as built") |

## Plain without a list of common sections

| Studio | Kind | Note |
|---|---|---|
| Rule book | `msm:rules` | No sections, so no `common` list: the book is its main area. Its default view passes the sweep over all 16 library books (`app/test/components/studios/rules/plain-book.test.tsx`, B1199); a Run a command step says what the command does ("run a command that moves …"), the command line in the chip's own editor and under the card's More options ("Command: …") beside the rule's key; What this becomes and Copy as my own script in the book's own More options |
| Every kind without a Studio | the other vanilla data and resource pack kinds, plugin kinds without a layout | The schema form in words where the view is plain (B1195, `forms/field-words.ts`, ADR 0148 D2): labels from keys ("Minimum inclusive"), the mcdoc description as a help line, enum values as words, id fields by name with the id in the field's own More options; the keys as the schema writes them inside More options and in Every setting. Swept by `app/test/components/forms/plain-labels.test.tsx` over five kinds |

## By decision (the editor is the Studio)

| Studio | Kind | Note |
|---|---|---|
| Script | `msm:script` | The script editor is the Studio (ADR 0130 D4). Its frame is plain since B1199: the script's name as heading with "Your own code, run in the game.", the summary "When: …" and "Action: …", the id, the typings note and the Paper line in its one More options; swept by `app/test/components/studios/editors-plain.test.tsx` |
| Function | `minecraft:function` | The function editor is the Studio (ADR 0130 D4). Its frame already passed the sweep over every library function (B1199); the macro values box takes command text and is left out with the editor |

Plugin kinds and sections (ADR 0137, closed at B863, 2026-12-03): a plugin kind with `studioLayouts` or a coded Studio (`studios/plugin/`, entry `msm.plugin-layout`) gets a Studio in plain labels with More options as a kit node and the host's Every setting and Where it goes; a section a plugin adds to any Studio is headed "From <plugin>" and sits above Every setting. The plugin writes the labels, so plain words there are checked only by `msm-plugin check` and the catalogue's label lint (labels that look like ids), not by `expectPlain`; a plugin kind without a layout gets the schema form in words (the row above).

## Surfaces not swept yet

Re-checked at B1205 (2026-12-10). Swept since the last list: **Add** (B1198, **Add to your mod** asks for a name; `app/test/components/add-plain.test.tsx` over every template on both targets), the sidebar's asset list (B703) and the **Problems** tab (B1066, ids under **Show ids and files**). What still names ids or paths in a default view:

- Sixteen lines of Add's template list (ids or "element"), named in `add-plain.test.tsx` (`KNOWN_LEAKS`, `GENERIC_LINE`), which fails when one no longer leaks (ADR 0148 F5).
- The tag live view **Everything in it** (`liveviews/data/tag/TagMembers.tsx`): each member's id under its name and "comes from your #…" (F6; not seen by the happy-dom sweeps).
- The Command builder's line beside its sentence, Redstone in this building's "Only in Minecraft: …" sentences (named in the structure split test), a pool's Connections and Used by by id inside their More options (F7).
- The Java project export's message (a path and **Reveal**) and "New project: <path>" after **Use a folder of my own** (F8).
- The palette's titles "New project…", "New element…" and "Rename element…" (F9).
- Try it's What happened echoing the game's own feedback with ids (reserve B1206).
- The search engine (`@msm/search`) still has its three modes inside; the app always asks it in the plainest one (`SEARCH_MODE`), and the prefixes `@`, `#`, `>` and `?` work for everyone.

## The Game and map Studio (ADR 0132, batches 1 to 4, B730 to B735, B742 to B745, B889, B907, B908)

The hub's nine tabs, the catalogue and the name dialog were made plain from the start: each tab has **New here?**, a one-line why and an empty state in plain words, and its default view passes `expectPlain` for three example mods and an empty one (`app/test/components/gamehub/GameHub.test.tsx`); the catalogue's default view too (`Catalogue.test.tsx`). The game's name dialog (`gamehub/GameNameDialog.tsx`, **Make <type>**) asks for a name only. Batch 2 (B742, B743, B745; closed at B749) filled the Story tab (stories, **Make a new story**; `story-tab.test.tsx`), the Command blocks tab (one sentence recommending functions, **Make a chain**, the chains with each command's sentence, **Turn into a function**, **Give me this block**; `command-blocks-tab.test.tsx`) and the Lobby section's new fields, each plain from the start. Batch 3 (B889; closed at B894) added the row of the mod's games above the tabs, the name dialog's **Add it to this mod** and **Start a new mod**, **Turn this into a game** and **Make a main lobby** on the Lobby tab, which shows the main lobby first once a mod has two games; each plain from the start (`several-games.test.tsx`, `add-game.test.ts`). PosField's legend and axis labels are read once since B890. Batch 4 (B908; closed at B912) added **How it starts** to **Make a chain** (Always on, A button, A lever, A pressure plate, A clock with **Which clock** named by its period, "Comparator clock, every 0.2 seconds"), the row's "Starts from a pressure plate" and **Try how it starts**, the Lobby tab's **A button that starts the round** ("On the floor at 1, 1, 1", **Make a lobby building with the button**, **Try the button**) and the Map tab's **Redstone in your map**; each plain from the start (`app/test/components/gamehub/redstone/`, `expectPlain`). The **Redstone showroom** (B907, `app/src/renderer/src/redstone/`, wired by B911) is a view, not a Studio: its cards (a name, one sentence, **See how it works**, **Put it in a building**) and its detail (each part's explanation, What happened, **Put it in a building**, **Use this in my map**, **Open in Try it**, **Start a new mod with it**) pass `expectPlain` (`app/test/components/redstone/showroom.test.tsx`), and so does Home's row **Learn** (`learn-row.test.tsx`); ids appear nowhere in it, block ids only in the parts' plain names.

## Dialogs swept (B716)

Each opens with one line saying what it does; its default view passes `expectPlain` (`app/test/components/dialogs-plain.test.tsx`), and ids, versions, paths and raw names are in the dialog's own **More options** (`dialog-<name>`, remembered per dialog).

| Dialog | Title | Under More options |
|---|---|---|
| Fabric mod (.jar) | Save the mod as a file | Fabric Loader and Fabric API, the exporter's options (Separate runtime and GeckoLib) |
| Java project | Export Java project (the output's name; the e2e pins it) | the eject note, the scripts left out by id, the rule books |
| Export as a map | Export as a map | nothing (no ids in it) |
| A plugin's export | Export <name> | nothing (the plugin's own options are its settings) |
| Modpacks | Modpacks | Version, Summary, the folder, each mod's folder and version id, each Modrinth file name |
| Test in Minecraft | Test in Minecraft | the game's versions, what the mod needs, Choose launcher program… |
| Move to another Minecraft version | Move to another Minecraft version | the version ids and the ids of the report's things (shown in its lists while open) |
| Bring in pictures or sounds | Bring in pictures or sounds | Namespace, Other textures folder, Shaders |
| Import structure, Import Blockbench model | (the caller's) | Namespace, Supported files with their file names, the Blockbench file note, the saves' ids |
| Change id (Rename…) | Change id | expert body: the id itself; its first line says what changing an id means |
| Find usages | Where this is used | expert body: the ids of the things that use it |
