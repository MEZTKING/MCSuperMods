# ADR 0132: The Game and map Studio, game types and the kinds behind them

Drafted by the orchestrator (Fable) on 2026-11-23 in its plan; filed by the main session. Batch 1 (B720 to B738) closed at B739 (2026-12-03): its spike's answers, limits and notes moved here. The plan `docs/PLAN-game-studio.md` stays open for batch 2 (B740 onward), the Modpack Studio and batches 3 and 4. Batch 2's spike (B740, 2026-12-03) answered K22 to K34 with limits GL15 to GL26 (below); batch 2 (B741 to B748) closed at B749 (2026-12-04): its findings, the limits as found and its open follow-ups are below. The plan stays open for the Modpack Studio (B750 to B752) and batches 3 and 4. The Modpack Studio was done on 2026-12-05 (B750 to B752). Batch 3 (B880 to B893) closed at B894 (2026-12-06): its amendment D10 to D12 is accepted with findings, and its spike's answers K35 to K50, the limits GL27 to GL44 as found and its open follow-ups are below. The plan stays open for batch 4 (redstone).

**ADR 0132: The Game and map Studio, game types and the kinds behind them** (batches 1, 2 and 3 accepted with findings; the defaults are vetoable)

- *Context.* The games kinds (ADRs 0113 to 0117) are loose pieces: nothing holds a whole game, a flow's answers are lost once it is made, round logic is hand-written per flow, Rules need the jar, and Try it has one player. The user asked for a place to make the game modes the community plays, with timers, command blocks, maps, stories, modpacks and a redstone showroom, and approved the mock-up of 2026-11-23.
- *D1 (the user's choice).* One hub, the **Game and map Studio**, reached from Home's row **Games and maps**, the More menu's **Make a game or map…**, the palette, search and a game's row in the element list. Tabs: Game, Teams and players, Timers and scores, Areas, Command blocks, Map, Story, Lobby, Test and share. Its front page is a catalogue of 18 game types under community genre names, each a working game to start from, each marked "Plays without mods" or "Needs MSM's mod". (As built, B730, B731 and B735: the hub is a lazy view in `app/src/renderer/src/gamehub/` shown while `useHubStore.open` is set; Home's lead card **Open the Game and map Studio** (`lead-game-hub`) heads the Games and maps row; the palette has one command a tab; opening Home, Try it or another row closes it. The catalogue lists the 18 types in the mock-up's order, the four built in batch 1 and Skyblock and One block (through their flows) with **Make this**; the other twelve read "Coming soon" with no pill and are still found by search; the six older flows follow under "More to start from". Command blocks and Story say in one sentence what is coming and what works today.)
- *D2.* A game is one element of the new kind `msm:game`: type, round, lobby, roles and mechanics. It lowers to data pack files only. One per mod until batch 3. (As built, B722 and B724: `::msm::games::Game` with the dispatchers `msm:game_win` (`last_standing`, `role_dies`, `advancement`, `score_target`, `timer_ends`) and `msm:game_mechanic` (eleven mechanics); the round engine is a state machine (waiting, countdown, playing, ending) under `<ns>:msm_games/game/<path>/` with fifteen hook tags the mechanics, Rules and stories attach to; 20 validator codes, among them `games.too-many-games` and `games.game.never-ends`. Make this in a mod that already has a game makes a new mod from the starter.)
- *D3.* A type is a set of mechanics with defaults; a mechanic is one lowering file, one validator and one Studio section. The catalogue is the library's starters carrying `ProjectStarter.game` (plugin API 1.27.0). (As built, B723, B725, B726, B732 and B733: `ProjectStarter.game` is `{ category, players }`; the mechanics share `kill-pair.ts` (the killer's `player_killed_entity` advancement and the round's `deathCount` score); the Game Studio's sections come from the game's mechanics in a fixed order, 23 whys; the starters `lifesteal`, `manhunt`, `bed-wars` and `spleef` each make a pack element, a vanilla world setup and the arena of vanilla block names.)
- *D4.* `msm:kit` is a kind; `msm:story` (batch 2) lowers to advancements, reward functions and dialogs. (As built, B724 and B729: a kit lowers to `<ns>:msm_games/kit/<path>/give`; Rules 4 gives it a step **Give a kit**. `msm:story`'s format is batch 2's B741 and its lowering, Studio and tab B742, on K30: one advancement a step, each step guarding its own order. As built: a root advancement on `minecraft:impossible` granted by `start`, a reward function for `does`, people placed once as an interaction in front of a still mob, `restart` by `advancement revoke ... from <root>`; gifts by `give`.)
- *D5.* Data pack first: a type marked "Plays without mods" passes its parity tests as a vanilla data pack on both targets. The mark is computed from the project, never typed. The mod's better forms and Paper's (ADR 0134) are named in the Studio. (As built, B736: all four types pass `SampleCommunityGamesParityTest` on the content jar and on the vanilla data pack on 26.3 and 26.4, 16 runs; the pill reads the host's `needsMod`, else the starter's layers; Hide and seek is "Plays without mods" in a simpler form on the spike's evidence (K18), the question's default. Batch 2's spike (K22, K31) measured the disguise in full: Hide and seek is "Plays without mods", with the mod's true disguise named as the better form; Build battle plays without mods with a limit (GL19), said in its Studio, its pill still "Plays without mods"; the other six batch 2 types keep "Plays without mods".)
- *D6.* Try it gains practice players and round scripts; the Game tab's live view plays a round on the real lowered files (amends ADR 0117 limit M14). Every mechanic has something drawn. (As built, B727, B728 and B732: Try it runs every line the sample games lower (2641 of 2641); up to seven practice players are a fourth kind of command actor in `packages/sim/src/players/`; one round script a type in `gamehub/rounds/`; the Game tab's **A round, played as you edit** plays it headless in the Studio's lazy chunk (10 to 117 ms) and again 120 ms after an edit; **Watch a round** opens Try it but does not yet start the round, see the follow-ups.)
- *D7.* Command blocks are built and edited (a command builder in plain words, the blocks inside buildings, chains), and run in Try it as functions; functions are recommended. (As built, B743 and B744: the builder walks the target's vendored command tree with a picker per argument and says each line in plain words; the Structure Studio's **Command blocks** section and the hub's Command blocks tab make chains, **Give me this block** and **Turn into a function**; Try it runs command blocks as the game's block code does, not as functions, with K29's chains and conditionals; the offline checker runs on every block and reaches Things to fix.)
- *D8.* The map maker is one checklist over what exists (ADR 0116). The Modpack Studio is the Modpacks dialog as a view with a Home row; modpacks stay files (ADR 0046). The redstone showroom follows a signal engine in `@msm/sim` and comes last. (As built, B734: the Map tab's six steps are read from the mod, nothing stored; Test and share has eight rows, each shown only when the hub has its handler (Export as a Paper plugin waits for ADR 0134's B788). The Modpack Studio (B750 to B752) and the showroom (B756 to B759) are later batches.)
- *D9.* No server's name, branding, map or art is used; genre names only. (As built: "Bed Wars-style" in labels; the seven pictures drawn by the art generator, `COMMUNITY_GAME_ART`; the AI helper's topic uses the genre names.)
- *Consequences.* Three new kinds (`msm:game`, `msm:kit`, later `msm:story`) with Studios and live views; the audits grow; the renderer gains a lazy hub chunk; game flows written as function text (Arena game, Race) can later be re-made as types. Rules gain a death trigger and health steps. The spike's answers K1 to K21 and the limits join this ADR at the close of batch 1.
- *Consequences (added at the close of batch 1).* 126 kinds; plugin API 1.27.0; Rules 4 (69 triggers, 68 steps, 26 conditions, 17 values) and Script API 1.8 (`EntityDeathEvent.killer`, no Mixin); the renderer at 20.6 MB of 21 with the stop line moved to 20.8 MB (ADR 0126 D4 amendment of 2026-12-03); the AI prompt at 108,906 of 109,000 characters (ADR 0125 D7).
- *Consequences (added at the close of batch 2).* 127 kinds (`msm:story`); plugin API 1.33.0 (fifteen command forms, three command block fragments, five data forms, four game rules for games); twelve game types listed, all "Plays without mods"; library 94 starters, 278 examples, 312 templates; the AI prompt at 108,983 of 109,000 characters after a trim pass in twelve topic files; renderer 18.5 MB of 21, first paint 5.2 MB of 6.
- *Consequences (added at the close of batch 3).* 128 kinds (`msm:main_lobby`); 30 mechanics (eight new) and 7 wins; plugin API 1.34.0 (nine command forms, three fragments, four dialog data forms, the game rule `max_block_modifications` for games); all eighteen game types listed, all "Plays without mods" in their default form (Prison's mod form needs MSM's mod); library 98 starters, 283 examples, 313 templates; `SampleCommunityGamesParityTest` at 40 tests on nineteen projects; 71 e2e spec files; the AI prompt at 110,270 of 110,300 characters (ADR 0125 D7); the twelve older games' lowered files changed once for the hand-back (D11).

