# Sample community games projects

The fixture of the Game and map Studio's game types (ADR 0132; plan `docs/PLAN-game-studio.md`, B736 for batch 1, B749 for batch 2, B891 for batch 3): Lifesteal, Manhunt, Bed Wars-style and Spleef, then Sky battles, Survival games, UHC, TNT run, Parkour, Murder mystery, Hide and seek and Build battle, then Capture the flag, King of the hill, Duels, Prison, Skyblock (an island each) and One block, each made by its library starter with its default answers, and the **game night**: Spleef, King of the hill and Duels in one mod behind a main lobby (`msm:main_lobby`, B886). A mod has one game unless a main lobby lists them (ADR 0132 D6 and E2, `games.too-many-games`), so the fixture is nineteen projects, one folder and one namespace each. All nineteen play without mods: they lower to data pack files only, so the parity tests run on the content jar and on the vanilla data pack, on **26.3** and on **26.4**. Nothing in the folder is a Mojang file: the arenas are drawn by the starters from vanilla blocks named by id.

| Folder | Namespace | Starter | Game |
|---|---|---|---|
| `lifesteal/` | `msm_sample_lifesteal` | `lifesteal` | `msm_sample_lifesteal:lifesteal` |
| `manhunt/` | `msm_sample_manhunt` | `manhunt` | `msm_sample_manhunt:manhunt` |
| `bed-wars/` | `msm_sample_bed_wars` | `bed-wars` (4 teams) | `msm_sample_bed_wars:bed_wars` |
| `spleef/` | `msm_sample_spleef` | `spleef` (medium floor) | `msm_sample_spleef:spleef` |
| `sky-battles/` | `msm_sample_sky_battles` | `sky-battles` | `msm_sample_sky_battles:sky_battles` |
| `survival-games/` | `msm_sample_survival_games` | `survival-games` | `msm_sample_survival_games:survival_games` |
| `uhc/` | `msm_sample_uhc` | `uhc` | `msm_sample_uhc:uhc` |
| `tnt-run/` | `msm_sample_tnt_run` | `tnt-run` | `msm_sample_tnt_run:tnt_run` |
| `parkour/` | `msm_sample_parkour` | `parkour` | `msm_sample_parkour:parkour` |
| `murder-mystery/` | `msm_sample_murder_mystery` | `murder-mystery`, plus a story and a command chain | `msm_sample_murder_mystery:murder_mystery` |
| `hide-and-seek/` | `msm_sample_hide_and_seek` | `hide-and-seek` | `msm_sample_hide_and_seek:hide_and_seek` |
| `build-battle/` | `msm_sample_build_battle` | `build-battle` | `msm_sample_build_battle:build_battle` |
| `capture-the-flag/` | `msm_sample_capture_the_flag` | `capture-the-flag` | `msm_sample_capture_the_flag:capture_the_flag` |
| `king-of-the-hill/` | `msm_sample_king_of_the_hill` | `king-of-the-hill` | `msm_sample_king_of_the_hill:king_of_the_hill` |
| `duels/` | `msm_sample_duels` | `duels` | `msm_sample_duels:duels` |
| `prison/` | `msm_sample_prison` | `prison` | `msm_sample_prison:prison` |
| `skyblock/` | `msm_sample_skyblock` | `skyblock` (an island each) | `msm_sample_skyblock:sky_survival/game` |
| `one-block/` | `msm_sample_one_block` | `one-block` | `msm_sample_one_block:one_block/game` |
| `game-night/` | `msm_sample_game_night` | `spleef`, `king-of-the-hill` and `duels`, plus a main lobby | `msm_sample_game_night:spleef`, `king_of_the_hill`, `duels` behind `msm_sample_game_night:game_night` |

`packages/exporters/test/sample-community-games.golden.test.ts` builds the nineteen projects from their starters, plus the changes below, and checks on every run: each folder equals its project (`UPDATE_GOLDENS=1` rewrites them; this README is the one file written by hand), every element validates, the projects expand with no problem and the validators report nothing above info, the content jar exports with zero problems and holds the round's functions and no runtime files (SHA-256 pinned per target in `packages/exporters/test/fixtures/<target>/sample-community-games-<folder>-jar.sha256`), and the vanilla data pack exports with no problem above info. With `MSM_RUNTIME_JAR` and `MSM_SAMPLE_COMMUNITY_GAMES_OUT` it also writes, for the selected target (`MSM_TARGET_ID`), each game's `<namespace>.jar` (the content jar), `<namespace>.zip` (the vanilla data pack) and `<namespace>_pack.jar` (that data pack as a Fabric mod of its own), and once `fabric-facts.json`, `packs.json` (the nineteen packs), `games.txt` (one line a game: folder, namespace, parity test prefix) and `variants.txt` (the same for variants written only for the parity tests: `msm_sample_game_night_menu.jar` and `_menu_pack.jar`, the game night with its main lobby chosen by the menu, prefix `menu_night`). Skyblock's one validator warning, `games.world-setup.no-start` (a void world with no start structure, where each player's own island is placed at their first join instead), is the one problem above info the test allows, by name.

The changes from the starters' defaults:

