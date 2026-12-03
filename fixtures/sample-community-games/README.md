# Sample community games projects

The fixture of the Game and map Studio's first four game types (ADR 0132; plan `docs/PLAN-game-studio.md`, B736): Lifesteal, Manhunt, Bed Wars-style and Spleef, each made by its library starter with its default answers. A mod has one game (ADR 0132 D6, `games.too-many-games`), so the fixture is four projects, one folder and one namespace each. All four play without mods: they lower to data pack files only, so the parity tests run on the content jar and on the vanilla data pack, on **26.3** and on **26.4**. Nothing in the folder is a Mojang file: the arenas are drawn by the starters from vanilla blocks named by id.

| Folder | Namespace | Starter | Game |
|---|---|---|---|
| `lifesteal/` | `msm_sample_lifesteal` | `lifesteal` | `msm_sample_lifesteal:lifesteal` |
| `manhunt/` | `msm_sample_manhunt` | `manhunt` | `msm_sample_manhunt:manhunt` |
| `bed-wars/` | `msm_sample_bed_wars` | `bed-wars` (4 teams) | `msm_sample_bed_wars:bed_wars` |
| `spleef/` | `msm_sample_spleef` | `spleef` (medium floor) | `msm_sample_spleef:spleef` |

`packages/exporters/test/sample-community-games.golden.test.ts` builds the four projects from their starters, plus the one change below, and checks on every run: each folder equals its project (`UPDATE_GOLDENS=1` rewrites them; this README is the one file written by hand), every element validates, the projects expand with no problem and the validators report nothing above info, the content jar exports with zero problems and holds the round's functions and no runtime files (SHA-256 pinned per target in `packages/exporters/test/fixtures/<target>/sample-community-games-<folder>-jar.sha256`), and the vanilla data pack exports with no problem above info. With `MSM_RUNTIME_JAR` and `MSM_SAMPLE_COMMUNITY_GAMES_OUT` it also writes, for the selected target (`MSM_TARGET_ID`), each game's `<namespace>.jar` (the content jar), `<namespace>.zip` (the vanilla data pack) and `<namespace>_pack.jar` (that data pack as a Fabric mod of its own), and once `fabric-facts.json`, `packs.json` (the four packs) and `games.txt` (one line a game: folder, namespace, parity test prefix).

The one change from the starters' defaults: Lifesteal keeps a player with no hearts out for **5 seconds** of play (`kept_out_seconds`) and then brings them back (`at_zero: kept_out`), so the parity test sees the return in a few seconds.

CI (`.github/workflows/ci.yml`, job `engine-mod`, both versions): the export; a headless Fabric server with the four content jars together (one nested runtime, no `[msm_runtime]` error); the four vanilla data packs on a vanilla server (`tools/run-fabric-server/vanilla-packs.ts`, every function loads); and the parity GameTests, each game alone with its own jar, on the content jar and on the vanilla data pack as a mod (`--no-runtime`). There is no Java project eject run: games are data pack files.

## Contents

| Project | Elements | What it is |
|---|---|---|
| Lifesteal | `lifesteal/world`, `lifesteal`, `pack` | a vanilla world in survival; rounds of 2 to 100 players starting when two are on, after a 10 second countdown; everyone starts with 10 hearts (most 20); a kill takes one heart from the loser for the winner and the most health follows (2 a heart); a player at zero is kept out for 5 seconds as a spectator and comes back with 3 hearts; the Heart item (`/trigger msm_sample_lifesteal.msm_withdraw`, or crafted), the Revive beacon; a 5000 block border; the last one with hearts wins and the next round counts down |
| Manhunt | `manhunt/world`, `manhunt`, `manhunt/runner`, `manhunt/hunters`, `pack` | a vanilla world in survival; an operator starts the hunt (`/function msm_sample_manhunt:msm_games/game/manhunt/start`); one runner, the rest hunters, on their teams; the hunters held still for a 30 second head start; each hunter's **Tracker** compass points at the runner, updated each second (in another dimension, at the runner's last place there); the hunters win when the runner dies, the runner when the Ender Dragon dies; afterwards everyone stays where they are |
| Bed Wars-style | `bed_wars/world`, `bed_wars`, `bed_wars/arena`, `bed_wars/red`, `blue`, `green`, `yellow`, `bed_wars/starter_kit`, `bed_wars/to_bases`, `bed_wars/rebuild`, two function tags, `pack` | four islands round a middle island (corner -23 98 -23, 47 wide), placed once at the first join; adventure mode and no monsters; the lobby on the middle island (0 101 0); a round when two are on, players split over the teams; each team's island has a bed, a spawn, an iron (every 2 seconds, at most 32) and a gold generator (every 8 seconds, at most 16) and a trader; the middle has diamonds and an emerald; a player whose bed stands comes back at the base after 5 seconds with the **Starter sword**, without it is out; falling below y 80 is death; the last team wins, everyone goes back to the lobby and the islands are placed again |
| Spleef | `spleef/world`, `spleef`, `spleef/arena`, `spleef/floor`, `spleef/onto_floor`, a function tag, `pack` | a pit with a 24 by 24 snow floor at y 100 over water (corner -13 95 -17), placed once at the first join; the balcony lobby at 0 103 -16; a round when two are on, after a 5 second countdown: the floor rebuilt, everyone spread over it with a diamond shovel that breaks only snow, block drops off; below y 98 a player is out; the last one up wins (or those still up after 5 minutes), everyone goes back to the balcony |