## Findings at the close of batch 1 (B739, 2026-12-03)

What each brief delivered:

- **B720** the spike, `docs/reference/spikes/b720/README.md`: K1 to K21 below on 26.3 and 26.4-snapshot-7 with stand-in players on a dedicated server; all four types play as a data pack at 0.004 to 0.1 ms a tick with 16 players.
- **B721** every shared registration point and the stubs (the kinds behind flags, the hub's folder, the starters' files, the fixture's folder, CI lines, the parity class, empty specs).
- **B722** `::msm::games::Game` and `::msm::games::Kit` in `games.mcdoc` with a plain doc comment on every field; a valid and an invalid case per mechanic and win; the fall-out mechanic's field is `action`.
- **B723** plugin API 1.27.0: `ProjectStarter.game`, criteria, team and stat criteria, game rules for games, 37 command forms, fragments and four data forms, each checked against the vendored command tree and mcdoc.
- **B724** the round engine and kits: the state machine, roles, lobby, late joiners, the win conditions, the kit's `give`; 20 validator codes; the kinds listed.
- **B725** hearts, the tracker and the head start; the shared kill pair; generated ids from the names.
- **B726** elimination, fall-out, the floor (with `floorAreaExpander`), team bases, generators, shops (a still trader or a dialog menu), the border, `kit_on`; 24 codes; a four-team, twelve-generator game at about 4.5 lines a tick.
- **B727** Try it runs the commands games use (`gamemode`, `attribute`, `bossbar`, `worldborder`, `spreadplayers`, `item`, `trigger` and more): 2641 of 2641 lines of the sample games.
- **B728** practice players (up to seven) and a round script per type; the skipped play-throughs un-skipped; 0.149 ms a tick with seven players.
- **B729** Rules 4: **A player dies**, **The game starts**, **The game ends**, six steps (hearts, kits, start, end, take out), **Only one is left**; Script API 1.8.
- **B730** the hub's shell: nine tabs, lists and Studios through the registry, **New here?**, empty states; hub chunk 19.4 kB.
- **B731** the catalogue: chips, cards, pills read not typed, Coming soon, More to start from.
- **B732** the Game and Kit Studios with **A round, played as you edit**, **What it is made of** and **The kit on a player**; Game Studio chunk 62 kB, Kit Studio 14 kB.
- **B733** the four starters and examples (Heart Thieves, Dragon Run, Two Beds, Snow Pit), arenas, seven drawn pictures; library at 86 starters and 269 examples.
- **B734** the Map tab (six steps read from the mod) and Test and share (eight rows).
- **B735** wiring: Home's lead card, More, the palette, the element row, the name dialog, search words and 56 golden queries (319; 98.0 % first); renderer 20.546 MB, which moved the stop line to 20.8 MB.
- **B736** `fixtures/sample-community-games/` (four projects), `SampleCommunityGamesParityTest` 4 of 4 on both versions and both forms, CI export, server check and parity, the in-game check list in its README.
- **B737** e2e `game-hub-path` and `game-types-path`, 3 of 3 green; found and fixed the Game tab opening with nothing selected after a new mod.
- **B738** the AI topic `game-studio.ts` (2,969 characters; prompt 108,906 of 109,000), guide page `game-studio.md` and changes to `game-modes.md`, `maps.md`, `rules.md`, `try-it.md`; changelog lines.
- **B739** this close: the audits, ROADMAP, HANDOFF and the figures below.

### Measured at the close

- **From Home to a playing Lifesteal: 3 clicks, no key presses, 1.5 seconds.** Measured on the built app under `xvfb-run -a` with a throwaway Playwright script (based on `app/e2e/game-hub-path.spec.ts`, kept outside the repository), three runs, from an open mod with no game on Home: Home's lead card **Make this** (the hub opens on the catalogue, 0.08 to 0.39 s), Lifesteal's **Make this** (the name dialog, 0.58 to 0.87 s), **Make it** with the default name "Lifesteal" (0.88 to 1.17 s), and the Game tab's round view drawing the round's players at 1.30, 1.47 and 1.57 s after the first click (median 1.47 s). The animated round itself then plays to its result in about 35 s (36.9 to 37.3 s after the first click). Starting with no mod open adds **Start a new mod** with its name (one click, the name typed, one click).
- **`app.asar` 29.8 MB of 32** (stop line 31), B700's method (`pnpm --filter @msm/app dist:dir`, then `node tools/check-size/index.ts`; 31,287,031 bytes); renderer 20.6 MB of 21 (stop line 20.8), first paint 5.4 MB of 6 (stop line 5.5).

### The spike's answers (K1 to K21)

Both targets answered every question the same way; the evidence is in `docs/reference/spikes/b720/` (`results/server-26.3.json`, `server-26.4.json` and the reruns).

| # | Question | Answer | Used by |
|---|---|---|---|
| K1 | Scoreboard criteria and when they update | Go: `deathCount`, `playerKillCount`, `totalKillCount`, `health`, `trigger`, `killedByTeam.<colour>`, `teamkill.<colour>` and the four custom statistics all move at the death (health at the next tick), before that tick's tick function; unset holders read as unset, so `add @a <obj> 0` first. | B723 facts, B724, B725 |
| K2 | Most health from a score through a macro | Go: `attribute ... minecraft:max_health base set $(hp)` from storage; holds through death, leaving and joining; clamps 1 to 1024; a heart adds room, not health. | B725 `hearts` |
| K3 | Who killed whom in one tick | Go with the 26.x forms: an advancement's `entity` is one loot condition and an entity predicate a sub-predicate map (the old forms stop the server loading the pack); the victim's reward runs first, `execute on attacker` is the killer; a knock into the void within about 10 ticks counts for the hitter. | B723 data forms, B725 kill pair |
| K4 | The Heart item and the revive item | Go: a shaped recipe whose result carries `custom_name`, `item_model`, `custom_data` and `consumable`; found by a `consume_item` advancement with a `custom_data` predicate, revoked to arm again; the revive brings back the player out longest of those online. | B725 |
| K5 | `/trigger` | Go: enable each tick, one trigger per enable, set back to 0 after acting; 0.015 ms a tick for 16 players. | B725 withdraw, B724 team pick, B726 shop |
| K6 | Kept out for a time | Go with this change: the time is server running time (game time), kept across leaving, joining and a restart; vanilla has no wall clock. | B725, limit GL1 |
| K7 | The tracking compass | Go: one read of the runner's `Pos` into storage and one macro `item modify` for all holders, once a second (about 0.03 to 0.05 ms a tick on average); found anywhere with `execute if items`; what a hunter in another dimension sees is an in-game check. | B725 `tracker` |
| K8 | Winning a hunt | Go: a project `player_killed_entity` advancement for the dragon at the killing blow; the runner's death by the deaths score. | B724 `advancement`, `role_dies` |
| K9 | Holding hunters for a head start | Go: `movement_speed` and `jump_strength` modifiers of `-1 add_multiplied_total` (cheapest, nothing each tick); effects, a barrier box and a teleport each tick measured and set aside. | B725 `head_start` |
| K10 | Spleef | Go: adventure mode with a diamond or netherite shovel with `can_break` breaks snow at once; game rule `block_drops`; fall-out by a selector box (a sixth of a predicate's cost); the floor rebuilt by `fill` (32,768 blocks a call) or `place template`. | B726 `floor`, `fall_out` |
| K11 | Beds, respawns and the void | Go with this change: the bed test is both halves of `#minecraft:beds`; `spawnpoint` outlives a broken bed, so the game decides "no bed, out"; `immediate_respawn`; a respawn wait by spectator and the clock. | B726 `team_base` |
| K12 | Generators | Go: one more item summoned below the cap counted by the nearby stack's `Item.count`; twelve at 0.027 ms a tick. | B726 `generators` |
| K13 | Shops | Go with `Offers` NBT on a still, unhurtable villager, or a dialog with buy buttons through `/trigger`; no-go for a game's own shop from `trade_set` data alone. | B726 `shop` |
| K14 | Last one standing | Go: counts of players and teams still in by `execute store ... if entity`; a round started with one player ends when that player is out. | B724 `last_standing` |
| K15 | The round across `/reload`, a restart and a late join | Go: state on scores and storage with a load guard; a late joiner is told apart by the round number and watches. | B724 |
| K16 | The lobby | Go: a countdown once enough are in; an even random split by `sort=random`; 0.5 to 1.0 ms once for 17 players. | B724 `lobby.ts` |
| K17 | Protection without cancelling | Adventure mode stops placing, breaking, buckets, fire, TNT and placed entities by hand; not thrown things (limit GL2). | Every type's limit line |
| K18 | Hide and seek | Go without mods in a simpler form: a block display follows by teleport (a display cannot ride a player), invisibility, an interaction entity catches hits; 0.25 to 0.4 ms for 8 hiders. Mark "Plays without mods". | Batch 2 (B748) |
| K19 | Each game's tick with 16 players | Lifesteal 0.015 to 0.017 ms, Manhunt 0.004 to 0.007 (the compass refresh once a second), Bed Wars-style 0.035 to 0.038, Spleef 0.063 to 0.099; all far under the 1.0 ms bar. | Every type |
| K20 | Two or more players in a GameTest | Go: the parity mod's stand-in players with load acceptance, teleport confirmation, the connection's tick with keep-alives and saved data on rejoin; restart-free behaviour only. | B736 |
| K21 | Rules: a player's death | Go with this change: `entity.death` fires for players but names no attacker for a knock into the void; `EntityDeathEvent.killer` from `getKillCredit()` (Script API 1.8, no Mixin) and a player-only trigger. | B729 |

### Limits (GL1 to GL14, said in the guide or the Studio)

1. **GL1** "Kept out for a time" counts the server's running time, not the clock; a real timed ban needs the mod or Paper (ADR 0134).
2. **GL2** Adventure mode keeps blocks and placed entities safe from players' hands, not from thrown things: ender pearls can leave an arena, snowballs, eggs, splash potions and wind charges still work. Unmeasured: arrows and tridents on buttons, targets or TNT; trampled farmland; mobs and explosions; fire from lava already in the map.
3. **GL3** A block display cannot ride a player, so Hide and seek's block follows by teleport (batch 2).
4. **GL4** In-game checks only (no client in the spike): that a held hunter cannot move, what a tracker shows in another dimension, `immediate_respawn` skipping the death screen, what a seeker still sees.
5. **GL5** When two players die in one tick, one killed by a player and one not, the one nearer the killer counts as the kill (B725).
6. **GL6** Most health clamps to 1 to 1024; a heart from the Heart item adds room, not health.
7. **GL7** A round's `play_area` does not spread players yet (the target has no `spreadplayers` form), and a kit cannot clear effects (no bare `effect clear` form) (B724; verify at implementation).
8. **GL8** A shop's menu opens by a hit, not a right-click; a trader shows no name and serves every team (B726).
9. ~~**GL9** One game per mod (`games.too-many-games`) until batch 3's lobby.~~ Struck at the close of batch 3 (B894, 2026-12-06): a mod holds several games behind one `msm:main_lobby` (D10); `games.too-many-games` now means two or more games and no main lobby, or a game no main lobby lists.
10. **GL10** "Only one is left" on **A player dies** still counts the dying player, who keeps the tag `in` until the round engine's next tick (B729).
11. **GL11** In Try it: a dead player comes back after one second whatever `immediate_respawn` says, and only keep-inventory of the game rules is obeyed; dropped things are not drawn; `/kill` gives no kill credit (whether the game credits a recent hitter for `/kill` is unmeasured, verify at implementation); practice players are at most seven, fall into the void only below the area, and their deaths do not fire scripts (B727, B728).
12. **GL12** The parity tests cover restart-free behaviour; a restart was seen only in the spike (K6, K15).
13. **GL13** The 26.4 offline checker refuses one `summon minecraft:block_display` line the 26.4 server runs, and warns "Unknown key" on the inline item modifier of `item modify` (excused by message in the tests); macro lines are checked after filling in example values.
14. **GL14** An endless Lifesteal never ends a round, so its round script stops after the knock-outs; the starter plays in rounds.

### Open follow-ups

- Lifesteal's kept-out message rounds up to whole minutes (`hearts.ts`, `Math.ceil(keptOutSeconds / 60)`), so 5 seconds reads "a minute"; say seconds for short times.
- `floorGeneratedIds` and `schema-context.ts` read the floor before its expander runs, so a floor with only an `area` gets "Unknown function id .../floor/rebuild" at export; count the area or read the expanded element.
- **Watch a round** (the Game tab and Test and share) opens Try it but does not start a round; it should.
- **Try it** on a catalogue card (`onTryGameType`) is not wired: Try a game type over its example without adding it to a mod (an example source in `tryit-store`).
- The lead card's button reads **Make this** (HomeGallery); it should say what it does (open the Studio).
- Card pictures could come from `communityGameArtPng('card_*')`; the four `FLOW_CARDS` have placeholder looks.
- After a Lifesteal practice round the last picture shows everyone at their starting hearts.
- With many players the round view's dots and names overlap.
- PosField's legend and axis labels are read twice by a screen reader (a shared field).
- Map step 3's adventure part has no button without a world setup (it could offer the lobby).
- Search: "how do I make a game" and "how do rules work" do not find the Studio and the Rules guide first.
- The AI prompt is at 108,906 of 109,000 characters: the trim pass is due before any further raise (ADR 0125 D7).
- The victim's `entity_killed_player` with an `entity` condition is unmeasured and unused; `spreadplayers` and `schedule` forms are not in the facts (B723; verify at implementation).
- A parity test of **A player dies** with a knock into the void on the stand-in players (B729's note); the runtime part is covered by a GameTest.
- `ParityEars`-style stand-ins could follow the round scripts in the parity tests (B728's note).
- `onExportPaperPlugin` waits for ADR 0134's B788.

## Batch 2's spike (B740, 2026-12-03)

Both targets answered every question the same way; the evidence is in `docs/reference/spikes/b740/` (`README.md`, `results/server-26.3.json`, `server-26.4.json`, `spyglass-forms.json`). All eight batch 2 types play as a plain data pack, each game's tick under 1.0 ms with 8 to 24 players. What each answer changes in the briefs is in the plan's section 6b.

| # | Question | Answer (short; the README has the forms) | Used by |
|---|---|---|---|
| K22 | The display disguise in full | Go: a block display and an interaction follow the hider in the same tick; found by a hit or a use on the interaction, a hit on the hider's body (`entity_hurt_player` from the seekers' team) or an arrow; 0.4 to 0.6 ms a tick for 16 hiders; a mob disguise must stay hittable. | B748 `disguise` |
| K23 | TNT run's cost | Go: four corner checks a runner, a marker per stepped block, the block gone 6 ticks later; 0.4 to 0.7 ms for 4 to 24 runners; falling blocks double the cost (an option); a selector box needs all six of `x y z dx dy dz`. | B747 `vanishing_floor` |
| K24 | Secret roles and titles to one player | Go: tags and hidden scores send nothing; titles and `tellraw` reach one player; a bow kill told from a knife kill by the killing blow's `#minecraft:is_projectile`; the leaks (displayed objectives, held items, `give`'s flying item, death and advancement messages, dropped items) closed by the game. | B747 `secret_roles`, B746 UHC |
| K25 | Plot keeping | Go with a limit: a barrier box rebuilt now and then, builders who leave moved back (0.05 ms for 8), a theme by `random value`, votes by `/trigger`; the server does not ray-test a use, so a modified client can build a few blocks past the wall. | B748 `plots`, `themes`, `voting` |
| K26 | Checkpoints | Go: one line a checkpoint (0.13 to 0.16 ms for 24 runners); back by a fall box, a death with `spawnpoint`, a carrot on a stick or `/trigger`; best times shown by `numberformat fixed` written by a macro. | B747 `checkpoints`, B745 boards |
| K27 | Loot chest refills | Go: `data merge block ... {Items:[],LootTable:...}` (rolled when first opened, vanilla's look), about 0.01 to 0.02 ms a chest; the arena must be loaded. | B746 `loot_refill` |
| K28 | Dialogs as shops and votes | Go: buttons through `/trigger` (players cannot run `/function` or `/dialog`); a dialog does not resolve score text, so numbers are written in by a macro when it opens; `after_action: "none"` needs `pause: false`; one vote each by `enable`. | B745, B748 `voting`, B726 `shop` |
| K29 | Command blocks on 26.x | Go: `id` is `minecraft:command_block` for all three blocks; `Command`, `auto`, runtime fields; a chain runs in the tick after the tick function, along each block's facing; a conditional reads the block behind it; `/give` of a filled block needs `id` and an operator in creative. | B743, B744 |
| K30 | Stories by advancements | Go: a parent does not gate its child, so each step carries its own `type_specific/player` advancement guard; a step shows once it, its parent or its grandparent is done; hidden steps only when done; `announce_to_chat` off by default; revoking from the root starts again. | B741, B742 |
| K31 | The section 2 marks | Hide and seek "Plays without mods" (the mod's disguise the better form); Build battle "Yes, with a limit"; the other six "Yes". | B746 to B748, the catalogue |
| K32 | Forms and traps | `worldborder` times without `s` are ticks; `falling_block` needs `BlockState:{id:...}` (`Name` silently makes sand); 26.x advancement predicates take `type_specific/player` and `#` tag ids; `command_blocks_work` is a game rule; `max_entity_cramming` kills crowded stand-ins. | B741 facts, every brief |
| K33 | Stand-in players | Walk by `setPos` (raw move packets of 0.28 a tick are refused); a player's commands run at permission 0. | B749 parity |
| K34 | Offline forms | All 1,970 game lines pass on both targets; the checker reads a command block's `Command` as a command (useful for B743) and warns falsely on `advancement grant ... only <adv> <criterion>`; macro lines are not checked. | B741, B742, B743 |

### Limits found by batch 2's spike (GL15 to GL26, said in the guide or the Studio)

15. **GL15** Hide and seek: hiders' armour and held items are sent to seekers, so the game keeps them empty; a mob disguise must stay hittable; the block's smoothing on a seeker's screen is an in-game check.
16. **GL16** Secret games turn off `show_advancement_messages` and `show_death_messages` and keep or clear inventories at a death, or roles leak; a held knife is seen by everyone.
17. **GL17** Items given with `give` are seen flying to the player; games give with `item replace`.
18. **GL18** TNT run removes a stepped block 6 ticks later; falling blocks for the look double the cost and are off by default.
19. **GL19** Build battle's plots are a barrier box rebuilt now and then: a creative builder can break it and a modified client can place a few blocks past it; builders who leave are moved back.
20. **GL20** A chest refill needs the arena loaded; a refill by `merge` rolls when the chest is first opened.
21. **GL21** Dialogs show no live scores (numbers are written in when one opens); dialog buttons work for players only through `/trigger`; a dialog that stays open must not pause the game.
22. **GL22** Command blocks from **Give me this block** can be placed only by an operator in creative; command blocks need the game rule `command_blocks_work`; Try it runs them as B744 describes.
23. **GL23** A story step shows in the advancements screen only once it, its parent or its grandparent is done; hidden steps only when done; each step checks its own order.
24. **GL24** `worldborder` times without `s` are ticks.
25. **GL25** In-game checks only (no client in the spike): the display's smoothing, an invisible player's armour drawn, a dialog's score text, `quick_actions` and pause screen additions, a client's confirmation for a dialog command, the fixed number format on the sidebar, the advancements screen's look, a barrier stopping a client's reach.
26. **GL26** Parity stand-ins walk without collision and crowd-kill each other unless `max_entity_cramming` is 0.

## Findings at the close of batch 2 (B749, 2026-12-04)

What each brief delivered:

- **B740** the spike, `docs/reference/spikes/b740/README.md`: K22 to K34 and GL15 to GL26 on both targets; all eight types play as a data pack under 1.0 ms a tick with 8 to 24 players.
- **B741** plugin API 1.33.0 (fifteen command forms, three command block fragments, five data forms, four game rules for games; 132 forms on each target), `msm:story`'s format, the eleven mechanics, the wins `first_to_finish` and `most_points`, lobby 2 and the border's damage and warning in `games.mcdoc`, and every shared registration point of the batch behind flags set false; batch 1's games lower byte for byte the same.
- **B742** `msm:story` listed (D4 as built), the Story Studio with its chart lit by the step played, **What the player sees** and **Play from here**, the Story tab; the checker's false warning on an advancement criterion fixed (K34); the sim's `advancements/` with `shownInTab` (K30).
- **B743** the command builder (`components/command-builder/`), the Structure Studio's **Command blocks** section with a chains drawing as its live view, the hub's Command blocks tab, the structures plugin's `command-blocks.ts` with five `structures.command-block-*` codes and the template Command chain; `/give` lines equal K29's on both targets.
- **B744** `@msm/sim` runs command blocks (impulse, repeating, chains, conditionals, `commandBlocksWork`, `maxCommandSequenceLength`, `SuccessCount`, adjacent power) and all 1,970 of the spike's lines; nine sim-parity scenarios (92 in all), 861 GameTests on both versions; a 16-block repeating chain costs 0.064 ms a sim tick.
- **B867b** (between waves) first paint from 5.503 to 5.03 MB by taking `@msm/sim` out of it, guarded by `app/test/sim-first-paint.test.ts`.
- **B745** lobby 2 (team areas picked by walking, ready by `/trigger <ns>.msm_ready`, a board with `m:ss.cc` times, the lobby's building by `place template`), six `games.lobby.*` checks, practice players 2 (`stop`, `use_thing`, `hit_thing`, `shoot`, `trigger`, `ready`, `pick`, `use`, `place`, places `{box}` and `{teamArea}`) and the Lobby section's live view from above.
- **B746** Sky battles, Survival games and UHC: `start_spots`, `loot_refill`, `grace`, `healing`, the border's damage and warning; Lifesteal's kept-out time under a minute in seconds (a batch 1 follow-up); examples Cloud Brawl, Harvest Ring and Last Apple.
- **B747** TNT run, Parkour and Murder mystery: `vanishing_floor`, `checkpoints`, `secret_roles`, the win `first_to_finish`; a floor with only an area exports (a batch 1 follow-up); examples Fuse Floor, Cloud Steps and Midnight Manor.
- **B748** Hide and seek and Build battle: `disguise`, `plots`, `themes`, `voting`, the win `most_points`, four sections sharing one practice round (`section-round.tsx`); examples Bush Village and Theme Builders.
- **B749 part 1** `fixtures/sample-community-games/` at twelve projects (Murder mystery's with a three-step story and a placed command chain), `SampleCommunityGamesParityTest` at 25 tests (the eight games, the story, the chain and a tick cost for each of the twelve games), 48 runs green on 26.3 and 26.4 on both forms; the twelve jars on a Fabric server with no `[msm_runtime]` error and the twelve packs on a vanilla server; CI at twelve games; the `msm:story` per-kind example; the eleven batch 2 objectives reserved.
- **B749 part 2** e2e `game-story-path`, `command-blocks-path` and `game-types-2-path` (68 spec files), Hide and seek's pill in `game-types-path`; the `ENOTEMPTY` teardown flake in `e2e/fixtures.ts` fixed at its cause.
- **B749 part 3** **Watch a round** starts the round in Try it, the hub inside the Studio host (Make a chain and Turn into a function add things in place), the lead card's **Open the Game and map Studio**, command block problems in Things to fix on each target, 25 golden queries (355; 97.6 % first on an empty mod, 97.7 % on the sample mod), the AI prompt's topic lines for the batch after a trim pass (108,983 of 109,000), guide pages `game-studio.md`, new `command-blocks.md`, `try-it.md`, `maps.md`.
- **B749 part 4** this close: the audits, ROADMAP, HANDOFF and the figures below.

### Measured at the close of batch 2

- **From Home to a playing Hide and seek: 3 clicks, no key presses, 1.5 seconds.** B739's method: the built app under `xvfb-run -a`, a throwaway Playwright script (kept outside the repository), three runs, from an open mod with no game on Home: the lead card's **Open the Game and map Studio** (the catalogue at 0.38 to 0.45 s), Hide and seek's **Make this** (the name dialog at 0.74 to 0.80 s), **Make it** with the default name "Hide and seek" (0.93 to 0.96 s), and the Game tab's round view drawing the round's players at 1.43, 1.47 and 1.52 s after the first click (median 1.47 s). The animated round then plays to "Won by Alex, Sam and Kai." at about 35.0 s.
- **`app.asar` 27.9 MB of 32** (stop line 31; 29,225,805 bytes), B700's method; renderer 18.5 MB of 21 (stop line 20.8), first paint 5.2 MB of 6 (stop line 5.5).
- **Tick cost on the server** (B749 part 1, `SampleCommunityGamesParityTest`, 16 stand-ins, the least of 100 runs held to twice K19's 1.0 ms bar): Hide and seek's median 0.62 to 1.95 ms, at the bar (every disguised player scans every look and catch box each tick); every other game 0.04 to 0.84 ms.

### Limits GL15 to GL26 as found

15. **GL15** As measured: hiders are emptied of armour and held items while disguised, a mob disguise stays hittable, and all four ways to find work in the parity test (a hit or a use on the interaction, an arrow, a body hit). Hide and seek's tick is at K19's bar with 16 players (above). The display's smoothing stays an in-game check (GL25).
16. **GL16** As measured: Murder mystery turns off `show_death_messages` and `show_advancement_messages` for the round and keeps or clears items at a death; titles reach only their own role; the knife is vanilla's iron sword named "Knife", seen by everyone. Try it's sim ignores `show_death_messages`, so What happened still shows deaths.
17. **GL17** Kits give items for a named slot by `item replace` and the rest by `give`; a story's gifts use `give` (the flying item is seen, harmless outside secret games).
18. **GL18** As found: a stepped block goes on the 6th tick counting the step's own tick, which is **5 ticks after it turns red**, while the Studio says 6 (a follow-up); falling blocks for the look are an option, off by default; floors are rebuilt between rounds and give no tool.
19. **GL19** As built: the barrier boxes are rebuilt every few seconds, builders who leave are moved back, plots are cleared between rounds, and Build battle's Studio says the limit; a client's reach past the barrier is an in-game check (GL25).
20. **GL20** As built: refills run under `execute if loaded` with the arena kept by `forceload`, rolled when a chest is first opened; `forceload` stays after the mechanic is taken out; chests by area (`loot_refill.areas`) are kept but not filled yet (`games.not-ready`).
21. **GL21** As built: the vote dialog does not pause the game and runs `/trigger <ns>.msm_vote`, a builder's own vote left out; numbers are written in when it opens; a practice player's dialog pick needs the dialog JSON (`setDialogs` or the `pick` step).
22. **GL22** As built: **Give me this block** says "Only an operator in creative can place it."; in Try it `SuccessCount` is only 1 or 0, only adjacent sources power a block, and a block's output, custom name and signals through blocks are "only in Minecraft". **Turn into a function** writes a conditional block as a comment plus the plain command (a follow-up).
23. **GL23** As built: the Story Studio's tab view follows K30 (a step below a hidden step not yet done is not shown either); the parity test grants a step only after the one before.
24. **GL24** As built: the border's forms carry the `s` suffix; the border's vanilla damage and warning are not restored when a round ends, and the health display stays after a round.
25. **GL25** Unchanged: the client-only checks are listed in `fixtures/sample-community-games/README.md` and in `docs/HANDOFF.md` "Waiting on the user".
26. **GL26** As built: the parity tests run in their own environments (`community_games_story`, `community_games_cost` with `max_entity_cramming` 0); the stand-ins walk by `setPos`, open chests, hit and use entities, type commands at permission 0 and record the titles shown them.

### Open follow-ups of batch 2

- Hide and seek's tick cost: done in B753 (2026-12-05): disguises find their hider by a numbered tag and only a catch box holding a record is checked; a sixth to a quarter cheaper, the parity median under 1.0 ms in 3 of 4 runs. The 100-run measure is mostly the JVM warming up (warmed, the whole tick is about 0.2 ms): a longer warm-up in `SampleCommunityGamesParityTest`, or the look riding its catch box, remains open.
- TNT run's delay: done in B753 (2026-12-05): the marker clock runs first, so a block goes 6 ticks after it turns red, as the Studio says (parity 2 of 2 on 26.3); the practice round's script was retimed (Alex wins 29 of 30 seeds on two floors).
- **Turn into a function** writes a conditional block as a comment plus the plain command, losing "only if the one before worked"; use `execute if function` or a stored result.
- Murder mystery's detective: done in B753 (the user, 2026-12-05: the detective wins with the innocents, even after dying earlier): under `role_dies` and `timer_ends` the winners are everyone without the secret role. The Studio could say so in words (open).
- `map-steps.ts` step 4 counts goals and dialogs, not stories.
- The AI prompt has 17 characters of headroom: the next addition needs a trim or a raise in ADR 0125 D7.
- Search misses: "theme" ranks Build battle before Settings > Looks; "automatic updates", "how do I make a game" and "tp to spawn" do not find their answer first.
- From B747: the Floor section still offers a tool under a vanishing floor; `itemWords` reads `minecraft:tnt` as "Tnt"; the lobby board check does not know `keep_best`; the sim ignores `show_death_messages`; `/tp` and `/fill` lines a practice player types show twice; a parkour game with way `free` has no winner.
- From B742: draw the person to talk to in Try it and make it clickable; a sim-parity scenario for a story.
- From B743: offer the builder in the Function editor; check mc-26.4's command tree in the builder.
- From B745: `board-never-set` finds names by plain text.
- From B746: the border's vanilla damage and warning restored at a round's end; chests by area in `loot_refill`.
- From B867b: `@msm/ai` (257 kB) still in first paint (a leaf subpath export would take it out); the library's starters and art in first paint through `plugins/built-in.ts` (loading them on first use needs an ADR).
- The hub's other tabs are still held to the window's height (only the Studio frame grew to its Studio in part 3).
- Batch 1's follow-ups still open: Try a game type over its example (`onTryGameType`), card pictures from `communityGameArtPng`, the last picture of a Lifesteal practice round, overlapping dots and names, PosField read twice, Map step 3 without a world setup, the victim's `entity_killed_player`, a parity test of **A player dies** by the void, `onExportPaperPlugin`.

## Findings recorded during batch 1

**Spike answers (B720, 2026-11-23):** all four batch 1 types play as a plain data pack on both targets; see `docs/PLAN-game-studio.md` "B720's answers" and `docs/reference/spikes/b720/README.md`. D5 gains the 26.x data pack forms; Hide and seek is "Plays without mods" in a simpler form (D1 mark follows the evidence); limits: "kept out" is server running time, adventure mode does not stop thrown things, displays cannot ride players, movement freezes and cross-dimension compasses are in-game checks.

Finding (B723, 2026-11-23): data forms are 26.x forms: an advancement's `entity` condition is one loot condition, and an entity predicate is a sub-predicate map. The victim's `entity_killed_player` condition is unmeasured: the spike's `killing_entity` is not a field, so `kill_pair` needs a server check of the `entity` form with a mob killer, or the killer's advancement plus the death scores. B722: `msm:game` and `msm:kit` are `::msm::games::Game` and `::msm::games::Kit` with the dispatchers `msm:game_win` and `msm:game_mechanic`; the fall-out mechanic's field is `action`, not `then`.

Finding (B725, 2026-11-23): the kill pair is made from the killer's `player_killed_entity` advancement (the 26.x one-condition data form) plus `<ns>.msm_deaths`; the victim's `entity_killed_player` is unused. Limit: when two players die in one tick, one killed by a player and one not, the one nearer the killer counts as the kill.

Finding (B729, 2026-11-25): K21 is met by Script API 1.8 (`EntityDeathEvent.killer` from the kill credit), no Mixin. "Only one is left" counts the tag `in`, which a dying player keeps until the round engine's next tick, so on "A player dies" the dying player still counts.

## Amendment for batch 3 (proposed 2026-12-05, after B880; accepted with findings at close B894, 2026-12-06)

Batch 3's briefs are B880 to B894 in `docs/PLAN-game-studio.md` section 6c; its spike's answers K35 to K50 are in "B880's answers" there and in `docs/reference/spikes/b880/README.md`.

- *D10 Several games in one mod.* D2's "one per mod" ends with batch 3. A mod with two or more games has one element of the new kind `msm:main_lobby`, which lists the games and says how players choose one (pads, a menu, a vote, in order). The list is the single source: a project expander writes each game's `behind`. One game plays at a time and the others are held; two at once in one world is refused and named as Paper's (ADR 0134; B880 K47: game rules, the border and the world spawn are world-wide). Several games share one world setup, each has its own `msm_game` score and its arena at its own place (K44). It lowers to data pack files only.
- *D11 A round hands the world back.* Every mechanic that changes the world records what it found and puts it back when the round ends or is stopped (the border, display slots, spawn points and summoned entities; K46); `Game.keeps` names what is kept on purpose. This is on for every game, the twelve built ones included.
- *D12 The last six types.* Capture the flag, King of the hill, Duels and Prison are types of eight new mechanics (`flag`, `hill`, `series`, `kit_choice`, `mines`, `selling`, `ranks`, `own_islands`); Skyblock and One block keep their flows and gain an endless game. Prison plays without mods (K42): `/trigger sell` and `/trigger rankup`, mines by `place template` with integrity (K39), the rank by `numberformat fixed` (K41).
- *As built (D10).* `msm:main_lobby` (B881's format, B886's lowering, expander and checks, B889's Studio): two to twelve games, `choose` one of `walk` (pads), `menu` (a dialog of `/trigger <ns>.msm_pick` buttons opened by a carrot on a stick shown as a compass in the last hotbar slot), `vote` and `in_order`, `after_round` `back_here` or `next_in_order`, an optional board and welcome; it lowers under `<ns>:msm_games/main_lobby/<path>/`. `mainLobbyExpander` writes `behind` on each listed game and takes it away from a game no longer listed. A held game's `tick` and `start` return at once until its `choose` runs; `release` holds it again; players come back on the game's `lobby` hook. Make this in a mod with a game asks **Add it to this mod** (the default: a main lobby made, both games listed, the new game's places moved apart, GL44) or **Start a new mod**.
- *As built (D11).* `lowering/game/hand-back.ts` (B883, B890): each mechanic records what it found when the round starts and puts it back on `ended` and `stopped` (an endless game only when stopped): the border's size, centre, damage, buffer and warning to the world's; game rules as found (`recordRule`, `putBackRule`; the floor's `block_drops` and the checkpoints' `immediate_respawn` too); display slots emptied; spawn points a round set sent to the lobby's spawn; kept chunks let go; a shop's traders and summoned entities killed. `Game.keeps` (`border`, `display_slots`, `spawn_points`, `summoned`) is set under More options in the Round section. **What it is made of** says what a round puts back.
- *As built (D12).* Eight mechanics, all listed: `flag`, `hill` (B884), `series`, `kit_choice` (B885), `mines`, `selling`, `ranks` (B888), `own_islands` (B887); four new starters (Capture the flag, King of the hill, Duels, Prison) with the examples Banner Dash, High Ground, Iron Pit and Stone Yard; the Skyblock and One block flows each add one endless `msm:game` (examples Cloud Farm and Deep Block gain it); the catalogue has eighteen **Make this** buttons and no "Coming soon". Prison's starter asks **Use MSM's mod for real /sell and /rankup commands and money on the screen** (off by default); on, the pill reads "Needs MSM's mod".
- *Status of the amendment.* Accepted with findings at close B894 (2026-12-06). D10 to D12 and the plan's E1 to E13 stay vetoable defaults. B895 (two games at once) did not run (K47); B896 to B899 were not needed.


## Findings at the close of batch 3 (B894, 2026-12-06)

What each brief delivered:

- **B880** the spike, `docs/reference/spikes/b880/README.md`: K35 to K50 and GL27 to GL44 on both targets; all six types play as a plain data pack, every new tick under 1.0 ms with 16 to 24 players; 1,417 hand-written lines with no problem offline on either target.
- **B881** plugin API 1.34.0 (nine command forms, three fragments, four dialog data forms, `max_block_modifications`), `msm:main_lobby`, the eight mechanics and the game's `behind` and `keeps` in `games.mcdoc`, the hook `between_rounds`, the holder `match_over`, the queue tag `next`, the template **Main lobby**, and every shared registration point of the batch behind flags set false; the twelve built games lowered byte for byte the same.
- **B882** `@msm/sim` runs all 908 lines of the spike's packs (`place template` with integrity and seed, `place feature`, `place jigsaw`, `execute if blocks`, cave air apart from air, `forceload`, a spawn point in a block cleared); four sim-parity scenarios (96 in all, 865 GameTests a version); practice players 3 (`carry`, `hold`, `mine`, `sell`, `rank_up`, `choose_kit`, `go_home`, `choose_game`); the flags, hills and mines drawn in Try it's panel and said in What happened.
- **B883** the round engine 3: the hand-back (D11) for the twelve built games, held games with `choose` and `release` and their own round objective, `between_rounds` and the queue tag, a late joiner kept a spectator (K45); **What it is made of** says what a round puts back; the twelve games' goldens rewritten once.
- **B884** Capture the flag and King of the hill: `flag` and `hill`, the starters, examples Banner Dash and High Ground, arenas and cards, the Flag and Hill sections with their live views, both round scripts to a win.
- **B885** Duels: `series` and `kit_choice`, the starter (a walled pit, three kits, best of three), example Iron Pit, **A match of several rounds** and **Choosing a kit** fed by one match played headless; `KEEPS_LISTED` true with `keeps` under the Round section's More options.
- **B886** `msm:main_lobby` listed: its lowering (four ways to choose), `mainLobbyExpander`, `games.too-many-games` as it reads now and ten `games.main-lobby.*` codes; twelve games held behind one main lobby take 91.9 commands a tick on average.
- **B887** Skyblock and One block as types (an endless game each, the starters' `*_GAME_LISTED` flags on), `own_islands` with its seven checks, the sections **An island each**, **The world** and **The magic block**, both round scripts.
- **B888** Prison: `mines` (refill by `fill` then `place template` of each ore with its share as integrity, K39), `selling`, `ranks`, the starter with the mod question, example Stone Yard, the Mines, Selling and Ranks sections with their live views from one practice round.
- **B889** the hub with several games (a row of the mod's games above the tabs, every tab following the chosen one), **Add it to this mod** or **Start a new mod**, **Turn this into a game**, **Make a main lobby**, the Main lobby Studio with **The lobby, played as you edit**, `behind` read-only in the Game Studio, map step 4 counting stories, Watch a round playing a whole Duels match, the per-kind `msm:main_lobby` example; the world's start moved to the first game's lobby building when a main lobby is made (B891's finding); a test adding each of the eighteen types to a mod holding each other one (306 pairs) with no id used twice.
- **B890** follow-ups: the catalogue's **Try it** plays a type's example in the mod's place with **Back to my mod**; the round view spreads overlapping players and labels and ends Lifesteal on its hearts; no tool under a vanishing floor; the detective's sentence; PosField read once; "TNT"; `games.checkpoints.no-winner`; the board check knows `keep_best`; **Turn into a function** keeps "only if the one before worked" by a stored result; game rules put back as found; the sim answers vanilla's default for a rule never set.
- **B891** `fixtures/sample-community-games/` at nineteen projects (the six types and `game-night`: Spleef, King of the hill and Duels behind a main lobby, with a menu variant), `SampleCommunityGamesParityTest` at 40 tests (25 before), 160 runs green on 26.3 and 26.4 on both forms; the nineteen jars on a Fabric server with no `[msm_runtime]` error and the nineteen packs on a vanilla server; CI at nineteen games and a variants list; the world handed back checked after every round test of the older games.
- **B892** e2e `game-types-3-path` and `main-lobby-path` (71 spec files); `makeGameTypeInNewMod` for the older specs; Try it's games kinds gained `msm:main_lobby` (a one-line bug fix, `tryit/grounds.ts`).
- **B893** 36 golden queries (393 in all; 97.27 % first with an empty mod, 97.43 % with `fixtures/sample-mod`), the palette's **Main lobby: several games in one mod**, the catalogue's Try it wired in `App.tsx`, 64 plain sentences for batch 3's codes, the AI prompt trimmed then taught batch 3 (110,270 of 110,300 characters), the guide's `game-studio.md` (**Several games in one mod**, **What a round puts back**, the limits a user meets), `game-modes.md`, `try-it.md`, `maps.md`.
- **B894** this close: the audits, ROADMAP, HANDOFF and the figures below.

Fixed at the merges: the main lobby gives the menu item back before the picks, so a pick no longer keeps it in the round (B891's finding, fixed at its merge); no `games.world-setup.no-start` warning beside an island each (B887's and B891's finding, fixed at B891's merge); Try it's games kinds include `msm:main_lobby` (B892); **What it is made of** counts the mod's commands, HUD lines and scripts that name the game's functions or scores, so Prison's mod form reads "Needs MSM's mod" (B892's finding, fixed at its merge, `modPartsOf`).

### Measured at the close of batch 3

- **The goal: from a mod with one game to a second game playing behind a main lobby in 3 clicks, no key presses, 0.9 s (three runs from an open Spleef mod: the catalogue at 0.06 to 0.07 s, the name dialog at 0.49 to 0.52 s, both games and the main lobby made at 0.88 to 0.94 s, King of the hill's round players drawn at 0.91 to 0.96 s; the bar is 4 clicks).** B739's method (the built app under `xvfb-run -a`, a throwaway Playwright script outside the repository, three runs); the bar is 4 clicks.
- **`app.asar` 28.3 MB of 32** (stop line 31), B700's method; renderer 18.9 MB of 21 (stop line 20.8) and first paint 5.3 MB of 6 (stop line 5.5) at B894.
- **Tick cost on the server** (B891, `SampleCommunityGamesParityTest`, 16 stand-ins, median, 26.4 / 26.3): Capture the flag 0.25 / 0.28 ms, King of the hill 0.33 / 0.34, Duels 0.09 / 0.06, Prison 0.34 / 0.32, Skyblock 0.10 / 0.11, One block 0.09 / 0.06, the game night with Spleef playing and two games held 0.31 / 0.39; all under K19's 1.0 ms.
- **In the sim** (seven practice players, commands a tick, mean and most): Capture the flag with four teams 73.7 and 87, King of the hill 31.5 and 60, Duels 16.4 and 25, Prison 29.8 and 220; twelve games held behind one main lobby 91.9 and 147.

### The spike's answers (K35 to K50)

Measured on dedicated servers of 26.3 and 26.4-snapshot-7 with stand-in players; both targets answered the same (details in `docs/reference/spikes/b880/README.md` and the plan's "B880's answers").

- **K35 The flag: go.** A banner with the vanishing curse on the head by `item replace`, glowing by `effect give ... infinite`; dropped as a marker and an item display; home after 300 ticks or a teammate's touch; a capture only with the own flag home; a leaving carrier's flag goes home and the rejoin cleans tag, banner and glow; 0.11 ms with 20.
- **K36 The hill: go.** Teams counted per box in one pass, a contested hill scores for nobody, three hills and a moving hill; 0.04 to 0.06 ms with 20.
- **K37 A series: go with two changes** (both made by B883): a `between_rounds` hook before `finish`'s `start`, and a queue tag `begin` takes players from.
- **K38 Choosing a kit: go** (dialog buttons through `/trigger`, a default for who did not choose, again between rounds).
- **K39 Mines: go with `place template`** with an integrity and a seed an ore (6 ms for 16³, 20 to 32 ms for 32³, once); `place jigsaw` no; a mine at most 32,768 blocks and forceloaded; the share mined by `fill ... cave_air replace air`.
- **K40 Selling: go.** `execute store result score ... run clear @s <item>`; by trigger, area or a still trader's interaction; the sidebar and `below_name` live, the action bar as each player.
- **K41 Ranks: go.** `/trigger rankup`; the rank under the name by `numberformat fixed` (a team prefix collides with game teams).
- **K42 Prison plays without mods.** `msm:command` adds only the names `/sell` and `/rankup`, `msm:hud` money on the screen.
- **K43 An island each: go.** `forceload add`, `place template`, `forceload remove` in one tick; the island on a score across leaving and a restart; `spawnpoint` one block above the island's top; `/trigger home`. A one block a player needs markers (not built: the magic block stays one shared block, `games.own-islands.one-block-shared`).
- **K44 Games in one namespace: go with changes.** Nine files collided (the world setup, its advancement, the tags); the per-player `msm_game` broke each game's late and arrive (each held game now has its own round objective); area ticks escaped a game's guard (now guarded); twelve guards cost 0.014 to 0.021 ms.
- **K45 Choosing a game: go** (pads, the menu, a vote, in order). A player who joined mid-round was put in the lobby's game mode by the world setup's first join (a batch 2 bug in all twelve games, fixed by B883).
- **K46 Handing back:** six of twelve games left the border's centre, damage, buffer or warning, display slots, spawn points or shop villagers behind; all are now put back (D11).
- **K47 Two games at once: no-go** (world-wide game rules, one border a dimension, one world spawn); B895 not run.
- **K48 Forms:** 1,417 lines, no problem offline on either target; macro lines are not checked; the forms are plugin API 1.34.0's.
- **K49 Ticks:** every new type, an island each with 8 and a main lobby with three games between 0.04 and 0.30 ms.
- **K50 Stand-ins:** chunk batch acknowledgements, survival mining and the hotbar slot (built by B891); a second dimension already worked.

### Limits GL27 to GL44 as found (said in the guide or the Studio)

27. **GL27** A mine is at most 32,768 blocks (32 × 32 × 32), the game rule `max_block_modifications`; a 32³ refill takes 20 to 32 ms once. As built: `games.mines.too-big` refuses a bigger mine; the guide says so.
28. **GL28** A mine's area, an arena and an island are loaded when placed: `forceload` covers at most 256 chunks a command (the sim counts it too).
29. **GL29** A mine refills by `place template` with integrity: exact shares by weight, no veins.
30. **GL30** Each ore of a mine draws its own seed; the same seed nests the ores (the sim nests them as the game does).
31. **GL31** Selling by area runs once a second.
32. **GL32** A spawn point set by `spawnpoint` stands in a free block, or the respawn goes to the world spawn and the point is cleared; `own_islands` checks `spawn-in-block` and `spawn-outside`, and the sim clears it as the game does.
33. **GL33** Without `forceload`, `place template` in an unloaded chunk fails; islands are placed with their chunks kept only while placing.
34. **GL34** What was mined is counted by `fill ... cave_air replace air`; `execute if blocks` is all or nothing.
35. **GL35** A rank shows under the name by a fixed number format, not before it; how it is drawn is an in-game check.
36. **GL36** The game menu is a carrot on a stick shown as a compass, found by its `used` statistic; it is given back each tick while in the main lobby and taken back when a game is chosen.
37. **GL37** One game plays at a time in a world (one border a dimension, world-wide game rules, one world spawn and difficulty); two at once is Paper's (ADR 0134).
38. **GL38** `place jigsaw` is not a way to fill a box.
39. **GL39** A flag carrier who leaves keeps the banner and glowing in their saved data until the game cleans them at the rejoin.
40. **GL40** The action bar shows a player's own score only when run as each player.
41. **GL41** In-game checks only: the glowing outline's colour, the banner on a carrier's head, the fixed number format under the name, the vote dialog's look, the action bar's money beside other titles (listed in `fixtures/sample-community-games/README.md`).
42. **GL42** The offline checker does not check macro lines; `ride` onto a player passes offline but is refused at run time (the sim refuses it too).
43. **GL43** `max_minecart_speed` cannot be set without its experiment.
44. **GL44** Every starter builds its arena at the origin: **Add it to this mod** moves the new game's places apart (B889; 156 of the 306 pairs measured apart); a main lobby made by hand needs its games' arenas moved by the user.

### Open follow-ups of batch 3

- `gamesGeneratedIds` should treat a game a main lobby lists as held, so the per-kind example need not write `behind` itself (B889).
- A game whose round ends with "The next round starts at once" (and no series) never sends players back to a main lobby: the Studio says so; the lowering could warn or refuse (B889).
- The main lobby should own the world start when a game's world setup places an arena elsewhere (B891; B889 moves the start building to the first game's lobby when the main lobby is made through the hub, but a main lobby made by hand or a world setup edited later is not covered; GL44).
- Whether an endless game's `stop` hands back its display slots (Prison's rank and money stay shown after `stop`; B891).
- The catalogue's **Make this** cannot ask Prison's **Use MSM's mod…** question (it asks only the name); the mod form is made through **New mod from a starter…** (B892).
- A lazy `needsMod` for the catalogue: `App.tsx` does not pass it, as working it out builds every game starter's default bundle; right today because every default plays without mods (B893).
- Try it's main lobby visit logs "Part of …main_lobby/platform lies outside the test area": the lobby's building is not shown in Try it.
- Library search words: "one on one" and "choose a kit" (the Duels starter third and second) and "skyblock game" (the Skyblock flow third) wait with `needs` in `app/test/search/golden-queries.json` (B893).
- The AI prompt has 30 characters of headroom (110,270 of 110,300): the next addition needs a trim or a raise in ADR 0125 D7.
- From B883 and B890: a plugin API `GameRuleFacts` defaults field to replace the sim's `VANILLA_RULE_DEFAULTS`; the Structure Studio's own **Turn into a function** button (`CommandBlocksSection.tsx`) still writes the comment.
- From B882: practice players are not drawn in Try it's 3D view; the flag on its carrier and the tinted hill are drawn in the panel only.
- From B887: `game-model.ts`'s default island `minecraft:island` is not a real template.
- `packages/plugin-api/CLAUDE.md`'s version line still reads 1.33.0 (the package is 1.34.0).
- Batch 2's follow-ups still open: Hide and seek's 100-run tick measure (a longer warm-up), the person to talk to in Try it and a sim-parity scenario for a story, the builder in the Function editor and mc-26.4's tree in it, the search misses of batch 2, `@msm/ai` and the library's starters and art in first paint, the hub's other tabs held to the window's height, card pictures from `communityGameArtPng`, Map step 3 without a world setup, the victim's `entity_killed_player`, a parity test of **A player dies** by the void, `onExportPaperPlugin`.

## Status

Batch 1 accepted with findings (2026-12-03, close B739; briefs B720 to B738). Batch 2 accepted with findings (2026-12-04, close B749 part 4; briefs B740 to B749); its in-game checks are item 38 of `docs/HANDOFF.md` "Waiting on the user". Batch 3's amendment (D10 to D12) accepted with findings (2026-12-06, close B894; briefs B880 to B893; reserves B895 to B899 not run); its in-game checks are in `fixtures/sample-community-games/README.md` and `docs/HANDOFF.md` "Waiting on the user". D1 and D9 are the user's; D2 to D8 are vetoable defaults, and so are: Hide and seek marked "Plays without mods" on the spike's evidence; Lifesteal's kept-out time as server running time; the kill pair from the killer's advancement; practice players as a fourth kind of command actor; Make this into a new mod when the open mod already has a game; the lead card on Home. Batch 4 (redstone) stays in `docs/PLAN-game-studio.md`. The in-game and in-app checks are in `docs/HANDOFF.md` "Waiting on the user". Batch 2 started on 2026-12-03 after its spike (B740: K22 to K34, GL15 to GL26 above); its briefs B741 to B749 are in the plan's section 6b, and its new vetoable defaults are Hide and seek's mark "Plays without mods" (K31, the plan's question 1 answered by the evidence) and Build battle's pill "Plays without mods" with GL19 said in its Studio.
