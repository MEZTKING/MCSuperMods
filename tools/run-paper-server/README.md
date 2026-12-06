# run-paper-server

Headless Paper server check (B787, ADR 0134 D6): a real Paper server with headless stand-in players, run on a data pack and a sample's parity checks. Part 1 (wave C1) runs the sample's plain data pack zip; part 2 (wave C2) adds the exported Paper plugin (`--plugin`) and the workflow `.github/workflows/engine-paper.yml`.

```sh
MSM_RUNTIME_JAR=<any runtime jar> MSM_SAMPLE_GAME_MODES_OUT=<folder> \
  pnpm --filter @msm/exporters exec vitest run test/sample-game-modes.golden.test.ts
JAVA_HOME=<JDK 25> node tools/run-paper-server/index.ts --facts <folder>/packs.json \
  --build <n> --sha256 <hex> --datapack <folder>/msm_sample_game_modes.zip \
  --checks sample-game-modes --work <dir> --cache <dir> [--report <file>]
```

`--help` lists every option. The golden test writes the vanilla data pack zip and `packs.json` (`minecraft`, and each zip's `skippedFunctions`: the bridge's three functions, which call a command only a runtime registers, so they fail to load on a server without one). Its `fabric-facts.json` works too (only `minecraft` is read; then no function may fail to load). The runtime jar is only nested into the Fabric content jar the same test writes, so any jar with a `fabric.mod.json` carrying a `version` will do for this tool.

In part 1 the build and its checksum come from the command line: section 1 of `docs/PLAN-paper.md` names the pinned build and its SHA-256. Part 2 moves them into the facts file, read from the target's Paper facts (`Target.paper`). No version is written in the tool.

## What it does

1. **Fill** (`fill.ts`). One call to PaperMC's Fill v3 service, `https://fill.papermc.io/v3/projects/paper/versions/<mc>/builds/<build>`; the answer's `server:default` download must carry the same SHA-256 as `--sha256` and point into `papermc.io`, or the run stops before downloading. The jar comes from `fill-data.papermc.io`, is checked again against the SHA-256 and is kept as `<cache>/<sha256>/paper.jar`; a later run reads it from there with no network (the bytes are hashed again first). Every request sends `MCSuperMods-ci/<version> (+https://github.com/MEZTKING/MCSuperMods)`, where the version is the root `package.json`'s or, as it has none, the app's.
2. **Paper's launcher, once per build** (`server.ts`, `ensureUnpacked`). `java -Dpaperclip.patchonly=true -jar paper.jar` in the cache folder: Paper's launcher downloads Mojang's server jar from `piston-data.mojang.com` (into `cache/`), patches it (`versions/`) and unpacks the libraries (`libraries/`), then stops without starting a server. A `.unpacked` marker keeps it from running again.
3. **The packet report, once per build** (`bot/report.ts`). `java -DbundlerMainClass=net.minecraft.data.Main -jar cache/mojang_<mc>.jar --reports` in a scratch folder of its own; only `reports/packets.json` is kept, in the cache folder. Packet ids are read from it at run time and are never committed.
4. **The run folder** (`--work`). Made fresh at each run, and only ever emptied when it holds the tool's marker `.run-paper-server` (any other non-empty folder is refused). It links `paper.jar`, `cache/`, `libraries/` and `versions/` to the cache, and gets `eula.txt` (the EULA is accepted only in this throwaway folder), `server.properties` (`online-mode=false`, `server-ip=127.0.0.1`, a free port, `white-list=false`, `spawn-protection=0`, `level-type` set to the check suite's World Type) and the data pack in `world/datapacks/`.
5. **The server.** `java -Xmx2G -jar paper.jar --nogui` with the console on standard input; the output is echoed (unless `--quiet`), stripped of Paper's colour codes and kept as `<work>/run-paper-server.log`. Once `Done (` is logged, the tool asks the server's status for its protocol number (so none is written in the tool), runs the check suite, sends `stop` and waits (60 s at most, then kills it; `--timeout`, default 900 s, kills a hung run). A server is killed when the tool itself ends early.
6. **Passes** (exit 0) when the log has `Done (`, every check passed, the server exited with 0, and the log has no ERROR or FATAL line, no `[msm_paper]` error, no `Failed to load datapacks`, `Couldn't load tag`, `Couldn't parse`, `Registry loading errors` or `Errors in registry` line, and no `Failed to load function` but for the facts' `skippedFunctions`. `--report <file>` writes the rows, the failures and the times as JSON.

