# Plain words and More options

MCSuperMods has one way of working for everyone. Everything is in plain words, with a short reason under each part saying what it is for, and the settings most people need come first. The rest is never removed: it waits under **More options** at the bottom of the part it belongs to, ids and raw values included.

## More options

Every part of a Studio (the editor of a block, item, mob or any other thing) ends in a **More options** link. Click it, or reach it with Tab and press Enter or Space, and it opens in place with the rarer settings of that part:

- the names Minecraft uses inside (ids) of the things a field picks: a field shows a thing's name and picture, and its More options has the id to type, with suggestions;
- the settings only experts change, such as a potion's name key, a block's own models or a command's chat line;
- whole parts most people never need, such as **Events** and **Triggers** (the [Rules](rules.md) section does the same in sentences): their title and reason show, and everything in them is under their More options.

Each More options remembers whether you left it open, on this computer. Nothing in it is lost when it is closed.

## The parts every thing has

- The header at the top shows the thing's name (the whole name when you point at it), **Hide preview** or **Show preview** for the live preview beside the form, and **Ask about this** once the [AI helper](ai-helper.md) is set up. The form is at most about 880 pixels wide and the preview takes the rest; a preview with nothing to show stays narrow and says so in one sentence.
- **New here?** at the top says what a thing of this kind needs and how to try it. **Got it** hides it for that kind of thing.
- **Name** says what it is called; **Rename…** changes the name players see. Its More options shows the id, the thing's notes as written, and **Change id…**, which renames the id and rewrites everything that uses it (worlds that already have the thing lose it, so it asks first).
- The thing's own parts, each with its More options.
- **Every setting** lists every setting the thing has in one list, the rare ones too, under **Show every setting**.
- **Where it goes** says what in your mod uses it. Its More options lists those things with their ids, **Show the files** (the files the thing becomes when you play or share your mod) and **Edit as raw text**, the whole thing as text with **Apply** and **Revert**. The command palette's **Edit as raw text** opens it at once.

## Every setting

Below a thing's own parts, **Every setting** lists every setting the thing has in one form, the rare ones too, under **Show every setting**. It is the same for every kind of thing: the Recipe, Structure and Template pool editors no longer have a switch of their own. Its fields keep the names Minecraft uses inside, so a guide or a forum post that names a setting finds it there.

## Add a block, an item or anything else by name

**Add from the full list…** opens **Add to your mod**: find a template, pick it and type a name in words, for example "Ruby block". MCSuperMods makes the id from the name (`ruby_block`), and when your mod already has one of that name it numbers the new one (`ruby_block_2`). The name you typed is also the name players see, where the thing has one. An empty name says: 'Enter a name, for example "Ruby block".'

The dialog's **More options** holds the rest: the **Namespace**, the **Id** (change it and it stops following the name) and the line "Creates …" with the id that will be made. A namespace your mod does not have yet says "This adds a new part to your mod." Some templates keep a name of their own (Names in English, the sounds list, the tick and load function tags), and their name field cannot be changed.

## Every editor in plain words

These editors show the parts most people set first, each with a line saying what it is for; their other parts show their title and that line, and keep everything in them under their **More options**. None of them has an **Every setting** switch of its own any more: the shared **Every setting** below the parts shows the whole form. The live view stays in the main part of each.