## Parity GameTests

`engine-mod/parity/src/main/java/dev/mcsupermods/parity/SampleCommunityGamesParityTest.java`, one test a game, 4 tests, each run alone (filter `msm_parity_tests:sample_community_games_parity_test_<prefix>_*`, prefix from `games.txt`) with its own game's jar, because every game acts on every player. The players are the B720 spike's stand-ins (K20): real server players on an in-memory connection that answer keep-alives, confirm teleports and finish loading after joining and respawning, respawn by the client's command and break blocks by the client's action; a kill is a melee hit's damage. They do not walk or fall by themselves, so the test moves them where a player would walk or fall. Where a test would wait out a 10 second countdown it sets the countdown to its last second.

| Test | Shows (the same on the content jar and the vanilla data pack) |
|---|---|
| `lifesteal_akill_moves_aheart_and_aplayer_with_none_is_kept_out_for_atime` | three players: a round starts at two; 10 hearts and most health 20 each; a kill: 11 hearts and 22 for the winner, 9 and 18 for the loser (kept through the respawn), "… took a heart from …"; a player at zero: "… has no hearts left.", kept out as a spectator, back after about 100 ticks of game time in survival with 3 hearts and most health 6, "… is back with 3 hearts."; the last one with hearts wins ("… won the round of Lifesteal!"), the hearts are forgotten (most health 20) and the next round counts down |
| `manhunt_the_compass_follows_the_runner_and_the_hunt_ends_at_the_runners_death` | two players: the start function begins the countdown; one runner and one hunter on their teams; the hunter held (speed 0) with the Tracker in hand, the runner without one; the Tracker points at the runner's block, and at the next place within a second each time the runner moves; the head start's end frees the hunter ("Go! Hunters can move."); the hunter kills the runner: the hunters win at once, and after the ending the round's tags are gone and the hunter has not moved |
| `bed_wars_abroken_bed_stops_respawns_and_the_last_team_wins` | two players: the islands and their beds placed at the first join, the world spawn 0 101 0, both in the lobby in adventure; the round sends red and blue to their islands in survival with the Starter sword; red's iron generator, given 30 ingots, fills to 32 and is still at 32 three seconds later; red kills blue (with blue's bed standing): blue waits as a spectator ("You come back at your base in 5 seconds.") and is back at blue's island with one sword; red breaks blue's bed (both halves gone; "Blue's bed was broken: its players no longer come back."); red kills blue again: blue is out and red wins; after the ending both are in the lobby in adventure with no team, both beds stand again, a block red placed on the middle island is gone and so are the generator's ingots |
| `spleef_abroken_floor_drops_aplayer_out_and_the_last_one_wins` | two players: the arena placed at the first join, both on the balcony in adventure; a hole made in the floor before the round is filled at the round's start; block drops off; both spread over the floor at y 101 with a diamond shovel in adventure; the shovel does not break a stone block, and breaks the snow under the other player with one click and no drop; that player, moved to the water below, "… fell out." and is a spectator; the breaker wins ("… won the round of Spleef!"); after the ending both are on the balcony in adventure, block drops on, the hole still open until the next round's start fills it |

## In-game check (Windows, Minecraft Java 26.3 and 26.4)

Do the list once per version with the content jars; then the last section once with the vanilla data packs. Each game wants its own world: a world with two of the games would run both on every player. Two players (a second account or a friend on LAN) are needed for anything past joining; three for Lifesteal's kept-out check if you want to keep the round going.

