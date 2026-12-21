# tools/measure-bedrock-recipes

Measures which items Minecraft's own Bedrock recipes already cook at each furnace station, and writes the list into each target's Bedrock add-on facts (`packages/targets/<id>/src/bedrock-addon-facts/cooked-by-minecraft.json`, read as `BedrockRecipeFacts.cookedByMinecraft`, plugin API 1.58.0). ADR 0160 F22, fix FX15.

```
node tools/measure-bedrock-recipes/index.ts --server <folder>            # write every target's file
node tools/measure-bedrock-recipes/index.ts --server <folder> --check    # fail when a committed file differs
node tools/measure-bedrock-recipes/index.ts --server <folder> --server-version <version>
```

## Why

Bedrock keeps one furnace-type recipe for each input at a station. A project's furnace, blast furnace, smoker or campfire recipe whose input Minecraft already cooks there makes Bedrock Dedicated Server log "Skipping duplicate furnace recipe" (an error), where a Java data pack's recipe beside Minecraft's is simply a second recipe (B1445, `docs/reference/spikes/b1445/README.md`). With this list the Bedrock lowering of a recipe (`@msm/plugin-datapack`'s `src/bedrock/recipes.ts`) leaves such a recipe out and says so in words. A crafting recipe with the same ingredients as one of Minecraft's needs nothing: Bedrock adds both, with a warning.

## It needs your own agreement to Mojang's terms

Bedrock Dedicated Server is Mojang's software, downloaded from minecraft.net under the Minecraft End User License Agreement and Privacy Policy. Only you can agree to them: download and unpack the server yourself into a folder outside the repository. This tool never downloads anything and never starts the server; it only reads the folder you give it. It is **never run in CI**. No recipe file, archive or other file of the server is committed, cached or put in a workflow: the written file holds only item names (Java ids), the station tags, the names of the packs read and the server's version.

## What it does

1. Finds the server's version in its log (`Dedicated_Server.txt`, the line `Version: ...`), or takes `--server-version`.
2. For each built-in target with Bedrock add-on facts and measured item tables (`Target.loadBedrockAddonFacts`, `ConversionFacts.bedrock.loadItemTables`), stacks the vanilla behaviour packs of `behavior_packs/` a world of the paired Bedrock version loads: `vanilla`, then every `vanilla_<version>` up to and including the paired version, oldest first. Education Edition's `chemistry` packs, the experiments and the editor's packs are left aside.
3. Reads each pack's `__brarchive/recipes.brarchive` (Bedrock's packed folder of JSON files: a 16-byte header with a magic number and the count, a table of 256-byte entries with each file's name, offset and length, then the texts) and keeps each recipe by its identifier, a later pack's recipe replacing an older one (later packs retag old ones `deprecated`).
4. Takes the furnace recipes (`minecraft:recipe_furnace`) at the stations the facts' furnace recipe types name (`furnace`, `blast_furnace`, `smoker`, `campfire`, `soul_campfire`) and turns each input into the Java item through the target's measured `toJava` table (`name`, or `name:data` when the data value is not 0).
5. Writes the file, its keys sorted: `stations` (each station's Java items, sorted) and `measured` (the server's version, the paired version, the packs read, the older names read and the item tags not expanded, and a note).

Four inputs Minecraft's recipes still write by Bedrock's older names are read through a hand-written list (`OLDER_NAMES` in `read.ts`), each checked against its recipe's output: `minecraft:fish` (cod, cooked to cooked fish), `minecraft:muttonRaw` (mutton), `minecraft:horsearmorgold` and `minecraft:horsearmoriron` (the golden and iron horse armour, smelted to nuggets). Any other name the item tables do not have stops the run, so a newer server's new name is looked at by hand.

**An item tag as an input is not expanded.** Minecraft's furnace takes one tag, `minecraft:logs_that_burn` (logs to charcoal); the file names it under `tagsNotExpanded` and leaves it out of the lists, so a project recipe that cooks a log in a furnace is not left out on this account.

## What was measured

On 2026-12-21, from **Bedrock Dedicated Server 1.26.71.1** (the copy B1445 unpacked in a session's scratchpad after the user agreed to Mojang's terms). That server is **newer than the paired version 1.26.60** of both built-in targets: no 1.26.60 server was offered, so the packs were cut at 1.26.60 by name (`vanilla_1.26.70` was left out; it has no furnace recipe), but each older pack is the 1.26.71.1 server's copy. Both targets' files are the same (they pair with the same Bedrock version): furnace 133 items, blast furnace 62, smoker 9, campfire 9, soul campfire 9; one tag not expanded; the four older names above.

Rerun it when a target's paired Bedrock version moves, with a server of that version where one is offered.

## Files

- `index.ts`: the entry (module hooks, then `cli.ts`).
- `cli.ts`: the command line, the targets, writing and checking.
- `read.ts`: the archive reader, the stacking, the inputs and the file's text (pure).
- `measure-bedrock-recipes.test.ts`: the reader, the stacking and the lists over made-up archives (nothing of Mojang's), and the committed files' form.