- Lifesteal keeps a player with no hearts out for **5 seconds** of play (`kept_out_seconds`) and then brings them back (`at_zero: kept_out`), so the parity test sees the return in a few seconds.
- Skyblock answers **An island each** (`islands: true`, B887): each player gets an island of their own on a grid, 1000 blocks apart in rows of ten, placed at their first join.
- The game night (B891) is three starters in one namespace: Spleef's with its default answers, King of the hill's moved 48 blocks east and Duels' 48 blocks west (positions, areas and function lines; `movedGame` in the golden test), because every starter builds at the origin and the main lobby's expander does not yet place arenas apart (GL44). Each game's arena is its lobby's building, placed when the game is first chosen; the world setup (Spleef's, the one a mod has) places the main lobby's hall at the first join instead, at -8 100 34 with the spawn on it (0 101 44), and says no welcome of its own (the main lobby says it). The hall is a 17 by 13 smooth stone floor with three 3 by 3 wool pads (`game_night/pads/1` to `3`: Spleef light blue, King of the hill yellow, Duels red); players choose by walking onto a pad, and everyone comes back after each round.
- Murder mystery's project also holds batch 2's two new pieces that are not game types, so the parity tests see them in a world of their own (the game needs four players, so one player there never starts a round): the story **The butler's errand** (`msm:story` `murder_mystery/butlers_errand`, B742): it starts at the first join and places **The butler**, a villager with a talk box at 4 101 -24; step 1, *Meet the butler* (talk to him: "The cellar is to the west."), step 2, *Find the cellar* (walk into the area `murder_mystery/cellar`, -24 100 -30 to -20 104 -26; a candle), step 3, *Back to the butler* (talk to him again; 10 experience), each only after the one before; and the structure template `murder_mystery/manor_lights` (B743's chain, `chainTemplateData`): an impulse command block that needs redstone and two chain blocks facing east, setting a gold, an emerald and a diamond block at 24 to 26 101 -24 in that order.

CI (`.github/workflows/ci.yml`, job `engine-mod`, both versions): the export (`games.txt` must have 19 lines); a headless Fabric server with the nineteen content jars together (one nested runtime, no `[msm_runtime]` error; the menu variant shares the game night's namespace and is left out); the nineteen vanilla data packs on a vanilla server (`tools/run-fabric-server/vanilla-packs.ts`, every function loads); and the parity GameTests, each game alone with its own jar (the lines of `games.txt` and `variants.txt`), on the content jar and on the vanilla data pack as a mod (`--no-runtime`). There is no Java project eject run: games are data pack files.

## Contents

| Project | Elements | What it is |
|---|---|---|
| Lifesteal | `lifesteal/world`, `lifesteal`, `pack` | a vanilla world in survival; rounds of 2 to 100 players starting when two are on, after a 10 second countdown; everyone starts with 10 hearts (most 20); a kill takes one heart from the loser for the winner and the most health follows (2 a heart); a player at zero is kept out for 5 seconds as a spectator and comes back with 3 hearts; the Heart item (`/trigger msm_sample_lifesteal.msm_withdraw`, or crafted), the Revive beacon; a 5000 block border; the last one with hearts wins and the next round counts down |
| Manhunt | `manhunt/world`, `manhunt`, `manhunt/runner`, `manhunt/hunters`, `pack` | a vanilla world in survival; an operator starts the hunt (`/function msm_sample_manhunt:msm_games/game/manhunt/start`); one runner, the rest hunters, on their teams; the hunters held still for a 30 second head start; each hunter's **Tracker** compass points at the runner, updated each second (in another dimension, at the runner's last place there); the hunters win when the runner dies, the runner when the Ender Dragon dies; afterwards everyone stays where they are |
| Bed Wars-style | `bed_wars/world`, `bed_wars`, `bed_wars/arena`, `bed_wars/red`, `blue`, `green`, `yellow`, `bed_wars/starter_kit`, `bed_wars/to_bases`, `bed_wars/rebuild`, two function tags, `pack` | four islands round a middle island (corner -23 98 -23, 47 wide), placed once at the first join; adventure mode and no monsters; the lobby on the middle island (0 101 0); a round when two are on, players split over the teams; each team's island has a bed, a spawn, an iron (every 2 seconds, at most 32) and a gold generator (every 8 seconds, at most 16) and a trader; the middle has diamonds and an emerald; a player whose bed stands comes back at the base after 5 seconds with the **Starter sword**, without it is out; falling below y 80 is death; the last team wins, everyone goes back to the lobby and the islands are placed again |
| Spleef | `spleef/world`, `spleef`, `spleef/arena`, `spleef/floor`, `spleef/onto_floor`, a function tag, `pack` | a pit with a 24 by 24 snow floor at y 100 over water (corner -13 95 -17), placed once at the first join; the balcony lobby at 0 103 -16; a round when two are on, after a 5 second countdown: the floor rebuilt, everyone spread over it with a diamond shovel that breaks only snow, block drops off; below y 98 a player is out; the last one up wins (or those still up after 5 minutes), everyone goes back to the balcony |
| Sky battles | `sky_battles/world`, `sky_battles`, `sky_battles/island`, `middle`, `sky_battles/island_chest`, `middle_chest`, `sky_battles/start_kit`, `sky_battles/rebuild`, a function tag, `pack` | a void world; the lobby on the middle island (0 101 0), rebuilt at each lobby; rounds of 2 to 8, after a 10 second countdown: eight islands placed from their template, one player on each in survival with a wooden pickaxe; 12 chests (eight on the islands, four in the middle) emptied and given their loot table at the start, rolled when first opened; below y 80 is death and one life; a 42 block border that shrinks to 12 after two minutes; the last one standing wins and everyone goes back to the middle island |
| Survival games | `survival_games/world`, `survival_games`, `survival_games/arena`, `survival_games/centre_chest`, `field_chest`, `survival_games/start_kit`, `survival_games/rebuild`, a function tag, `pack` | a ring arena with eight start spots round a centre of chests; the lobby at 0 101 1; rounds of 2 to 8 after a 10 second countdown with two bread each; a 30 second safe start (the `pvp` rule off: "Safe start: …" and "The safe start is over: …"); the 12 chests filled again every two minutes ("The chests are filled again."); one life; a 46 block border that shrinks to 10; the last one standing wins |
| UHC | `uhc/world`, `uhc`, `uhc/start_kit`, `pack` | a vanilla world, no lobby (players stay where they are); rounds of 2 to 50 after a 10 second countdown with two golden apples; no natural healing in the round (the rule `natural_health_regeneration` off, on again after it), health under names and in the player list (`msm_sample_uhc.msm_health`); one life; a 1000 block border (half a heart a block past a 2 block buffer) that shrinks to 50 over 50 minutes after 10; the last one standing wins |
| TNT run | `tnt_run/world`, `tnt_run`, `tnt_run/arena`, `tnt_run/floors`, `tnt_run/floor_1` to `floor_3`, `all_floors`, `tnt_run/onto_floor`, a function tag, `pack` | three 24 by 24 TNT floors at y 100, 95 and 90 placed from a template at every round; the balcony lobby at 0 104 -16; rounds of 2 to 16 after a 5 second countdown, everyone spread over the top floor; a block a runner steps on turns red and is gone **6 ticks** after it turns red (B753); block drops off; below y 89 a runner is out; the last one in wins, or those still in after 5 minutes |
| Parkour | `parkour/world`, `parkour`, `parkour/course`, `parkour/best`, `parkour/clear_best`, `pack` | a course of three checkpoints and a finish; the lobby at -21 101 -1 with the best times on the sidebar; a round with one player or more after a 10 second countdown; each checkpoint counts only after the one before and becomes the spawn point; back to the last checkpoint by falling (the fall box below), by death, by the back item (a carrot on a stick) or by `/trigger msm_sample_parkour.msm_back`; the time to the hundredth when finishing, the best time kept across rounds; the first to finish wins |
| Murder mystery | `murder_mystery/world`, `murder_mystery`, `murder_mystery/house`, `murder_mystery/knife`, `bow`, `murder_mystery/into_rooms`, a function tag, `murder_mystery/cellar`, `murder_mystery/butlers_errand`, `murder_mystery/manor_lights`, `pack` | a house; the lobby at 0 101 -20; rounds of 4 to 16 after a 10 second countdown; secret roles (one murderer with the Knife, one detective with a bow and 8 arrows, the rest innocent), each shown only their own role's title; death and advancement messages off and inventories kept during the round; one life; the innocents (the detective with them, B753) win when the murderer dies or the time is up, the murderer when last standing; and the story and the command chain above |
| Hide and seek | `hide_and_seek/world`, `hide_and_seek`, `hide_and_seek/village`, `hide_and_seek/seekers`, `hiders`, `hide_and_seek/seeker_kit`, `pack` | a village; the lobby at 0 101 2; rounds of 3 to 20 after a 10 second countdown: one seeker (bow and 16 arrows), held still and blind for a 30 second head start ("Go! Seekers can move."), the rest hiders made invisible and disguised as an oak leaves block with a catch box that follow them; a hider is found by a hit or a use on the catch box, a hit on the body or an arrow from a seeker ("… was found!") and seeks from then on; every hider found ("Every hider was found.") wins for the seekers, the 4 minutes up for the hiders |
| Build battle | `build_battle/world`, `build_battle`, `build_battle/lobby`, `build_battle/points`, `pack` | 16 plots of 16 by 16 in rows of four (corner -39 100 13) with barrier walls put back every 5 seconds; the lobby at 0 100 0; rounds of 2 to 16 after a 10 second countdown: one plot each in creative, a theme rolled and shown ("The theme is: …"), a builder who leaves the plot moved back; judging when every builder types `/trigger msm_sample_build_battle.msm_built` or the 5 minutes are up: plot by plot everyone else votes 1 to 5 (a dialog, `/trigger msm_sample_build_battle.msm_vote set <n>`) and the plot's builder gets the sum; the most points win; the plots cleared at the next round |