## The stand-in players (`bot/`)

A minimal offline-mode client ported from the B780 spike's `bot.mjs`, with Node's `net` and `zlib` only: it logs in, finishes the configuration phase (echoing the known packs, answering keep-alives and pings), confirms teleports, and can break a block in creative, run a command, respawn and click a menu slot. It keeps the chat, titles, teams (`set_player_team`), health, menus, dialogs, death screens (`player_combat_kill`) and the acknowledged block action sequence (`block_changed_ack`) it is sent.

`bot/packets.ts` holds the wire format and, per target, the few bodies whose layout changes between Minecraft versions (`PACKET_FORMATS`, keyed by the facts' `minecraft`): `client_information`, the teleport confirmation (on MSM's first target it carries the id, the position and both rotations, B780 P7), `player_position`, `set_player_team` (read on a real server in B787: the three texts first, then the name tag visibility, the collision rule, the colour as an optional and the option flags) and `container_click`. A version without an entry is refused with a message; a new target adds its entry and a test.

## Check suites (`checks/`)

`sample-game-modes`: the seven checks of `SampleGameModesParityTest` (`fixtures/sample-game-modes`), ported from the spike's `parity.mjs`, with the expectations of the fixture README's "Vanilla data pack" column (no Rules, no lucky block, the bridge's functions absent). The World Type is `msm_sample_game_modes:sky_survival`. The spike read the game's state through its own plugin's probes; with no plugin here, every probe is a vanilla console command, answered as `System chat:` lines and matched by the answer's own wording so that a stray line is never taken for one: `execute if block|entity` (advancements, tags, game mode, effects, no team), `clear <player> minecraft:bread 0` (bread), `data get` (storage, health, a chest's loot table, the world spawn read from a marker summoned where the console's commands run), `scoreboard players get`, `bossbar get`, `difficulty`, `locate biome`, and `team modify ... color|friendlyFire` and `scoreboard objectives setdisplay sidebar` answering "Nothing changed". What only a player's client sees comes from the stand-in players: the teams' prefixes and colours, chat, titles and the death screen. The one block's breaks wait for the server's acknowledgement before the next read. A run checks 60 rows (the spike's zip run had 58; the team rows are split between the console and a player's view, and the goals tab is read from a player).

`bridge` (false here) is for part 2: with the pack inside the Paper runtime's jar, the bridge's three functions load and their signals reach the runtime, counted from its log lines.

## Tests

`pnpm --filter @msm/tools test` (or `pnpm exec vitest run run-paper-server` in `tools/`). No network: Fill is an injected fake, the stand-in player is driven by a packet stream written in the tests with invented ids, and the console by fakes that answer from a table.

## Times (B787, 2026-12-06, a shared 4-core cloud container, Paper build 273, JDK 25)

| Run | Wall | Fill | Launcher | Report | Start to `Done (` | Checks | Stop |
|---|---|---|---|---|---|---|---|
| First (empty cache) | 67.5 s | 1.0 s (55.3 MB) | 6.5 s | 15.3 s | 20.7 s | 22.4 s | 1.1 s |
| Cached | 45.7 s | 0.1 s | 0 | 0 | 21.1 s | 22.5 s | 1.4 s |

The cache folder of one build is about 217 MB (the jar 55 MB, Mojang's server jar, the patched server, the libraries and the packet report).

Downloads are untrusted data: they are only stored, checked against the target's SHA-256 and run as the Paper server they claim to be, in folders of their own.
