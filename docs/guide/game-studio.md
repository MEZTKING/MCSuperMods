# The Game and map Studio

The **Game and map Studio** is one place for a whole game: the game itself, its teams, timers, scores, areas and lobby, the steps that turn it into a map, and the ways to test and share it. Start from a game type players already know (Lifesteal, Manhunt, a Bed Wars-style game, Spleef), play a round in the app at once, then change any part of it.

The pieces it gathers are the ones in [Game modes](game-modes.md): teams, scores, timers, areas and how the world starts. The Studio adds two of its own: the **game** (one per mod) and **kits**.

## Open it

- On Home, the row **Games and maps** starts with the card **Open the Game and map Studio**.
- In the toolbar, **More** > **Make a game or map…**.
- In the command palette (Ctrl+K, or Cmd+K on a Mac): **Game and map Studio: make a game or map…**, or one entry for each tab, such as **Teams and players of my game** or **Test and share my game**. **Game types: start from a game players know** opens the catalogue.
- In the list of things on the left, a game's row opens the Studio on that game.

The Studio takes the middle of the window. **Close** at the top right leaves it; opening Home, Try it or another thing in the list closes it too. It remembers which tab you had open for each mod.

## Pick a game type

A mod with no game opens on the catalogue, **Pick a game type**: "Each starts as a working game you can play in Try it at once, then change: teams, timers, kits, arenas, rules and the map. All of it is your own copy."

- The chips **All**, **Survival**, **Battle**, **Team**, **Minigame**, **Party**, **Chase**, **Creative**, **Course** and **Economy** show one kind of game at a time.
- Each card has a picture, its kind, how many players it suits, a mark (**Plays without mods** or **Needs MSM’s mod**), its name, one sentence and **Make this**.
- There are 18 game types. Lifesteal, Manhunt, Bed Wars-style and Spleef are ready; Skyblock and One block are made by their flows ([Game modes](game-modes.md)). The others say **Coming soon**, and search finds them already.
- **More to start from** lists the older game flows (Sky islands, Lucky block, Adventure map, Arena game, Race, Goals).
- **Start from an empty game** makes a game with no type, to build up yourself.

When your mod already has a game, **All game types** at the top of the Studio shows the catalogue again and **Back to my game** returns.

### Make this

**Make this** asks one question, the game's name (**What is your game called?**), and adds the game to your open mod as one step that Undo takes back. Bed Wars-style also asks **How many teams?** (two to four) and Spleef **How big is the floor?**. The Studio then opens on the **Game** tab.

**One game per mod.** A mod holds one game. If your mod already has one (or no mod is open), **Make this** makes a new mod for the game instead, through the New mod dialog. A second game added by hand is a problem in Things to fix.

| Type | What you get |
|---|---|
| **Lifesteal** | A game in rounds in your own survival world: 10 hearts each, up to 20, a heart taken with every kill, a Heart item to craft or to withdraw with `/trigger withdraw`, a Revive beacon and a world border |
| **Manhunt** | A runner and hunters dealt at random, a 30 second head start for the runner and a compass that points at the runner; the runner wins by killing the ender dragon, the hunters when the runner dies |
| **Bed Wars-style** | Two to four team islands round a middle island, beds, generators and shops; while a team's bed stands its players come back at their base, once it is broken a player who dies is out, the last team wins and the arena is rebuilt |
| **Spleef** | A snow floor over a pit, a shovel that may break only the floor, falling out, the last one up wins and the floor is rebuilt |

All four play as a plain data pack with no mods. Help > Examples… has one finished example of each: Heart Thieves, Dragon Run, Two Beds and Snow Pit.

## The tabs

**Game**, **Teams and players**, **Timers and scores**, **Areas**, **Command blocks**, **Map**, **Story**, **Lobby** and **Test and share**. Each tab says in one line what it is for, with **New here?** for more.

- **Game**: the game's own Studio, the **Game Studio** (below).
- **Teams and players**: your **Teams**, the game's **Roles** and your **Kits**.
- **Timers and scores**: your **Timers** and **Scores**.
- **Areas**: your **Areas**, and **Places in the game** (where players wait, each team's bed and respawn, the generators, the shops and the border's centre), each opening the Game Studio at that place.
- **Command blocks** and **Story** are still to come. Until then, the Command blocks tab lists your functions (Try it runs them), and the Story tab your goals (advancements) and dialogs: a goal can show a dialog and give a reward.
- **Map**: the steps that turn the game into a map (below).
- **Lobby**: where players wait before a round and how they are put into teams.
- **Test and share**: the ways to play and give out your game (below).