## Parity GameTests

`engine-mod/parity/src/main/java/dev/mcsupermods/parity/SampleCommunityGamesParityTest.java`, 40 tests (25 before B891): one or two a game and a tick cost test a game, each game's run alone (filter `msm_parity_tests:sample_community_games_parity_test_<prefix>_*`, prefix from `games.txt`) with its own game's jar, because every game acts on every player. Tests of one game in different test environments run in different batches, one after the other: each game's first test in `msm_parity_tests:community_games`, Murder mystery's story test in `msm_parity_tests:community_games_story`, every tick cost test in `msm_parity_tests:community_games_cost` (`max_entity_cramming` 0, GL26). All three turn `spawn_monsters` off: Lifesteal, Manhunt and UHC leave natural monsters on at normal difficulty, and a creeper's kill of a stand-in made Lifesteal's test fail in the 1.5.29 release run (Lifesteal flake, 2026-12-09); a killing blow on a stand-in already dead now fails at once with that said. The players are the B720 spike's stand-ins (K20): real server players on an in-memory connection that answer keep-alives, confirm teleports and finish loading after joining and respawning, respawn by the client's command and break blocks by the client's action; a kill is a melee hit's damage. They do not walk or fall by themselves, so the test moves them where a player would walk or fall (K33). Since B749 they also open a chest (the client's use on a block), hit an entity (the client's attack), use an entity (the client's interaction), type a command at permission 0 (`/trigger`), and the test reads the titles they are shown; an arrow is a damage source of an arrow shot by the player. Since B891 (K50) they also acknowledge chunk batches (a client that does not stops being sent chunks once it moves away), mine in survival (the start, the ticks with the button held and the stop, standing on the ground), choose a hotbar slot and use the held item, and count the dialogs they are shown. Where a test would wait out a countdown it sets the countdown to its last second; where it would wait out a safe start, a head start, a round's time, a dropped flag's seconds or a pad's seconds it sets that count to its last second too.

**The world handed back (B883, B891).** Every round test of the twelve older games and of Capture the flag, King of the hill, Duels and the game night reads the world's shape after the players' first joins (the border's size, centre, damage, buffer and warning; the game rules `pvp`, `natural_health_regeneration`, `keep_inventory`, `show_death_messages`, `show_advancement_messages`, `block_drops`, `immediate_respawn` and `fall_damage`; the objectives shown in the list, under names and on the sidebar) and checks it is the same once the round is over or stopped. Most health is checked where a game changes it (Lifesteal: 20 again after the round). Prison, Skyblock and One block are endless (they start with the world), so they are not checked this way: Prison's rank and money stay shown after `stop`.

Tests of one jar share a world and may run in any order, so a test of an endless game starts it again when another test stopped it, Skyblock's counts its islands from those already placed, and the game night's tests first send a game left chosen back to the main lobby (its `over`).

| Test | Shows (the same on the content jar and the vanilla data pack) |
|---|---|
| `lifesteal_akill_moves_aheart_and_aplayer_with_none_is_kept_out_for_atime` | three players: a round starts at two; 10 hearts and most health 20 each; a kill: 11 hearts and 22 for the winner, 9 and 18 for the loser (kept through the respawn), "… took a heart from …"; a player at zero: "… has no hearts left.", kept out as a spectator, back after about 100 ticks of game time in survival with 3 hearts and most health 6, "… is back with 3 hearts."; the last one with hearts wins ("… won the round of Lifesteal!"), the hearts are forgotten (most health 20) and the next round counts down |
| `manhunt_the_compass_follows_the_runner_and_the_hunt_ends_at_the_runners_death` | two players: the start function begins the countdown; one runner and one hunter on their teams; the hunter held (speed 0) with the Tracker in hand, the runner without one; the Tracker points at the runner's block, and at the next place within a second each time the runner moves; the head start's end frees the hunter ("Go! Hunters can move."); the hunter kills the runner: the hunters win at once, and after the ending the round's tags are gone and the hunter has not moved |
| `bed_wars_abroken_bed_stops_respawns_and_the_last_team_wins` | two players: the islands and their beds placed at the first join, the world spawn 0 101 0, both in the lobby in adventure; the round sends red and blue to their islands in survival with the Starter sword; red's iron generator, given 30 ingots, fills to 32 and is still at 32 three seconds later; red kills blue (with blue's bed standing): blue waits as a spectator ("You come back at your base in 5 seconds.") and is back at blue's island with one sword; red breaks blue's bed (both halves gone; "Blue's bed was broken: its players no longer come back."); red kills blue again: blue is out and red wins; after the ending both are in the lobby in adventure with no team, both beds stand again, a block red placed on the middle island is gone and so are the generator's ingots |
| `spleef_abroken_floor_drops_aplayer_out_and_the_last_one_wins` | two players: the arena placed at the first join, both on the balcony in adventure; a hole made in the floor before the round is filled at the round's start; block drops off; both spread over the floor at y 101 with a diamond shovel in adventure; the shovel does not break a stone block, and breaks the snow under the other player with one click and no drop; that player, moved to the water below, "… fell out." and is a spectator; the breaker wins ("… won the round of Spleef!"); after the ending both are on the balcony in adventure, block drops on, the hole still open until the next round's start fills it |
| `sky_battles_islands_are_placed_and_chests_roll_when_opened` | two players: both on the middle island in adventure; the round places the islands and puts each player on a start spot of their own in survival with a wooden pickaxe; the first island's chest and a middle chest hold no items and wait to roll their loot tables (`island_chest`, `middle_chest`); the border is 42; the first player opens the island chest (a chest screen), which rolls: items, no loot table left; the second falls below y 80, dies and is out; the first wins ("… won the round of Sky battles!"); after the ending both are back on the middle island in adventure and the islands are gone |
| `survival_games_the_safe_start_stops_hits_and_the_chests_are_filled_again` | two players: the round starts with the `pvp` rule off and "Safe start: …"; a player's hit does nothing (health 20); the safe start's end ("The safe start is over: …") turns `pvp` on and the same hit takes 2; a ring chest opened rolls its loot, is emptied, and the refill (brought forward) gives it its loot table again with "The chests are filled again."; a kill ends the round for the winner; `pvp` stays on |
| `uhc_no_natural_healing_in_the_round` | two players: in the countdown a hurt player with a full belly heals; in the round `natural_health_regeneration` is off, `msm_sample_uhc.msm_health` is shown under names and in the list, two golden apples, the border 1000 with 0.5 damage past a buffer of 2; a player at 10 health with a full belly is still at 10 five seconds later, health score 10; a kill ends the round; natural healing is back on |
| `tnt_run_astep_removes_the_block_and_the_floors_are_rebuilt` | two players: both on the balcony; the round spreads them over the top floor at y 101 with block drops off; a player steps onto fresh TNT: it turns red at once and is air **6 ticks** after that (`delay_ticks` 6; B753), the floor below untouched; the other player below y 89 is out ("… fell out.", spectator) and the first wins; back on the balcony the hole is still there, block drops on; the next round's floors fill it |
| `parkour_checkpoints_go_in_order_and_the_best_time_is_kept` | two players: both at checkpoint 1 (also their spawn point) with the back item; the third checkpoint first counts for nothing; the second counts and is the spawn point; the fall box sends a player back to checkpoint 1; `/trigger msm_sample_parkour.msm_back` (permission 0) back to checkpoint 2; a death respawns at checkpoint 2; checkpoint 3 then the finish: "… finished in m:ss.cc." from the time in ticks, kept as the best time, and the round won; a slower second run leaves the best time as it was |
| `murder_mystery_the_murderers_death_by_an_arrow_ends_the_round_quietly` | four players: one murderer with the Knife, one detective with the bow, two innocents; each shown only their own role's title; death and advancement messages off, inventories kept; the murderer kills an innocent, who is out; the detective's arrow kills the murderer: the round ends at once and both innocents and the detective win (B753); no line "was slain by", "was shot by", "has made the advancement" or "died" was sent to anyone; after the round the three rules are back |
| `murder_mystery_story_steps_go_in_order_and_aplaced_chain_runs` | one player (in its own test environment; no round starts): the first join starts the story and places the butler (a villager and its talk box); the cellar first counts for nothing; talking to the butler (the client's use on the talk box) finishes step 1 with "The cellar is to the west." but not step 3; the cellar now finishes step 2 with a candle; talking again finishes step 3 with 10 experience; then `place template msm_sample_murder_mystery:murder_mystery/manor_lights` places the chain, which does nothing until a redstone block powers its impulse block and then sets the gold, emerald and diamond blocks |
| `hide_and_seek_ahit_or_an_arrow_finds_ahider_and_the_round_ends_both_ways` | three players: one seeker on the seekers' team, held (speed 0) and blind; two hiders, invisible, each with an oak leaves look and a catch box that follow them (the look at the block corner, the box at the feet); the head start's end lets the seeker go ("Go! Seekers can move."); the seeker hits a hider's catch box (the client's attack): "… was found!", that hider loses the disguise and joins the seekers; the new seeker's arrow finds the other hider: "Every hider was found." and every player (all seekers now) wins; the next round, with nobody found when the time is up, is won by the hiders |
| `build_battle_builders_stay_on_their_plots_and_the_votes_are_added` | three players: plots 1 to 3, one each, in creative at the plot's home; a theme rolled and shown; the barrier walls stand; a builder who leaves the plot is moved back at once; a broken wall block is put back within the 5 seconds; all three type `/trigger msm_sample_build_battle.msm_built`: judging starts early, everyone in adventure; plot by plot the builder's own vote is refused and the two others' votes are added to the builder's points ("… got N points for their plot."); the most points win; a block built in plot 1 stays until the next round's start clears it |
| `capture_the_flag_aflag_is_taken_dropped_sent_home_and_captured_only_with_the_own_flag_home` | two players, one a team: both banners on their stands; blue walks into red's base and takes red's flag (the stand empty, red's banner on blue's head, glowing, "… took the Red flag."); red kills blue in the middle: the flag is dropped there ("… dropped the Red flag.", a marker and a banner on display, the stand still empty); with its 15 seconds brought to the last tick it goes home ("The Red flag is back at its base.", the marker gone); blue is back at its base after 3 seconds; red takes blue's flag and blue takes red's again; red in its own base scores nothing while red's own flag is away; red kills blue there: red touches its dropped flag home and captures in the next tick ("… captured the Blue flag."), its third capture winning the round; blue's flag back on its stand and nobody a carrier after the round; the world handed back |
| `king_of_the_hill_the_only_team_on_the_hill_scores_and_acontested_hill_scores_for_nobody` | two players, one a team: red alone on the hill scores five points in about 100 ticks (80 to 125), blue none; with blue on the hill too, nobody scores for three seconds; blue walks off and red's hundredth point wins ("… won the round of King of the hill!"); the world handed back |
| `duels_abest_of_three_is_won_two_to_one_with_achosen_kit_and_the_default_kit` | two players: in the countdown Amy picks the bow (`/trigger msm_sample_duels.msm_kit set 2`, as the kit menu's button runs it: "You will play with the Bow kit."), Ben picks nothing; each of three rounds Amy plays with the bow kit and Ben with the default sword kit, "Round N of 3 of the match: …"; Amy, Ben and Amy win the rounds ("… has won 1 of the 2 rounds needed." for each), Amy wins the match 2 to 1 ("… won the match of Duels!", no draw), both back in the lobby in adventure; the world handed back |
| `prison_amine_refills_after_moving_players_out_sales_and_arank_up_open_the_next_mine` | two players, playing from the first join in survival at rank A with no money and the kit's stone pickaxe; Ben on Mine B is moved to its exit ("Mine B is for rank B and up: …"); Amy mines a stone block of Mine A in survival (K50) and picks up the cobblestone; with Mine A's top three layers mined and Amy inside, the mine fills up within a second, Amy moved to its exit first ("Mine A has filled up again.", every block back); Amy sells 36 coal and her cobblestone by `/trigger msm_sample_prison.msm_sell` (4 a coal, 1 a cobblestone: "Sold for N."), Ben sells 10 iron ore (8 each) on the sell pad; Amy's rank-up is refused below 250 ("Rank B costs 250: …"), then bought ("… is now rank B.", 250 paid, the rank B kit's iron pickaxe); at rank B she stays on Mine B while Ben is moved off again |
| `skyblock_an_island_each_on_the_grid_and_the_same_island_after_leaving_and_joining` | two players, playing from the first join: each gets the next island of the grid (ten in a row, 1000 blocks apart, the spawn at 5 67 3 of each), placed under them, "…, this is your island: island N."; Ben leaves and Cat joins: Cat gets the next island; Ben comes back: no island is placed for him (the count unchanged), his island is the same, `/trigger msm_sample_skyblock.msm_home` takes him there ("You are back on your island.") and after a death he respawns on it |
| `one_block_the_magic_block_comes_back_and_its_phases_turn` | one player, playing from the first join: standing on the magic block at 0 64 0, Amy breaks it by hand in survival (K50); within a tick a block of the first phase (Plains: grass, dirt, oak log, oak leaves, melon or a chest) takes its place and the break is counted; with the phase's hundredth break next, one more break turns the second phase ("Underground") and a block of its list (stone or an ore, or a chest) |
| `game_night_agame_chosen_by_its_pad_plays_while_the_others_are_held_and_everyone_comes_back` | the game night, two players: both arrive on the hall in adventure with "Welcome to Game night! …", all three games held (not chosen, neither counting down nor playing); both walk onto Spleef's pad and, with its 10 seconds brought to the last, Spleef is chosen ("Next game: Spleef."), both are sent to its balcony and its round plays while King of the hill and Duels stay held; Ben falls out and Amy wins; after the round everyone is back on the hall in adventure ("Back in Game night."), nothing chosen and all three held; the world handed back |
| `menu_night_asecond_game_is_chosen_by_the_menu_and_everyone_comes_back` | the menu variant (`msm_sample_game_night_menu.jar`), two players: on the hall each has the menu item (a carrot on a stick drawn as a compass) in the last hotbar slot; Amy chooses that slot and uses it (K50): the menu dialog opens; its King of the hill button (`/trigger msm_sample_game_night.msm_pick set 2`) chooses King of the hill ("Next game: King of the hill."), Spleef and Duels stay held, its field is placed 48 blocks east as its lobby's building and both are sent there; red's hundredth point wins; everyone is back on the hall with the menu item, all three held; the world handed back |
| `<game>_tick_cost` (nineteen) | sixteen players in a round of the game (the round started by its countdown, or by `start` for Manhunt and the endless Prison, Skyblock and One block; the game night's by its main lobby choosing Spleef, measured while Spleef plays with the other two held); two seconds in, the namespace's whole tick (`#<namespace>:msm_games/tick`) is run 10 times untimed and 100 times timed as the server; the median, least, 90th percentile, most and mean are logged as `[msm_parity] tick cost` with the median against K19's bar of 1 ms ("under" or "OVER"), and the least must be under twice the bar (Hide and seek with 15 hiders sits near the bar itself, so the bar alone would fail by the machine's speed: after B753's cheaper follow and catch, 0.56 to 1.03 ms the median and 0.39 to 0.67 ms the least of 100 runs, against 0.69 to 1.21 and 0.50 to 0.76 before on the same machine; warmed up, about 0.2 ms) |

## In-game check (Windows, Minecraft Java 26.3 and 26.4)

Do the list once per version with the content jars; then the last section once with the vanilla data packs. Each game wants its own world: a world with two of the games would run both on every player. Two players (a second account or a friend on LAN) are needed for anything past joining; three for Lifesteal's kept-out check if you want to keep the round going.

- **26.3:** the 26.3 content jars, Fabric Loader 0.20.1 or newer and Fabric API 0.165.2+26.3 (or newer for 26.3).
- **26.4:** the 26.4 content jars (the app exports them when the project target is 26.4), Fabric Loader 0.20.1 and Fabric API 0.165.4+26.4. Each jar contains `msm_runtime`; do not install it separately.

Get the jars from the latest CI run (Actions, CI, the run, Artifacts, `msm-sample-community-games-mc<version>`, which also holds the nineteen vanilla data pack zips) or from the app: copy one game's folder outside the repository, open it in MCSuperMods, choose the target and export the Fabric mod jar. Install it with Prism Launcher as `fixtures/sample-mod/README.md` describes, one game in the instance at a time. Or use **Play my game** in the app, which makes the world for you.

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

### Sky battles

| Check | Expected |
|---|---|
| A new world, cheats on; the first join | You stand on a small middle island over the void, in adventure mode |
| A second player joins | A 10 second countdown; eight islands appear round the middle; each player is on an island of their own in survival with a wooden pickaxe |
| Open your island's chest | It is filled as you open it (the loot is rolled then, GL20); the middle island's chests hold better things |
| Fall off | Below y 80 you die and watch as a spectator |
| After two minutes | The border (42 wide) starts closing to 12 |
| The last one standing | "… won the round of Sky battles!"; everyone back on the middle island, the islands gone |

### Survival games

| Check | Expected |
|---|---|
| A new world, cheats on, two players | A 10 second countdown; each on a start spot round the ring with two bread |
| Hit the other player in the first 30 seconds | Nothing happens ("Safe start: nobody can hurt another player for 30 seconds.") |
| After 30 seconds | "The safe start is over: players can hurt each other now."; hits hurt |
| Empty a chest and wait two minutes | "The chests are filled again."; opening it rolls new loot |
| The last one standing | "… won the round of Survival games!" |

### UHC

| Check | Expected |
|---|---|
| A new world, survival, cheats on, two players | A 10 second countdown; everyone stays where they are with two golden apples; hearts under names and in the player list (Tab) |
| Get hurt and eat until full | No health comes back by itself; a golden apple or a potion heals |
| The border | 1000 blocks wide round 0 0; it starts closing after 10 minutes |
| The last one standing | "… won the round of UHC!"; natural healing works again |

### TNT run

| Check | Expected |
|---|---|
| A new world, cheats on; the first join | You stand on a balcony over three TNT floors |
| A second player joins | A 5 second countdown; both spread over the top floor |
| Run | Each block you step on turns red and is gone a moment later (6 ticks after it turns red); stopping on one drops you to the floor below; no TNT is dropped |
| Fall below the last floor | "… fell out."; you watch as a spectator |
| The last one in | "… won the round of TNT run!"; back on the balcony; the next round's floors are whole again |

### Parkour

| Check | Expected |
|---|---|
| A new world, cheats on; the first join | You stand by the course; the sidebar shows the best times |
| Wait 10 seconds | The round starts at checkpoint 1 with a carrot on a stick (the back item) |
| Reach checkpoint 2, then fall | You are back at checkpoint 2; the carrot on a stick and `/trigger msm_sample_parkour.msm_back` do the same; so does dying |
| Skip a checkpoint | It does not count until the one before is reached |
| The finish | "… finished in m:ss.cc." with your time; you win the round; your best time on the sidebar is kept when a later run is slower |

### Murder mystery

| Check | Expected |
|---|---|
| A new world, cheats on, four players | A 10 second countdown; each sees only their own role as a title: **Murderer** (with the Knife), **Detective** (bow and arrows) or **Innocent** |
| The murderer kills someone | No death message in chat; no advancement messages during the round; the victim watches |
| The detective shoots the murderer | The round ends at once and the innocents and the detective win ("… won the round of Murder mystery!"), still with no death message |
| After the round | Death and advancement messages are back; inventories are no longer kept |
| The story, one player alone in a new world | **The butler** stands at 4 101 -24 (the cellar is the area -24 100 -30 to -20 104 -26); the advancements screen (L) shows the tab of **The butler's errand** |
| Walk into the cellar first | Nothing: its step comes after meeting the butler |
| Talk to the butler (use him) | "The cellar is to the west."; the first step is done in the advancements screen |
| Walk into the cellar | The second step is done; you get a candle |
| Talk to him again | The third step is done; 10 experience |
| The chain: `/place template msm_sample_murder_mystery:murder_mystery/manor_lights 24 101 -28` (an operator), then a redstone block on its north side (24 101 -29) | Three command blocks in a row facing east; with the redstone, a gold, an emerald and a diamond block appear at 24, 25 and 26 101 -24 |

### Hide and seek

| Check | Expected |
|---|---|
| A new world, cheats on, three players | A 10 second countdown; one seeker, the rest hiders |
| The seeker | Cannot move or jump and sees nothing for 30 seconds; then "Go! Seekers can move."; has a bow and 16 arrows |
| A hider | Invisible, seen as a block of oak leaves that follows them; moving shows the leaves moving smoothly |
| The seeker hits or uses the leaves, hits the hider or shoots them | "… was found!"; the hider joins the seekers |
| Every hider found | "Every hider was found."; the seekers win |
| Nobody found for 4 minutes | The hiders win |

### Build battle

| Check | Expected |
|---|---|
| A new world, cheats on, two players | A 10 second countdown; each on a plot of their own in creative; "The theme is: …" and the theme as a title |
| Walk or fly out of your plot | You are moved back at once; the plot's barrier walls stop you (and come back within 5 seconds if broken) |
| Both type `/trigger msm_sample_build_battle.msm_built` | "Building is over: now everyone judges each plot in turn."; everyone is taken to each plot in turn |
| The vote | A dialog with 1 to 5 for everyone but the builder; "… got N points for their plot." |
| After the last plot | The most points win ("… won the round of Build battle!"); the next round clears the plots |

### Capture the flag

| Check | Expected |
|---|---|
| A new world, cheats on, two players | "Welcome to Capture the flag! …"; a 10 second countdown; red and blue sent to their bases with the field kit |
| Walk into the other team's base | "… took the Red flag." (or Blue); its banner leaves its stand and is on your head; you glow |
| Be killed carrying it | "… dropped the Red flag."; the banner floats where you died |
| Nobody touches it for 15 seconds | "The Red flag is back at its base."; the banner is on its stand again |
| The flag's team touches it | It goes home at once |
| Carry the other flag into your base while your own flag is away | Nothing: a capture counts only with your own flag at home |
| Carry it home with your flag there | "… captured the Blue flag."; the third capture wins ("… won the round of Capture the flag!") |
| Leave while carrying a flag and join again | No banner on your head and no glow (GL39) |

### King of the hill

| Check | Expected |
|---|---|
| A new world, cheats on, two players | A countdown; red and blue sent to their bases with the field kit |
| Stand on the hill alone | You score a point a second for your team |
| Both teams on the hill | Nobody scores |
| A team reaches 100 points | "… won the round of King of the hill!" |

### Duels

| Check | Expected |
|---|---|
| A new world, cheats on; the first join | You stand on the balcony behind glass over the pit |
| A second player joins | "Duels starts in 5 seconds."; a dialog **Choose a kit** with Sword, Bow and Axe |
| Choose Bow; the other player closes the dialog | "You will play with the Bow kit."; in the pit you have the bow, a stone sword, 24 arrows and a golden apple; the other player "You chose no kit: you play with the Sword kit." |
| Win a round | "… has won 1 of the 2 rounds needed."; "The next round starts in … seconds."; the kit dialog again |
| Win two rounds | "… won the match of Duels!"; both back on the balcony |

### Prison

| Check | Expected |
|---|---|
| A new world, cheats on; the first join | "Welcome to Prison! …"; you are in the yard in survival with a stone pickaxe and bread; your rank under your name (a fixed number format, GL35) and your money on the sidebar |
| Walk onto Mine B at rank A | You are moved off: "Mine B is for rank B and up: rank up to mine here." |
| Mine in Mine A | Stone, coal, copper; after 160 blocks mined or 2 minutes "Mine A has filled up again."; anyone inside is moved to its exit first |
| Stand on the emerald pad, or `/trigger msm_sample_prison.msm_sell` | "Sold for N." (coal 4, iron ore 8, stone and cobblestone 1) |
| `/trigger msm_sample_prison.msm_rankup` with 250 | "… is now rank B."; an iron pickaxe; Mine B lets you in |
| Reach Free | "… reached Free and is free!"; you are sent out of the yard |

### Skyblock (an island each)

| Check | Expected |
|---|---|
| A new world, cheats on; the first join | "…, this is your island: island 1."; you stand on a small island over the void with a chest |
| A second player joins | Island 2, 1000 blocks east; the two never meet unless they travel |
| Leave and join again | The same island, no new one placed |
| `/trigger msm_sample_skyblock.msm_home` | "You are back on your island." |
| Die | You respawn on your own island |
| The advancements screen (L) | The goals tab: wood, cobblestone, iron, a furnace, the Nether |

### One block

| Check | Expected |
|---|---|
| A new world, cheats on; the first join | You stand on one block over the void |
| Break it | A new block at once, grass, dirt, logs, leaves or a melon, sometimes a chest; now and then an animal on top |
| 100 breaks | "Underground" in chat; stone and ores from then on; later phases Deep dark, Nether, Ocean and End |

### The game night (several games in one mod)

| Check | Expected |
|---|---|
| A new world, cheats on; the first join | "Welcome to Game night! Walk onto a pad to choose the next game."; you stand on the hall in adventure, by three wool pads |
| Both players on the light blue pad | "The game with the most players on its pad starts in … s" on the action bar; after 10 seconds "Next game: Spleef."; both on Spleef's balcony, its round starts |
| King of the hill and Duels | Nothing happens to them while Spleef plays (no countdown, no messages) |
| Spleef's round ends | "Back in Game night."; everyone back on the hall in adventure |
| The yellow pad (King of the hill) | Its field is placed 48 blocks east when it is first chosen (you may stand in the air for up to a second); the round plays there |
| After any round | The border, the game rules and the sidebar are as before the round |
| The menu variant (`msm_sample_game_night_menu.jar`) | A compass in the last hotbar slot (a carrot on a stick drawn as a compass, GL36); using it opens **Game night** with three buttons; a button chooses that game at once |

### What only a client shows (GL25)

The B740 spike had no client, so these are seen only in the game (any of the games above where they apply):

| Check | Expected |
|---|---|
| A disguise's look (Hide and seek) | The oak leaves follow the hider smoothly (the display's `teleport_duration` 1), not in jumps |
| An invisible player's armour (Hide and seek) | A hider wearing armour shows the armour floating: tell hiders to wear none (the starter gives none) |
| A dialog's score text (Build battle's vote) | The plot number and the count are written in when the dialog opens; they do not change while it is open (GL21) |
| `quick_actions` and the pause screen | None of the games but Duels and the game night's menu adds a dialog there; in a project that does (a dialog tag `minecraft:quick_actions` or `pause_screen_additions`), it shows on the quick actions key and in the pause screen |
| A dialog's command | Choosing **Vote** in Build battle's dialog asks nothing more (a `/trigger` runs at once); a dialog button that runs another command asks the player to confirm first |
| The sidebar's fixed number format (Parkour) | Each player's line on **Best time** shows their time as m:ss.cc (a fixed number format), not the score in ticks |
| The advancements screen (the story) | The story's tab looks right: a step shows only once it, its parent or its grandparent is done (GL23) |
| A barrier (Build battle's walls) | A builder cannot reach past the wall to break or place in another plot |
| The glowing outline's colour (Capture the flag, GL41) | A flag carrier glows in their team's colour |
| The banner on a carrier's head (Capture the flag, GL41) | The carried flag shows as a banner on the carrier's head |
| The rank under the name (Prison, GL35, GL41) | Each player's rank shows under their name as a fixed number format (a letter), not before the name |
| The vote dialog's look (GL41) | The menu and kit dialogs show their buttons and pictures as above |
| The action bar while other titles show (GL40, GL41) | The game night's pad countdown and Prison's money on the action bar are not lost behind a title |
| The menu item (the game night's menu variant, GL36) | The item looks like a compass in the hotbar, and using it opens the menu each time, not only the first; it is also still held in the round once a game is chosen (a known fault, B891's report) |

### The vanilla data packs (no mods)

| Check | Expected |
|---|---|
| Each `<namespace>.zip` in a new world's `datapacks/` folder, alone, no mods | The world loads with no data pack error in `logs/latest.log`, and the game plays as above |

## Parity on Minecraft 1.21.11 (B1383)

Not run on 1.21.11 until B1398: the export stops on the games' data forms. 26.4: 40 of 40. Since B1398 the export runs on 1.21.11 and the 19 games' 1.21.11 data packs load together on a vanilla 1.21.11 server with no error; the parity count on 1.21.11 is recorded by CI's first 1.21.11 run after the close (ADR 0158 "Close (B1385)"). That run (49801660608) stopped at Bed Wars; with the stand-ins answering a teleport and a click as a 1.21.11 client does (2026-12-16), 1.21.11 runs 40 of 40 on the content jars and 40 of 40 on the vanilla data packs locally. Run again by B1492 (2026-12-17, ADR 0158 F15) as CI's 1.21.11 leg runs it (`tools/run-fabric-server`, one run a game, the 19 games and the game night by its menu): **40 of 40 on the content jars and 40 of 40 on the vanilla data packs, 20 runs each, none left out.**

## Parity on NeoForge (B1413)

The fixture's parity GameTests on its NeoForge content jar (`@msm/exporters/neoforge-content-jar` with the NeoForge runtime nested), run by `engine-mod/parity/neoforge` on ModDevGradle's GameTest server; Fabric's column is the same filter on the Fabric content jar through `tools/run-fabric-server`, measured the same day on 26.4.

| Filter | Fabric 26.4 | NeoForge 26.4 | NeoForge 26.3 |
| --- | --- | --- | --- |
| `sample_community_games_parity_test_<game>_*`, one run a game (20 runs: the 19 games and the game night by its menu) | 40 | 40 | 40 |

Every test run passed. Left out on NeoForge: None. The tick costs are logged as on Fabric (`[msm_parity] tick cost`); the vanilla data pack runs (`--no-runtime`) stay Fabric's. Not on NeoForge yet: the ejected jar (reserve B1420) and 1.21.11 (B1417).
