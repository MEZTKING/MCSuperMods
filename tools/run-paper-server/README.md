# run-paper-server

Headless Paper server check (B787, ADR 0134 D6): a real Paper server with headless stand-in players, run on an exported Paper plugin (or a plain data pack) and a sample's parity checks. Part 1 (wave C1) ran the sample's plain data pack zip; part 2 (wave C2) added the exported Paper plugin (`--plugin`, the default) and the server steps of `.github/workflows/engine-paper.yml`.

```sh
(cd engine-paper && JAVA_HOME=<JDK 25> ./gradlew build)
MSM_PAPER_RUNTIME_JAR=engine-paper/build/libs/msm_paper-<version>+mc<mc>.jar \
  MSM_SAMPLE_GAME_MODES_OUT=<folder> \
  pnpm --filter @msm/exporters exec vitest run test/sample-game-modes.golden.test.ts -t "Paper plugin jar"
JAVA_HOME=<JDK 25> node tools/run-paper-server/index.ts --facts <folder>/paper-facts.json \
  --checks sample-game-modes --work <dir> --cache <dir> [--report <file>]
```

`--help` lists every option. With `MSM_PAPER_RUNTIME_JAR` the golden test writes, for the selected target (`MSM_TARGET_ID`, else the default), the sample's Paper plugin `<mod>-<version>-paper.jar` through `@msm/exporters/paper-plugin` over that runtime jar, and `paper-facts.json`: `minecraft`, `jar` (the plugin's file name), `mod`, and `build`, `sha256` and `api` from the target's Paper facts (`Target.paper`). The tool reads the build and its checksum from there; no version is written in the tool. `--plugin <jar>` names another plugin.

The sample's lucky block is a block of its own, which a Paper plugin cannot carry (ADR 0134 D4, B786), so the test leaves its elements and assets out, as `paper-plugin.samples.test.ts` does. It adds two elements for this check alone: the command `msm_paper_mark` (a `player` and a `players` argument) and the function it runs, which tags the player and keeps both values in storage (`PAPER_CHECK_COMMAND` in the test).

`--datapack <zip>` runs a plain data pack instead (part 1's mode): with `MSM_RUNTIME_JAR` (any jar with a `fabric.mod.json` carrying a `version`) the same test also writes `msm_sample_game_modes.zip` and `packs.json`, whose `skippedFunctions` for that zip (the bridge's three functions, which call a command only a runtime registers) the tool reads from beside the zip. With the plugin no function may fail to load.

## What it does

1. **Fill** (`fill.ts`). One call to PaperMC's Fill v3 service, `https://fill.papermc.io/v3/projects/paper/versions/<mc>/builds/<build>`; the answer's `server:default` download must carry the same SHA-256 as `--sha256` and point into `papermc.io`, or the run stops before downloading. The jar comes from `fill-data.papermc.io`, is checked again against the SHA-256 and is kept as `<cache>/<sha256>/paper.jar`; a later run reads it from there with no network (the bytes are hashed again first). Every request sends `MCSuperMods-ci/<version> (+https://github.com/MEZTKING/MCSuperMods)`, where the version is the root `package.json`'s or, as it has none, the app's.
2. **Paper's launcher, once per build** (`server.ts`, `ensureUnpacked`). `java -Dpaperclip.patchonly=true -jar paper.jar` in the cache folder: Paper's launcher downloads Mojang's server jar from `piston-data.mojang.com` (into `cache/`), patches it (`versions/`) and unpacks the libraries (`libraries/`), then stops without starting a server. A `.unpacked` marker keeps it from running again.
3. **The packet report, once per build** (`bot/report.ts`). `java -DbundlerMainClass=net.minecraft.data.Main -jar cache/mojang_<mc>.jar --reports` in a scratch folder of its own; only `reports/packets.json` is kept, in the cache folder. Packet ids are read from it at run time and are never committed.
4. **The run folder** (`--work`). Made fresh at each run, and only ever emptied when it holds the tool's marker `.run-paper-server` (any other non-empty folder is refused). It links `paper.jar`, `cache/`, `libraries/` and `versions/` to the cache, and gets `eula.txt` (the EULA is accepted only in this throwaway folder), `server.properties` (`online-mode=false`, `server-ip=127.0.0.1`, a free port, `white-list=false`, `spawn-protection=0`, `level-type` set to the check suite's World Type) and the plugin jar in `plugins/` (or the data pack in `world/datapacks/`).
5. **The server.** `java -Xmx2G -jar paper.jar --nogui` with the console on standard input; the output is echoed (unless `--quiet`), stripped of Paper's colour codes and kept as `<work>/run-paper-server.log`. Once `Done (` is logged, the tool asks the server's status for its protocol number (so none is written in the tool), runs the check suite, sends `stop` and waits (60 s at most, then kills it; `--timeout`, default 900 s, kills a hung run). A server is killed when the tool itself ends early.
6. **Passes** (exit 0) when the log has `Done (`, every check passed, the server exited with 0, and the log has no ERROR or FATAL line, no `[msm_paper]` error, no `Failed to load datapacks`, `Couldn't load tag`, `Couldn't parse`, `Registry loading errors` or `Errors in registry` line, and no `Failed to load function` but for a plain data pack's `skippedFunctions`; with a plugin, the log must also have the runtime's load report for the facts' `mod` (`[msm_paper] <mod>: pack on, <n> commands, <n> signals`, B783). `--report <file>` writes the rows, the failures, the times, the load report and the count of the runtime's signal lines as JSON.

