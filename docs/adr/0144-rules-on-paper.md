# ADR 0144: Rules on Paper, and rules in the data pack

Drafted by the orchestrator on 2026-12-08 at commit `20789abb` (1.5.28 in CI), on the main session's word ("Next: Rules on Paper (B793)", HANDOFF State 2026-12-08, B1088). It takes ADR 0134's reserve **B793** and amends ADR 0134 (D4, D5, limit L7, the warning `export.paper.rules-not-run`) and ADR 0115 (D5, the function bridge). The plan was `docs/PLAN-rules-on-paper.md` (briefs B1096 to B1108, reserves B1109 to B1111), deleted at the close B1108 and folded into "Close (B1108)" below.

**Status: Accepted with findings (B1108, 2026-12-09).** Proposed 2026-12-08; amended from the spike B1096 and the user's answers (2026-12-09); accepted at the close with each decision's outcome as built, the spike's answers as found, the limits as found, the parity counts per column, budgets and findings F1 to F18 in "Close (B1108)" at the end. The spike's answers PR1 to PR16 and the decisions they changed are in "Amendment after the spike (B1096) and the user's answers" below the questions: D1 and D2 are host-dependent (Fabric stays on today's event and script routes; the function route and the Paper script host are only for Paper and data-pack outputs), D2's text is fixed to the 13 command forms of plugin API 1.43.0, D3 and D7 carry the host findings, D4 opens to hand-written scripts (B1109), D6 leaves a rule out with a warning instead of refusing, D8 and D9 gain the no-mod overlay, D10's budget is re-split, and the limits are amended. Where a decision below and the amendment disagree, the amendment holds. The vetoable defaults are listed at the end, with their state in the close.

## Context

- ADR 0134 made Paper a second host of a target. A Paper plugin carries a game's data pack, its commands and five games extras; Rules export with a sentence (`export.paper.rules-not-run`): the signal command `msm_signal_<ns>` is registered and logs each signal, but nothing acts on it (F5, L7). The spike's P15 sized Rules on Paper as "a Script API host over the API, about 60 members; one spike and two to three high briefs", with a cheaper first step: rules on the games triggers whose steps are all commands compiled straight into the bridge functions, which then work on any server with no plugin at all.
- Rules today (ADRs 0082, 0115, 0132 B729, 0142 B1008: 69 triggers, 70 steps, 27 conditions, 17 values) compile at lowering time, the same for every host, by `@msm/plugin-rules`' expander into one of two routes: **plain** (format actions in a generated event on the subject's definition, run by `msm_runtime`) or **script** (a generated TypeScript script `msm/<ns>/script/rules/<book>.ts`, transpiled to ES5 and run by the Fabric runtime's Rhino through the Script API). The six games triggers (`area_entered`, `area_left`, `timer_ended`, `one_block_broken`, `game_started`, `game_ended`) reach the script through the function bridge: the games kinds' hook tags run a function whose one line sends `/msm_signal_<ns> <word>`, and the Script API `command` event fires the rules.
- What a Paper plugin can carry is settled by ADR 0134 D4: everything on the `msm` layer but commands and the games' Paper settings is refused by name (`export.paper.fabric-only`). So any rule whose subject is a project block, item, mob, effect, key bind or vehicle is already refused through its subject.
- The Script API is version 1.9 with several hundred members, most of them about things only the Fabric runtime carries (blocks, mobs, vehicles, containers, the screen, the HUD). The Rules compiler emits a small, fixed part of it.
- The vanilla packs and **Export as a Map…** carry no rules today (`rules.needs-jar`), though a game made for them "plays without mods".

## Decision

### D1. Three routes, one compiler, every host

*Amended 2026-12-09 (A1, A2): the route depends on the host; Fabric never takes the function route.*

A rule compiles to exactly one of three routes, chosen by the compiler from the rule alone (plus the rules sharing its hook), the same for every target and every host, as today:

| Route | What it is | Runs on Fabric | Runs on Paper | Runs in a vanilla data pack or a Map |
|---|---|---|---|---|
| **event** (today's plain) | format actions in an event on a project thing's definition | yes | no: the thing itself is refused (ADR 0134 D4), except a command's event (D5) | no |
| **function** (new, D2) | a data pack function in the games kind's hook tag, vanilla commands only | yes | yes, with or without the plugin | yes |
| **script** | the generated script, run by a Script API host | yes | yes, by the Paper runtime's script host (D3) | no |

`@msm/plugin-rules` exports one pure function, `ruleRoutes(books, elements, target)`, that says for each enabled rule its route, whether it runs on Paper, and in plain words why not. The lowering, the Paper sidecar (D8), the export card and the Rule book Studio all use it, so they never disagree.

### D2. The function route: rules on the games triggers made of commands

*Amended 2026-12-09 (A1, A4, A9): for Paper and data-pack outputs only; the "player's name" piece dropped; the forms as B1098 measured them; four player triggers join (B1110).*

A rule is compiled to a function when **all** of these hold, and otherwise keeps today's route:

1. its trigger is one of the six bridge triggers;
2. every step, condition and value it uses (nested ones included) is in the function table below;
3. it uses no counter (counters are the script's storage, `msm.storage`: two routes would keep two copies), no `wait` (a scheduled function loses its player) and no `stop_*` step;
4. **every other enabled rule on the same hook** (the same subject, trigger and, for a one block, phase) also meets 1 to 3. One hook has one route, as one subject and trigger has one route today ("every rule sharing its subject and trigger compiles to a generated script"), so the rules on it run in book order on every host.

The compiled function is `<book ns>:msm_rules/run/<book path>/<hook>/<rule key>` (layer `datapack`, `language: 'mcfunction'`), listed in the games kind's hook tag in rule order as an optional entry (`merge: 'tag'`, as the bridge's signal function is today); the hook's signal function and the signal word are then not written for that hook. A hook whose rules need the script keeps today's signal function. A project with no script-routed rule on any hook writes no signal command at all.

Command text comes only from `TargetFacts.commands.forms` (plugin API 1.22.0 and later); forms the route needs and the target lacks are added by plugin API **1.43.0** (D12). The function table (B1097 pins it in the catalogue as `functionRoute: true` on each entry and a test; the spike may move an entry to the script route, never the other way without the orchestrator):

- **Steps (49):** `give_item`, `take_item`, `hurt`, `give_experience`, `set_game_mode`, `teleport` (to here, an offset, a player), `show_message`, `show_title`, `show_action_bar`, `give_effect`, `remove_effect`, `open_dialog`, `give_loot`, `join_team`, `leave_team`, `set_score`, `add_to_score`, `start_timer`, `stop_timer`, `set_most_hearts`, `add_most_hearts`, `give_kit`, `take_out_of_game`, `start_game`, `end_game`, `reset_area`, `set_spawn_point`, `set_world_spawn`, `set_world_border`, `place_block`, `remove_block`, `spawn_mob`, `drop_item`, `set_weather`, `set_game_rule`, `run_function`, `run_command`, `drop_loot`, `place_structure`, `play_sound`, `spawn_particles`, `set_on_fire`, `ride`, `dismount`, `show_boss_bar`, `if`, `repeat`, `for_each_player`, `pick_random` (by `random value` into a score of the namespace's own objective `<ns>.msm_rules`).
- **Script only (21):** `heal`, `feed`, `launch`, `add_to_stat`, `explode`, `remove_mob`, `wait`, `set_counter`, `add_to_counter`, `take_from_counter`, `stop_normal_action`, `stop_placing`, `stop_explosion`, `keep_blocks_safe`, `show_hud`, `hide_hud`, `set_hud`, `play_animation`, `set_variant`, `play_block_animation`, `light_portal`; and `teleport` to `player_looking` (a shape of a function step).
- **Conditions (18 by function):** `player_sneaking`, `player_in_creative`, `player_holding`, `player_has_item`, `player_level`, `chance`, `is_day`, `is_night`, `is_raining`, `is_thundering`, `block_is`, `is_riding`, `dimension_is`, `in_area`, `on_team`, `score_at_least`, `timer_running`, `only_one_left`. Script only: `player_health`, `player_food`, `mob_is`, `mob_variant`, `is_facing`, `caused_by`, `game_rule`, `stat_at_least`, `counter`. (`mob_is` and `caused_by` never occur on a bridge trigger.)
- **Values:** literal numbers and texts everywhere; in a text, the pieces `score`, `timer_left` and the player's name (score and selector components). Every other value is script only.
- **Places and who:** places `here` and `offset`; who `player`, `every_player` and `players_nearby`.

This route runs on Fabric too: one behaviour everywhere, fewer moving parts (no signal round trip), and the rule now plays in a vanilla data pack and a Map. The spike's PR5 and PR6 measure that the Fabric parity of `fixtures/sample-game-modes` (its arena rules) and every existing test stay green with the route; **after the spike** a measured difference either moves the offending entries to script only or, if it is the route itself, drops D2 to Paper-only behaviour through the sidecar (named in the fold).

### D3. The Paper runtime runs the Rules' generated scripts

*Amended 2026-12-09 (A6): the host's rules from PR1 to PR4, PR7, PR8 and PR10 to PR15; it runs the Paper scripts of A2.*

`engine-paper` gains a script host (`dev.mcsupermods.paper.scripts`) on **Rhino 1.9.2**, the version the Fabric runtime nests (one copy of the version: `engine-paper/gradle.properties` `rhino_version`, equal to `engine-mod`'s, checked by a test). It runs the jar's `msm/<ns>/script/rules/<book>.js` (transpiled as for the content jar, ADR 0031 D2) with the same sandbox, timeout and `require` rules as `msm_runtime`, written against Paper's published API only (ADR 0134 D3 holds: the build's `checkPaperApiOnly` still refuses a server-internal import).

- **The Rules profile.** The host implements exactly the Script API members the Rules compiler can emit, no more: `packages/plugins/rules/api/rules-script-profile.json`, generated by a rules test that compiles every catalogue entry in every allowed shape and records each global, member and event the output names (`UPDATE_GOLDENS=1` rewrites it; a compiler change that emits a new member fails the test until the profile and the Paper host both have it). `engine-paper`'s `RulesProfileContractTest` reads the file by its path (as `games/` reads the games golden) and fails for a member without an implementation. A script that names a member outside the profile fails at load with one `[msm_paper]` error line naming the member and the book; never silently.
- **Events.** The 23 Script API events the 32 Paper triggers (D6) use, each mapped to a Paper event or tick (PR1 measures timing against Fabric and fixes each row): `player.join` (join), `player.leave` (quit), `player.respawn` (post-respawn), `entity.death` (entity and player death), `player.chat` (chat, PR2), `player.changeDimension` (changed world), `player.tick` (a tick task per online player; also `player_mounted` and `player_dismounted`, as on Fabric), `item.crafted`, `item.picked_up`, `player.ate` (item consume, food only), `player.slept`, `player.woke`, `player.advancement` (advancement done), `command` (the runtime's own command runs: the signal command, and a project command's event, D5), `server.started` (server load), `server.tick`, `world.explosion` (entity and block explosion), `block.interact`, `block.break`, `block.place`, `item.use`, `entity.hurt`, `entity.interact`.
- **Storage.** `msm.storage` (counters for players, mobs and the world) lives in Paper's persistent data containers under the plugin's key; it survives restarts. Counters are not carried between a Fabric world and a Paper world.
- **Load report.** `[msm_paper] <mod>: pack on, <n> commands, <n> signals, <n> rule scripts` (the last part only when there is one), again after `/minecraft:reload`.

### D4. Hand-written scripts stay refused on Paper

*Amended 2026-12-09 (A8): on the user's word, B1109 lets a hand-written script through when it uses only what the Paper host has.*

A project's own `msm:script` elements are refused for Paper by name, as today (`export.paper.fabric-only`, "The script <id> needs MSM's Fabric mod"). Reasons: most of Script API 1.9 is about things a Paper plugin cannot carry; a host with only the Rules profile would let a hand-written script load and then fail at its first unsupported call in front of players; and the typings the Script Studio checks against describe the whole API. Reserve **B1109** would let a hand-written script through when it type-checks against a Paper typings file generated from the profile (then a larger profile), on the user's word. "Copy as my own script" on a rule book says, under More options, that the copy needs MSM's mod on Fabric.

### D5. A project command's event runs on Paper

A `command_used` rule compiles, as today, into the command definition's event (plain) or its `run_script` (script). The Paper runtime runs a command's event: its actions limited to those `plain.ts` can write for the command trigger (`give_item`, `heal`, `damage`, `launch`, `apply_effect`, `run_function`, `run_script`, `open_dialog`, `play_sound`, `spawn_particle`, `explode`, `set_block_state`; B1097 lists them from the catalogue, PR9 checks them), with self and `other` as on Fabric (the source entity; none for the console and command blocks). A command whose event holds another action stays refused by name. The index (`msm/paper/index.json`) goes to **format 2**:

- a command's `runs` may be `{ "event": { "id": "<event id>", "actions": [ ... ] } }` beside `{ "function" }` and `{ "signal" }` (the actions copied from the definition's `events`, unchanged);
- a top-level `"scripts": ["msm/<ns>/script/rules/<book>.js", ...]` in path order (absent when none);
- format 1 files still read (no `scripts`, no `event`).

The shared fixture stays one file in two copies (`engine-paper/src/test/resources/index-sample.json`, `packages/exporters/test/fixtures/paper/index-sample.json`, tied by `paper-plugin.test.ts`), grown with one event command and one script.

### D6. What runs on Paper, and what stays refused

*Amended 2026-12-09 (A5): a rule that cannot run on Paper is left out with a warning, not refused; things stay refused as ADR 0134 D4 says.*

By the catalogue (B1097 pins every row as `paper: true | false` with its reason; the counts are the decision):

- **Triggers, 32 of 69 run:** the 15 player triggers (`player_joined`, `player_left`, `player_respawned`, `player_died`, `player_chatted`, `player_changed_dimension`, `player_every`, `player_mounted`, `player_dismounted`, `player_crafted`, `player_picked_up`, `player_ate`, `player_slept`, `player_woke`, `player_advancement`), `command_used`, the 6 games triggers, the 3 world triggers (`world_started`, `world_every`, `explosion`) and the 7 `any_` triggers with no subject or a vanilla one (a project subject is refused through its element). **37 stay with MSM's mod**: the block, container, machine and portal triggers (13), item and thrown triggers (7), mob triggers (6), effect triggers (3), key triggers (3) and vehicle triggers (5), every one on a project thing only the Fabric runtime carries, or on the player's own client.
- **Steps, 63 of 70 run;** 7 stay: `show_hud`, `hide_hud`, `set_hud` (the HUD is the client's), `play_animation`, `set_variant` (a project mob's), `play_block_animation` (a project block's display), `light_portal` (a project portal).
- **Conditions, 26 of 27;** `mob_variant` stays (a project mob's variants).
- **Values, 14 of 17;** `vehicle_fuel`, `vehicle_damage` and `vehicle_ammo` stay.

Almost every rule that cannot run on Paper names a thing that is already refused, and the refusal names that thing. A rule that would still not run (a step or value from the lists above on a trigger that runs, for example `play_animation` on `any_mob_used` with a vanilla mob) is refused by the new error **`export.paper.rule-needs-mod`**, one per rule, naming the rule by its sentence and the part by its words ("When a player uses any mob: play an animation. Playing an animation needs MSM's Fabric mod."). The warning `export.paper.rules-not-run` is **retired** (the code is removed from `ExportProblemCodes`, the app's words and the AI prompt in the same briefs) and replaced by the info **`export.paper.rules-run`**: "<n> rules run on your server: <m> as data pack functions, <k> by the plugin."

### D7. Rhino goes only into jars that need it

*Amended 2026-12-09 (A7): Rhino adds 1,675,165 bytes and carries no licence file; MSM vendors the MPL-2.0 text.*

The exporter puts Rhino's classes and `META-INF/licenses/rhino-LICENSE.txt` (MPL-2.0, ADR 0134 D9 and P17) into a plugin jar only when it carries a rule script; a jar without one stays as small as today. The app stages Rhino as `runtime/rhino-<version>.jar` (from `engine-paper`'s build, never a name beginning `msm_runtime` or `msm_paper`) and hands its bytes to the exporter through a new host function `loadRhinoJar` (`export.paper.rhino-missing` when absent and needed); scripts are transpiled through the host's `transpileScript` as for the content jar (`export.transpiler-missing`). Rhino is not relocated: Paper gives each plugin its own class loader (P6). **After the spike:** if PR3 finds two plugins with Rhino clash, the exporter relocates by renaming entries (no shadow plugin); Paper's library loader (downloading Rhino on the server) is not used, because it needs the server to reach a repository and ADR 0134's answers allow only PaperMC's service and Mojang.

### D8. The sidecar: what each rule does on Paper, beside the pack

*Amended 2026-12-09 (A2, A3): the sidecar gives a route per host and the hooks the overlay rewrites.*

For every rule book with at least one enabled rule, the rules lowering writes `msm/<book ns>/paper/rules/<book path>.json` on the `msm` layer: a Paper-only file by ADR 0134 D10 (`isPaperOnlyFile` covers `msm/<ns>/paper/`), so the Fabric jar, the eject, the packs and Play leave it out and the data pack's bytes do not change. Format 1, sorted keys, 2-space:

```json
{
  "format": 1,
  "rules": [
    { "key": "welcome", "paper": true, "route": "script", "sentence": "When a player joins: show the title Welcome." },
    { "key": "glow", "needs": "Playing an animation needs MSM's Fabric mod.", "paper": false, "route": "script", "sentence": "When a player uses any mob: play an animation." }
  ]
}
```

`route` is `event`, `function` or `script`; `needs` is present only when `paper` is false. The Paper exporter reads only these files to build its rules lines and refusals (exporters cannot import a plugin); the Paper runtime does not read them.

### D9. Vanilla packs and Maps carry function-routed rules

*Amended 2026-12-09 (A2): through the no-mod overlay, applied by the data pack exporter.*

Function-routed rules are ordinary data pack files, so the vanilla data pack, the combined export and **Export as a Map…** carry them and they play without mods. The note `rules.needs-jar` narrows to books with a rule on another route and says how many ("2 of your 5 rules need MSM's Fabric mod; the other 3 play from the data pack."). The games kinds' hook tags were already safe in vanilla packs (optional entries); a hook with a signal function keeps today's behaviour there (the function fails to load, the tag still loads).

### D10. Everything visible live

*Amended 2026-12-09 (A10): the budget re-split from the first paint measured at the fold.*

Rules on Paper add no kind; their live views are:

- the card **What your server gets** (the export's live view, checked again 300 ms after each edit while open) gains **Your rules**: each enabled rule by its sentence with "Runs on your server", "Plays from the data pack, even without the plugin" (function route) or the reason it cannot, and the counts of `export.paper.rules-run`;
- the **Test and share** row's pill keeps "Works on Paper servers." or names the first rule that cannot run;
- the Rule book Studio's **What this becomes** (per rule) gains two lines under **More options**: "On a Paper server: …" and "In a data pack or a Map: …", from `ruleRoutes`;
- `docs/LIVE-VIEW-AUDIT.md` is unchanged (no new kind).

All of it in lazy chunks (the export dialog's, the Rule book Studio's, the hub tab's). The batch's first-paint ceiling is **5,676,364 bytes** (B1088's 5,674,364 plus 2,000; at most 500 bytes a brief, the plugin API facts brief at most 1,000); the renderer total stays at least 150 KB under its 20.8 MB stop line.

### D11. Parity on Paper, measured against Fabric

*Amended 2026-12-09 (A11): the `fabric` column runs today's routes; PR4's order scenario and B1110's triggers added.*

A new fixture **`fixtures/sample-rules-paper`** (namespace `msm_sample_rules_paper`; no thing only Fabric carries, so it exports for Paper with nothing above info): a small arena game (a game, a team, an objective, a timer, an area, a one block, a kit), two project commands (one with a plain event, one with a script) and rule books covering the 32 Paper triggers, the function route on every games trigger, and every step, condition and value that runs on Paper at least once. One scenario file, `fixtures/sample-rules-paper/scenarios.json` (format 1: set-up commands, stand-in actions, waits in ticks, expected reads), is read by both sides:

- **Fabric:** `SampleRulesPaperParityTest` in `engine-mod/parity` over the content jar (both targets) and, for the function-routed scenarios, over the vanilla data pack (the "data pack" column, 26.3);
- **Paper:** `tools/run-paper-server/checks/sample-rules-paper.ts` with stand-in players over the exported plugin on Paper 26.3 build 273, and the function-routed scenarios again with `--datapack`.

Exit: every scenario green in every column it belongs to, or named in the fixture's README with its measured cause (as `NOT_MATCHED` lists elsewhere); `fixtures/sample-game-modes` keeps 64 of 64 on Paper and 7 of 7 on Fabric, now with its arena rules acting. The Paper job of `.github/workflows/engine-paper.yml` runs the new suite.

### D12. Facts and API versions

*Amended 2026-12-09 (A4): plugin API 1.43.0 shipped thirteen forms (B1098).*

- **Plugin API 1.43.0** (additive, `@experimental` on the new names): the `CommandFormName`s the function route needs and the targets lack (B1098 counts them; expected about nine: `damage`, `xp_add_points`, `xp_add_levels`, `weather`, `weather_for`, `playsound`, `particle`, `ride_mount`, `ride_dismount`; verify at implementation), with their text on both targets from the vendored command tree.
- **Script API stays 1.9**: no member is added or changed; the Paper host implements a profile of it.
- No new kind (130). Paper facts stay `PaperFacts { api, apiVersion, minBuild, sha256 }`; mc-26.4 still has no Paper (ADR 0134 D1, B795).

### D13. Cost

The Paper host's own time for a fixture's every-tick rules with 16 stand-ins: at most 1 ms a tick on average (ADR 0132 K19's bar, measured by the host's own timer and logged at disable, as `BlockProtection` logs its checks). Function-routed rules add only their commands to a hook.

### D14. What does not change

ADR 0134 D8 (Paper and its descendants; not Spigot, not Folia), D9 (Paper fetched, never bundled; builds pinned), D10 (the games' Paper settings) and the five extras; the Fabric runtime's Script API and its parity; the Rule book format (`rules.mcdoc`, format 1); Try it, which runs rules by the book's own meaning and is unchanged by the route.

## The spike's questions (PR1 to PR16, B1096)

Measured on Paper 26.3 build 273 with a throwaway plugin and `tools/run-paper-server`'s stand-ins, and on Fabric 26.3 with the parity mod; evidence in `docs/reference/spikes/b1096/`.

| # | Question |
|---|---|
| PR1 | For each of D3's 23 events: the Paper event (or tick) that matches the Fabric runtime's, when it fires relative to the effect (before or after the block is gone, the item eaten, the player moved), what the script can read then, and whether cancelling works the same. One row each, with a trace on both hosts. |
| PR2 | `player.chat` on Paper's asynchronous chat event: can a rule run on the main thread and still stop the message (cancel inside the asynchronous handler from a decision made earlier), or does it run a tick later and never stop it? |
| PR3 | Rhino 1.9.2 inside a Paper plugin: loads under the plugin class loader, runs the sandbox and timeout as `msm_runtime` sets them, two plugins each with their own Rhino kept apart, the jar's added size; whether Rhino's `ClassShutter`/sandbox needs any API Paper lacks. |
| PR4 | Commands from a script on Paper: `dispatchCommand` from inside a command (the signal command's event) runs after the outer command (P9); measure the order a script's steps' commands take effect against Fabric for a rule mixing API calls and commands, and fix the host's rule (for example: rules fired by a signal run at the end of the tick). |
| PR5 | The function route on Fabric: `fixtures/sample-game-modes`' arena rules compiled to functions; its 7 parity tests green, and the timing of a hook-run function against today's signal and script on the same tick. |
| PR6 | The function route in a vanilla data pack: the functions load on a vanilla 26.3 and 26.4 server and on Paper with no plugin; the hook tags load. |
| PR7 | The Rules profile: every member the compiler emits (from B1097's first profile) with its Paper API call, and the members with no exact API (item counts taken from an inventory, food and saturation together, adding to a statistic when Paper's `setStatistic` sets, `breakBlock` with and without drops and its sound, `explode` with fire and without block damage, `raycast`, particles with count, spread and speed, boss bars by key, dialogs by id) with the chosen way. |
| PR8 | `msm.storage` in persistent data containers: per player, per mob, per world; kept over a restart; the size and type rules of the Fabric store. |
| PR9 | A command's event on Paper: each action `plain.ts` can write for the command trigger, with self and `other`, from a player, the console and a command block. |
| PR10 | Text: the script's text values (strings and JSON text components as `sendMessage`, `showTitle` and `showActionBar` take them on Fabric) on Paper's text API, colours and translations included. |
| PR11 | Senders: what a rule's `run_command` and `say` show on Paper (ADR 0134 F5's `[FeedbackForwardingSender]`), run as a player and as the world. |
| PR12 | Cost: the fixture draft's every-tick rules with 16 stand-ins, the host's time a tick. |
| PR13 | Reload: scripts and listeners after `/minecraft:reload` (the pack is found again, P5) and after a plugin reload tool: listeners not doubled, timers kept or restarted as on Fabric. |
| PR14 | Players and mobs leaving: a rule waiting (`wait`) on a player who quits, on a mob unloaded with its chunk; the checks the Fabric host does (`playerGone`, `mobDead`) on Paper. |
| PR15 | Boss bars made by rules (`rules_<bar>`) on Paper: kept over a restart or remade, and shown to joining players as on Fabric. |
| PR16 | The jar: a plugin with scripts and Rhino loads with no warning on build 273; the licence files are where ADR 0134 D9 puts them. |

## Amendment after the spike (B1096) and the user's answers

2026-12-09, the orchestrator, at commit `5c59434f`, from `docs/reference/spikes/b1096/README.md` (PR1 to PR16 measured on Paper 26.3 build 273, PR6 also on vanilla 26.3 and 26.4-snapshot-7), the reports of B1097 and B1098 (DEVLOG 2026-12-08), the user's direction of 2026-12-08 ("for now use paper for whatever fabric cant do") and the user's answers to the plan's three questions (2026-12-08, "do all the recommended"). A1 to A12 change the decisions above where they say so; the rest stands.

### The spike's answers (PR1 to PR16)

| # | Verdict | Answer as measured |
|---|---|---|
| PR1 | go with changes | All 23 events have a Paper event or tick at the same moment as Fabric's, and cancelling acts where Fabric's does, but eight rows differ: `block.place` (the block is already in the world on Paper), `item.use` (Paper also fires for an item used on a block: the host fires only for `RIGHT_CLICK_AIR` and for `RIGHT_CLICK_BLOCK` with a non-block item, and cancels with `setUseItemInHand(DENY)` / `setUseInteractedBlock(DENY)`, never `setCancelled`), `player.chat` (PR2), `item.crafted` (before the result reaches the cursor, once a shift-click, grid and table only), `item.picked_up` (a cancelled pickup fires again every tick: `ignoreCancelled = true`), `player.advancement` (fires for every recipe advancement too: `<ns>:recipes/…` skipped), `world.explosion` (three Paper events; an explosion that breaks no block fires none), and mounting (kept on `player.tick` as on Fabric). Priorities: cancellable events at HIGH with `ignoreCancelled`, report-only at MONITOR with `ignoreCancelled`. `results/event-map.json` is the table the host is built from. |
| PR2 | go with a change | `AsyncChatEvent` waits for the rule on the main thread through `callSyncMethod(…).get(timeout)`: the rule runs at the message and can stop it; the chat thread waits about one tick (41 to 49 ms); on a timeout (2 s) or while the server stops the message passes and the rule is skipped, logged once. RP5 is dropped. |
| PR3 | go with a change | Rhino 1.9.2 loads under the plugin class loader; two plugins with their own unrelocated Rhino are kept apart; the sandbox, class shutter and 2000 ms budget hold. `RegExp` is undefined under Paper's plugin loader until `ScriptRuntime.setRegExpProxy(cx, new RegExpImpl())` is set in the context factory's `makeContext()`. A top-level `var` in a sealed shared scope fails: one scope a script over the sealed shared scope, as `msm_runtime` does. |
| PR4 | go with a rule | In a rule fired by the signal or by a command's event, an API step acts at once and a command step once the rule returns, in their own order, before the function's next line; no extra deferral in the host (RP6). Fabric's order not run (B1105 measures it). |
| PR5 | not measured, by decision | Fabric keeps today's routes (A1). |
| PR6 | go | The function route's data pack (a hand-made copy of `sample-game-modes`') loads and runs every hook on Paper 26.3 with no plugin, vanilla 26.3 and vanilla 26.4-snapshot-7. No function-table entry moves. |
| PR7 | go with changes | 158 members: 124 exact, 12 with a stated difference, 22 only through rules that need the mod. Items taken across stacks with `removeItemAnySlot`; saturation clamped by the host (Paper does not); `incrementStatistic` adds, but a project statistic (`msm:stat`) has no Bukkit statistic; `breakBlock` without drops is particles, the block's sound and air; `explode` honours fire and block damage; `raycast` by `World.rayTrace`; particles one to one (dust through `DustOptions`); dialogs from the `DIALOG` registry; game rules read from the overworld and set on every world. `results/member-map.json` is the table. |
| PR8 | go with a change | Persistent data containers keep values over a restart, but a string over 65,535 bytes is lost at save: each value is UTF-8 JSON in a `BYTE_ARRAY`, and the host checks Fabric's limits itself (key 64 characters, 16 KiB an entity or player, 1 MiB the world). |
| PR9 | go | All twelve command-event actions, with `self` and `other` as on Fabric; from the console and a command block `self` is none, the five actions on an entity are skipped and the other seven act at the source's place. |
| PR10 | go | Text as `Component.text(string)`, as Fabric's `Component.literal`; the host never parses or builds components. |
| PR11 | go with a note | The world's commands run as the console (`[Server]`), an entity's as `execute as <uuid> at @s run …` from the console, never through `Bukkit.createCommandSender` (`[FeedbackForwardingSender]`). The console's answers go to the server log; whether operators see them in game is B1106's check. |
| PR12 | go | 0.58 to 0.66 ms a tick on average with 16 stand-ins (a hand-written rule matching a compiled `player_every`); B1106 measures the real host. |
| PR13 | go | `/minecraft:reload` keeps listeners single and calls the `COMMANDS` handler again; Paper refuses a plugin reload outright, so there is none to handle. |
| PR14 | go | Entities held by id; `isAlive = isValid() && !isDead()` reads a player who quit and a mob unloaded or killed as gone. |
| PR15 | go | Boss bars by `NamespacedKey(<plugin>, "rules_<bar>")` are kept with the world and shown to a joining player. |
| PR16 | go with a change | A plugin with Rhino merged loads on build 273 with no warning; Rhino's jar carries no licence file, so MSM vendors the MPL-2.0 text; Rhino's `META-INF/MANIFEST.MF` and `module-info.class` are left out. Rhino adds **1,675,165 bytes** to a plugin jar (`rhino-1.9.2.jar` is 1,677,086 bytes). |

Not measured, and left to the briefs: Fabric's PR1 column and PR4 order (B1105), a real client's packet pair for `item.use` (B1106's scenarios), priorities against other plugins, a wait pending over `/minecraft:reload`, operators seeing console answers (B1106), the cost of the compiler's own scripts with the full host (B1106).

### A1. Routes by host (amends D1 and D2)

The user's direction ("for now use paper for whatever fabric cant do") makes the route depend on the host. `ruleRoutes(books, elements, target, host)` with `RuleHost = 'fabric' | 'paper' | 'vanilla'` (as B1097 shipped it) is the one answer for the lowering, the sidecar, the exporters, the card and the Rule book Studio:

| Host | event | function | script | left out |
|---|---|---|---|---|
| **fabric** (content jar, eject, Play, Try it) | today's plain route | never | today's script route, the bridge triggers through the signal | never (as today) |
| **paper** | only a project command's event (D5) | where D2's four conditions hold, condition 4 counting only the hook's rules that run on Paper | otherwise | a rule whose catalogue entry or shape says `paper: { needs }` (A5) |
| **vanilla** (data pack, combined, Map) | never | where D2 holds | never | every other rule (`rules.needs-jar`, D9) |

Fabric's output is unchanged by construction: every content jar's recorded SHA-256 (`packages/exporters/test/fixtures/<target>/*-jar.sha256`) and every Java eject golden stay as they are; `fixtures/sample-game-modes` keeps 7 of 7 on Fabric with today's signal and script. Vetoable default 1 is vetoed by the user.

### A2. One lowering and a no-mod overlay (the B1099 decision)

The spike left open two lowerings or the sidecar choosing per host. **We keep one host-agnostic lowering** (`lower(element, target)`, no plugin API change) and write what Paper and data packs need beside Fabric's files, on the `msm` layer under `msm/<ns>/paper/rules/`, which `isPaperOnlyFile` already keeps out of the Fabric jar, the eject and Play (ADR 0134 D10), and which the vanilla exporters do not carry unless they apply it:

- the sidecar `msm/<ns>/paper/rules/<book path>.json` (A3);
- the function route's data pack files under `msm/<ns>/paper/rules/datapack/<data pack path>`: each is the data pack file at the path after `datapack/`, chiefly the run functions `data/<ns>/function/msm_rules/run/<book path>/<hook>/<rule key>.mcfunction` (`language: 'mcfunction'`, checked by the export validation gate like any function), and, only when `pick_random` or B1110's triggers need them, the load and tick functions with their `minecraft:load` and `minecraft:tick` tag entries (`merge: 'tag'`);
- the **Paper script** `msm/<ns>/paper/rules/script/<book path>.ts` (`language: 'typescript'`): the book's rules whose Paper route is script, compiled by the same compiler from the same catalogue; written whenever the book has one, even when it equals Fabric's. Fabric's `msm/<ns>/script/rules/<book path>.ts` is unchanged.

The exporters apply the overlay through one helper, `applyNoModRules(files)` in `@msm/exporters` (`src/rules-overlay.ts`), used by the Paper exporter and the vanilla data pack exporter (the data pack, the combined export and **Export as a Map…**): it adds the overlay's data pack files to the `datapack` layer, replaces in each hook tag the sidecar names the signal function's entry by that hook's run functions (optional entries, in rule order), and drops each signal function no tag names any more. The Paper exporter carries the Paper scripts, transpiled, at `msm/<ns>/script/rules/<book path>.js` in the jar in place of Fabric's rule scripts, and leaves out the signal command when no carried function sends a signal. Why: Fabric stays byte-identical without a host in the plugin API; one compiler and one catalogue; the overlay is ordinary output, checked by the same gate.

### A3. The sidecar (amends D8)

`msm/<ns>/paper/rules/<book path>.json`, format 1 (never shipped before, so still 1), sorted keys, 2-space, written for every book with at least one enabled rule:

```json
{
  "format": 1,
  "hooks": [
    { "functions": ["ns:msm_rules/run/arena/area_entered/join_red"], "signal": "ns:msm_rules/signal/area/arena/entered", "tag": "ns:arena/entered" }
  ],
  "rules": [
    { "datapack": "function", "fabric": "script", "key": "join_red", "paper": "function", "sentence": "When a player enters the arena: join team Red." },
    { "datapack": "left_out", "fabric": "script", "key": "glow", "needs": "Playing an animation needs MSM's Fabric mod.", "paper": "left_out", "sentence": "When a player uses any mob: play an animation." }
  ]
}
```

Each of `fabric`, `paper` and `datapack` is `event`, `function`, `script` or `left_out`; `needs` is present when `paper` or `datapack` is `left_out` and names the first part that cannot run (catalogue order, as B1097 decided); `hooks` lists only function-routed hooks (`tag` and `signal` as resource ids). The Paper and data pack exporters read only these files and the overlay; the Paper runtime reads none of them.

### A4. The function route's text (amends D2 and D12)

- **Thirteen forms**, not nine: plugin API **1.43.0** (B1098) added `damage`, `xp_add_points`, `xp_add_levels`, `weather`, `weather_for`, `playsound`, `particle`, `ride_mount`, `ride_dismount`, `setblock_destroy` (`remove_block` with drops), `if_block_run` (`block_is` in the running dimension), `if_predicate_run` and `unless_predicate_run` (inline chance, weather and time predicates, and a condition's "not"), named together as `FunctionRouteCommandFormName`, with the same text on both targets. Command text comes only from `TargetFacts.commands.forms`.
- An inline predicate is keyed by **`type`** (not `condition`), and `minecraft:time_check` names its clock (`clock: "minecraft:overworld"`); the offline function checker refuses either line otherwise (`is_day`, `is_night`, `chance`, the weather conditions).
- `damage` and `ride` take a single entity: for several (`every_player`, `players_nearby`) the step is written through `as_run` with `@s`.
- **Values:** the "player's name" text piece is **dropped**: rule book format 1 has no reading for it (B1097). On the function route a text may hold literal text and the pieces `score` and `timer_left` only.
- **No table entry moved** (PR6 ran every command kind on Paper and vanilla): 49 steps, 18 conditions, places `here` and `offset`, who `player`, `every_player`, `players_nearby`.
- **The compiler gap** (B1097): `mob_is` and `is_riding` with "every player nearby" pass the check and the generated script names an actor the trigger lacks (`other` or `player`). The check refuses any condition whose actor the trigger lacks, with a plain sentence on the rule (one new `rules.*` compile code), on every host; B1097's profile test then drops its skip. Fixed in B1099.
- **Project statistics:** `add_to_stat` and `stat_at_least` on a project `msm:stat` are `paper: { needs }` by shape (no Bukkit statistic, PR7); vanilla statistics run. `ruleRoutes` applies the shape rule in `src/hosts.ts`.

### A5. A rule that cannot run is left out with a warning (amends D6; the user's answer 3)

`export.paper.rule-needs-mod` is a **warning**, one a rule left out ("When a player uses any mob: play an animation. Playing an animation needs MSM's Fabric mod. It is left out on your server."): the rule is in neither the Paper script nor the overlay, the export goes ahead, and **What your server gets** names it. Things stay refused as ADR 0134 D4 says (a project block, item, mob, effect, key bind or vehicle; a hand-written script that does not pass A8; a command whose event holds an action outside D5's list): a rule on such a subject is refused through its subject, not by this warning. `export.paper.rules-run` (info) counts the rest; `export.paper.rules-not-run` is retired as D6 says. The vanilla packs keep `rules.needs-jar` as D9 narrows it. Vetoable default 4 is vetoed by the user.

### A6. The Paper host's rules (amends D3)

The host (B1100, B1101) is built from `results/event-map.json` and `results/member-map.json`, and also: `setRegExpProxy` in `makeContext`; one scope a script over the sealed shared scope; storage as UTF-8 JSON in a `BYTE_ARRAY` with Fabric's limits checked by the host; `player.chat` on the main thread through `callSyncMethod` with a 2 s timeout; `item.use` and `block.interact` cancelled with `setUseItemInHand` and `setUseInteractedBlock`; recipe advancements skipped; pickups with `ignoreCancelled`; cancellable events at HIGH and report-only events at MONITOR, both `ignoreCancelled`; text as `Component.text`; `setFood` clamping saturation; `breakBlock` without drops as particles, the block's sound and air; `isAlive = isValid() && !isDead()`; the world's commands as the console and an entity's as `execute as <uuid> at @s run …` from the console; no extra deferral of a signal's rule (PR4); commands registered again on each `COMMANDS` call and no plugin reload; the cost timer over the tick handlers, logged at disable. It loads the Paper scripts of A2 (index `scripts`).

### A7. Rhino (amends D7)

Rhino 1.9.2 adds 1,675,165 bytes to a jar that carries a rule script. Its jar has no licence file: `engine-paper` vendors the MPL-2.0 text and its build writes the staged `rhino-<version>.jar` as Rhino's classes without `META-INF/MANIFEST.MF` and `module-info.class`, plus `META-INF/licenses/rhino-LICENSE.txt`; the exporter copies that jar's entries as they are. Not relocated (PR3); Paper's library loader is not used.

### A8. Hand-written scripts on Paper (amends D4; the user's answer 1, B1109)

A project's own `msm:script` may go into a Paper plugin when every Script API global, member and event it names is in the Paper typings: `msm-runtime-paper.d.ts`, generated from `rules-script-profile.json` over the Script API typings (what the Paper host implements, nothing more). The app checks a script against it with its TypeScript worker and hands the exporter `checkPaperScript`; a script that passes is carried (transpiled, listed in the index's `scripts`), one that does not stays refused by name with the first member it names ("The script <id> uses <member>, which needs MSM's Fabric mod."), and without `checkPaperScript` every hand-written script stays refused as today. The Script Studio says under **More options** "On a Paper server: …". The profile does not grow in this batch: a member a hand-written script wants beyond it is a later brief. RP2 is amended.

### A9. Four player triggers on the function route (amends D2; the user's answer 2, B1110)

`player_joined`, `player_died`, `player_respawned` and `player_every` become function-route triggers on `paper` and `vanilla` (Fabric unchanged), through a tick function and scores in the overlay: joining by a `minecraft.custom:minecraft.leave_game` score and a tag for a first join, dying by a `deathCount` score, respawning by a pending score read once the player is alive again, and "every few seconds" by a counter (advancements where B1110's measurement finds them sounder; verify at implementation). The four triggers fire on the tick after the event, which RP14 says. D2's other conditions hold unchanged. B1110 measures each on vanilla 26.3, 26.4-snapshot-7 and Paper without the plugin, as PR6 did.

### A10. Budgets (amends D10)

- **First paint measured at the fold** (`5c59434f`, from an empty `app/out`): **5,679,801 bytes**, 3,437 over the batch ceiling 5,676,364: B1097's catalogue (the `paper` and `functionRoute` facts, 21 `needs` sentences) and `hosts.ts` sit in the eager chunk with the built-in plugins (B1098 measured 5,675,782 on its own base, before B1097 merged). The ceiling stays **5,676,364**. B1099 first wins the room back and more: the rules expander loads the compiler and `hosts.ts` lazily (`expand` may return a Promise, plugin API 1.15.0), or, where an eager caller needs them synchronously, the `needs` sentences move to a lazy table read only by `hosts.ts`; B1099 ends at or under **5,675,782**, which leaves the 582 bytes the batch counted on.
- **Shares of the 582 bytes:** B1103 at most 100, B1104 at most 400, every other brief 0 (B1099 net as above; B1107, B1109 and B1110 add only lazy code), 82 kept back. A brief above its share stops and reports.
- **Renderer total:** 21,629,510 bytes at the fold, 180,871 under the 20.8 MB stop line; the batch keeps at least 150 KB under it, so at most 30 KB more in all: B1104 at most 15 KB, B1109 at most 12 KB (the Paper typings in the TypeScript worker), every other brief at most 3 KB together.

### A11. Parity (amends D11)

The `fabric` column runs today's routes (events and scripts; the function route is not Fabric's); the `datapack` column runs the function route from the vanilla data pack with the overlay applied, B1110's triggers among it; the `paper` column runs both the function route and the script host. B1105 adds a scenario for PR4's order (a rule with a command step and then an API read) so Fabric's order is measured too; B1106 reads the cost from the host's log, ignores the flat world's `No key layers` error line, checks the console's command answers with an operator stand-in and `item.use` with the scenarios.

### A12. Limits and defaults (amends RP1 to RP8 and the vetoable defaults)

- **RP5 is dropped:** a chat rule on Paper runs at the message and can stop it (the message waits about a tick).
- **RP6 as measured:** in a rule fired by a function or a command, a step that acts through the server's API takes effect at once and a step written as a command once the rule has finished, before the function goes on.
- **RP2 amended:** a script you write yourself runs on a Paper server only when it uses what the Paper host has (A8).
- **RP7 widened:** rules made only of commands on the games triggers and on a player joining, dying, respawning or every few seconds also play from the data pack alone, in a Map and on any server.
- New limits: **RP9** on Paper, "a player crafts" counts only the crafting grid and table (not the furnace, smithing table or stonecutter); **RP10** on Paper, an explosion that breaks no block (a wind charge, a block-safe blast) is not seen by "stop the explosion" or "keep blocks safe"; **RP11** rules on your own statistics need MSM's mod; **RP12** on Paper, "a block is placed" sees the new block already in place; **RP13** a Paper server cannot reload a plugin: restart it after a new export; **RP14** from the data pack alone, the four player triggers act on the tick after the event.
- **Vetoable defaults:** 1 vetoed (Fabric stays on today's routes); 2 answered (B1109 lets hand-written scripts through when they pass A8); 4 vetoed (left out with a warning); 3 and 5 stand. New, vetoable: the no-mod overlay of A2 rather than a lowering per host; a chat message waits up to a tick for its rules (2 s at most); the four player triggers by scores and a tick function (A9).

## Limits (said in the guide; RP1 to RP8, as proposed)

1. **RP1** Rules about your own blocks, items, mobs, effects, keys and vehicles need MSM's mod on Fabric; on Paper, rules about players, the world, any block, item or mob, your commands and your games run.
2. **RP2** Scripts you write yourself run with MSM's mod only (reserve B1109).
3. **RP3** Counters kept by rules on a Paper server stay on that server; they are not the same as those of a world played with MSM's mod.
4. **RP4** On-screen steps (the HUD), animations, mob variants, block displays and portals need MSM's mod.
5. **RP5** (dropped by A12) A chat rule on Paper runs a tick after the message and cannot stop it, if the spike says so.
6. **RP6** (after PR4) Commands a rule runs from a signal on Paper take effect in the order the spike measured.
7. **RP7** Rules made only of commands on the games triggers also play from the data pack alone, in a Map and on any server.
8. **RP8** Paper exists only for released Minecraft versions (ADR 0134 L4).

ADR 0134's L7 is replaced by RP1, RP2 and RP7 when this ADR is accepted.

## Consequences

- One Rules compiler with three routes; a games hook with rules made of commands loses its signal round trip on Fabric too, and those rules start to play in vanilla packs and Maps (a gain for "plays without mods" and for vanilla parity).
- `engine-paper` grows a script host and an actions interpreter (a few thousand lines of Java with tests) and depends on Rhino at build time; exported jars with rule scripts grow by Rhino's size (about 1.4 MB, P18; measured by PR3).
- A second implementation of part of the Script API to keep in step: the Rules profile file is the contract, pinned on both sides by tests, and a compiler change that emits a new member cannot merge without the Paper host.
- The sidecar adds one Paper-only file per rule book to the lowered output; the data pack's bytes are unchanged except where D2 moves a hook to the function route (goldens of projects with games rules change once).
- The AI prompt's Rules and Paper sentences change; the prompt stays within its budget by trimming (110,295 of 110,300 characters at B1088).

## Vetoable defaults (for the user, at the close; A12 records what the user has answered)

1. The function route on Fabric too (one behaviour everywhere), rather than only on Paper and in packs.
2. Hand-written scripts stay refused on Paper (reserve B1109 on the user's word).
3. Rhino inside each exported jar that needs it, rather than downloaded by the server.
4. A rule that cannot run on Paper refuses the export (error), rather than exporting without it with a warning.
5. Counters on Paper kept in the server's own data, not carried between hosts.

## Close (B1108)

2026-12-09, the main session's close of the batch, at the merged tip of the Rules on Paper briefs (B1096 to B1110 with B1105b and B1106b; the flake fix `84037d63`). Accepted with findings. The plan `docs/PLAN-rules-on-paper.md` is deleted: its facts, rules, waves and notes are folded below ("From the plan"). Reserve B1111 was not run. Every content jar's recorded SHA-256 and every Java eject golden stayed byte-identical through the batch but for `fixtures/sample-rules-paper`'s own pins and B1105b's fix, which changed Fabric's bytes only for a project with two listeners on one hook tag (A1 holds: Fabric keeps its routes).

### Each decision's outcome as built

| Decision | Outcome |
|---|---|
| D1 Routes (A1) | As amended: routes by host. `ruleRoutes(books, elements, target, host)` (`packages/plugins/rules/src/hosts.ts`, B1097, B1099) with `RuleHost` `fabric`, `paper`, `vanilla`; each row also says whether the host's output carries it (`runs`). Fabric is today's event and script routes, byte for byte. Shape rules beyond the catalogue: `run_command` with a reading in its words and `set_game_rule` naming a project `msm:game_rule` stay on the script; a project statistic needs the mod. |
| D2 The function route (A1, A4, A9) | Built by B1099 (`compile/function.ts`, `compile/overlay.ts`) for `paper` and `vanilla` only: the 49 steps and 18 conditions of the table, places `here` and `offset`, who `player`, `every_player`, `players_nearby`; texts with literal words, `score` and `timer_left`. Condition 4 counts only the hook's rules that run on that host. A forking `execute` line never sits under `return run` directly: such lines go into a part function `<key>.<n>`. B1110 added the four player triggers through one tick function (below). No table entry moved. |
| D3 The script host (A6) | Built by B1100 and B1101 (`engine-paper` `scripts/`): Rhino 1.9.2, the Fabric sandbox, one scope a script, the 23 events of the event map, the profile's members, storage as a byte array a namespace, chat through `callSyncMethod`, the cost timer. A name outside the profile raises `OutsideProfile`: at load the book is left out, in a handler or a wait the book is stopped, one line each. B1106b regenerated the profile whole (`PlayerAteEvent.item`, `BlockInteractEvent.cancel`, `ItemUseEvent.cancel` now in it); the contract test's extras are the two `args` only. |
| D4 Hand-written scripts (A8) | Built by B1109: `api/msm-runtime-paper.d.ts` (45,102 bytes; 23 of the 30 events, 34 types and `msm`, and `require`) generated from the profile; main's TypeScript engine checks against it on request (`PAPER_TYPINGS_REQUEST`, no new IPC channel); `checkPaperScript` on the exporter; a script that passes is carried, one that does not is refused by its first name with `export.paper.fabric-only`; a `require`d script is carried only when it passes too. The profile did not grow. |
| D5 A command's event, index format 2 | Built by B1101 (`actions/`, twelve actions; six skipped and six at the source's place without an entity, as Fabric's `MsmCommands`) and B1102 (`runs.event`, `scripts`). The `command` event's id is `<namespace>:<label>` for a project command (format 2 carries no element id: finding F2). `run_function` is dispatched from the console as `execute in <dimension> positioned <origin> rotated <yaw> <pitch> [as <uuid>] run function <id>`, keeping the command's place. |
| D6 What runs on Paper (A5) | As counted by B1097: 32 of 69 triggers, 63 of 70 steps, 26 of 27 conditions, 14 of 17 values. Left out with the warning `export.paper.rule-needs-mod` (B1102); `export.paper.rules-run` counts the rest; `export.paper.rules-not-run` removed from the code, the app, the AI prompt and the guide (B1107). B1106b added a safety net in the overlay (`compile/paper-reads.ts`): a rule whose Paper script reads a member beyond the profile is left out by name, the rest of the book kept; with the committed profile it finds nothing. |
| D7 Rhino (A7) | Built by B1100 (`build/libs/rhino-1.9.2.jar` staged without its manifest and `module-info.class`, 1,669,109 bytes, with `engine-paper/licenses/rhino-LICENSE.txt`), B1103 (staged as `runtime/rhino-<version>.jar`, channel `msm:v1:exports:paperRhinoJar`) and B1102 (copied only into a jar with a script; a sample jar grew by 1,684,854 bytes with 715 entries). `export.paper.rhino-missing` when needed and absent. |
| D8 The sidecar (A3) | Built by B1099: `msm/<ns>/paper/rules/<book path>.json`, format 1, rows `fabric`, `paper`, `datapack`, `needs`, and `hooks`. A file in that folder is a sidecar only with `format: 1` and a `rules` list, since a game's Paper settings share the folder (B1102). |
| D9 Packs and Maps (A2) | Built by B1102: `applyNoModRules` in `runExport` before the gate for the data pack, combined and Map exports, lazy behind `noModRules()`. `rules.needs-jar` counts from the expanded books' sidecars (B1104 and its follow-up): "Rules that need MSM's Fabric mod: 2 of 5. Rules that play from the data pack: 3." (no plural forms, for first paint). |
| D10 Live views | Built by B1104 (the card's **Your rules**, the pill "Works on Paper servers, but one rule is left out: …", **What this becomes**' part **Without MSM's Fabric mod**, the limits RP9, RP10 and RP12 as muted lines) and B1109 (the Script Studio's **On a Paper server** line). No new kind; `docs/LIVE-VIEW-AUDIT.md` unchanged. |
| D11 Parity (A11) | Built by B1105 (the fixture, `scenarios.json`, `SampleRulesPaperParityTest`) and B1106 (`tools/run-paper-server/checks/sample-rules-paper.ts`, the workflow). Counts below. |
| D12 Facts | Plugin API 1.43.0 (B1098, thirteen forms, `FunctionRouteCommandFormName`); Script API stays 1.9; 130 kinds. |
| D13 Cost | Measured on the real host: 0.444 and 0.573 ms a tick on average (21.1 and 23.9 ms at most) over B1106's two runs with sixteen stand-ins, 0.505 ms in B1106b's run; under the 1 ms bar. Read after the stop through the suite's `afterStop` hook. |
| D14 What does not change | Held: the Fabric runtime, the Rule book format 1, Try it. |

### The spike's answers as found

PR1 to PR16 held as the amendment records them, with these additions from the briefs:

- **PR4 on both hosts.** Fabric's order, measured by B1105: in a rule fired by a command (a games signal or a typed project command) the script's commands are held back until the rule returns and answer 0; a block set by a command step is not there on the rule's next line, and a block set by the rule is seen by its next command. So on Fabric in such rules `on_team`, `score_at_least` and `in_area` read "no", `score`, `timer_left` and `team_size` read 0, and "set the most hearts to 12, then one more" ends at 22 health points (26 in a function). B1106 measured Paper the same, read for read.
- **PR11.** An operator hears a rule's console commands as `chat.type.admin(Server, …)` lines and the answers to commands run as the operator as `chat.type.admin(<name>, …)`; a player who is not an operator hears none (B1106).
- **PR12.** The real host's cost is under the spike's hand-written estimate (D13 above).
- **PR13.** The host is restarted one tick after `ServerResourcesReloadedEvent` (pending waits dropped), as Fabric's scripts get a fresh scope at a reload; one signal after a reload ran its rule once (B1101's manual run).
- **PR5** stayed unmeasured by decision (A1). **PR6** was measured again by B1110 for the four player triggers on Paper without the plugin, vanilla 26.3 and vanilla 26.4-snapshot-7: each fired once a join, death, respawn and period, never on the death screen, and no joining after `reload`.

### Limits as found (RP1 to RP14)

RP1, RP3, RP4 and RP8 as proposed; RP2 as amended by A8; RP5 dropped; RP6 as measured (above, the same on Fabric and Paper); RP7 widened by A9; RP9 to RP13 as A12 says. RP14 as found by B1110 and B1106: the four player triggers act at the start of the server tick after the event; "every few seconds" falls on the same tick for every player, counted from the pack's load, and also runs on the death screen; leaving the End by its portal is no respawn; under immediate respawn (the game rule, or the Paper runtime's `no_death_screen`) the dying rule sees the respawn place; a death together with leaving is told at the next joining; a server that stops without its players leaving tells no joining for them. Function-route limits found by B1099: `give_effect` rounds to whole seconds; `remove_block` without drops shows no break; boss bars are `<ns>:rules_<bar>` and their players are set, not added; "set on fire" and "ride" on a player do nothing in a function (no command does either); `add_most_hearts` without a game uses a macro function over the storage `<ns>:msm_rules`; particles default to count 1, no spread, speed 0. The scores of A9 are `<ns>.msm_rules_left`, `<ns>.msm_rules_died`, `<ns>.msm_rules_respawn` and the tag `<ns>.msm_rules_seen` (not the plan's `msm_left`, `msm_died`, `msm_seen`, which the games kinds already use), one counter a book on `<ns>.msm_rules` for "every few seconds" (the first rule's interval, at least 5 ticks), one tick function for the whole project, and no advancements (none sees every death, joining or respawn).

### Parity counts per column

`fixtures/sample-rules-paper` (namespace `msm_sample_rules_paper`; four books of 58 rules using each of the 32 triggers, 63 steps, 26 conditions and 14 readings that run on Paper; routes pinned: Fabric 1 event and 57 script; Paper 1 event, 19 function, 38 script; a data pack 19 function and 39 left out), 41 scenarios:

| Column | Host | Result |
|---|---|---|
| `fabric` | the content jar, `SampleRulesPaperParityTest` | 41 of 41 on 26.3 and 26.4 (four runs each, 723 to 757 ticks) |
| `datapack` | the vanilla data pack as a mod with no runtime (GameTest), and alone on Paper (`--datapack`) | 13 of 13 on 26.3 (four runs) and 26.4 (one run); 13 of 13 on Paper (two runs, 14 of 14 checks) |
| `paper` | the Paper plugin on Paper 26.3 build 273 | 41 of 41, 44 of 44 rows (the scenarios, the console answers and the cost), two runs after `84037d63` |

`event-eat` was in the `fabric` column only until B1106b gave the host `PlayerAteEvent.item`; `games/any_break` was not played until B1105b. `players-die-and-respawn` failed once under load (machine load 10 to 12): the game takes no damage on a player still loading in, so `kill` answered and nothing died; fixed at its cause in `84037d63` (`Round.join` waits for its marker command's answer, which the server handles after the stand-in's `player_loaded`). `fixtures/sample-game-modes`: 7 of 7 on Fabric with today's routes (its data pack column still reads the rules absent, the pack as a mod being built without the rules' functions); on Paper 64 of 64 with the plugin and 60 of 60 with the data pack alone, the arena rules now acting from run functions. The older `sample_rules_*` run reports 9 tests (the new class logs `skipped` there).

### Measured budgets

- **First paint:** 5,679,801 bytes at the fold; 5,608,074 after B1099 (the compiler behind a lazy door, `sideEffects` in the Rules plugin's `package.json`, `loadRulesCompiler()` awaited by the session); 5,615,932 after B1107, the batch's last app brief (other batches merged in between). Over a brief's share: B1098 +418, B1109 +839 (`ScriptStudio.tsx` and `project-session.ts` sit in `index.js`) and B1110 +68, accepted by the main session; B1102 +933 (share 0), reported and kept, well inside the room B1099 won back; B1104 +388 within its 400. The first-paint stop line stays 5,767,168 bytes.
- **Renderer:** 21,629,510 bytes at the fold; B1099 +32,710 (the lazy split and the function route's writer, against a 3 KB share; kept, since none of it is first-paint code), B1102 +8,232, B1103 +38, B1104 +5,193, B1109 +6,151, B1110 +3,470; 21,726,566 after B1107. The renderer budget is now 22 MB with a stop line of 21.8 MB; `app.asar` 34 MB with a stop line of 33 MB (the main session, 2026-12-09).
- **Jars:** `msm_paper` 273,267 bytes after B1100 (154,952 before); Rhino adds about 1.68 MB to a jar with a script.
- **AI prompt:** 110,230 of 110,300 characters (B1107; the budget did not rise). **Search:** four golden queries, 456 of 466 first hits (97.85 %). **e2e:** `rules-paper-path` (82 spec files with the gated `ui-shots`). **Tests:** `@msm/plugin-rules` 870, `@msm/exporters` 2,857, `engine-paper` 219 JUnit (6 skipped).
- **CI:** the `engine-paper` job runs both Rules columns, about 2.5 to 3 more minutes a run; the `engine-mod` job's new step requires the count line.

### Findings

- **F1** The profile is narrow for hand-written scripts: `msm.log.info`, `msm.log.warn`, `msm.version`, `msm.getWorld` and others a person's script often uses are outside it, so such a script is refused; a later batch grows the profile or gives the host a second list (B1109).
- **F2** Index format 2 carries no command element id: a `command_used` rule on a project command whose label differs from its element path is not heard on Paper. An additive `id` on a command's entry (exporter, reader, both fixture copies) fixes it (B1101).
- **F3** A command's `feedback` is not in the index, so a Paper command says nothing after it runs (ADR 0134 F5 still open); a text component argument's selectors are not resolved for the script.
- **F4** A chest menu's action does not reach `ScriptHost.runAction` (`games/` was not B1101's).
- **F5** A project command that runs a script handler is still refused ("runs a script").
- **F6** A rule about a project block is named twice on Paper (the block's refusal and **Your rules**): the sidecar does not say which thing a rule is about.
- **F7** The card's limit lines are matched by rule key only (`PaperCheck.rules` names no book).
- **F8** `ruleRoutes` cannot see the overlay's safety net (B1106b), so the Rule book Studio could call a rule one that runs on Paper while the export leaves it out; it cannot differ while the profile is generated whole. `commandArgs(e)` reads `e.args` behind a cast, unseen by the net.
- **F9** The objective paths `msm_rules`, `msm_rules_left`, `msm_rules_died` and `msm_rules_respawn` are on no reserved list, so a project objective could take one.
- **F10** The static script check misses a name reached through `any`; the Paper host then stops that script with a log line.
- **F11** The stand-ins lack 26.4's login packets; B1110 measured the snapshot with network compression off.
- **F12** Expansion compiles each book twice (the Fabric and the Paper script) and reads the routes three times; not measured as slow.
- **F13** A dying rule under immediate respawn could read `LastDeathLocation`; that needs macro lines the function forms lack.
- **F14** The e2e does not read the `rules.needs-jar` count sentence; no Rules template takes the function route, so a template made only of commands on a player trigger would show data-pack rules.
- **F15** B1105b fixed a fault on every host: the compile kept one signal a hook tag, so a one block's rule for every phase and its rule for one phase lost one of them; signals are now kept one a signal function, in compile order inside a tag (ADR 0115 D5 as written).
- **F16** After B1099 a warm vitest module cache (`node_modules/.vitest-cache`) keeps the old resolution of `@msm/plugin-rules`; remove it once.
- **F17** `packages/exporters/test/sample-rules.golden.test.ts`' header comment is out of date; `fixtures/sample-rules-paper/README.md` still says "40 in `paper`" in its scenario count and names the death-score flake as load, which `84037d63` fixed at its cause.
- **F18** The Rule book Studio could show the copy-as-script note before the click as well; the card's `refusalWords` now names the member (B1107).

### From the plan

**What was checked at the start (2026-12-08, `20789abb`):** the Rules compiler (`compile/index.ts`, `script.ts`, `plain.ts`, `games.ts`, `check.ts`: two routes, the expander host-agnostic, about 60 Script API members emitted); the catalogue (69 triggers, 70 steps, 27 conditions, 17 values; 23 distinct script events among D6's 32 triggers); the bridge (one signal command, one function a hook, optional tag entries); the Paper runtime (no Rhino, signals logged, index format 1); the exporter (rule scripts left out with the retired warning, hand-written scripts and event commands refused); the app (the card, the pill, the note and **What this becomes** in place); no fixture with rules that could run on Paper; budgets first paint 5,674,364, renderer 21,622,882, AI prompt 110,295 of 110,300, 80 e2e spec files, plugin API 1.42.0, Script API 1.9.

**Rules the briefs kept:** one contract a side (the profile written only by the rules test and read by `RulesProfileContractTest`; index format 2 in two fixture copies tied by `paper-plugin.test.ts`; the sidecar written by the lowering and read by the exporters); Fabric byte-identical (every content jar SHA-256 and eject golden); Rhino the one new dependency (`rhino_version` equal to `engine-mod`'s, checked by a test); Paper's published API only (`checkPaperApiOnly`); behaviour learned by observation, never from a server's source; one Gradle brief a wave; Paper servers only through `tools/run-paper-server` and its cache; new renderer code lazy, every app brief measuring first paint and the renderer from an empty `app/out`.

**Waves as run:** P0 B1096, B1097, B1098; the fold; P1 B1099 (stopped once at step 0, then run with `packages/plugins/rules/package.json` and the session granted), B1100, B1102; P2 B1101, B1103, B1104, B1110; P3 B1105 (with B1105b), B1109; P4 B1106 (with B1106b and `84037d63`), B1107; P5 this close.

**Notes from implementation** (section 7 of the plan and the reports): B1097 found the "player's name" piece has no reading in format 1 and the compiler gap (`mob_is`, `is_riding` under "every player nearby"), which B1099 closed with the code `rules.needs-one-actor`; B1098 shipped thirteen forms, not nine; the first Paper script was written without `language: 'typescript'` until B1102 made the content jar leave Paper-only scripts out before it gathers scripts; B1102 applies the overlay in `runExport` so the gate and the vanilla safety rule see the data pack as written; B1102 kept the retired code until B1107 could remove it with the app's words; B1103 made one transpiler option for all three exporters (38 bytes of first paint) and closed ADR 0134's `stage-runtime.mjs` follow-up; B1104's eager sentences are short on purpose; B1109 keeps the Paper typings in main, not the renderer; `check-project` accepts a fixture's `scenarios.json` (`ac8a32e8`).

### Vetoable defaults and questions, with their state

Vetoed: 1 (Fabric keeps today's routes) and 4 (left out with a warning). Answered: 2 (B1109). **Put to the user at the close, standing until answered:** 3 Rhino inside each jar that needs it; 5 counters on Paper kept in the server's own data; the no-mod overlay rather than a lowering per host; a chat message waiting up to a tick for its rules (2 s at most); the four player triggers by scores and a tick function. Questions: should the Paper host's profile grow for hand-written scripts (F1)? should more triggers play from the data pack alone? The in-game checks are in `fixtures/sample-rules-paper/README.md`, on a Paper server and with MSM's mod (HANDOFF "Waiting on the user").