| Editor | First | Under More options |
|---|---|---|
| Biome | **On the map** ("Where it lies in a world, drawn live as you change it."), **Climate**, **Colours**, **Features**, **Spawns** | **Carvers**; each mob's id and its spawn costs |
| Placed feature | **On the map** ("Where it grows in a world, drawn live as you change it."), **Feature**, **Placement modifiers**, **Used in** | the feature's id; each placement step's settings ("Its settings") |
| Tree | **On the map** ("Where this tree grows in a world, drawn live as you change it."), **Trunk**, **Leaves**, **Below the trunk** | **Decorators**; each block's id and state |
| Dimension type | **On the map** ("A world of this type, drawn live as you change it."), **Sky**, **Light**, **Time**, **Rules**, **Height** | **Spawning**; the clock's and timelines' ids |
| Recipe | **Crafting grid** (or **Ingredients**, or **Cooking**) and **Result** ("What the recipe makes, and how many.") | **Recipe book** ("Which tab of the recipe book shows it, and which recipes it sits with."); each square's and the result's id |
| Tag | **What is in it** ("The things this group stands for, wherever the game asks for one of them."), by name with their pictures, beside **Everything in it** | the entries by id, **Replace** and each entry's **Optional** |
| Names and translations | **Names in English (US)** ("What players read for each thing of your mod, and for any of Minecraft's you rename."), each line by the thing it names ("Ruby, an item") | the language code, the search, **Add key** and the whole list as a form |
| Pack settings | **About the pack** ("What players see of your mod in the game's pack list.") and **Made for** ("Made for Minecraft 26.3.") | the version's id, both pack formats and the whole `pack.mcmeta` form |
| Structure | **Chests and containers**, **Command blocks**, **Redstone in this building** and **Try a processor list on it** | **What it is made of** ("Its size and the blocks it is built from, with how many of each.") and **Jigsaw blocks** |
| Template pool | **See it assembled** with **Assemble from here** | **When nothing fits**, **Pieces**, **Connections** and **Used by** |

A field that picks a thing (a mob, a block, a feature) shows the thing by name, with a picker where there is one; its id is in the part's More options.

The **Rule book** says a **Run a command** step in words, as the **Command blocks** tab does: "run a command that moves the chosen mobs and things to whoever runs it". The command itself is in the step's own editor and in the card's More options ("Command: …"). The **Script Studio**'s heading is the script's name, with the line "Your own code, run in the game.", and its summary reads "When: Block interact" and "Action: Glow"; the id and the typings note are under its More options.

## Things without an editor of their own

A kind with no Studio of its own (an advancement, a loot table, a damage type, a font, an enchantment and many more) shows its form in words: each field's label is made from its key ("Minimum inclusive" for `min_inclusive`), a choice reads as words, and the help under a label comes from Minecraft's own description of the field. A field that names a thing shows it by name, with a picker where there is one, and the id in that field's own **More options**. Other words you may see there:

- "Choose a type to see its settings." when a part can be one of several types and none is chosen yet;
- "The settings of this type cannot be shown here." and "Some settings here cannot be shown; change them as raw text." for the few parts the form has no fields for;
- "This part is changed as raw text, under More options." for a part kept as text, with the text editor inside its More options;
- "Choose one..." in an empty choice, and "(old)" after a choice the game no longer uses.

Inside **More options** and in **Every setting** the fields keep the names Minecraft uses inside, so a guide that names a key still finds it there.

## Finding things

- The list on the left shows your things by name, grouped by what they are; the files behind them sit under **More** at its end. Ids are not shown there: search finds them.
- [Search](search.md) (Ctrl+K, Cmd+K on a Mac) finds anything by its name, in your own words, or by its id. Start with `@` for your own things, `#` for Minecraft's ids, `>` for commands and `?` for how-to pages.
- The command palette (Ctrl+Shift+P) lists every command, Java project export, More exports and Plugins included; they are also in the toolbar's **More** menu, the **File** and **Help** menus and Settings.
- **Things to fix** at the bottom lists problems in plain words; the **Problems** tab on the right lists the same, and its **Show ids and files** adds each one's id, file and place. The status bar, Things to fix and the Problems tab show one count of things to fix (errors and warnings), with tips counted apart.
- **Skip to the editor**, the first stop when you press Tab, jumps past the list to the editor. The list itself is one Tab stop: the arrow keys, Home and End move along it.

### Long lists and the keyboard

Long lists of like parts inside a Studio are one Tab stop, as the list on the left is: the Game Studio's shops (and what each shop sells), generators and team bases, and the Mob Studio's animations and its parts from **Sounds** to **Boss bar**. The arrow keys, Home and End move between the rows; **Enter** or **F2** opens a row so Tab reaches its fields and buttons, **Escape** comes back to the row, and Tab leaves the list. A screen reader says "Enter to change it, Escape to come back, the arrow keys for the others."

## Home

The toolbar is one row: **Home**, **Undo**, **Redo**, **Save**, **Try it**, **Play** and its menu, **Share my mod**, the search field, **AI helper**, **Help** and **More**. With no thing open, the middle of the window is Home.

