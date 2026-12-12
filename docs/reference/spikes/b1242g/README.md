# B1242g: the id spaces of MSM's own kinds, measured

[ADR 0156](../../../adr/0156-ids-unique-per-id-space.md) D9 for wave I1b of `PLAN-import-packs-and-mods.md` (deleted at its close B1256, folded into ADR 0151): each `msm:*` kind declares the id spaces it really holds, so the user's own block, mob or effect may share its name with a recipe, a loot table or a tag, as vanilla's do. Measured on 2026-12-11 at `040bbac0` for the targets 26.3 and 26.4-snapshot-7, without Gradle and without the game.

## How it was measured

A space is held when either of these is true for an element's own id:

1. **The runtime registers the id in a registry.** Read from `engine-mod/src/main/java/dev/mcsupermods/runtime/` (read only): every `Registry.register` and every `containsKey` check before one (`registry/MsmRegistrar.java`, `container/BlockEntityHooks.java`, `display/BlockDisplays.java`, `machine/MachineRecipes.java`, `fluid/MsmFluids.java`, `boat/MsmBoats.java`, `vehicle/MsmVehicles.java`, `MsmEntityRegistrar.java`, `mob/MsmProfessions.java`, `mob/VillagerTypes.java`, `MsmCreativeTabs.java`, `MsmParticles.java`, `MsmStats.java`, `MsmGameRules.java`). `loader/DefinitionScanner.java` keeps each definition with its folder (`RawDefinition.kind`), and `dev/EventOverlay.java` keys overlays by kind and id, so two definitions of different folders with one id stay apart inside the runtime.
2. **Lowering writes a file at the id's own place** (`assets/<ns>/<folder>/<path>.*`, `data/<ns>/<folder>/<path>.*`): the Minecraft file kind of that folder. Measured three ways, on both targets:
   - one element of every kind at `demo:x`, from its default data and from the data of each of its templates (the probe that became the pairwise test, `packages/exporters/test/id-spaces.test.ts`);
   - every element of the 244 projects on disk (`examples/`, `fixtures/`, the test fixtures under `packages/`), lowered through `lowerProjectAsync` with the built-in plugins, each element's files read by `onLowered` and its own path written as `{p}` (`items/{p}_bucket.json`), so the files a kind derives from its id are compared too;
   - for files merged key by key (language files, `sounds.json`), the keys, with the id written as `{ns.p}`.

Then, for every pair of kinds whose proposed spaces do not meet, no file, and no key of a merged file, may be written by both. One pair met that way: a fluid's bucket and a mob's bucket are both the item `<id>_bucket` (`items/{p}_bucket.json`, `item.{ns.p}_bucket`), so the two kinds share the space `msm:bucket` below.

## The table

