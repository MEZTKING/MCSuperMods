# tools/measure-building-facts

Measures a target's building facts (ADR 0145 D8, plugin API `BuildingFacts`) on that target's own vanilla dedicated server and writes them to `packages/targets/<id>/src/building-facts/measured.generated.ts`. Nothing is copied from another tool's table: every answer is the game's.

```
JAVA_HOME=<jdk 25> node tools/measure-building-facts/index.ts            # measure every target and write its facts
JAVA_HOME=<jdk 25> node tools/measure-building-facts/index.ts --check    # measure again, fail when the committed facts differ
node tools/measure-building-facts/index.ts --target <id> --dump facts.json   # also keep what was measured as readable JSON
node tools/measure-building-facts/index.ts --from-dump facts.json        # pack a dump again without a server
```

A run takes about two minutes a target. It needs a JDK the target's server runs on, the server jar (`tools/run-fabric-server`'s cache, `~/.cache/msm-fabric-server`, downloaded from Mojang with its SHA-1 checked when missing) and the network once: the block names of every earlier release come from mcmeta's per-release registries (`misode/mcmeta`, the `summary` and `<release>-registries` branches), fetched at run time and never written into the repository. If that host cannot be reached the tool stops; it does not fall back to another list.

## What it does

The server is started three times in a scratch folder, on a flat world with a fixed seed, and killed if anything fails.

1. **A new world.** The server makes the world and saves it. From the chunks it wrote the tool reads the status key, the full status, the names of the height maps and where the region files are.
2. **Old chunks and templates.** The tool writes chunks into the stopped world and structure templates into a data pack of the world, then starts the server with `--forceUpgrade`:
   - 1.12.2 chunks (data version 1343) holding every numeric id and data pair, 64 a chunk with a gap between them: the legacy table;
   - 1.12.2 chunks with the blocks a block entity decides (beds by colour, skulls by type and rotation, banners by base, note blocks, flower pots by every item name the game's own table knows): the block entity cases;
   - chunks with old block entities, both the ids before 1.11 (`Chest`, `MobSpawner`) and the namespaced ones, one probe with every field and one a field, so each field's new form is read off as the difference from the block entity without it (these chunks are loaded and marked once, so the server saves them with their block entities upgraded);
   - for every release from 1.18 on, a chunk stamped with that release's data version holding every block name of that release in the `{Name, Properties}` palette form: the renames (a name that comes back as another block, with the last data version at which it did);
   - templates stamped with an old data version, placed with `place template ... strict` while the game is frozen (`tick freeze`), so nothing drops or updates: one with every 1.12 named state (the game's own list, 5,485 states) and one a release for 1.13 to 1.17 (names only);
   - a template of today's data version with every block of the target, placed the same way: a block whose own place gets no sky light is a full block, one that gives block light glows, one with a block entity is left out.

   Every answer is read from the saved region files after the server has stopped, not through commands.
3. **The full blocks, with time running.** Each remaining full block is hung in the air. A loot command mines it with a silk touch netherite pickaxe into a chest while the game is frozen (not the same block back: not obtainable); then the game runs 600 sprinted ticks at a random tick speed of 4096 (gone or moved: falls or needs support; another block: burns out).

The names to ask about for 1.12 and 1.13 come from the target's own server jar: `Flattening.java` runs against the unpacked jar and reads the keys of the game's flattening tables by reflection (the class builds its states in code in today's game, so there are no string constants to scan). Only the names are taken from it; every answer comes from the running server.

## The facts file

`encode.ts` packs the measurement: one palette of states by block, the tables as differences of palette indices, the old named states as each block's properties (their states are every combination), everything sorted, as JSON through a raw deflate stream written as base64. The same measurement always gives the same bytes; `--check` is how a second run is compared. Each target's `building-facts/index.ts` unpacks it (`unpackBuildingFacts`) and adds the facts the B1112 spike measured by hand (the folder layouts, the fields a write changes, `place template`).

## Files

- `cli.ts`, `index.ts`: the command line.
- `measure.ts`: the three server runs and what is read from each.
- `legacy.ts`: the 1.12.2 chunks and the probes; `stamped.ts`: stamped chunks and templates; `releases.ts`: the releases and their block names from mcmeta.
- `nbt.ts`, `region.ts`, `states.ts`, `world.ts`: NBT, Anvil region files, block states and reading the saved world, written for this tool (no dependency).
- `server.ts`: the dedicated server's console; `Flattening.java`: the names of the game's flattening tables.
- `encode.ts`: the packed form and the generated module.
