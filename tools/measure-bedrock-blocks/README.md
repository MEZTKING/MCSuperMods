# tools/measure-bedrock-blocks

Measures the block tables between a target's Java states and the paired Bedrock version's (ADR 0146 A8, plugin API `BedrockBlockTables`) and the item tables between its Java items and the paired Bedrock version's (ADR 0155 D7), and writes them to `packages/targets/<id>/src/conversion-facts/tables/measured.generated.ts` and `items.generated.ts`. Nothing is copied from another tool's table: every answer is the game's or the pinned converter's.

```
JAVA_HOME=<jdk 25> node tools/measure-bedrock-blocks/index.ts            # measure, write every target's tables and measured.json
JAVA_HOME=<jdk 25> node tools/measure-bedrock-blocks/index.ts --check    # measure again, fail when a committed file differs
node tools/measure-bedrock-blocks/index.ts --chunker <jar>               # use a jar already downloaded (size and SHA-256 are checked)
node tools/measure-bedrock-blocks/index.ts --dump rows.json              # also keep what was measured as readable JSON
node tools/measure-bedrock-blocks/index.ts --from-dump rows.json         # pack a dump again without a server or the converter
```

A run takes a little over a minute. It needs a JDK the target's server and the converter run on, the server jar (`tools/run-fabric-server`'s cache, `~/.cache/msm-fabric-server`, downloaded from Mojang with its SHA-1 checked when missing) and the pinned converter's jar (downloaded once into the same cache from the address in the target's conversion facts, its size and SHA-256 checked before it is kept; never committed). A second run gives the same bytes.

## What it does

1. **The every-state world.** The target's own dedicated server starts on a flat world in a scratch folder. Functions of a data pack in that world place every state of the target's block list (`vendor/mcmeta/blocks.json`), each at a place of its own with a free block on every side, by `setblock ... strict` while the game is frozen (`tick freeze`), so nothing updates and the game itself confirms each state. `fillbiome` sets a cell of every biome beside them. The tool reads the saved region files and stops unless every state was saved exactly as placed.

   **The item pass** is in the same world and the same frozen run: every item of the target's item registry (`vendor/mcmeta/registries.json`) but the empty slot (`minecraft:air`), sorted, one stack of one without components a slot, 27 to a chest, the chests (`setblock ... strict`, filled by `item replace`) a free block apart beyond the biomes' cells, in functions after the blocks'. The tool stops unless every slot was saved as filled.
2. **To Bedrock.** `@msm/interop`'s runner (`convert/`) runs the pinned converter to the target's paired Bedrock format, with the settings of the target's facts. `@msm/interop`'s Bedrock reader (`bedrock/`) reads what stands at every place: the block with its typed state values, the block of the second layer (a waterlogged block's water), the block entity, and the biome number of every cell; and every chest slot's item: its name and data value (`Damage`), or an empty slot.
3. **And back.** The runner converts the Bedrock world back to the target's Java format, and the tool reads it as it read the first world: each slot's item, its stack size and the components it came back with.

The measured biome numbers are held against the target's `biomeIds`, `biomesWithoutId` and `fallbackBiome`; a difference fails the run.

A target the converter has no format for (`formats.javaIsOwn` false) is not run: its rows follow from the rows of the measured target that has its format (`derive.ts`). A block that format lacks takes the rows of its stand-in from the target's facts (`standIns.blocks`), and a property that format lacks is dropped. An item that format lacks takes the rows of its stand-in block's item, as a run hands the converter the stand-in's item (ADR 0146 A4); an item with no stand-in, or whose stand-in block is no item, reaches Bedrock as nothing (an empty slot) and comes back as nothing.

## What it writes

- **`tables/measured.generated.ts`** of each target: the rows packed by rule (`encode.ts`), as JSON through a raw deflate stream written as base64. A block's states are every combination of its properties, and each thing the tables say about a state (the Bedrock name, each Bedrock state value with its type, the second layer, the Java state that came back) is stored as the fewest properties that decide it, with one answer a combination of their values; blocks of one shape share their rules. The rules are found from the rows alone, and the tool unpacks every pack with the target's own `tables/unpack.ts` and compares it with the rows before it writes anything. Both targets' files are about 36 KB together.
- **`tables/items.generated.ts`** of each target: the item rows packed as `PackedItemTables` of the target's `tables/items-unpack.ts`, deflated and written as base64 like the block tables. The items are named through the block tables: the blocks that are also items are run lengths over the block tables' sorted names, and only the items that are no block are written out; an item is listed only when its Bedrock item is not its own name with data value 0, or when it does not come back as itself. `unpackItemTables(items, blocks)` gives every Java item's Bedrock item (`toBedrock`), every Bedrock item's Java item by `name` or `name:data` (`toJava`, a measured table: where several Java items share a Bedrock item, the item itself when it is one of them, else the first by name), every Java item's way back (`back`) and the items that do not reach Bedrock (`notCarried`). The tool unpacks every pack with it and compares it with the rows before it writes anything. Both targets' payloads are within 10 KB together (the tool's test holds it). The plugin API's type and the facts' hook are B1302's.
- **`measured.json`** beside the tool: for a measured target the numbers (states, Bedrock states, second layers, what became air, the share one to one, what came back the same, the states lost by property) and the **candidates** for the hand-written block-entity kinds: every Bedrock block with states that came back as several Java states, the block entity's `id`, what it decides (the Java block, or a property) and every field that decides it alone with the answer by the field's value. For a derived target: the stand-ins used and the properties dropped. Under `items`, for a measured target: the items placed, the Bedrock items they became, how many have another name or a data value, the items that became air or came back as air or as another item (named), the items that came back with components (by component), stacks whose size changed, and the Bedrock items several Java items share; for a derived target: the items that took a stand-in block's item and the items that reach Bedrock as nothing.

`toJava` is a second measured table, not the first turned round. Where several Java states share a Bedrock state and came back differently, it holds the answer with the fewest properties off their defaults (the first in the blocks' order among equals); the block entity decides between them. Its key for a block with a second layer is the state's key, a `+` and the second layer's key.

## The hand-written list

`packages/targets/<id>/src/conversion-facts/block-entity-kinds.ts` (the same file in both targets) is written by hand from the candidates: the kinds whose block entity chooses the Java block (banners, beds, the flower pot) in the plugin API's form, and the ones whose block entity chooses a property (shulker boxes, chests, copper golem statues, note blocks, pistons, heads), which the API cannot name yet, listed as not carried with what was measured. This tool's tests hold every line of both lists against `measured.json`.

## Files

- `cli.ts`, `index.ts`: the command line.
- `plan.ts`: the places, the chests of the item pass, the functions and the console commands.
- `measure.ts`: the server run, the two conversions and the reading of the three worlds.
- `encode.ts`: the packed forms and the generated modules; `derive.ts`: a target without a format of its own.
- `report.ts`: the numbers, the candidates and the comparison of a pack with its rows.

The server's console, the NBT and region readers and the block states are `tools/measure-building-facts`'s.
