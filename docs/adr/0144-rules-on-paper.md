# ADR 0144: Rules on Paper, and rules in the data pack

Drafted by the orchestrator on 2026-12-08 at commit `20789abb` (1.5.28 in CI), on the main session's word ("Next: Rules on Paper (B793)", HANDOFF State 2026-12-08, B1088). It takes ADR 0134's reserve **B793** and amends ADR 0134 (D4, D5, limit L7, the warning `export.paper.rules-not-run`) and ADR 0115 (D5, the function bridge). The plan is `docs/PLAN-rules-on-paper.md` (briefs B1096 to B1108, reserves B1109 to B1111).

**Status: Proposed (2026-12-08).** The spike B1096 answers PR1 to PR16 below; the orchestrator folds its answers in before wave P1, and the decisions marked "after the spike" may change then. The vetoable defaults are listed at the end.

## Context

- ADR 0134 made Paper a second host of a target. A Paper plugin carries a game's data pack, its commands and five games extras; Rules export with a sentence (`export.paper.rules-not-run`): the signal command `msm_signal_<ns>` is registered and logs each signal, but nothing acts on it (F5, L7). The spike's P15 sized Rules on Paper as "a Script API host over the API, about 60 members; one spike and two to three high briefs", with a cheaper first step: rules on the games triggers whose steps are all commands compiled straight into the bridge functions, which then work on any server with no plugin at all.
- Rules today (ADRs 0082, 0115, 0132 B729, 0142 B1008: 69 triggers, 70 steps, 27 conditions, 17 values) compile at lowering time, the same for every host, by `@msm/plugin-rules`' expander into one of two routes: **plain** (format actions in a generated event on the subject's definition, run by `msm_runtime`) or **script** (a generated TypeScript script `msm/<ns>/script/rules/<book>.ts`, transpiled to ES5 and run by the Fabric runtime's Rhino through the Script API). The six games triggers (`area_entered`, `area_left`, `timer_ended`, `one_block_broken`, `game_started`, `game_ended`) reach the script through the function bridge: the games kinds' hook tags run a function whose one line sends `/msm_signal_<ns> <word>`, and the Script API `command` event fires the rules.
- What a Paper plugin can carry is settled by ADR 0134 D4: everything on the `msm` layer but commands and the games' Paper settings is refused by name (`export.paper.fabric-only`). So any rule whose subject is a project block, item, mob, effect, key bind or vehicle is already refused through its subject.
- The Script API is version 1.9 with several hundred members, most of them about things only the Fabric runtime carries (blocks, mobs, vehicles, containers, the screen, the HUD). The Rules compiler emits a small, fixed part of it.
- The vanilla packs and **Export as a Map…** carry no rules today (`rules.needs-jar`), though a game made for them "plays without mods".

## Decision

### D1. Three routes, one compiler, every host

A rule compiles to exactly one of three routes, chosen by the compiler from the rule alone (plus the rules sharing its hook), the same for every target and every host, as today:

| Route | What it is | Runs on Fabric | Runs on Paper | Runs in a vanilla data pack or a Map |
|---|---|---|---|---|
| **event** (today's plain) | format actions in an event on a project thing's definition | yes | no: the thing itself is refused (ADR 0134 D4), except a command's event (D5) | no |
| **function** (new, D2) | a data pack function in the games kind's hook tag, vanilla commands only | yes | yes, with or without the plugin | yes |
| **script** | the generated script, run by a Script API host | yes | yes, by the Paper runtime's script host (D3) | no |

`@msm/plugin-rules` exports one pure function, `ruleRoutes(books, elements, target)`, that says for each enabled rule its route, whether it runs on Paper, and in plain words why not. The lowering, the Paper sidecar (D8), the export card and the Rule book Studio all use it, so they never disagree.

### D2. The function route: rules on the games triggers made of commands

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

`engine-paper` gains a script host (`dev.mcsupermods.paper.scripts`) on **Rhino 1.9.2**, the version the Fabric runtime nests (one copy of the version: `engine-paper/gradle.properties` `rhino_version`, equal to `engine-mod`'s, checked by a test). It runs the jar's `msm/<ns>/script/rules/<book>.js` (transpiled as for the content jar, ADR 0031 D2) with the same sandbox, timeout and `require` rules as `msm_runtime`, written against Paper's published API only (ADR 0134 D3 holds: the build's `checkPaperApiOnly` still refuses a server-internal import).

- **The Rules profile.** The host implements exactly the Script API members the Rules compiler can emit, no more: `packages/plugins/rules/api/rules-script-profile.json`, generated by a rules test that compiles every catalogue entry in every allowed shape and records each global, member and event the output names (`UPDATE_GOLDENS=1` rewrites it; a compiler change that emits a new member fails the test until the profile and the Paper host both have it). `engine-paper`'s `RulesProfileContractTest` reads the file by its path (as `games/` reads the games golden) and fails for a member without an implementation. A script that names a member outside the profile fails at load with one `[msm_paper]` error line naming the member and the book; never silently.
- **Events.** The 23 Script API events the 32 Paper triggers (D6) use, each mapped to a Paper event or tick (PR1 measures timing against Fabric and fixes each row): `player.join` (join), `player.leave` (quit), `player.respawn` (post-respawn), `entity.death` (entity and player death), `player.chat` (chat, PR2), `player.changeDimension` (changed world), `player.tick` (a tick task per online player; also `player_mounted` and `player_dismounted`, as on Fabric), `item.crafted`, `item.picked_up`, `player.ate` (item consume, food only), `player.slept`, `player.woke`, `player.advancement` (advancement done), `command` (the runtime's own command runs: the signal command, and a project command's event, D5), `server.started` (server load), `server.tick`, `world.explosion` (entity and block explosion), `block.interact`, `block.break`, `block.place`, `item.use`, `entity.hurt`, `entity.interact`.
- **Storage.** `msm.storage` (counters for players, mobs and the world) lives in Paper's persistent data containers under the plugin's key; it survives restarts. Counters are not carried between a Fabric world and a Paper world.
- **Load report.** `[msm_paper] <mod>: pack on, <n> commands, <n> signals, <n> rule scripts` (the last part only when there is one), again after `/minecraft:reload`.

### D4. Hand-written scripts stay refused on Paper

A project's own `msm:script` elements are refused for Paper by name, as today (`export.paper.fabric-only`, "The script <id> needs MSM's Fabric mod"). Reasons: most of Script API 1.9 is about things a Paper plugin cannot carry; a host with only the Rules profile would let a hand-written script load and then fail at its first unsupported call in front of players; and the typings the Script Studio checks against describe the whole API. Reserve **B1109** would let a hand-written script through when it type-checks against a Paper typings file generated from the profile (then a larger profile), on the user's word. "Copy as my own script" on a rule book says, under More options, that the copy needs MSM's mod on Fabric.

### D5. A project command's event runs on Paper

A `command_used` rule compiles, as today, into the command definition's event (plain) or its `run_script` (script). The Paper runtime runs a command's event: its actions limited to those `plain.ts` can write for the command trigger (`give_item`, `heal`, `damage`, `launch`, `apply_effect`, `run_function`, `run_script`, `open_dialog`, `play_sound`, `spawn_particle`, `explode`, `set_block_state`; B1097 lists them from the catalogue, PR9 checks them), with self and `other` as on Fabric (the source entity; none for the console and command blocks). A command whose event holds another action stays refused by name. The index (`msm/paper/index.json`) goes to **format 2**:

- a command's `runs` may be `{ "event": { "id": "<event id>", "actions": [ ... ] } }` beside `{ "function" }` and `{ "signal" }` (the actions copied from the definition's `events`, unchanged);
- a top-level `"scripts": ["msm/<ns>/script/rules/<book>.js", ...]` in path order (absent when none);
- format 1 files still read (no `scripts`, no `event`).

The shared fixture stays one file in two copies (`engine-paper/src/test/resources/index-sample.json`, `packages/exporters/test/fixtures/paper/index-sample.json`, tied by `paper-plugin.test.ts`), grown with one event command and one script.

### D6. What runs on Paper, and what stays refused

By the catalogue (B1097 pins every row as `paper: true | false` with its reason; the counts are the decision):

- **Triggers, 32 of 69 run:** the 15 player triggers (`player_joined`, `player_left`, `player_respawned`, `player_died`, `player_chatted`, `player_changed_dimension`, `player_every`, `player_mounted`, `player_dismounted`, `player_crafted`, `player_picked_up`, `player_ate`, `player_slept`, `player_woke`, `player_advancement`), `command_used`, the 6 games triggers, the 3 world triggers (`world_started`, `world_every`, `explosion`) and the 7 `any_` triggers with no subject or a vanilla one (a project subject is refused through its element). **37 stay with MSM's mod**: the block, container, machine and portal triggers (13), item and thrown triggers (7), mob triggers (6), effect triggers (3), key triggers (3) and vehicle triggers (5), every one on a project thing only the Fabric runtime carries, or on the player's own client.
- **Steps, 63 of 70 run;** 7 stay: `show_hud`, `hide_hud`, `set_hud` (the HUD is the client's), `play_animation`, `set_variant` (a project mob's), `play_block_animation` (a project block's display), `light_portal` (a project portal).
- **Conditions, 26 of 27;** `mob_variant` stays (a project mob's variants).
- **Values, 14 of 17;** `vehicle_fuel`, `vehicle_damage` and `vehicle_ammo` stay.

Almost every rule that cannot run on Paper names a thing that is already refused, and the refusal names that thing. A rule that would still not run (a step or value from the lists above on a trigger that runs, for example `play_animation` on `any_mob_used` with a vanilla mob) is refused by the new error **`export.paper.rule-needs-mod`**, one per rule, naming the rule by its sentence and the part by its words ("When a player uses any mob: play an animation. Playing an animation needs MSM's Fabric mod."). The warning `export.paper.rules-not-run` is **retired** (the code is removed from `ExportProblemCodes`, the app's words and the AI prompt in the same briefs) and replaced by the info **`export.paper.rules-run`**: "<n> rules run on your server: <m> as data pack functions, <k> by the plugin."

### D7. Rhino goes only into jars that need it

The exporter puts Rhino's classes and `META-INF/licenses/rhino-LICENSE.txt` (MPL-2.0, ADR 0134 D9 and P17) into a plugin jar only when it carries a rule script; a jar without one stays as small as today. The app stages Rhino as `runtime/rhino-<version>.jar` (from `engine-paper`'s build, never a name beginning `msm_runtime` or `msm_paper`) and hands its bytes to the exporter through a new host function `loadRhinoJar` (`export.paper.rhino-missing` when absent and needed); scripts are transpiled through the host's `transpileScript` as for the content jar (`export.transpiler-missing`). Rhino is not relocated: Paper gives each plugin its own class loader (P6). **After the spike:** if PR3 finds two plugins with Rhino clash, the exporter relocates by renaming entries (no shadow plugin); Paper's library loader (downloading Rhino on the server) is not used, because it needs the server to reach a repository and ADR 0134's answers allow only PaperMC's service and Mojang.

### D8. The sidecar: what each rule does on Paper, beside the pack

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

Function-routed rules are ordinary data pack files, so the vanilla data pack, the combined export and **Export as a Map…** carry them and they play without mods. The note `rules.needs-jar` narrows to books with a rule on another route and says how many ("2 of your 5 rules need MSM's Fabric mod; the other 3 play from the data pack."). The games kinds' hook tags were already safe in vanilla packs (optional entries); a hook with a signal function keeps today's behaviour there (the function fails to load, the tag still loads).

### D10. Everything visible live

Rules on Paper add no kind; their live views are:

- the card **What your server gets** (the export's live view, checked again 300 ms after each edit while open) gains **Your rules**: each enabled rule by its sentence with "Runs on your server", "Plays from the data pack, even without the plugin" (function route) or the reason it cannot, and the counts of `export.paper.rules-run`;
- the **Test and share** row's pill keeps "Works on Paper servers." or names the first rule that cannot run;
- the Rule book Studio's **What this becomes** (per rule) gains two lines under **More options**: "On a Paper server: …" and "In a data pack or a Map: …", from `ruleRoutes`;
- `docs/LIVE-VIEW-AUDIT.md` is unchanged (no new kind).

All of it in lazy chunks (the export dialog's, the Rule book Studio's, the hub tab's). The batch's first-paint ceiling is **5,676,364 bytes** (B1088's 5,674,364 plus 2,000; at most 500 bytes a brief, the plugin API facts brief at most 1,000); the renderer total stays at least 150 KB under its 20.8 MB stop line.

### D11. Parity on Paper, measured against Fabric

A new fixture **`fixtures/sample-rules-paper`** (namespace `msm_sample_rules_paper`; no thing only Fabric carries, so it exports for Paper with nothing above info): a small arena game (a game, a team, an objective, a timer, an area, a one block, a kit), two project commands (one with a plain event, one with a script) and rule books covering the 32 Paper triggers, the function route on every games trigger, and every step, condition and value that runs on Paper at least once. One scenario file, `fixtures/sample-rules-paper/scenarios.json` (format 1: set-up commands, stand-in actions, waits in ticks, expected reads), is read by both sides:

- **Fabric:** `SampleRulesPaperParityTest` in `engine-mod/parity` over the content jar (both targets) and, for the function-routed scenarios, over the vanilla data pack (the "data pack" column, 26.3);
- **Paper:** `tools/run-paper-server/checks/sample-rules-paper.ts` with stand-in players over the exported plugin on Paper 26.3 build 273, and the function-routed scenarios again with `--datapack`.

Exit: every scenario green in every column it belongs to, or named in the fixture's README with its measured cause (as `NOT_MATCHED` lists elsewhere); `fixtures/sample-game-modes` keeps 64 of 64 on Paper and 7 of 7 on Fabric, now with its arena rules acting. The Paper job of `.github/workflows/engine-paper.yml` runs the new suite.

### D12. Facts and API versions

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

## Limits (said in the guide; RP1 to RP8, as proposed)

1. **RP1** Rules about your own blocks, items, mobs, effects, keys and vehicles need MSM's mod on Fabric; on Paper, rules about players, the world, any block, item or mob, your commands and your games run.
2. **RP2** Scripts you write yourself run with MSM's mod only (reserve B1109).
3. **RP3** Counters kept by rules on a Paper server stay on that server; they are not the same as those of a world played with MSM's mod.
4. **RP4** On-screen steps (the HUD), animations, mob variants, block displays and portals need MSM's mod.
5. **RP5** (after PR2) A chat rule on Paper runs a tick after the message and cannot stop it, if the spike says so.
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

## Vetoable defaults (for the user, at the close)

1. The function route on Fabric too (one behaviour everywhere), rather than only on Paper and in packs.
2. Hand-written scripts stay refused on Paper (reserve B1109 on the user's word).
3. Rhino inside each exported jar that needs it, rather than downloaded by the server.
4. A rule that cannot run on Paper refuses the export (error), rather than exporting without it with a warning.
5. Counters on Paper kept in the server's own data, not carried between hosts.