- **Save** is highlighted while your mod has changes that are not saved; when everything is saved its tip says so.
- **More** holds everything else: new and ready-made mods, **Examples…**, **Open a mod…** and **Recent mods**, **Make something…**, **Add from the full list…**, **Bring in pictures or sounds…**, **Export**, **Install**, **Test in Minecraft…**, **Modpacks…** and **Settings…**.
- **Help** has **Your first mod…**, **Examples…**, **What’s new…** and **Guide…**.
- Play's chip shows only when Prism Launcher is missing, a restart is needed or the game is running; otherwise the first line of Play's menu says how the game is, and the seed of **Play my game**'s world is there too. **Reload** shows only while the game is in the test world.
- In narrow windows **Try it** and **Share my mod** show only their icons, and the search becomes a magnifier button.
- All the shortcuts work as before. The menu bar (**File**, **Edit**, **View**, **Help**) has the same entries in the same words, with the rest: **Surprise me…**, **Bring in a building…**, **Bring in a Blockbench model…**, **Turn a photo into a picture…**, **Move to another Minecraft version…**, the **Wishlist…** and **Check for updates…**.

## What do you want to make?

The large bar at the top of Home, **What do you want to make?**, is there with a mod open or not. Type what you want in your own words, such as "blue sword", "make a pig fly" or "skyblock", and pick a result: **Make this** opens the questions with your answers already filled in, and **Add to my mod** makes it straight away (Undo takes it back). The same search finds your own things (**Open**), Minecraft's things (**Make something with it**), Things to fix (**Fix it**) and how-to pages of this guide (**Show me how**). Ctrl+K (Cmd+K on a Mac) opens it from anywhere. Nothing you type leaves your computer. See [Search everything](search.md).

## Start a new mod

