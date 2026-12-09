# B1096: Rules on a real Paper server, measured

Rules on Paper, wave P0 (the plan `PLAN-rules-on-paper.md` section 5, deleted at the close B1108 and folded into ADR 0144; ADR 0144's questions PR1 to PR16). Measured on 2026-12-08
on **Paper 26.3 build 273** (sha-256 `2279e4e0…2f041364`, through `tools/run-paper-server`'s cache), and for PR6 also on
the **vanilla 26.3** and **vanilla 26.4-snapshot-7** dedicated servers (the jars in `tools/run-fabric-server`'s cache),
JDK 25.0.5. Paper's published API only; no Mojang or Paper code was read. The Fabric column is read from MSM's own
runtime (`engine-mod` `ScriptEvents`, `MoreEvents`, the mixins' notes, `ScriptApi`), not run in this spike (below).

## Scope change during the spike

The user (relayed by the coordinator, 2026-12-08): "for now use paper for whatever fabric cant do". So **Fabric keeps
today's event route for Rules, unchanged**; ADR 0144 D2's function route and D3's Paper script host apply only to hosts
without MSM's Fabric runtime: Paper, and a vanilla data pack (or a Map). PR5 (the function route's parity on Fabric) is
therefore **not measured, by decision**, and every answer below says where Fabric stays on events.

## What was run

- **The spike plugin** (`spike-src/plugin/`): a Paper plugin built with `javac` alone (`build.sh`, against the
  `paper-api` and libraries in the Paper cache) with **Rhino 1.9.2**'s classes merged in, not relocated. It registers a
  listener for each of D3's 23 events (and the extra Paper events each row needed), logs for each the tick, the state
  in the event, at the end of the same tick and on the next tick, and cancels on demand (`b1096 cancel <event> on`); a
  script host on Rhino with `msm_runtime`'s settings (ES6, interpreted, the instruction observer every 10,000
  instructions, stack depth 1000, a class shutter denying every class, 2000 ms a call, safe standard objects in a sealed
  scope, one scope a script); the signal command `msm_signal_<plugin>`, a command with an event (`b1096cmd_<plugin>`)
  and a control command `b1096` (members, storage, boss bars, chat modes, the cost timer), all registered in the
  bootstrapper. A second copy (`b1096spikeb`, without the pack) ran beside it for PR3.
- **The drivers** (`spike-src/driver/`): `paper.ts` runs two server starts on one world through
  `tools/run-paper-server`'s server and stand-in bot: run 1 the 23 events plain and then each cancelled on its own, PR2,
  PR4, PR7, PR9 to PR11, PR14, storage and a boss bar; run 2 the same world again with both plugins (PR3, PR8, PR15,
  PR13, PR12 with 16 stand-ins). `mini.ts` is a short run for Rhino's built-ins. `lib.ts` holds the helpers.
- **PR6** (`spike-src/pr6/`): `make_pack.py` rewrote a copy of `fixtures/sample-game-modes`' exported vanilla data pack
  (made by its golden test into the scratch folder, never in the fixture) for the function route: the three
  `msm_rules/signal/…` functions out, three functions in, the hook tags pointing at them as D2 writes them; `pr6.ts`
  loads it on a server with no plugin and no mod and runs each hook tag.
- **The profile** (`spike-src/profile/`): B1097's profile did not exist yet, so `shapes.test.ts` (copied into
  `packages/plugins/rules/test/` for the run and deleted) compiled every sample of the rules plugin's tests as written
  and on three script triggers (660 scripts), and `collect.ts` listed every Script API member and event they use with
  the TypeScript checker over `msm-runtime.d.ts`: `results/member-usage.json` (27 events, 157 members).
  `Entity.setVelocity` (the `launch` step on `who: 'other'`) was added by hand: 158 members. B1097's profile is the
  authority.
- **The maps** (`spike-src/maps/`) write `results/event-map.json` and `results/member-map.json` from their tables.

Throwaway: nothing under `spike-src/` is referenced by any build (Biome skips `docs/reference/spikes`; it is in no
workspace). The server folders, jars and logs in the scratch folder were deleted.

## Files

| File | What it holds |
| --- | --- |
| `results/event-map.json` | One row an event (23): the Paper event, the priority to listen at, the Fabric source, the timing against Fabric, what can be read, cancel. |
| `results/member-map.json` | One row a member (158): the Paper call, `exact` or `difference` with the difference, whether it is on Paper at all (22 need the mod by D6). |
| `results/member-usage.json` | The members and events the compiled rule scripts use, with the count of scripts and a first sample. |
| `results/paper-run1.log`, `paper-run2.log` | The two Paper runs, filtered (`[b1096]` lines: `pre=` in the event, `end=` at the end of the tick, `next=` on the next tick; `STEP` lines mark the driver's steps). |
| `results/paper-text-raw.txt`, `paper-senders-raw.txt` | PR10 and PR11: the text packets the stand-in received, as JSON. |
| `results/paper-rhino-checks.txt`, `paper-rhino-checks-regexp-proxy.txt` | Rhino's built-ins under Paper, without and with the regular-expression fix. |
| `results/pr6-paper-26.3.txt`, `pr6-vanilla-26.3.txt`, `pr6-vanilla-26.4.txt` | PR6. |

## Answers

| Question | Verdict | Measured | Evidence |
| --- | --- | --- | --- |
| PR1 events | **go with changes** (per row) | Paper: all 23; Fabric: read from the runtime | `event-map.json`, `paper-run1.log` |
| PR2 chat | **go with a change**: the rule runs on the main thread and can stop the message | yes | `paper-run1.log` ("chat") |
| PR3 Rhino in a plugin | **go with a change**: set Rhino's regular expressions by hand | yes | `paper-run2.log` (enable lines), `paper-rhino-checks*.txt` |
| PR4 command order | **go with a rule** (RP6 as measured) | Paper yes; Fabric not run | `paper-run1.log` ("order") |
| PR5 function route on Fabric | **not needed**: Fabric stays on events (user, 2026-12-08) | no, by decision | this README |
| PR6 function route without the plugin | **go** | yes, three servers | `pr6-*.txt` |
| PR7 the members | **go with changes** (12 differences, 22 mod only) | the hard ones yes | `member-map.json`, `paper-run1.log` ("member") |
| PR8 storage | **go with a change**: a byte array, never a string | yes | `paper-run1.log`, `paper-run2.log` ("pdc") |
| PR9 a command's event | **go** | yes | `paper-run1.log` ("cmdevent") |
| PR10 text | **go** (exact with plain text components) | yes | `paper-text-raw.txt` |
| PR11 senders | **go with a note** | yes (log), the op broadcast not | `paper-run1.log` ("senders") |
| PR12 cost | **go**: 0.58 to 0.66 ms a tick on average | yes, with a hand-written rule | `paper-run2.log` ("costreport") |
| PR13 reload | **go** | yes | `paper-run2.log` ("reload") |
| PR14 players and mobs leaving | **go** | yes | `paper-run1.log` ("wait", "mobwait") |
| PR15 boss bars | **go** | yes | `paper-run2.log` ("bossbar", "[driver]") |
| PR16 the jar | **go with a change**: Rhino's jar has no licence file | yes | `paper-run2.log` (no warning), this README |

### PR1: the 23 events

Every row is in `event-map.json`. In short, **the same moment as Fabric**: `block.break` (the block still there),
`block.interact` (before the use), `entity.interact`, `entity.hurt` (before the damage; `/kill` too), `entity.death`
(already dead), `player.join` (online and in the list), `player.leave` (still online in the event), `player.respawn`
(`PlayerPostRespawnEvent`: alive at the new place), `player.changeDimension` (already moved), `player.tick` and
`server.tick` (`ServerTickEndEvent`), `player.ate` (the meal finished), `player.slept` (`PlayerBedEnterEvent` result
OK, as the player lies down), `player.woke`, `server.started` (`ServerLoadEvent` STARTUP, tick 0), `command`.
Cancelling works where Fabric cancels, each measured on its own: the block stays, the lever stays off, the snowball is
not thrown, the stone not placed, the bucket stays empty, no damage, the blast never happens.

**Differences, each with the host's way:**

1. `block.place`: on Paper the block is **already in the world** in the event (the item not yet taken); on Fabric the
   event fires before the block is put down. A rule reading the block at its place sees the new block on Paper. Cancel
   puts the old block back (measured). Say it in the event's documentation for Paper; no way round it in the API.
2. `item.use`: Paper's `PlayerInteractEvent` also comes for an item used **on a block** (placing a block, a bed), where
   Fabric's `item.use` comes only from a use in the air or after a block use that did nothing. The host fires
   `item.use` for `RIGHT_CLICK_AIR` and for `RIGHT_CLICK_BLOCK` only when the item is not a block item. Cancel with
   `setUseItemInHand(DENY)` and a block's use with `setUseInteractedBlock(DENY)`, never `setCancelled` (that stops both).
   The stand-in cannot send a real client's packet pair, so B1106 checks it with the scenarios.
3. `player.chat`: on the async chat thread (PR2).
4. `item.crafted`: Paper's `CraftItemEvent` fires **before** the result reaches the cursor, once for a shift-click (not
   once a craft), and only for the crafting grid and table. The host listens at MONITOR, counts a shift-click from the
   inventory a tick later, and names the furnace, smithing and stonecutter outputs as a limit (Fabric counts every
   result slot).
5. `item.picked_up`: before the item enters the inventory; count = the stack minus `getRemaining()`. **A cancelled
   pickup fires again every tick** while the player stands on the item (measured 7 times in 7 ticks): listen with
   `ignoreCancelled = true`.
6. `player.advancement`: Paper fires for **every recipe advancement** too (18 at once when a stack of stone was given);
   skip `<namespace>:recipes/…` as Fabric does.
7. `world.explosion`: three Paper events (`ExplosionPrimeEvent` for TNT, creepers and fireballs, before;
   `EntityExplodeEvent`; `BlockExplodeEvent` for beds, anchors and an explosion with no source). **An explosion that
   breaks no block fires no Paper event** (measured with `World.createExplosion(…, breakBlocks false)`), where Fabric
   fires for every explosion: `stop_explosion` and `keep_blocks_safe` cannot see wind charges or block-safe blasts on
   Paper. `keepBlocks` is `blockList().clear()` (measured: blocks kept, entities hurt).
8. `player_mounted` and `player_dismounted` keep Fabric's way (the vehicle compared on `player.tick`); Paper's
   `EntityMountEvent` and `EntityDismountEvent` come a tick earlier and are cancellable (measured; a cancelled dismount
   still prints "stopped riding").

Priorities: cancellable events at HIGH with `ignoreCancelled` (a rule acts only on what still happens, and its cancel
stands over plugins at NORMAL); report-only events at MONITOR with `ignoreCancelled`. Not measured against other
plugins.

### PR2: chat

`AsyncChatEvent` runs on "Async Chat Thread - #n". Three designs, measured with a second stand-in reading the chat:

- **The rule on the main thread, waited for** (`Bukkit.getScheduler().callSyncMethod(…).get(timeout)` inside the async
  handler, the cancel decided by the rule): the message is **stopped** ("please stop now" reached no one, "shown to
  Ann" did). The chat thread waited 41 to 49 ms (about one tick).
- A decision made earlier on the main thread, read in the handler: cancels at once (no rule runs at chat time, so this
  is not the Rules behaviour).
- The rule run later with `runTask`: cannot stop the message (it is already shown).

**Answer:** the first design. The host runs the `player.chat` handlers on the main thread through `callSyncMethod`
with a timeout (2 s in the spike; on a timeout or while the server stops, the message passes and the rule is skipped,
logged once). RP5 is not needed: a chat rule on Paper runs at the message and can stop it, a tick late.

### PR3: Rhino 1.9.2 in a Paper plugin

- Loads under the plugin class loader: Rhino's classes report the plugin's own loader. **Two plugins, each with its own
  Rhino, are kept apart**: different loaders (two identities), both host their scripts at once, unrelocated.
- The sandbox as on Fabric: `java` and `Packages` undefined, `java.lang.System.exit(0)` a `ReferenceError`, a
  `while (true)` stopped after the 2000 ms budget, a stack trace reads `at eval:1`. The class shutter needs nothing
  Paper lacks.
- **Finding (needs a change):** with Rhino's classes merged into a plugin jar, **`RegExp` is not defined** and every
  regular expression fails ("Regular expressions are not available"): Rhino finds its regular expressions through a
  service file, and the lookup finds nothing under Paper's plugin loader (setting the thread's context loader did not
  help). The fix, measured: `ScriptRuntime.setRegExpProxy(cx, new RegExpImpl())` in the context factory's
  `makeContext()`, before the standard objects are made; then literals, `replace`, `match` and `new RegExp` all work
  (`paper-rhino-checks-regexp-proxy.txt`). String `split` and `replace` with a string work either way. The compiled rule
  scripts use no regular expression today (none in the 660), but hand-copied scripts (D4) and helpers may.
- **A top-level `var` in a sealed shared scope fails** ("Cannot modify a property of a sealed object"): each script
  needs its own scope over the sealed shared one (`newObject(shared)`, prototype the shared scope, no parent), as
  `msm_runtime` does.
- Size: below (PR16).

### PR4: the order of a rule's commands

A function sends the signal (`b1096:order`: a score `#F1`, the signal, a score `#F2`, then "does `#F2` see the stone");
the rule in the script runs `#S1`, `setblock … stone`, `#S3` by `dispatchCommand`, and reads the block through the API
right after the `setblock`. Scores from one running counter, measured from a function run as a player, typed by the
player, from the console and after `/minecraft:reload`:

- `#F1` 1, `#S1` 2, `#S3` 3, `#F2` 4, `#F2` sees the stone: the rule's commands take effect **before the function's
  next line**.
- The API read right after the `setblock` still sees **air** (`dispatchReturned=true`): a command dispatched from inside
  a command is queued and runs **after the rule returns**, before the next line of the function. API steps act at once.

**Answer (RP6):** on Paper, in a rule fired by the signal or by a project command's event, every API step takes effect
at once and every command step once the rule returns, in their own order, before the function goes on. A rule mixing
the two in one hook can see an API step before an earlier command. No extra deferral in the host. Fabric's scripts run
their commands through the same game command queue (`performPrefixedCommand` inside a running command, MSM's code),
so the same order is expected there; **not run on Fabric** in this spike: B1105 adds the scenario.

### PR5: not measured, by decision

Fabric keeps the event route (scope change above). Nothing on Fabric changes, so its parity tests are not affected.

### PR6: the function route without the plugin

The function-route copy of `sample-game-modes`' data pack, on **Paper 26.3 with no plugin**, **vanilla 26.3** and
**vanilla 26.4-snapshot-7**: the pack enabled, no function or tag failed to load, and each hook tag ran its function
(`Running function msm_sample_game_modes:msm_rules/run/arena_rules/…`): the player (an armour stand on 26.4) joined
team Red, the round's end added the point, the phase-two message showed ("Underground at last!" in the stand-in's chat
on 26.3). The one error line on every server (`No key layers in MapLike[{}]`) comes from a flat world with empty
generator settings in the test's `server.properties`, not from the pack. **Go.**

### PR7: the members

`member-map.json`: 158 members, 22 only through rules that need the mod (keys, vehicles, the hud, animations,
variants, actions), 124 exact, 12 with a stated difference. The hard ones, measured:

- **Taking items:** `removeItemAnySlot` across stacks (bread 7 to 1 for six; one left of nine asked); slot order may
  differ from Fabric's.
- **Food and saturation:** Paper does **not** clamp saturation to the food level (food 6, saturation 10 kept): the host
  clamps as Fabric's `setFood` does.
- **Statistics:** `incrementStatistic` adds (jump 0 to 3). A **project statistic** (`msm:stat`) has no Bukkit
  `Statistic`: `add_to_stat` and `stat_at_least` on one need the mod (vanilla statistics are fine).
- **`breakBlock`:** with drops `breakNaturally(true, true)` (the item dropped). Without drops, `breakNaturally` with an
  empty tool is not "no drops" (a hand still harvests dirt; it also returned false while removing the block): the host
  plays the break particles and sound and sets air (measured; `Effect.STEP_SOUND` works but is marked for removal, so
  `Particle.BLOCK` and the block's sound group).
- **`explode`:** `createExplosion(loc, power, fire, breakBlocks)` honours both (measured).
- **`raycast`:** `World.rayTrace` hit the block under the player with its face and point.
- **Particles:** count, spread and speed map one to one; dust needs `DustOptions`.
- **Boss bars by key, dialogs by id:** PR15; `showDialog` from the `DIALOG` registry shows the pack's own dialog and a
  built-in one.
- **Commands:** PR4 and PR11. The console's command answers go to the server log where Fabric's script source is quiet.
- **Game rules:** the API is per world; the host reads the overworld's and sets every world's (not measured).

### PR8: storage in persistent data containers

Per player, per mob and per world: a JSON value set in run 1 read back unchanged after the restart in run 2 (player,
mob, world, and `msm.storage` through the script). **Finding:** a **string over 65,535 bytes cannot be saved**: at the
player's save Paper logged `UTFDataFormatException: Too many bytes (fast-check): 102400` and the value came back
**empty** after the restart. A **1 MiB byte array** on the world was kept, and a 60 KB string on a player. **Answer:**
the host stores each value as UTF-8 JSON in a `BYTE_ARRAY` and checks Fabric's limits itself (key at most 64
characters, 16 KiB an entity or player, 1 MiB the world); Paper has none of its own that match.

### PR9: a command's event

All twelve actions `plain.ts` writes for the command trigger, measured from a player, the console, a command block and
`execute as Pat` from the console: from a player and with `execute as`, `self` is the player and all twelve act
(give, damage 20 to 18 then heal to 20, launch, the effect, the function as the player, the script, the dialog, the
sound, the particles, the explosion, the block state). From the console and a command block `self` is none: the five
actions on a player or a living entity are skipped, the other seven act at the source's place (the command block's
sender name reads `@`). That is Fabric's rule. **Go.**

