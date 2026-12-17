# The Game and map Studio

The **Game and map Studio** is one place for a whole game: the game itself, its teams, timers, scores, areas and lobby, the steps that turn it into a map, and the ways to test and share it. Start from a game type players already know (Lifesteal, Manhunt, Sky battles, Parkour, Capture the flag, Prison and more), play a round in the app at once, then change any part of it. A mod can hold several games, chosen in a **main lobby**.

The pieces it gathers are the ones in [Game modes](game-modes.md): teams, scores, timers, areas and how the world starts. The Studio adds four of its own: the **game**, **kits**, **stories** and the **main lobby** ([Several games in one mod](#several-games-in-one-mod)), and it makes **command blocks** in plain words ([Command blocks](command-blocks.md)).

## Open it

- On Home, the row **Games and maps** starts with the card **Open the Game and map Studio**.
- In the toolbar, **More** > **Make a game or map…**.
- In the command palette (Ctrl+K, or Cmd+K on a Mac): **Game and map Studio: make a game or map…**, or one entry for each tab, such as **Teams and players of my game** or **Test and share my game**. **Game types: start from a game players know** opens the catalogue, and **Main lobby: several games in one mod** the Lobby tab.
- In the list of things on the left, a game's row opens the Studio on that game.

The Studio takes the middle of the window. **Close** at the top right leaves it; opening Home, Try it or another thing in the list closes it too. It remembers which tab you had open for each mod.

## Pick a game type

A mod with no game opens on the catalogue, **Pick a game type**: "Each starts as a working game you can play in Try it at once, then change: teams, timers, kits, arenas, rules and the map. All of it is your own copy."

- The chips **All**, **Survival**, **Battle**, **Team**, **Minigame**, **Party**, **Chase**, **Creative**, **Course** and **Economy** show one kind of game at a time.
- Each card has a picture, its name, a line with its kind and how many players it suits ("Team · 4-16 players"), one sentence, **Make this** and **Try it**. Point at the sentence for the longer description of the type. The sentences come from the type's own entry in the library, so the card, the Game Studio's heading and Home's gallery always say the same; a type not made yet says "A game type that is not made yet." Whether the games play without mods is said once, under each section's heading ("Every game type here plays without mods."); a card that needs the mod says **Needs MSM’s mod** in its line.
- There are 18 game types, all ready: Lifesteal, Manhunt, Bed Wars-style, Sky battles, Spleef, TNT run, Hide and seek, Murder mystery, Build battle, Parkour, Survival games, UHC, Capture the flag, King of the hill, Duels, Skyblock, One block and Prison. Skyblock and One block are made by their flows ([Game modes](game-modes.md)), which now make a game too, so they have a **Game** tab.
- **Try it** on a card plays the type's finished example in Try it without adding anything to your mod: a bar says "This is the example. **Make this** to change it." and **Back to my mod** puts your own mod back ([Try it](try-it.md#games)).
- **More to start from** lists the older game flows (Sky islands, Lucky block, Adventure map, Arena game, Race, Goals).
- **Start from an empty game** makes a game with no type, to build up yourself.

When your mod already has a game, **All game types** at the top of the Studio shows the catalogue again and **Back to my game** returns.

### Make this

**Make this** asks one question, the game's name (**What is your game called?**), and adds the game to your open mod as one step that Undo takes back. Some types ask one more:

- Bed Wars-style: **How many teams?** (two to four).
- Spleef: **How big is the floor?**
- Sky battles: **How many islands?** (**Small (4 islands)**, **Medium (8 islands)** or **Large (12 islands)**).
- Survival games: **How many players?** (**Small (8 players)**, **Medium (16 players)** or **Large (24 players)**).
- TNT run: **How many floors?** (**Two floors** or **Three floors**).
- Parkour: **How is it played?** (**A race: the first to the finish wins**, or **Free: run it any time for your best time**).
- Capture the flag: **How many teams?** (**2 teams**, **3 teams** or **4 teams**).
- Prison: **Use MSM’s mod for real /sell and /rankup commands and money on the screen** (off by default; on, the game needs MSM’s mod).

 The Studio then opens on the **Game** tab.

**A mod with a game already.** If your mod already has a game, the dialog first asks "Your mod has a game already. Where does this one go?": **Add it to this mod** (the new game goes beside the others and players choose between them in a main lobby, [Several games in one mod](#several-games-in-one-mod)) or **Start a new mod** (through the New mod dialog). With no mod open, **Make this** makes a new mod.

| Type | What you get |
|---|---|
| **Lifesteal** | A game in rounds in your own survival world: 10 hearts each, up to 20, a heart taken with every kill, a Heart item to craft or to withdraw with `/trigger withdraw`, a Revive beacon and a world border |
| **Manhunt** | A runner and hunters dealt at random, a 30 second head start for the runner and a compass that points at the runner; the runner wins by killing the ender dragon, the hunters when the runner dies |
| **Bed Wars-style** | Two to four team islands round a middle island, beds, generators and shops; while a team's bed stands its players come back at their base, once it is broken a player who dies is out, the last team wins and the arena is rebuilt |
| **Spleef** | A snow floor over a pit, a shovel that may break only the floor, falling out, the last one up wins and the floor is rebuilt |
| **Sky battles** | Four to twelve islands round a middle island high above the spawn, chests filled at every round, a border that shrinks, the last one standing wins and the islands are placed again |
| **Survival games** | A field with a ring of start spots for 8, 16 or 24 players round a centre of chests, a 30 second safe start, chests filled again every two minutes and a border that closes in |
| **UHC** | A game in rounds in your own survival world for up to 50 players: no natural healing, health shown under names, two golden apples each, out at the first death, and a border 1,000 blocks across that closes to 50 |
| **TNT run** | Two or three floors of TNT high above the spawn and a balcony to wait on: every block you step on is gone a moment later and the last one up wins |
| **Parkour** | A course of jumps with three checkpoints and a finish: a fall takes you back to your last checkpoint, and each runner's best time is on the board |
| **Hide and seek** | A walled village, hiders disguised as bushes of leaves, a seeker held for 30 seconds, and found hiders seeking too |
| **Murder mystery** | A house of sixteen rooms: roles dealt in secret, a murderer with a knife, a detective with a bow, innocents who win if they last the round, and nothing on the screen that gives a role away |
| **Build battle** | Sixteen walled plots beside a lobby, a theme picked at random, five minutes to build and a vote from 1 to 5 on each plot |
| **Capture the flag** | Two to four teams on a field with a base each; walking into another team's base takes its flag, worn on the head and glowing; a carrier who dies drops it, and a dropped flag goes home when a teammate touches it or after 15 seconds; carrying it into your own base while your own flag is home is a capture, and the first team to three captures wins |
| **King of the hill** | Two teams, a base each and a hill in the middle: each second the only team on the hill scores a point (nobody scores while both are on it), a boss bar for each team shows its points, and the first team to 100 wins |
| **Duels** | Two players in a walled pit watched from a balcony: each picks a sword, a bow or an axe kit from a menu before the round, the pit is put back between rounds, and the first to win two of three rounds wins the match |
| **Prison** | An endless game in a yard: three mines that fill up again on a clock or once half is mined, a sell pad and `/trigger` to sell, money on the sidebar, and four ranks (A, B, C and Free) bought with that money, each opening the next mine; the last sets the player free outside the wall |
| **Skyblock** | The Skyblock flow's island in empty sky as an endless game; with **Every player gets an island of their own**, each player gets an island of their own on a grid, the first time they play, and `/trigger home` takes them back |
| **One block** | The One block flow's magic block as an endless game |

All eighteen play as a plain data pack with no mods (Prison with MSM's mod switched on, and a Skyblock generator of your own, need the mod). Help > Examples… has one finished example of each: Heart Thieves, Dragon Run, Two Beds, Snow Pit, Cloud Brawl, Harvest Ring, Last Apple, Fuse Floor, Cloud Steps, Bush Village, Midnight Manor, Theme Builders, Banner Dash, High Ground, Iron Pit, Stone Yard, Cloud Farm and Deep Block, and **Game night: two games to choose from** shows a main lobby.

## The tabs

**Game**, **Teams and players**, **Timers and scores**, **Areas**, **Command blocks**, **Map**, **Story**, **Lobby** and **Test and share**. Each tab says in one line what it is for, with **New here?** for more.

- **Game**: the game's own Studio, the **Game Studio** (below).
- **Teams and players**: your **Teams**, the game's **Roles** and your **Kits**.
- **Timers and scores**: your **Timers** and **Scores**.
- **Areas**: your **Areas**, and **Places in the game** (where players wait, each team's bed and respawn, the generators, the shops and the border's centre), each opening the Game Studio at that place.
- **Command blocks**: commands that run in your world, made in plain words: **Make a chain**, your command chains with **Turn into a function** and **Give me this block**, and your functions ([Command blocks](command-blocks.md)).
- **Map**: the steps that turn the game into a map (below).
- **Story**: your stories, each a list of steps players finish in order (below), with **Make a new story**, and the goals (advancements) and dialogs that can add to a story.
- **Lobby**: where players wait before a round and how they are put into teams: the game's **Lobby** part on its own (below). In a mod with two or more games it has two parts: **The main lobby** first, then the chosen game's own lobby ([Several games in one mod](#several-games-in-one-mod)).
- **Test and share**: the ways to play and give out your game (below).

With two or more games, a row **Games:** above the tabs shows one button a game; every tab follows the game you press, and the Studio remembers it for each mod.

A list tab shows your things on the left and the chosen thing's Studio on the right. **Make a new team** (score, timer, area, kit and so on) under each list makes one.

## The Game Studio

The Game Studio opens with the game's name, its type's sentence (the same one as its card in **Pick a game type**), **Try it** and **Play my game**. A game of your own says "A game of your own, made from nothing." Below:

- **A round, played as you edit**: practice players play a short round of your game on its own files, seen from above with each player's hearts or score and the last thing that happened ("Alex took a heart from Sam."). It plays again after every change. **What it is made of** says how many files the game is and whether it **Plays without mods** or **Needs MSM’s mod**; its **More options** lists the files.
- One part for each thing the game does. Lifesteal's are **Hearts** (**Starting hearts**, **Most hearts a player can have**, **Hearts taken per kill**), **When someone has no hearts left** (**They**: **Watch as a spectator until the next round**, **Are kept out for a time** or **Start again with** some hearts), **Heart items** (**Recipe**, **Command**, **Revive**) and **World and border**. Other types have **Tracking compass**, **Head start**, **Lives**, **Falling out**, **The floor**, **Team bases**, **Generators**, **Shops** and **Kits**, the newer types **Start spots**, **Loot chests**, **A safe start**, **Healing**, **A floor that disappears**, **Checkpoints**, **Secret roles**, **Disguises**, **Build plots**, **Themes** and **Voting**, and the last six types **Flags**, **Hills**, **A match of several rounds**, **Choosing a kit**, **Mines**, **Selling**, **Ranks**, **An island each**, **The world** and **The magic block**. Each shows its own live view, played on the game's own files: where each flag is and each capture, the hill in its holder's colour, the strip of a match's rounds, the kit menu as players see it, each mine's mix and how full it is, the price list and the money, the ladder of ranks, and the grid of islands with who got each.
- **Roles** and **Lobby**, when the game has them.
- **Players and rounds**: **The game is played** **In rounds** or **As one game with no end**, how a round starts, its countdown and longest length, **The round ends when** and **When a round ends**. A game played as a match says so ("Played as a match: the first player to win 2 of 3 rounds wins it…"), and a game behind a main lobby says "Played behind …: players choose it there and go back there after a round. The main lobby sets this." Its **More options** has what a round leaves changed ([What a round puts back](#what-a-round-puts-back)).
- **Add something to this game** lists what the game does not have yet (**Hearts**, **Tracking compass**, **Head start**, **Lives**, **Falling out**, **A floor to break**, **Team bases**, **Generators**, **Shops**, **World and border**, **Kits**, **Start spots**, **Loot chests**, **A safe start**, **Healing**, **A floor that disappears**, **Checkpoints**, **Secret roles**, **Disguises**, **Build plots**, **Themes**, **Voting**, **Flags**, **Hills**, **A match of several rounds**, **Choosing a kit**, **Mines**, **Selling**, **Ranks**, **An island each**, **Roles**, **A lobby**) and adds it with its usual settings.

### What a round puts back

A round hands the world back. Whatever a game changes in the world while it plays (the world border, game rules such as natural healing or keeping items, what the scoreboard shows on the sidebar and under names, players' spawn points, traders and menus it summoned, chunks it kept loaded) is recorded when the round starts and put back when the round ends or is stopped. An endless game, such as Prison or Skyblock, puts it back when it is stopped.

- **What it is made of** says what a round puts back, read from the game's files: "When a round ends it puts back: the border, 1 game rule, health under names, the player list."
- **A round, played as you edit** says on its last picture "Afterwards the world is handed back as it was.", or what was left on purpose.
- To keep a change on purpose (a Lifesteal season's border, say), open **More options** in **Players and rounds**: **When a round ends it puts back what it changed, except** **The world border**, **What the scoreboard shows**, **Players’ spawn points** and **Things it summoned, such as traders**.

Every part shows the settings most people change; the rest are under its **More options**. A choice that a data pack cannot give, such as **A fresh world each season**, is shown with what it needs.

### Lobby

The **Lobby** part (also the Lobby tab) holds **Where players wait**, **The lobby’s area (players who walk out are put back)** and **A building placed for the lobby**. **Teams** puts players into teams; with team areas a player picks a team by walking into its area. **Saying ready (players type /trigger with the game’s ready word)** and **How many must be ready** start the round once enough players are ready; the countdown stops if that stops being true. **A board on the side of the screen, with each player’s** score shows one of your scores (a time as minutes, seconds and hundredths). **The lobby from above** plays the lobby as you edit: the team areas in their colours, the practice players on their teams, how many are ready and the board. After a round, players go back to the lobby.

## Several games in one mod

A mod can hold up to twelve games. One plays at a time and the others wait; players choose the next one in the **main lobby**, the place they arrive at, and come back to it after a round. Two games never play at once in one world: the border, the game rules, the world spawn and the difficulty belong to the whole world.

- **Add a second game.** In a mod with a game, **Make this** asks "Your mod has a game already. Where does this one go?" and **Add it to this mod** adds the new game beside the others, moves its places apart so the two arenas do not overlap, makes a main lobby if there is none (with a pad for each game) and opens the **Game** tab on the new game, all as one step that Undo takes back.
- **Make a main lobby.** On the **Lobby** tab of a mod with two or more games and no main lobby, **Make a main lobby** makes one listing every game, with its platform and a pad a game. The world's start building becomes the first game's lobby building, so the first player arrives in the main lobby (Skyblock and One block keep their start island).
- **Turn this into a game.** A mod that already makes a world to play in (a world setup or a magic block) and has no game gets **Turn this into a game** on the **Game** tab.

### The Main lobby Studio

The **Main lobby Studio** opens from **The main lobby** on the Lobby tab, or from the main lobby's row in the list:

- **The lobby, played as you edit**: practice players arrive, choose a game the way you set, play its round and come back, played again after every change. **Watch a round** plays the same visit in Try it.
- **Where it is**: **Name players see**, **Where players arrive** and **Its building**; in **More options**, **Players who walk out of this area are put back**.
- **Games**: a card for each game with **Name players see**, **Its icon** and **Its pad** (**Choose its pad on the view**: click an area on the view, or open floor to move the pad there), moved up or down or taken out, and an **Add** button for each game of the mod not listed yet.
- **How players choose**: **Walk onto a pad** (after 10 seconds the pad with the most players starts its game), **Pick from a menu** (an item kept in the hotbar opens a menu with a button for each game; **The menu item’s name** and **Hotbar slot (1 to 9)**), **Vote** (**Seconds to vote**; the most votes when the time is up wins) or **Take turns** (the games in the order of the list).
- **After a round**: **When a round ends** (**Everyone comes back here to choose again**, or **The next game in the list starts at once**), **Show a board on the sidebar with each game and its players or votes** (**The board’s title**) and **Said to each player who arrives**.

A main lobby plays without mods. In the Game Studio, each game behind it says so in **Players and rounds**. Things to fix names a game no main lobby lists, a pad that is not one of your areas, two pads that overlap, and a game that never ends listed beside others (once chosen, nobody comes back).

## Kits

A kit is the gear a player gets in one go: **Items** (with **How many** and **Where**), **Armour and off hand** and **Effects**, and whether to **Clear the player’s items, armour and effects first**. **The kit on a player** draws the hotbar, inventory, armour and off hand as the kit fills them. A game hands out kits **When a round starts** and **When they come back** (its **Kits** part), a role can have its own, and a rule can give one (**Give a kit**, [Rules](rules.md#games-teams-scores-timers-and-areas)).

## Stories

A **story** is a list of steps players finish in order, shown in its own tab of the game's advancements screen: talk to someone, go somewhere, find something. The **Story Studio** opens from the Story tab:

- **Start and tab**: when the story starts (**When a player joins the world for the first time**, **When the game starts a round**, or **When a function, a Rules step or a button starts it**), and the tab's title, picture and background in the advancements screen.
- **People**: who players talk to, each with **Who**, **Looks like** (a villager or a mob), **Stands at** and **What they say, one line a line**.
- **Steps**: each step with its **Title**, **Comes after** and **Finished when the player** (**Talks to someone**, **Walks into an area**, **Has an item**, **Defeats mobs**, **Finishes another step**, or **Is given it**), and what it does once finished: **Show lines in the chat**, **Open a dialog**, **Give a kit or an item**, **Move the player**, **Start a timer**, **Place a building**, **Run a function**, **Give experience** or **Give loot**. **Show a toast when it is finished**, **Tell everyone in the chat** and **Hidden in the advancements screen until it is finished** are per step.
- **The story played through** shows the steps as a chart with the step being played lit, and **What the player sees** the advancements tab and the lines said. It plays again after every change.
- **Play from here** on a step opens Try it with the story started and every step before it done, so you can play that step at once.

A story plays without mods. A goal or a dialog of your own can add to a story.

## Map

The Map tab is the map maker as a checklist. Each step says whether it is done, read from your mod, and its buttons open the part it needs:

1. **The world**: how the world starts (the World Setup Studio).
2. **Buildings**: **Bring builds from my test worlds**, and **Chests and containers**.
3. **Where players start and what they may break**: **Where players start**, **Adventure mode** and **Can break**.
4. **The story**: **Open the Story tab**, **Make a goal**, **Make a dialog**. The Story tab also makes a story of steps ([Stories](#stories)).
5. **Try it and Play my game**.
6. **Export as a map** ([Maps](maps.md)).

Under the steps, **Redstone in your map** counts the buildings that hold a contraption, with **Open it** for each and **Add a contraption**, which opens the Redstone showroom. A chain of command blocks can start from **A button**, **A lever**, **A pressure plate** or **A clock** (**How it starts**), and the lobby can have **A button that starts the round** ([Redstone](redstone.md#how-a-chain-of-command-blocks-starts)).

## Test and share

- **Try it**: plays your mod in the app at once ([Try it](try-it.md#games)).
- **Watch a round**: opens Try it and starts a round at once: practice players play your game while you watch ([Try it](try-it.md#games)). A Duels game plays its whole match. In a mod with several games it plays the game chosen in the row of games.
- **Play my game**: opens your game in Minecraft, in a world made for it ([Game modes](game-modes.md#play-my-game)).
- **Play with friends**: starts a server on this computer that your friends can join ([Instances](instances.md)), a Paper server among them when the game exports as a Paper plugin ([Paper servers](paper.md#a-paper-server-on-this-computer)).
- **Export as a data pack**: saves your game as a data pack anyone can add to a world. It is offered only while the game plays without mods.
- **Export as a map**: saves a world you played as a file others can open ([Maps](maps.md)).
- **Add to a modpack**: puts your mod into a modpack ([Modpacks](modpacks.md)).
- **Export as a Paper plugin**: turns your game into a plugin for a Paper server, so players join with no mods. The row says "Works on Paper servers." or the first reason it does not ([Paper servers](paper.md)).

Each row says in one sentence what it does and where it stands.

## Ask the AI helper

The [AI helper](ai-helper.md) knows the Game and map Studio by its labels. It can make any of the eighteen game types for you, change a game's, a kit's or a story's settings, add a lobby or a main lobby and write rules for games. It cannot press the Studio's buttons: it tells you which one to press.

## Limits

| What | In plain words |
|---|---|
| One game at a time | A mod holds up to twelve games behind one main lobby, but only one plays at a time in a world. Playing two at once needs a server with plugins. |
| Arenas apart | Every game type builds its arena in the same place, so **Add it to this mod** moves the new game's places apart. A game you add by hand keeps the places you give it. |
| A mine is at most 32 by 32 by 32 blocks | A mine fills up again in one go, which Minecraft allows for at most 32,768 blocks. Its shares of blocks are exact by weight, but ores come as single blocks, not veins. |
| Selling on the sell pad | The pad is checked once a second, so a sale can take up to a second. Without MSM's mod, players sell and rank up with `/trigger`, not `/sell` and `/rankup`. |
| A rank shows under the name | Not before it: a player is on one team only, so the rank is a number format under the name, and money under names leaves no room for it. |
| An island each | An island is at most 48 blocks across; its place is loaded only while it is placed. A spawn point inside a block is dropped, so the spawn stands one block above the island. The magic block stays one block that everyone shares. |
| A flag carrier who leaves | Keeps the banner and the glow in their saved data until they join again, when the game clears them. |
| The game menu item | A carrot on a stick drawn as a compass, kept in its hotbar slot; a real compass could not be noticed when used. |
| Practice players are stand-ins | They walk, hit, break the block under someone and leave, as the round's script says; they are not real players. |
| Adventure mode does not stop thrown things | Ender pearls, snowballs, eggs, splash potions and wind charges still work. |
| Lifesteal's time kept out counts game time | It counts only while the server runs. For a real timed ban, turn on **Ban for real time** under More options of When someone has no hearts left and play the game as a Paper plugin ([Paper servers](paper.md#the-five-paper-settings)). |
| Rules on a server | A rule for a game (**A player dies**, **The game starts**, **Give a kit**) runs with MSM's mod and on a Paper server; one made only of commands also plays from the data pack ([Where rules run](rules.md#where-rules-run)). The game itself needs no mod. |
| A start building is at most 48 blocks a side | So the Bed Wars-style arena is 47 blocks wide ([Game modes](game-modes.md#limits)). |
| Hide and seek's disguises | A hider's armour and what they hold would show to seekers, so the game keeps them empty. A hider disguised as a mob can still be hit. How smooth a disguise block looks on a seeker's screen is checked only in the game. |
| Secret roles stay secret by switching off messages | Advancement and death messages are off, and what players carry is kept or cleared at a death, or a role would show. A knife in someone's hand is seen by everyone. |
| Items appear in hand | Games put items straight into a slot, since items given the usual way are seen flying to the player. |
| TNT run | A block is gone 6 ticks after you step on it. Falling blocks for the look are off by default, since they double the cost. |
| Build plots | A plot's walls are a barrier box rebuilt now and then: a creative builder can break it, and a modified game can place a few blocks past it. Builders who leave their plot are moved back. |
| Loot chests | A refill needs the arena loaded, and a chest's loot is rolled when it is first opened. |
| Dialogs | A dialog does not show scores live: numbers are written in when it opens. Its buttons work for players only through `/trigger`, and a dialog that stays open does not pause the game. |
| Command blocks | Only an operator in creative can place one from **Give me this block**, and they work only while the game rule `command_blocks_work` is on ([Command blocks](command-blocks.md#limits)). |
| Story steps in the advancements screen | A step shows only once it, the step before it or the one before that is done; hidden steps show only once done. Each step checks its own order. |
| Border times | A world border time without `s` counts ticks, not seconds. |
| Checked only in the game | The colour of a flag carrier's glow and the banner on their head, a rank under the name, the vote menu's look and the money on the action bar, how a disguise or a display looks, armour on an invisible player, scores in a dialog, a dialog's quick actions and pause menu buttons, the sidebar's number format, the advancements screen's look and a barrier stopping a player's reach. |