A list tab shows your things on the left and the chosen thing's Studio on the right. **Make a new team** (score, timer, area, kit and so on) under each list makes one.

## The Game Studio

The Game Studio opens with the game's name, its sentence, **Try it** and **Play my game**. Below:

- **A round, played as you edit**: practice players play a short round of your game on its own files, seen from above with each player's hearts or score and the last thing that happened ("Alex took a heart from Sam."). It plays again after every change. **What it is made of** says how many files the game is and whether it **Plays without mods** or **Needs MSM’s mod**; its **More options** lists the files.
- One part for each thing the game does. Lifesteal's are **Hearts** (**Starting hearts**, **Most hearts a player can have**, **Hearts taken per kill**), **When someone has no hearts left** (**They**: **Watch as a spectator until the next round**, **Are kept out for a time** or **Start again with** some hearts), **Heart items** (**Recipe**, **Command**, **Revive**) and **World and border**. Other types have **Tracking compass**, **Head start**, **Lives**, **Falling out**, **The floor**, **Team bases**, **Generators**, **Shops** and **Kits**.
- **Roles** and **Lobby**, when the game has them.
- **Players and rounds**: **The game is played** **In rounds** or **As one game with no end**, how a round starts, its countdown and longest length, **The round ends when** and **When a round ends**.
- **Add something to this game** lists what the game does not have yet (**Hearts**, **Tracking compass**, **Head start**, **Lives**, **Falling out**, **A floor to break**, **Team bases**, **Generators**, **Shops**, **World and border**, **Kits**, **Roles**, **A lobby**) and adds it with its usual settings.

Every part shows the settings most people change; the rest are under its **More options**. A choice that a data pack cannot give, such as **A fresh world each season**, is shown with what it needs.

## Kits

A kit is the gear a player gets in one go: **Items** (with **How many** and **Where**), **Armour and off hand** and **Effects**, and whether to **Clear the player’s items, armour and effects first**. **The kit on a player** draws the hotbar, inventory, armour and off hand as the kit fills them. A game hands out kits **When a round starts** and **When they come back** (its **Kits** part), a role can have its own, and a rule can give one (**Give a kit**, [Rules](rules.md#games-teams-scores-timers-and-areas)).

## Map

The Map tab is the map maker as a checklist. Each step says whether it is done, read from your mod, and its buttons open the part it needs:

1. **The world**: how the world starts (the World Setup Studio).
2. **Buildings**: **Bring builds from my test worlds**, and **Chests and containers**.
3. **Where players start and what they may break**: **Where players start**, **Adventure mode** and **Can break**.
4. **The story**: **Open the Story tab**, **Make a goal**, **Make a dialog**.
5. **Try it and Play my game**.
6. **Export as a map** ([Maps](maps.md)).

## Test and share

- **Try it**: plays your mod in the app at once ([Try it](try-it.md#games)).
- **Watch a round**: opens Try it, where **Watch a round** in the panel **Your game** has practice players play a round while you watch.
- **Play my game**: opens your game in Minecraft, in a world made for it ([Game modes](game-modes.md#play-my-game)).
- **Play with friends**: starts a server on this computer that your friends can join ([Instances](instances.md)).
- **Export as a data pack**: saves your game as a data pack anyone can add to a world. It is offered only while the game plays without mods.
- **Export as a map**: saves a world you played as a file others can open ([Maps](maps.md)).
- **Add to a modpack**: puts your mod into a modpack ([Modpacks](modpacks.md)).

Each row says in one sentence what it does and where it stands.

## Ask the AI helper

The [AI helper](ai-helper.md) knows the Game and map Studio by its labels. It can make a game type for you, change a game's or a kit's settings and write rules for games. It cannot press the Studio's buttons: it tells you which one to press.

## Limits

| What | In plain words |
|---|---|
| One game per mod | A second game makes a new mod. Several games behind one lobby come later. |
| Four game types are ready | The others in the catalogue say **Coming soon**. |
| Command blocks and Story are still to come | Use functions, and goals with dialogs. |
| Practice players are stand-ins | They walk, hit, break the block under someone and leave, as the round's script says; they are not real players. Watch a round opens Try it; press **Watch a round** there to start. |
| Adventure mode does not stop thrown things | Ender pearls, snowballs, eggs, splash potions and wind charges still work. |
| Lifesteal's time kept out counts game time | It counts only while the server runs; a real timed ban needs MSM's mod or a server plugin. |
| Rules need the jar | A rule for a game (**A player dies**, **The game starts**, **Give a kit**) makes the game need MSM's mod; the game itself does not. |
| A start building is at most 48 blocks a side | So the Bed Wars-style arena is 47 blocks wide ([Game modes](game-modes.md#limits)). |