## The stand-in players (`bot/`)

A minimal offline-mode client ported from the B780 spike's `bot.mjs`, with Node's `net` and `zlib` only: it logs in, finishes the configuration phase (echoing the known packs, answering keep-alives and pings), confirms teleports, and can break a block in creative, run a command, respawn and click a menu slot; B790 added survival mining, a use on a block, an entity's use and hit, a held item's use, a hotbar slot, closing a menu and `player_loaded` after a respawn. It keeps the chat, titles, teams (`set_player_team`), health, menus, dialogs shown and cleared, the entities it is sent (`add_entity`, `remove_entities`), death screens (`player_combat_kill`) and the acknowledged block action sequence (`block_changed_ack`) it is sent.

`bot/packets.ts` holds the wire format and, per target, the few bodies whose layout changes between Minecraft versions (`PACKET_FORMATS`, keyed by the facts' `minecraft`): `client_information`, the teleport confirmation (on MSM's first target it carries the id, the position and both rotations, B780 P7), `player_position`, `set_player_team` (read on a real server in B787: the three texts first, then the name tag visibility, the collision rule, the colour as an optional and the option flags) and `container_click`. A version without an entry is refused with a message; a new target adds its entry and a test.

## Check suites (`checks/`)

`sample-game-modes`: the seven checks of `SampleGameModesParityTest` (`fixtures/sample-game-modes`), ported from the spike's `parity.mjs`, with the expectations of the fixture README's "Vanilla data pack" column (no Rules, no lucky block, the bridge's functions absent). The World Type is `msm_sample_game_modes:sky_survival`. The spike read the game's state through its own plugin's probes; with no plugin here, every probe is a vanilla console command, answered as `System chat:` lines and matched by the answer's own wording so that a stray line is never taken for one: `execute if block|entity` (advancements, tags, game mode, effects, no team), `clear <player> minecraft:bread 0` (bread), `data get` (storage, health, a chest's loot table, the world spawn read from a marker summoned where the console's commands run), `scoreboard players get`, `bossbar get`, `difficulty`, `locate biome`, and `team modify ... color|friendlyFire` and `scoreboard objectives setdisplay sidebar` answering "Nothing changed". What only a player's client sees comes from the stand-in players: the teams' prefixes and colours, chat, titles and the death screen. The one block's breaks wait for the server's acknowledgement before the next read. A run checks 60 rows (the spike's zip run had 58; the team rows are split between the console and a player's view, and the goals tab is read from a player).

With the plugin (`bridge` true) the bridge's three functions load and their signals reach the runtime, counted from its lines `[msm_paper] <mod> signal #<n> msm_signal_<ns> <word> (sender=<name> executor=<name|none>)` (B783): 10 `break2` signals for the one block's second phase, 1 `end` for the round, 1 `enter` for the arena with the player as the executor; check 7 reads the bridge's function as loaded; and an eighth check runs `msm_paper_mark` from two stand-in players: a player who is not an operator with plain names (`/msm_paper_mark msmcmdtwo msmcmdone`: a selector needs level 2 in vanilla), then an operator through the namespaced label with a selector (`/msm_sample_game_modes:msm_paper_mark msmcmdone @a`), and reads the tag and the stored names (the `player` argument arrives as a name, `players` as names separated by a space). A plugin run checks 64 rows, a data pack run 60.

### The community games (B790)

`--checks sample-community-games` runs one suite a game of `fixtures/sample-community-games` (twenty: the nineteen projects, with the game night's two jars as `game-night` and `game-night-menu`), each on a server of its own in `<work>/<suite>`, one after another; `--checks lifesteal,spleef` names some, and `--shard k/n` keeps every n-th from the k-th (the workflow's two shards). The plugins and their mods come from the `games` list of the `paper-facts.json` that `sample-community-games.golden.test.ts` writes with `MSM_PAPER_RUNTIME_JAR` and `MSM_SAMPLE_COMMUNITY_GAMES_OUT` (`-t "Paper plugin jars"`), beside `paper-games.txt`.

The ground games play on a flat world (`level-type=minecraft:flat`, grass on dirt on bedrock, plains, no structures), Skyblock and One block in their own World Types; every game server has command blocks on (Murder mystery's story places a chain), room for twenty players and `allow-flight=true` (a stand-in sends no movement and hangs where it is put, as the GameTest's do). `spigot.yml` leaves the stand-ins' chat barrier out of the spam count.

Each suite replays its tests of `SampleCommunityGamesParityTest` in the order of the Java file (`checks/<game>.ts`, on `checks/round.ts`). Every test reports four rows first: **the game loads** (its state holder answers), **a round starts with its players**, **the win condition ends it** (a note row for the endless games, Prison, Skyblock and One block: they have no round to win) and **the world is handed back** (the border, the eight game rules a round turns and the three display slots, read from the saved `world_border.dat` and `scoreboard.dat` after `save-all flush` and from `gamerule`, the same after the test as after the first joins); then the row **the Java test's own checks**, which fails with the message of the step it stopped on. Its tick cost test is replaced by **the server tick time with 16 stand-ins**: sixteen join, a round is started as the Java test starts it (its countdown cut short, `start`, or the game night's choice), and after 110 ticks of play `tick query` is read (the mean and the percentiles of Paper's last 100 ticks), reported as a note, not asserted.

How the Java test's steps are replayed:

- **Time.** Every console batch ends with `time query gametime`, so each read has the game tick it ran on. A wait of n ticks passes only if the condition was read true on a tick no later than the Java test's last chance; the next step counts from the first tick the condition can have turned true. A time the Java test measures (Lifesteal's kept-out time, King of the hill's five points) is checked over the whole range of ticks it can have been, both ends inside the Java test's bounds.
- **The stand-ins act as players** (`bot/`): survival mining (`player_action` start, then stop after the ticks the Java test holds the button: 3 is stop, 2 would abort), a right click on a block (`use_item_on`), on an entity (`interact`, the entity's network id from `add_entity`), a left click (`attack`), a held item's use (`use_item`, after `set_carried_item`), `/trigger` and the other commands a Java stand-in types, the respawn button (the next teleport is answered with `player_loaded`). A player's action after a teleport first waits for the chat barrier, so the server has the teleport's confirmation (a use or break while it waits is dropped).
- **What the console does for the Java test:** a melee kill is `damage <victim> 1000 minecraft:player_attack by <killer>`, again each tick until the victim is dead; an arrow is `damage ... minecraft:arrow by <arrow> from <shooter>` with an arrow made far above; positions, tags, scores, items, modes and attributes are `data get`, `execute if`, `scoreboard players get`, `clear <player> <item> 0` and `attribute`; a player is close to a place within half a block, as the Java test's `close`.
- **Chat.** A stand-in types `msm_paper_sync <n>`, an unknown command whose error comes back after every packet sent before it, before its chat is read. Lines with team prefixes are compared at their end, as the Java test's `heardEnding`.

Bed Wars' bed is broken by red mining it from blue's island (the GameTest's `destroyBlock` needs no reach), and UHC's `feed` (health, food and saturation set directly) is `generic_kill` damage down to the health and the Saturation effect (food 20, saturation up to the food level rather than 5); both are listed in B790's DEVLOG entry.

## Tests

`pnpm --filter @msm/tools test` (or `pnpm exec vitest run run-paper-server` in `tools/`). No network: Fill is an injected fake, the stand-in player is driven by a packet stream written in the tests with invented ids, and the console by fakes that answer from a table.

## Times (B787, 2026-12-06, a shared 4-core cloud container, Paper build 273, JDK 25)

| Run | Wall | Fill | Launcher | Report | Start to `Done (` | Checks | Stop |
|---|---|---|---|---|---|---|---|
| First (empty cache) | 67.5 s | 1.0 s (55.3 MB) | 6.5 s | 15.3 s | 20.7 s | 22.4 s | 1.1 s |
| Cached | 45.7 s | 0.1 s | 0 | 0 | 21.1 s | 22.5 s | 1.4 s |
| Plugin, first (empty cache; part 2) | 58.4 s | 0.9 s | 6.0 s | 10.7 s | 16.4 s | 23.2 s | 1.0 s |
| Plugin, cached (part 2, two runs) | 38.3 to 38.9 s | 0.1 s | 0 | 0 | 14.5 s | 22.7 to 23.2 s | 0.9 s |
| Data pack, cached (part 2) | 39.9 s | 0.1 s | 0 | 0 | 15.7 s | 22.6 s | 1.3 s |

In the workflow the tool's step is one of: build `engine-paper` (about 1 minute with a warm Gradle cache, B781), `pnpm install`, the exporter golden test's one Paper case (about 5 s here), then the run (about 40 s from the cache `~/.cache/msm-paper-server/<sha256>`, restored whole, about 220 MB).

The cache folder of one build is about 217 MB (the jar 55 MB, Mojang's server jar, the patched server, the libraries and the packet report).

Downloads are untrusted data: they are only stored, checked against the target's SHA-256 and run as the Paper server they claim to be, in folders of their own.