- **26.3:** the 26.3 content jars, Fabric Loader 0.20.1 or newer and Fabric API 0.165.2+26.3 (or newer for 26.3).
- **26.4:** the 26.4 content jars (the app exports them when the project target is 26.4), Fabric Loader 0.20.1 and Fabric API 0.165.4+26.4. Each jar contains `msm_runtime`; do not install it separately.

Get the jars from the latest CI run (Actions, CI, the run, Artifacts, `msm-sample-community-games-mc<version>`, which also holds the four vanilla data pack zips) or from the app: copy one game's folder outside the repository, open it in MCSuperMods, choose the target and export the Fabric mod jar. Install it with Prism Launcher as `fixtures/sample-mod/README.md` describes, one game in the instance at a time. Or use **Play my game** in the app, which makes the world for you.

### Lifesteal

| Check | Expected |
|---|---|
| A new world, survival, cheats on; the first join | "Welcome to Lifesteal! …" in chat |
| A second player joins | A 10 second countdown, then the round: the border shrinks to 5000 wide round 0 0, everyone in survival with 10 hearts |
| One player kills the other | "… took a heart from …"; the killer has 11 hearts of health, the other 9 (after respawning too) |
| Kill a player at one heart (`/scoreboard players set <name> msm_sample_lifesteal.msm_hearts 1` first) | "… has no hearts left."; that player watches as a spectator. In this fixture they come back after **5 seconds** of play with 3 hearts ("… is back with 3 hearts."); the chat line to them says "for a minute": a known wording quirk of short times |
| `/trigger msm_sample_lifesteal.msm_withdraw` with 2 hearts or more | One heart becomes a **Heart** item (red dye); eating it during a round gives the heart back |
| The last player with hearts left | "… won the round of Lifesteal!"; 5 seconds later everyone's health is back to 10 hearts and the next countdown starts |

### Manhunt

| Check | Expected |
|---|---|
| A new world, survival, cheats on, two players | "Welcome to Manhunt! …" |
| `/function msm_sample_manhunt:msm_games/game/manhunt/start` | A 10 second countdown; one player is the runner, the other a hunter (team colours); the hunter cannot move or jump for 30 seconds and holds a compass named **Tracker** |
| The runner walks away | The hunter's Tracker needle turns to follow the runner, each second |
| After 30 seconds | "Go! Hunters can move."; the hunter can walk |
| The runner goes to the Nether | The Tracker points at where the runner left the Overworld |
| The hunter kills the runner | "… won the round of Manhunt!" naming the hunter; everyone stays where they are; the start function begins a new hunt |

### Bed Wars-style

| Check | Expected |
|---|---|
| A new world, cheats on; the first join | You stand on the middle of four islands round a middle island, in adventure mode; each island has a coloured bed, a trader and two spots where ingots appear; the middle has diamond and emerald spots |
| A second player joins | A 10 second countdown; each player is sent to their team's island in survival with an unbreakable **Starter sword** |
| Wait on your island | Iron ingots appear every 2 seconds up to 32 on the spot, gold every 8 seconds up to 16; they stop at the cap until picked up |
| The island's trader | Sells wool, planks, end stone, swords and more for iron and gold |
| Be killed with your bed standing | "You come back at your base in 5 seconds."; you watch, then come back on your island with the sword |
| Break the other team's bed | "<Colour>'s bed was broken: its players no longer come back."; when that player dies again they are out |
| Fall off the islands | Below y 80 you die |
| The last team left | "… won the round of Bed Wars!"; 5 seconds later everyone is back on the middle island in adventure, and **the islands are placed again**: every bed stands, blocks you placed are gone, dropped items are gone |

### Spleef

| Check | Expected |
|---|---|
| A new world, cheats on; the first join | You stand on a balcony over a pit with a snow floor and water under it, in adventure mode |
| A second player joins | A 5 second countdown; both are spread over the snow with a diamond shovel |
| Break the snow | It breaks at once and drops nothing; the shovel breaks nothing but the snow |
| Make the other player fall through | "… fell out."; they watch as a spectator |
| The last one up | "… won the round of Spleef!"; 5 seconds later both are back on the balcony; the next round's start fills the floor again |
| Nobody falls for 5 minutes | Those still up win |

### The vanilla data packs (no mods)

| Check | Expected |
|---|---|
| Each `<namespace>.zip` in a new world's `datapacks/` folder, alone, no mods | The world loads with no data pack error in `logs/latest.log`, and the game plays as above |
