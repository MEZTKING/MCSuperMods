# ADR 0133: Instances for anything

Drafted by the orchestrator (Fable) on 2026-11-23 in its plan; filed by the main session; closed at B772 (2026-12-03), when the plan was deleted and its facts, limits and notes moved here.

**ADR 0133: Instances and servers made from run recipes** (accepted with findings; the defaults are vetoable)

- *Context.* MSM makes one kind of instance: the Fabric test instance, in Prism only, one per Minecraft version, shared by Play, Test in Minecraft and modpack tests (ADRs 0026 and 0084). There is no instance without mods, none per modpack or map, nothing for MultiMC or CurseForge, and no local server. The user asked (2026-11-23) that MSM offer to make whatever instance is needed to run whatever is being made.
- *D1.* Every play, test or open action is described by a run recipe (purpose, owner, Minecraft version, loader, mods, packs, world, what to join), made by pure code in `@msm/interop`.
- *D2.* Managed instances are made per purpose from recipes: the existing test instance unchanged, a Plain instance without a loader, one instance per modpack, and one per further loader when its plan exists. The marker gains a second version. (As built: every writer builds in `<instances>/.msm-staging/<random>/` and renames into place in one step, always `InstanceType=OneSix`; B761 changed `createManagedInstance` the same way, the likely cure of ADR 0026's open item. Names: `MCSuperMods Test (<mc>)`, `MCSuperMods Plain (<mc>)`, `MCSuperMods Pack <name> (<mc>)` and `MCSuperMods Map <name> (<mc>)`; a taken name gets `-2` to `-99`.)
- *D3.* MSM offers before it makes: a card says what will be made; the first time for each kind by default, then by itself. (As built: the setting is in Settings under Instances MSM made; a user who already has the test instance sees no card for it; Test in Minecraft's Create test instance does not show the card yet, see the open follow-ups.)
- *D4.* Prism first, MultiMC and PolyMC by the same writer, CurseForge by its app's own import, the official launcher install-only. (As built, B760 and B768: CurseForge gets a profile `.zip` the user imports with **All Files** and its tick, never a written instance; MultiMC and PolyMC are written only in a folder the user added in Settings that holds `multimc.cfg` or `polymc.cfg`, and only when there is no Prism folder, so Prism always wins with no setting.)
- *D5.* MSM writes only inside folders that hold its marker and files it recorded; removal is by the user, into the recycle bin; tests prove foreign folders are untouched. (As built: B761's test runs every recipe twice against a made-up root with ten foreign instances; B763, B768 and B770 repeat it at their layers; a CurseForge profile is never saved inside a launcher's folders.)
- *D6.* Games and maps that play without mods can be opened in the Plain instance on a world copied by the map export's code. (As built, B760 and B766: the Plain instance has no runtime, so the copied world is opened with the launcher's own `--world`, Prism 9.0 and later and MultiMC; PolyMC users open it from the Singleplayer list. This is an exception to ADR 0084's runtime hook, for Plain only. A map that needs its mod opens in `MCSuperMods Map <name> (<mc>)`, B767.)
- *D7.* A local Fabric server under `<msmHome>/servers/`, started and stopped in sight, joined through the launcher; dev mode stays off on it. (As built, B760 and B762: its state is read from its log lines, never its exit status, because a missing EULA and a taken port both exit 0; `server.properties` is written only while the server is stopped; the white list is on by default on 26.x, so MSM sets `white-list=false` for **Play with friends** with online mode on, a vetoable default whose alternative is the list on with **Let a friend in**; command blocks are the game rule `command_blocks_work`; the Fabric server launcher is recorded by SHA-256 at the first download, no checksum being published; a server folder holds about 131 MB; friends need the same mods.)
- *D8.* The user accepts Minecraft's EULA for a server by their own tick; MSM never does it for them. (As built: Start stays off without the tick; `eula=true` is written only with the acceptance flag, B762 and B769.)
- *D9.* Java is found among what the launchers have; none is bundled or downloaded. (As built: Prism's `<data>/java/`, the official launcher's `runtime\` for the standalone and Store installs, then `JAVA_HOME` and the path; the major from the `release` file. MultiMC brings no Java.)
- *D10.* Downloads only from the Fabric Maven, Fabric's meta service and Modrinth; Mojang's files are fetched by the launcher and by Fabric's server launcher on the user's machine and never bundled. (As built: Fabric's server launcher itself reads Mojang's version manifest and server jar, SHA-1 checked, and Fabric's meta and Maven, with fall-back hosts `meta2`, `meta3`, `maven2` and `maven3.fabricmc.net`; MSM never asks a launcher's metadata server and never reads a launcher's account files.)
- *D11 (from the plan).* A recipe carries the project's target, so a mod on 26.4 gets its own instances beside 26.3's. A version a launcher lacks shows as the launcher's own error at start; MSM does not read a launcher's metadata in advance.
- *Consequences.* Play's safety rule (ADR 0084 D9) now covers several marked folders. The recipe's loader and server kind are the seams a Paper server (ADR 0134) and a NeoForge instance plug into. Main gains a long-lived child process to look after.
- *Consequences (added at close).* Friends need the same mods as the server; the modpack export carries them. Each server folder holds about 130 MB of the game's files. Main looks after one long-lived child process, stopped with the app.

## Findings at the close (B772, 2026-12-03)

What each brief delivered:

- **B760** the spike, `docs/reference/spikes/b760/README.md`: N1 to N16 below; no launcher could be run in the container, so everything a running launcher does is from its source and is on the Windows list.
- **B761** `packages/interop/src/instances/`: `RunRecipe` and `recipeFor`, names, marker version 2 (version 1 still read), `ensureInstance` through a staging folder, `describeRecipe`, `listManaged`, the foreign-folder test; `createManagedInstance` fixed to stage.
- **B762** `packages/interop/src/server/`: layout and marker, the Fabric server launcher with its SHA-256 recorded, `findJava`, `server.properties` key by key, the EULA record, the start command.
- **B763** `app/src/main/platform/instances.ts` and `local-server.ts`: `plan`, `ensure`, `list`, `remove` (recycle bin), `launch`; the server's `prepare`, `acceptEula`, `start`, `stop`, `restart`, a capped log, the process ended with the app; results as `{ ok: false, code, message }`.
- **B764** the offer card and Settings' **Instances MSM made** list with the ask setting.
- **B765** Play and Test in Minecraft through recipes (the card only when something must be made); the no-Prism panel names the launchers that are there.
- **B766** Play without mods: the Plain instance and the game world copied out of the test instance by the map export's code, opened with `--world`.
- **B767** Test modpack in `MCSuperMods Pack <name> (<mc>)` (the shared test instance is never cleared) and **Open in my launcher** after Export as a map.
- **B768** MultiMC and PolyMC by the same writer (`mmcFlavourOf`, `MMC_FLAVOURS`); the CurseForge profile `.zip` in `curseforge-profile.ts`.
- **B769** Play with friends: `ServerPanel.tsx` with the card, the EULA tick and the panel (Join, Restart the server, Stop).
- **B770** e2e `instances-path` and `local-server-path`, with the stub `stub-java.mjs`; green three runs in a row with `modpacks-path`, `maps-path` and `play-path`; no app bug found.
- **B771** guide page `instances.md` and the changed guide pages, the AI helper's Instances paragraph (prompt budget raised to 106,000, ADR 0125 D7), golden queries "test without mods", "curseforge profile" and "multimc"; the CHANGELOG lines (the Plain instance, the offer card and Instances MSM made went out in 1.5.10 and 1.5.11, the rest in 1.5.13).

### The spike's answers (N1 to N16)

| # | Question | Outcome and evidence |
|---|---|---|
| N1 | Does a running Prism list a folder made while it runs? | Answered by the spike from Prism 11.1.1's source: yes, it watches the instances folder, but only a folder that appears whole is seen; the old `createManagedInstance` made the folder first. Fix: staging and one rename (B761). `--launch` to a running Prism ignores an id it cannot resolve; a launch can be checked by `lastLaunchTime`. Unchecked on a real machine (verify at implementation; list item 1). |
| N2 | Plain `mmc-pack.json`, other loaders, lists | Answered from the launchers' metadata: only `net.minecraft` is accepted; ids for Fabric, Quilt (`org.quiltmc.quilt-loader`) and NeoForge (`net.neoforged`) known; Prism lists 26.3 and 26.4-snapshot-7; a missing version fails at start with the launcher's own message (D11). NeoForge for 26.4-snapshot-7 not seen (verify at implementation). |
| N3 | Join a server or a world | Answered from source: `--server` and `--world` from Prism 9.0, turned into vanilla quick play on 26.x; MultiMC both; PolyMC `--server` only. Used by B765, B766 and B769. Whether Prism passes the world folder name unchanged: verify at implementation. |
| N4 | `--import` | Answered from source: one confirming click for a modpack; kept as the fall-back. Whether `overrides/saves/` lands as a world: unchecked on a real machine (list item 12). |
| N5 | MultiMC and PolyMC with the same writer | Answered from source: same files with `InstanceType=OneSix`; the join keys differ; PolyMC has no `--world`; MultiMC chooses no Java 25 by itself. Used by B768; unchecked on a real machine (N16 items 9 and 10). |
| N6 | CurseForge | Answered from CurseForge's support articles and two third-party descriptions: a profile `.zip` through **All Files** and its tick; no written `minecraftinstance.json`. The manifest fields have no official schema; whether the app offers Fabric for 26.3 and 26.4-snapshot-7 and the click count: unchecked on a real machine (N16 item 11, verify at implementation). |
| N7 | The official launcher | Answered from Fabric's installer: a profile in `launcher_profiles.json` (or the Store file) and a version file, only while the launcher is closed. Stays a reserve (B773, not run). |
| N8 | Java | Answered from Prism's source: `<data>/java/<name>/`, the official launcher's `runtime\` for both installs, the `release` file. The folder names and whether Mojang's runtimes ship `release`: unchecked on a real machine (list items 4 and 5, verify at implementation). |
| N9 | The Fabric server launcher | Answered by running it (26.3, Temurin 25): address `meta.fabricmc.net/v2/versions/loader/<mc>/<loader>/<installer>/server/jar`; no checksum published and the bytes are stable, so the SHA-256 is recorded at the first download; the first run downloads Mojang's server; offline afterwards; one process. |
| N10 | `eula.txt` | Answered by running it: written as `eula=false` with exit status 0; `eula=true` starts at once. |
| N11 | `server.properties` | Answered by running it: rewritten on every start (so written only while stopped); `white-list=true` is the 26.x default; no `enable-command-block`; a world type from a pack's data works on a server. Whether an unknown key survives the rewrite: verify at implementation. |
| N12 | Stopping, port | Answered by running it: `stop` on standard input in about 1 s; one process; a taken port exits 0 with "FAILED TO BIND TO PORT", so the port is checked before the start and the log is read. |
| N13 | A map as a server's world | Answered by running it: a copied world folder with its `datapacks/` opens as it was; a resource pack cannot come from the world folder. Whether `Data.Player` of a single-player map is ignored: verify at implementation. |
| N14 | The test instance joining `localhost` | Answered from the runtime's code, not run: dev mode stays quiet on a server; `status.json` then says `world` with `world: null`; main must not leave a stale `play.json` at a join. Unchecked on a real machine (list item 13, verify at implementation). |
| N15 | Open to LAN without a click | Answered by `javap` only: small and the same on both targets (`IntegratedServer.publishServer`); kept as a reserve (B775, not run). |
| N16 | The Windows check list | Written, 14 items, in the spike's README; items 9 to 11 (MultiMC, PolyMC, CurseForge) are the facts B768 marked unchecked. The list is in `docs/HANDOFF.md` "Waiting on the user". |

### Limits (L1 to L4, said in the guide)

1. MSM makes instances for Prism Launcher, and for MultiMC or PolyMC in a folder the user has added; CurseForge by importing a file; the official launcher is install-only.
2. A local server runs on the user's own computer while MSM is open; it is not hosting, and MSM opens no port.
3. Reload works in the single-player test world only; a server needs a restart (**Restart the server**).
4. A world is always made by the game; MSM copies worlds, it does not write them.

### Open follow-ups

- A **Make a CurseForge profile** button showing `describeCurseForgeProfile(recipe)` and `CURSEFORGE_IMPORT_STEPS` (the guide's CurseForge section changes with it).
- The search line "make an instance" (a command or Home entry that opens the offer card); "play with friends" waits on the `playWithFriends` palette command (B735).
- The quit question for a running server belongs in main's `close-guard.ts`.
- A server for a game that plays without mods: a data pack or world for it, and whether a vanilla client joins a Fabric server without mods.
- A non-Prism route for Play and Join (Play and Test in Minecraft still go through `findPrismRoot`); Prism always wins over MultiMC with no setting.
- The modpack card hides **Use one of mine instead…** (no locations passed); Test in Minecraft's Create test instance shows no offer card yet (`TestInMinecraftDialog.tsx`, `App.tsx`'s `createTestInstance`).
- e2e does not yet cover Open in my launcher after Export as a map, a map that needs its mod, MultiMC without Prism, or the CurseForge zip; a map that needs its mod has its Windows check (a map instance opened with `--world` on 26.x) on the list.
- `PlainPlay.tsx` ignores `result.note`, so PolyMC users are not told which world to choose; work folders a crash leaves in `<msmHome>/cache/plain-worlds/` are not cleaned up; Play without mods does not record the rename warnings' exports (ADR 0102); the launcher-not-found note does not name the world.
- After a Fabric loader change `createManagedInstance` rewrites a version 2 marker as version 1; a later brief could update an instance through `ensure` while the game is closed.
- Naming gaps: the server's content jar is named after the mod id and the modpack's after the project folder; `.msm-installed.json` sits in every managed instance's `mods/`.
- `upgrade-before-after.test.tsx` "draws noise settings" ran past its limit under load once (passes alone).
- Reserves not run: B773 an official launcher profile, B774 a Java download (the plan's question 1, default no), B775 Open to LAN from dev mode.

## Status

Accepted with findings (2026-12-03, close B772; briefs B760 to B771; the plan `PLAN-instances.md` is deleted, its facts, limits and notes are above and in `docs/reference/spikes/b760/README.md`). Decided by the orchestrator on the user's request of 2026-11-23 and open to the user's veto. Vetoable defaults: the offer card the first time for each kind, then by itself (D3); Prism always winning over MultiMC; no Java download and none bundled (D9); the server's white list off with online mode on for **Play with friends** (D7); the Plain instance opened with `--world` (D6); CurseForge by an imported profile only. Every launcher fact marked "(verify at implementation)" above waits for the user's Windows check ("Waiting on the user" in `docs/HANDOFF.md`); no launcher was run during the work.

**Amendment (2026-12-06, B792; [ADR 0134](0134-paper-server-plugins.md) D7, F19).** The local server has a second kind: `ServerKind = 'fabric' | 'paper'` in `packages/interop/src/server/layout.ts` (B789). A game that exports as a Paper plugin, on a target with `paper` facts, can run on a local Paper server with the plugin in `plugins/` and no mods, joined by the Plain instance (`--server`); this closes the follow-up "a server for a game without mods" for those games (a data-pack-only game that does not export for Paper still gets the Fabric server).