### PR10: text

Fabric's `sendMessage`, `showActionBar`, `showTitle` and boss bar titles send **literal text** (`Component.literal`):
a JSON-looking string shows as typed. On Paper `Component.text(string)` is the same: the plain string with a `§6` code
reached the client as the same plain string. A component sent through the API reaches the client **unresolved** (score
and selector stay as they are; only commands like `tellraw` resolve them), so the host must not parse or build
components. Translations stay keys for the client, as on Fabric. **Go.**

### PR11: senders

Measured in the log: `dispatchCommand(console, "say …")` shows **`[Server]`** (as Fabric's world source); `execute as
<player> … say`, `player.performCommand` and `dispatchCommand(player, …)` show **`[Pat]`**. So the host runs the
world's commands as the console and an entity's as `execute as <uuid> at @s run …` from the console, never through
`Bukkit.createCommandSender` (whose `say` shows `[FeedbackForwardingSender]`, ADR 0134 F5). The console's answers
("Changed the block …", "No player was found") are logged; whether vanilla also shows them to operators in game was not
measured: B1106 checks with an operator stand-in.

### PR12: cost

Run 2 with 16 stand-ins (Pat and Std0 to Std14), the host timing its tick work (the per-player and server tick
handlers) over about 400 ticks: **583, 631 and 660 µs a tick on average** in three runs, the worst tick 5.2 to 13.8
ms; `/tick query` P50 6.0 ms, P95 8.5 to 11.7 ms. A second plugin with the same scripts ran beside it, untimed. The
rule was hand-written to match a compiled `player_every` rule (a counter read every tick, a store and a give every
second), not the compiler's output with the full host. Within D13's 1 ms on average; B1106 measures the real host on
the fixture.

### PR13: reload

`/minecraft:reload`: Paper calls the `COMMANDS` handler again (`cause=RELOAD`), the pack is found again (its function
ran after), Bukkit listeners stay at 28 (not doubled), the host's script handlers at 22 (its own table, untouched), no
task left behind. A plugin reload is **refused by Paper**: `bukkit:reload confirm` answered "A lifecycle event handler
has been registered which makes reloading plugins not possible" (plain `reload confirm` is vanilla's reload, which takes
no argument). So the host keeps its scripts over `/minecraft:reload` (they come from the jar) and registers its
commands again idempotently; there is no plugin reload to handle. A wait pending over a reload was not tested (the
scheduler is untouched by the reload).

### PR14: players and mobs leaving

A wait of 60 ticks on a player who quits: the held player reads `isOnline() false` and `isValid() false` when it ends.
A mob whose chunk unloads during a wait: `isValid() false`, `isDead() true`, not found by its id, chunk unloaded; a mob
killed during a wait: the same, chunk loaded. The compiled scripts' check is `!entity.isAlive`, so `isAlive =
isValid() && !isDead()` reads both as gone, as Fabric's `isAlive` does for a removed entity. The host holds entities by
id and looks them up each time, as Fabric's handles do. **Go.**

### PR15: boss bars

`Bukkit.createBossBar(NamespacedKey(<plugin>, "rules_round"), …)`: after the restart the bar is still there with its
title, progress and visibility (a vanilla custom boss bar, kept with the world as on Fabric); when Pat joined again it
listed one player and the stand-in received one boss bar packet. **Go.**

### PR16: the jar

The plugin with Rhino merged in loads and enables on build 273 with **no warning** (the only error line is the flat
world's, above). **Finding:** **Rhino 1.9.2's jar carries no licence file** (only `META-INF/MANIFEST.MF` and the service
file), so the exporter cannot copy one from it: the MPL-2.0 text must be vendored by MSM and written to
`META-INF/licenses/rhino-LICENSE.txt` (ADR 0134 D9). Leave out Rhino's `META-INF/MANIFEST.MF` and `module-info.class`;
its service file is harmless (and unused, PR3).

## Sizes

| What | Bytes |
| --- | --- |
| `rhino-1.9.2.jar` (Maven Central, 743 entries) | 1,677,086 |
| The spike plugin with Rhino merged | 1,713,224 |
| The same without Rhino and its licence | 38,059 |
| **Added by Rhino to a plugin jar** | **1,675,165** (about 1.6 MiB; ADR 0144 said about 1.4 MB) |

## Other findings

- Paper logs a function's `say` lines out of run order in the console (a later line before an earlier one), so order
  must be measured with scores, never with log lines (as above).
- `/kill` on an entity whose `entity.hurt` is cancelled does nothing on Paper (its damage is cancelled); the same is
  expected on Fabric (`ALLOW_DAMAGE`).
- The stand-in cannot eat in peaceful (always fed); a golden apple stood in for a meal.

## What this changes in each brief

- **B1097 (catalogue, `ruleRoutes`, profile):** `ruleRoutes` gives a route **per host**: on Fabric today's route
  always (event, plain or script); on Paper and in a data pack the function route where D2 holds, else the script on
  Paper and "needs the mod" in a data pack. The function table needs no entry moved for Paper or vanilla (PR6 ran its
  commands on both); no entry was moved to the script route. `paper: { needs }` for: `add_to_stat` and `stat_at_least`
  on a project statistic (no Bukkit statistic); `stop_explosion` and `keep_blocks_safe` noting that a blast that breaks
  no block is not seen; `item_crafted` noting the grid and table only. The profile must hold `Entity.setVelocity` (the
  launch of `other`).
- **B1098 (plugin API 1.43.0):** nothing from the spike.
- **B1099 (compiler):** the function route is written **only for Paper and data-pack outputs**; the content jar for
  Fabric keeps the signal and script route unchanged. That needs either two lowerings or the sidecar choosing per host
  (the fallback ADR 0144 D2 already names): an orchestrator decision before B1099 starts. PR6's copy shows the shape
  works as D2 writes it (one function a rule, optional entries in the hook tag, no signal function).
- **B1100 (Paper script host):** build from `event-map.json` and `member-map.json`, and also: `setRegExpProxy` in
  `makeContext` (PR3); one scope a script over the sealed shared scope; storage as `BYTE_ARRAY` with Fabric's limits
  (PR8); `player.chat` through `callSyncMethod` with a timeout (PR2); `item.use` and `block.interact` cancelled with
  `setUseItemInHand` and `setUseInteractedBlock`; recipe advancements skipped; pickups at MONITOR with
  `ignoreCancelled`; text as `Component.text` (PR10); `setFood` clamped by the host; `breakBlock` without drops as
  particles, sound and air; `isAlive = isValid() && !isDead()`; the cost timer over the tick handlers.
- **B1101 (runtime wiring):** the twelve actions and `self` as PR9; commands run as the console (world) and `execute as
  <uuid> at @s run` (an entity) (PR11); no extra deferral of a signal's rule (PR4); the commands registered again on
  each `COMMANDS` call (PR13); no plugin reload to handle.
- **B1102 (exporter):** Rhino adds 1,675,165 bytes; the licence text comes from MSM's own copy (PR16); Rhino's
  `MANIFEST.MF` and `module-info.class` left out; not relocated (PR3).
- **B1103 (staging):** the staged `rhino-1.9.2.jar` is 1,677,086 bytes.
- **B1104 (words):** the card's lines for the limits above (crafting outside the grid, block-safe blasts, project
  statistics); a chat rule on Paper is not "a tick later" (RP5 dropped).
- **B1105 (fixture, Fabric):** the `fabric` column runs today's routes (events), the `datapack` column the function
  route on vanilla; add a scenario for PR4's order (a rule with a command step then an API read) so Fabric's order is
  measured too.
- **B1106 (Paper parity):** read the cost from the host's log; ignore the flat world's `No key layers` error line; an
  operator stand-in for PR11's command answers; `item.use` checked with the scenarios.

## Not measured, and why

- Fabric was not run: PR5 by decision; PR1's Fabric column and PR4's Fabric order from MSM's code (B1105 measures).
- A real client's packet pair for `item.use` (the stand-in sends single packets).
- Event priorities against other plugins; a wait pending over `/minecraft:reload`; operators seeing console answers.
- The cost with the compiler's own scripts and the full host (B1106).
