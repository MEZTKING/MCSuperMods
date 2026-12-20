# MSM's own Bedrock schemas

MSM's own schemas for the files of a Bedrock add-on that `@minecraft/bedrock-schemas` (MIT, Microsoft) does not cover at the paired Bedrock version (ADR 0155 D14 and A11): shaped, shapeless and furnace recipes (its recipe schema has only the brewing mix), the resource pack's `sounds.json` (the package has a form for it, no schema) and the `.lang` files (a line rule, not JSON).

Only `tools/check-bedrock-addon` and its tests read these files. They sit outside `src/`, so no runtime code imports them and none of it reaches the app. Each target keeps the same bytes (compared by the tool's tests), so a format's version stays in `packages/targets`.

## Sources

Written by MSM from Microsoft's Minecraft Creator documentation (learn.microsoft.com, CC BY 4.0), read on 2026-12-11. No text or file of Microsoft's is copied: the field names, their types and which are required are taken from these pages.

- Shaped recipe: <https://learn.microsoft.com/en-us/minecraft/creator/reference/content/recipereference/examples/recipedefinitions/minecraftrecipe_shaped> (`description`, `tags`, `pattern`, `key`, `result`, `priority`, `assume_symmetry`).
- Shapeless recipe: <https://learn.microsoft.com/en-us/minecraft/creator/reference/content/recipereference/examples/recipedefinitions/minecraftrecipe_shapeless> (`description`, `tags`, `ingredients`, `result`, `priority`).
- Furnace recipe: <https://learn.microsoft.com/en-us/minecraft/creator/reference/content/recipereference/examples/recipedefinitions/minecraftrecipe_furnace> (`description`, `tags`, `input`, `output`; an item as a name or as `item`, `data` and `count`).
- The recipe overview: <https://learn.microsoft.com/en-us/minecraft/creator/reference/content/recipereference/>. The pages do not show `group` or `unlock`; their forms (`group` a text, `unlock` one `{ "context": ... }` or a list of entries each with an `item` or a `tag`) are read from the TypeScript types of `@minecraft/bedrock-schemas` at the paired version (MIT, Microsoft), which the package has for these recipe types although its JSON schemas lack them, and from Bedrock Dedicated Server 1.26.71.1 (B1445), which refuses a list holding a `context` entry at load ("has an invalid unlock ingredient").
- `sounds.json` and `sound_definitions.json`: <https://learn.microsoft.com/en-us/minecraft/creator/documents/addcustomsounds> (`block_sounds`, `entity_sounds` with `defaults` and `entities`, `individual_event_sounds`, `interactive_sounds`; each with `volume`, `pitch` and `events`).
- `.lang` files: <https://learn.microsoft.com/en-us/minecraft/creator/documents/preparingrawtextforlocalization> and the list of a pack's contents, <https://learn.microsoft.com/en-us/minecraft/creator/documents/comprehensivepackcontents> (one `key=value` a line, `##` comments, a comment after the words behind a tab).

Documentation by Microsoft, licensed under CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>). MSM's schemas here are MIT, like the rest of MCSuperMods.

## The files

| File | Checks |
|---|---|
| `recipe_shaped.schema.json` | `minecraft:recipe_shaped` (draft-07) |
| `recipe_shapeless.schema.json` | `minecraft:recipe_shapeless` (draft-07) |
| `recipe_furnace.schema.json` | `minecraft:recipe_furnace` (draft-07) |
| `sounds.schema.json` | the resource pack's `sounds.json` (draft-07) |
| `lang.rule.json` | each line of a `.lang` file: blank, a `##` comment or one `key=value` entry, a key once a file |

Where the pages leave something open, the schemas are strict and say so through the tool: an item name is `namespace:name` (with `:data` where the furnace's input takes one), a recipe's identifier is lower case letters, digits and underscores, and no member the pages do not name is allowed.