On Home, **Start a new mod** asks one question: **What is your mod called?** Press **Start** and the mod is saved in a folder of that name in `Documents/MCSuperMods`. Under the question it says where: "It is saved in …". **Change folder** picks another place. You never see a namespace or an id; MCSuperMods makes them from the name. **Open a mod** opens one you made before, **Surprise me** makes a random mod for you ([Surprise me](#surprise-me)), and **Your mods** lists the recent ones.

## Your mods

With no mod open, Home starts with a header: the name MCSuperMods, **Make anything Minecraft can do, without code.**, the three buttons and, beside them, a stage that plays the first five Featured cards' clips one after another, with the card's title, a **Preview** tag and **Make this** across its top edge and five small pictures under it that pick a clip (the arrow keys move along them). The stage moves on every 12 seconds unless you point at it or move to it with Tab; with **Play showcase clips** off, reduced motion or no WebGL it shows a still picture. **Your mods** sits under it, then the row **Learn**, then the gallery of everything you can make. Each mod you opened lately is a card with its picture (its `pack.png` if it has one, else its first item or block picture, else its initials), its name, how many things it has and when you last opened it ("Opened 2 hours ago"). **Open** opens it; the **…** menu has **Show in folder** and **Remove from this list** (the mod itself stays on your computer). The eight most recent show; **See all my mods** lists the rest. A mod whose folder was moved or deleted says "This mod's folder is not there any more." with **Remove**. The arrow keys move between the cards. **Learn** has two cards side by side, each with a picture: **Redstone showroom** (**Open the showroom**, [Redstone](redstone.md)) and **Your first mod** (**Start the guide**, [Your first mod](first-mod.md)).

## More ideas

**More ideas** is the gallery's last row, and it goes on for ever: each card is a mod that starts from one thing (a pet, a kart, a portal, a world...) and is named after it, with its name, a line on what is in it, the names of its things and a picture of them. The row shows one line of whole cards; **Show all** at its right shows them as a grid that keeps growing as you scroll down, and **Back** returns to the rows. **Make this** asks **What is your mod called?** (filled in with the card's name) and makes exactly that mod, as **Surprise me** would. **Shuffle** shows other ideas; without it the list is the same each time you come back. Hover a card to see a short clip of its blocks and mobs; the setting **Play showcase clips** and reduced motion work as they do for the cards above, and only one clip moves on Home at a time. The search finds both sections ("more ideas", "all my mods").

## Everything you can make

Under **Your mods**, Home shows everything you can make, one row per group: **Featured** first (the fourteen moving cards below), then Gear, Blocks, Food, Mobs, Vehicles, Magic, Scripts, Worlds, Games and **Whole mods and packs**. Each card has a picture (its example's own pictures, or a picture of what it makes: Blockloom's drawing for a block, a plain placeholder for the rest), a sentence, **Make this** (it starts that thing's questions, asking first **What is your mod called?** when no mod is open) and **See the example** where there is one. A row shows only whole cards, as many as fit the window, and never scrolls sideways; the arrow keys, Home and End move between its cards, and Tab goes on to the next row. **Show all N**, at the right end of the row's heading, shows the whole group; **Back** returns. Point at a card with a **Play** mark, or move to it with Tab, to see a short clip of what it makes. The last row is **More ideas** (below). The buttons along the top jump to a group, and Tab then the arrow keys move along them. New flows appear here by themselves.

## See what you can make

The **Featured** row shows fourteen cards of things to make: a set of wood, a pet, a crop, a machine, a vehicle, a portal, sparkles, a trader, a liquid, a lucky block, three worlds of your own (islands, tall mountains, caves) and a world you design yourself. Hover a card to see a short clip. **Make this** starts the card's flow, asking only **What is your mod called?** when no mod is open, and **See the example** opens or copies the finished example. With a mod open, the cards sit between the tiles and **My things**, then fold to **Show what you can make** once your mod has things; **Hide what you can make** folds them again. **Settings > Showcase > Play showcase clips** turns the moving pictures off. See [See what you can make](showcase.md).

## Make something

With a mod open, Home shows **Make something** with these tiles, under headings. Each tile is a picture card (a picture of what its first flow makes, its name and a sentence); a heading with a single tile shares a row with the next one:

| Heading | Tile | What it opens |
|---|---|---|
| | **Surprise me** | A random mod to start from (see [Surprise me](#surprise-me)) |
| Blocks and items | **Make a block** | A new block, an ore, stone with stairs, lights, a bed, a cake, a sign, plants, a pot or a liquid |
| | **Make a chest or machine** | A crate that stores things, or a machine that cooks or grinds them |
| | **Make an item** | Something to throw, a totem that saves you, wings to glide or a bag that holds things |
| | **Make a tool or weapon** | A sword, a whole set of tools, or a new enchantment |
| | **Make armour** | Helmet, chestplate, leggings and boots of a new material, or a new trim |
| | **Make food** | Something to eat or drink |
| | **Make a plant or tree** | A crop to grow, a tree, or a whole set of wood |
| | **Make a recipe** | Ready-made crafting, smelting and stonecutting recipes to change |
| Vehicles | **Make a vehicle** | Cars, tanks, planes and boats you can drive. It asks **What kind?** (Car, Tank, Plane, Boat) and **What is it called?**, then opens the vehicle with **Try it** and **Play** offered |
| Creatures | **Make a mob** | A new creature, a flying or swimming one, or a boss |
| | **Make a pet or animal** | A pet to tame, a farm animal or something to ride |
| | **Make a trader** | A mob that trades with you, a new job for villagers, or new clothes for them |
| Magic | **Make a potion or effect** | A potion to brew or a new effect |
| | **Make sparkles** | Particles of your own around a block or from an item |
| | **Make a magic wand** | A wand that heals, throws you up, calls lightning or gives an effect |
| Worlds | **Make a portal** | A portal frame, or a whole new world to travel to |
| | **Make a world** | Islands, tall mountains, one biome everywhere, caves only or an empty sky; or a new biome |
| | **Make a building** | A small village of huts and lamp posts that appears in forests |
| | **Change drops and trades** | An extra drop from a mob, block or chest, or a new villager trade |
| Games | **Make a game** | A Skyblock, one block, sky islands, a lucky block, an adventure map, an arena, a race or goals |
| Looks and sounds | **Change how Minecraft looks** | A new skin for a wolf, cat or pig, or a new look for a vanilla item |
| | **Change something in Minecraft** | Change Minecraft's own pictures, sounds, words, recipes, drops and more, and the game uses yours ([Change anything in Minecraft](change-minecraft.md)) |
| | **Make a painting or pattern** | A painting of your own picture, a pattern for banners or a picture for pots |
| | **Make a sound or music** | A music disc with your own song, or a goat horn call |
| | **Paint a picture** | Draw a new picture, pixel by pixel |
| Rules and help | **Make things happen** | Rules: when something happens, do something. No code needed. |
| | **Build with the AI helper** | Say what you want and let the AI helper plan it; you look at what it made, then **Add to my mod** ([the AI helper](ai-helper.md)) |

Most tiles open the [Creator](creator.md) on the right question page, or on its list of pages when a tile offers several. **Make a recipe**, **Make a world** and **Change how Minecraft looks** also offer ready-made content: they open a short list, where a question page opens the Creator and a ready-made choice is added to your mod at once (one step, so **Undo** takes it back). **Make things happen** opens your [rule book](rules.md); the first time it makes one. **Make a building** opens the Creator on the village of huts straight away. A tile whose pages do not exist for your Minecraft version is not shown.

A vehicle's Studio opens with a short part, **Basics**: **How fast**, **Needs fuel** (with **What fuel?**), **Has a cannon** (for a Tank), **How many seats** and **Colour**. In **Make things happen** the Rules offer **A player presses a key** (**Press the key you want**), **A player lets go of a key**, **A player holds a key**, **Someone gets in the vehicle**, **Someone gets out**, **The vehicle fires**, **The vehicle is destroyed** and **Show a number on screen** (**As a bar or as text?**, **Where on screen?** with a picture of nine spots and "above the hotbar"). See [Vehicles](vehicles.md), [Keys and the screen](keys-and-hud.md) and [Rules](rules.md#vehicles-keys-and-the-screen). The keys, vehicles and on-screen elements you make show under **My things**, and Things to fix explains problems in plain words.

Two tiles show a short list of **pictures** when they open the Creator, so you can pick by looking. **Make a block** offers **Lights** ("Torches, lanterns, chains and candles."), **Bed** ("A bed or sleeping bag."), **Cake** ("Eat it a slice at a time."), **Sign** ("Write on it. Comes with a whole set of wood."), **Bush with berries** ("A plant to grow and pick.", then **Bush with berries** in the flow), **Ages like copper** ("Blocks that slowly turn green, and stay as they are when waxed."), **Grows in long strands** ("Vines with glowing berries, kelp, or a moss that spreads over any side."), **Grows tall like sugar cane** ("Cane, cactus, bamboo, or a leaf that tips when you stand on it.") and **A flower pot** ("A pot of your own for the flowers you pick."). **Make an item** offers **A bag that holds things** ("Opens when you right-click it."), beside the Glider flow. **Make a painting or pattern** opens the Painting, Banner pattern and Pot pattern flows, and **Make armour** the Gear set and Armour trim flows. The pick opens the Creator on the right flow, and the flow's card shows the pick's words ([Block types, families and plants](block-types-and-plants.md), [Bags and bundles](blocks-and-items.md#bags-and-bundles), [The Creator](creator.md)). **Make your mod do something** opens the Custom command, Creative tab and Game rule flows ([Commands and creative tabs](commands-and-tabs.md)); a command or tab you make shows under **My things** as **Command** or **Creative tab**.

**Make a world** starts with **Design my own world** ("Shape its land, seas, mountains, biomes and caves on a live map."), which opens [the World designer](world-designer.md) on a new design: two clicks from Home. Then come five pictures: **Islands** ("Islands in the sea, as big as you like."), **Tall mountains** ("Towering peaks with snow on top."), **One biome everywhere** ("A whole world of one biome, such as an endless cherry grove."), **Caves only** ("Caverns and tunnels, lit by glowing rock.") and, in place of **Empty sky with a start island**, **Skyblock** ("Start on a small island with a chest, in an empty sky."), then the Dimension flow and the Custom biome. Each picture opens its Creator flow, which asks a few questions such as **How big are the islands?**, **How much sea?**, **How tall?** or **Which biome?**, and its **Map** tab draws your world as you answer. The world becomes a World Type, kept as a world design you can open in the World designer later: choose it under **More > World Type** when you create a world in Minecraft. See [Worldgen](worldgen.md#make-a-world-in-a-few-questions) and [The live world map](live-world.md).

**Make a game** shows eight pictures: **Skyblock** ("Start on a small island with a chest, in an empty sky."), **One block** ("One magic block that turns into the next each time you break it."), **Sky islands** ("A world of islands floating in the sky."), **Lucky block** ("A block that does something random when you break it."), **Adventure map** ("A map with a welcome, checkpoints and goals."), **Arena game** ("Teams, points and rounds in an arena."), **Race** ("A timed race through checkpoints.") and **Goals** ("A list of goals in the advancements screen."). Each opens its Creator flow, whose questions are in [Game modes](game-modes.md#make-a-game-in-a-few-questions). The Studios of the game's pieces show their sections in plain words; their ids are under **More options**. Press **Play my game** in the Play menu to play it in a world of its own ([Playing and testing](playing-and-testing.md#play-my-game)), and look at it in [Try it](try-it.md#games) on the grounds **Empty sky** and **One of my buildings**.

In **Make things happen** the Rules also offer, in the same plain words, **A player places a block** (**Which block?**) with **Stop the placing**; **Something explodes** with **Stop the explosion** and **Keep the blocks safe**; **A player types the command** (then pick the command, shown as `/name`); **A player gets on something** and **A player gets off something** with **Ride something** and **Get off**; and the checks **Someone is riding** and **Something is facing a way** (north, east, south, west, up or down), with **The way it faces** for messages and **In front of here** for a place ([Rules](rules.md#placing-explosions-commands-and-riding)).

**Make a trader** opens a short list of three pages: **Wandering merchant** ("A mob that trades with you."), **Village job** ("A new job for villagers, with its workbench.") and **Villager look** ("New clothes for the villagers of a biome."). The merchant asks **What is it called?**, **What does it look like?** (the mob pictures), then **What does it sell?** (pick an item) and **For how many emeralds?**; the job asks **What is the job called?**, the colours of its apron and workbench and its first trades. Both create with their defaults, so you can press **Create** at once. **Make a block** also offers **Fluid** ("A liquid of your own, with its bucket."). See [Villagers, traders and pets that carry things](villagers-and-traders.md) and [Fluids](fluids.md). In the pet and mount pages, **Rides on your shoulder** and **Carries a chest** are single switches.

In the Creator, **Pick for me** fills in every question with random answers that work; change any of them before you press **Create**.

## Draw it for me

Next to a picture, **Draw it for me** draws it with Blockloom: pick a **Colour**, pick one of the eight variations (**New looks** shows eight more) and **Use this picture**. **I like this** under a variation teaches **My style** your taste. The mod's own things are already drawn when they are made, so this is for choosing another look; **Edit > Undo** puts the old picture back. The few it cannot draw (mob skins, the lucky block, some plants) say "Blockloom can't draw this yet." and offer the other ways, such as **Make it with AI** or a picture of your own. Blockloom never copies pictures from Minecraft ([Drawing pictures](pictures.md)).

## Surprise me

Not sure what to make? **Surprise me** makes a small random mod to start from. It is the first tile on Home, a button on Home when no mod is open, **File > Surprise me…**, and "Surprise me: make a random mod" in the command palette.

Every picture in a surprise is drawn by Blockloom but the few it cannot draw, which are plain placeholders ([Drawing pictures](pictures.md)). A surprise has a theme, such as Ruby, Frost, Ember, Moss, Sky or Void, and three to five things named after it: always an ore with its gem (or a set of tools and armour with its ore), then a few of a block, a weapon, a food, a mob or pet, a potion or effect, a plant or tree, sparkles and a portal. Sometimes it also has a rule, for example "When a player breaks Ruby Ore, 25 times in 100 an extra Ruby drops." The pictures are in the theme's colours: paint over them later.

The **Surprise me** window shows everything before anything is made: each thing with its pictures and what it makes, and the rule. Then:

- **Make it** makes it. With a mod open, the things are added to it, with new names if yours already has things of the same name. With no mod open, it starts a new mod named after the theme ("Ruby Mod") in `Documents/MCSuperMods`.
- **Roll again** shows another random mod.
- **Change theme** keeps the same things in another theme.
- **Seed** is the surprise's number: the same seed always gives the same mod, so you can type a friend's seed to get theirs.

Everything a surprise makes is one step, so **Undo** takes all of it back. Each thing is a normal Creator set: open its card in My things, or use **Edit in Creator** to change its answers.

## My things

Below the tiles, **My things** has a card for each thing you made: a set from the Creator (a gear set is one card), or a loose block, item, mob, effect, potion, portal, **Village job**, **Liquid** or rule book, with its picture. A **Village job** card (its profession, workbench block and trades are one card) opens at the job, and a **Liquid** card opens the liquid, not its block or bucket. Choose a card to open it in its editor; the editor shows the parts that matter first and keeps the rest under **More options**. Under the cards, **Particles and sounds** has a card for each particle and each sound of your mod, with **Play** on a sound's card; choose one to see it or hear it ([Live views](live-views.md#looks-and-sounds)). A **Rules** section comes first in the block, item, mob and effect editors, so the quickest way to make a thing do something is to open it and add a rule ([Rules](rules.md)).

A card's menu has:

- **Edit in Creator**, for a set made in the Creator;
- **Rename**, which changes the name players see, never the id;
- **Duplicate**, which makes a copy named "… (copy)";
- **Delete**, which removes the whole set.

Each is one step, so **Undo** takes it back.

Rename only changes the shown name, so it never breaks a world. **Delete** asks first when you have already played with the thing or shared it (Play, Reload, Test in Minecraft, an install or an export): worlds that already have it lose it, so its blocks disappear and its items and creatures are gone. Choose **Delete anyway** to go on, or **Cancel** to keep it. **Undo** brings it back in MCSuperMods, but not in those worlds.

## Things to fix

When something needs fixing, **Things to fix (N)** lists it in plain words (errors and warnings; the same count as the status bar and the **Problems** tab), with the thing's name: for example a picture that is missing, or a step in a rule that cannot work. Each line has:

- **Show me**, which opens the thing at the right place;
- **Fix it**, where one click can fix it, for example **Paint the picture** to open the painter on the missing picture or **Remove this step** for a rule step;
- **Ask the helper**, once the [AI helper](ai-helper.md#ask-the-helper-about-a-problem) is set up: it opens the helper with the problem attached and sends nothing until you press **Send**.

The newest things are explained in the same plain way, for example:

- a block that ages into one that is gone: "<name> ages into a block that is not in your mod any more. Pick another one.";
- a sign with no writing screen picture: "<name> has no picture for the screen you write on. Pick the sign's picture again in its Textures.";
- a bag that stacks above one: "<name> holds things inside, so it can only stack to 1. Set its stack size to 1.";
- a berry bush or a potted plant that points at something missing: "<name> gives a berry that is not an item in your mod or in Minecraft. Pick another item.";
- a command with a name that Minecraft or another of your commands already uses: "<name> has a name that Minecraft or another of your commands already uses. Pick another.";
- a creative tab whose icon does not exist: "The creative tab <name> shows a picture of something that does not exist. Pick another.";
- a trader that borrows a list of trades that does not exist: "<name> trades from a list of trades that does not exist. Pick other trades for it.";
- a trader that borrows trades only some villagers may offer: "<name> borrows trades that only some villagers may offer, so it offers fewer of them or none. Give it trades of its own.";
- a monster that trades: "<name> is a monster, so it does not trade at night. That is allowed." (a tip, not a problem);
- a village job with no work block of its own: "<name> needs a work block of your own. Make a block and pick it.", or one whose work block belongs to Minecraft or another job: "<name> uses a block that already belongs to Minecraft or to another job as its work block. Pick a block of your own.";
- a shoulder pet that is too wide or not tameable: "<name> is too wide to sit on a shoulder. Make it narrower, or let it stay on the ground." and "<name> can only sit on a shoulder if it is an animal that can be tamed.";
- a mob with a chest bigger than one chest: "<name> holds more than the one chest put on it. That is allowed." (a tip);
- a liquid whose bucket has the name of something else: "The bucket of <name> has the same name as another thing in your mod. Rename one of them.";
- a liquid that looks further for a way down than it can spread: "<name> looks further for a way down than it can spread. Make it look less far, or spread further.";
- a liquid missing a picture: "<name> is missing one of its pictures, so it looks like plain water or lava there.";
- a liquid that behaves like nothing: "<name> behaves like nothing, so players see through it as through air. Make it behave like water or lava.";
- a liquid that runs something that is gone when you are in it: "<name> runs something when you are in it that is not there any more. Pick what happens again.";
- a rule step from another moment: "A rule in <name> uses a step or a check that only works with another "When" (such as "Stop the placing" when a player places a block).".

If there is nothing to fix the band is not shown and the status bar says **Nothing to fix**; the **Problems** tab says "No problems. Your mod is ready to play." Less serious notes are folded under **Tips (n)**. A problem MCSuperMods has no words for yet reads "Something in <thing> needs fixing", with **Show details** for the original message.

If a mistake stops the mod from being built, **Play** and **Share my mod** send nothing to the game and say so here.

## Play and Reload

**Play** saves your mod, builds it and starts Minecraft in a test world with your things in chests and in your hotbar. **Reload** sends later changes to the running game. Both are in the toolbar; **Reload** shows there while the game is in the test world. The whole story, including Restart, is in [Playing and testing](playing-and-testing.md).

## Try it

**Try it** in the toolbar (or F6) opens a small test area inside MCSuperMods, with no Minecraft needed. Your blocks and spawn eggs are in the hotbar: walk or fly around, place and break blocks, open doors and watch your mobs wander. It is a quick preview, not the game: what it cannot show is listed under "What happened" with "Only in Minecraft", and **Play in Minecraft** is always at the top for the real check ([Try it](try-it.md)). A trader you made shows its trading screen there, a liquid's bucket pours a pool that does not flow, and your plants grow with **Grow**. Your scripts and rules run there too, in a sandbox, and say what they did in **What happened**; a pass in Try it is not a pass in the game, so press **Play** for the real check.

## Share my mod

**Share my mod** builds the mod jar with the usual settings and saves it where you choose: the Fabric jar, or for a mod made for NeoForge the NeoForge jar, and for a mod made for Both one of each ([NeoForge mods](neoforge.md#export-as-a-mod)). It then says: "Your mod is saved. Give the file to friends: they put it in their mods folder." For Both it says: "Your mod is saved as two files. Give the files to friends: one for Fabric, one for NeoForge. They put the one for their mod loader in their mods folder." **Where is it?** shows the file in its folder; for Both it opens the one folder that holds both files, or, when you saved them in two folders, shows each file in its own. For the Fabric jar, friends need Fabric Loader and Fabric's mod library (Fabric API), like for any Fabric mod; the jar carries MCSuperMods' small runtime, so nothing else is needed. The NeoForge jar needs NeoForge only. (The same file is **Export as a mod…** under **More → Export** on the toolbar; see [Blocks and items](blocks-and-items.md#export-a-fabric-mod-jar).)

The line after an export, an install or a test says what was done without the file's path, for example "Exported the Fabric mod jar to the place you chose. Put it in the mods folder with Fabric's mod library." Where a file was written it has **Show in folder**, which opens the folder with the file.

To share the mod with everyone, not only your friends, add the project to the [MCSuperMods community repository](https://github.com/MEZTKING/MCSuperMods-Community): copy your project folder (the one with `msm.project.json` in it) into its `mods/` folder with a short README, a picture and a licence, and open a pull request. Its checks open and export every shared mod on both Minecraft versions, and refuse Minecraft's own pictures and sounds. The repository also has every example of MCSuperMods as a project you can open; its `CONTRIBUTING.md` explains each step.

## Where next

- [Rules](rules.md) to make things happen.
- [Playing and testing](playing-and-testing.md) for Play, Reload and the test world.
- [The Creator](creator.md) for every question page.
- [The AI helper](ai-helper.md) to describe what you want.
- [Search everything](search.md) to find anything by its name or in your own words.