| Kind | Spaces | How measured |
| --- | --- | --- |
| `msm:block` | `block`, `item`, `block_definition`, `item_definition`, `block_entity_type`, `recipe_type`, `recipe_serializer`, `block_sound_set` | The block and its item at the block's id (`MsmRegistrar`, unless the block names another item, as seeds do); a container's, machine's or display's block entity type, a machine's recipe type and serialiser at the block's id (`BlockEntityHooks`, `BlockDisplays`, `MachineRecipes`); lowering writes `blockstates/<p>`, `items/<p>`, and on 26.4 with own sounds `block_sound_set/<p>`. Its loot table is `blocks/<p>`, its models `block/<p>` and `item/<p>`, its machine recipes `<p>/<name>`: other ids. |
| `msm:item` | `item`, `item_definition`, `entity_type`, `recipe` | The item (`MsmRegistrar`) and `items/<p>`; a boat (`msm:boat`) registers its entity type at the item's id (`MsmBoats`) and lowering writes its crafting recipe at `recipe/<p>` (`lowering/boat.ts`). |
| `msm:effect` | `mob_effect` | `MsmRegistrar`; its only file is the runtime definition. |
| `msm:potion` | `potion` | `MsmRegistrar`; `long_<p>`, `strong_<p>` and the brewing recipes `brewing/...` are other ids. |
| `msm:particle` | `particle_type`, `particle` | `MsmParticles`; lowering writes the particle description `particles/<p>`, the file of `minecraft:particle`. |
| `msm:creative_tab` | `creative_mode_tab` | `MsmCreativeTabs`. |
| `msm:fluid` | `fluid`, `block`, `block_definition`, `msm:bucket` | The fluid (and `flowing_<p>` on 26.3) and its liquid block at its id (`MsmFluids`), `blockstates/<p>`; the bucket `<p>_bucket`, shared with a mob in a bucket. The cauldron `<p>_cauldron` and bottle `<p>_bottle` are other ids. |
| `msm:mod` | `msm:mod` | Writes `fabric.mod.json` only, at no game id. |
| `msm:biome_addition` | `msm:biome_addition` | Its runtime definition only; nothing registered. |
| `msm:loot_addition` | `msm:loot_addition` | Its runtime definition only; nothing registered. |
| `msm:vanilla_block_rules` | `msm:vanilla_block_rules` | Its runtime definition only; nothing registered. |
| `msm:screen` | `msm:screen` | Its runtime definition only; every screen shares one menu type of the runtime's own id (`MsmScreens`). |
| `msm:entity` | `entity_type`, `msm:bucket` | `MsmEntityRegistrar`; the spawn egg `<p>_spawn_egg` is another id; a mob in a bucket (`msm:bucketable`) registers the item `<p>_bucket`, as a fluid does. |
| `msm:vehicle` | `entity_type`, `item`, `item_definition` | `MsmVehicles` registers the entity type and the item at the vehicle's id; lowering writes `items/<p>`. |
| `msm:villager_profession` | `villager_profession`, `point_of_interest_type` | `MsmProfessions` registers both at the profession's id; its trade sets and their tags are `<p>/level_<n>`. |
| `msm:villager_type` | `villager_type` | `VillagerTypes`. |
| `msm:geo_model` | `geo_model` | Its one file `geckolib/models/<p>.geo.json`. |
| `msm:animation` | `animation` | Its one file `geckolib/animations/<p>.animation.json`. |
| `msm:script` | `msm:script` | Its one file `msm/<ns>/script/<p>.ts`. |
| `msm:command` | `msm:command` | Its runtime definition only; the command's name is its own field. |
| `msm:game_rule` | `game_rule` | `MsmGameRules`. |
| `msm:stat` | `custom_stat` | `MsmStats`. |
| `msm:key_bind` | `msm:key_bind` | Its runtime definition only (a key mapping of the runtime's own). |
| `msm:hud` | `msm:hud` | Its runtime definition only. |
| `msm:rules` | `*` | A rule book's id names its counters, its generated script (`script/rules/<p>`), run functions and Paper files; kept as today. |
| `msm:world_setup`, `msm:one_block`, `msm:team`, `msm:objective`, `msm:timer`, `msm:area`, `msm:game`, `msm:kit`, `msm:story`, `msm:main_lobby` | `*` | A games element's id names scoreboard objectives, teams, boss bars, entity tags, storage and functions inside commands (`lowering/shared-functions.ts`: `objectiveName`, `teamName`, `timerBossBar`), which no output path shows, so the pairwise test cannot hold a narrower space. |
| `msm:building` | `*` | Not in this brief's files (`@msm/plugin-structures`). It writes only `build/<p>` functions, at another id; a narrower space is a one-line follow-up. |
| `msm:world_design` | `*` | Not in this brief's files (`@msm/plugin-worldgen`). It writes `worldgen/world_preset/<p>` at its own id and its density functions and noises under `<p>/`; `worldgen/world_preset` plus its own is the likely space, for a follow-up. |

Spaces that are no registry (`msm:mod`, `msm:screen` and the like) are the kind's own registry as `ElementKind.registry` would default it (the kind id), so such an element clashes only with another of its kind. `msm:bucket` names ids derived from the element's own, the one case the measure found.

## What it allows, and what stays refused

- A block, a mob, an effect, a potion, a particle, a creative tab, a statistic or a game rule may share its name with a recipe, a loot table, any tag, an advancement or a function; a mob with its model and animation; a block with an effect, a mob or a potion.
- **An item may not share its name with a recipe**, because a boat item writes its own recipe at its id and the spaces are per kind. Vanilla's `minecraft:oak_planks` (an item and a recipe) is therefore possible for a block and its recipe, not for an item and its recipe. A follow-up could move the boat's recipe to another id, which changes the `examples/popular/willow_boats` golden, or check that one case by a validator instead of the space; an orchestrator choice.
- Two entity types (a mob and a vehicle, a mob and a boat), two items (a block's item, an item, a vehicle), two blocks (a block and a fluid), a fluid and a mob in a bucket, a block and a block state, an item and an item model definition, a particle and a particle description: refused as before.

## Checks

- `packages/exporters/test/id-spaces.test.ts`: the table above (every `msm:*` kind listed, the `*` kinds declare none); kinds that must clash do and the sharings above do not; one element of every kind at `demo:x` from its default and every template on both targets with no file, or key of a merged file, written by two kinds whose spaces do not meet; core's clash fixture (an `msm:block`, a recipe and a loot table `demo:ruby_block`) exported as a Fabric mod jar and as vanilla packs on both targets with no `lowering.conflict`, `lowering.merge-conflict` or `element.duplicate-id`; the Java project eject on 26.3 (26.4 has no Java generator) of a block, a recipe, a loot table, an effect, a potion, a particle, a creative tab, a statistic, a game rule, a command, a mob and a villager type all named `demo:ruby`: no error, no file written twice, and every class's static fields unique (`ModBlocks`, `ModEffects`, `ModEntities` and the others each hold their own `RUBY`).
- `@msm/plugin-blocks-items`' generated-id checks (a fluid's bucket and bottle, a block's second block, a boat's chest boat and planks, a fluid's cauldron) count an element as taking the id only when its kind's spaces meet the generated thing's (`src/kinds/id-spaces.ts`, `spacesOfKind`, `takenIn`); a kind of another plugin counts as `*`, as before.

The game check of such a mod (a block and a recipe of one name, played) is a line for B1256's in-game checks.
