# B1445: MSM's add-ons on a Bedrock Dedicated Server

Reserve B1445 of [ADR 0160](../../../adr/0160-bedrock-projects.md) (Bedrock projects; BPQ11, F19): do the add-ons **Export for Bedrock** makes load on a real Bedrock server? Run on 2026-12-20 in a worktree after `ef7b838c`, on the cloud machine (Linux x86_64, Node 22), once the user had agreed to Mojang's terms (`docs/HANDOFF.md` item 67, "Agreed 2026-12-20").

## The licence

The user agreed on 2026-12-20 to the Minecraft End User License Agreement and Privacy Policy for downloading Bedrock Dedicated Server for Linux and running it in a session's scratchpad only. So the server was downloaded and unpacked only in the session's scratchpad, outside the worktree. No file of the server, no log beyond the error lines quoted below and none of Mojang's vanilla pack content is in the repository, a cache or a workflow, and CI never runs the server check.

## The server

- **Version:** Bedrock Dedicated Server for Linux **1.26.71.1** (build 54583820, branch `r/26_u7`), the `serverBedrockLinux` link of `net-secondary.web.minecraft-services.net/api/v1.0/download/links` on the day. It is newer than the paired version of both targets' Bedrock facts (1.26.60); no 1.26.60 server was offered, so a part that 1.26.60 takes and 1.26.71 refuses, or the other way round, would not show here.
- **The zip:** `bedrock-server-1.26.71.1.zip`, 102,077,898 bytes, SHA-256 `dfc2a3ff333d486442b774afac16ea1ef45bdb6f52bdd894add89573fbba2bb6` (recorded here, not in the code).
- **Run:** `LD_LIBRARY_PATH=. ./bedrock_server` in the unpacked folder, `stop` on stdin. No extra Ubuntu library was needed (`ldd` found every one). The server binds UDP locally and, at each start, signs in to Microsoft's signalling service ("Signed in to signaling service successfully"); nobody joined. The content log was sent to the console (`content-log-console-output-enabled=true`, level `info`); `content-log-file-enabled=true` also wrote `ContentLog*.txt`, which says the same.
- **The tool:** `node tools/check-bedrock-addon/index.ts --server <folder> --sample --library` (new in this brief; `tools/check-bedrock-addon/README.md`, "On a Bedrock Dedicated Server"). It exports the sample and every library entry the floor counts with the real exporter as pack folders, each with UUIDs of its own and each library entry in a namespace of its own (`msm_l<n>`), puts twenty a start into a fresh world through `@msm/interop`'s `writeBedrockWorldPacks`, starts the server, stops it at "Server started." and gives every warning and error to the add-on it names; an add-on with a line runs again alone. An empty world first gives the server's own lines (five: the allow list's notice), which are not counted. Both targets took about two minutes together, ten server starts a target.

## Counts

84 add-ons a target: MSM's sample and the 83 library entries with nothing left out.

| Target | Before the fixes | After the fixes |
|---|---|---|
| `mc-26.4` | 64 clean, 0 with warnings only, 20 with errors (38 starts) | 82 clean, 1 with warnings, 1 with errors (10 starts) |
| `mc-26.3` | 64 clean, 0 with warnings only, 20 with errors (38 starts) | 82 clean, 1 with warnings, 1 with errors (10 starts) |

Every behaviour pack was in the server's `Pack Stack` line in every run.

## Every distinct line and what was done

1. **Fixed: a recipe's `unlock`.** 90 lines in each of two forms, on every shaped and shapeless recipe (the sample, `starter:bedrock-blocks`, `bedrock-crafting`, `bedrock-tools`, `consumable`, `custom-sword`, `food`, `simple-block`, `totem`, `weapon` and their examples, `example_flow_ember_totem`, `frost_blade`, `golden_pear`, `moss_bricks`, `sky_tonic`, `storm_mace`, `example_popular_paper_glider`):
   `ERROR [Recipes] recipes/msm_sample_bedrock/ruby_block_from_rubies.json | msm_sample_bedrock:ruby_block_from_rubies | Recipe ingredient is invalid: Must contain either a valid item name or item tag` and `... | Recipe: msm_sample_bedrock:ruby_block_from_rubies has an invalid unlock ingredient`.
   The lowering wrote `"unlock": [{ "context": "AlwaysUnlocked" }]`. Tried on the server: `"unlock": { "context": "AlwaysUnlocked" }` and `"unlock": [{ "item": ... }]` both load clean; a list holding a context is read as a list of ingredients and refused, so the recipe was not unlocked. The lowering (`packages/plugins/datapack/src/bedrock/recipes.ts`) now writes the one object, MSM's own recipe schemas in both targets (`bedrock-schemas/recipe_*.schema.json`, `SOURCE.md`) take one context object or a list of items and tags, a tool test fails on the old form, and the sample's goldens moved (four recipe files).
2. **Fixed: an item's `minecraft:damage`.** 16 lines a target, on the jade tools of `starter:bedrock-tools` and `example:example_bedrock_tools`:
   `ERROR [Item] Error Parsing Item 'msm_l101:jade_axe':`, then `ERROR [Item] Failed to parse field ' -> components -> minecraft:damage: invalid numeric value'` and `... expected an object'`. The item was refused whole. The lowering wrote Java's attack damage with its fraction (8.5, 5.5, 3.5, 0.5); the server takes a whole number (the sample's `6` loads). `packages/plugins/blocks-items/src/bedrock/items.ts` now writes the nearest whole number (halves up), as nothing else of the item changes; its test pins 3.5 as 4. The offline checker cannot see this: the schemas package has no schema for the item's `minecraft:damage` (F23).
3. **Left: the sample's furnace recipe has the input of one of Minecraft's.** The sample's smelting of redstone ore into a ruby:
   `ERROR [Recipes] recipes/furnace_redstone_ore.json | minecraft:furnace_redstone_ore | Recipe "minecraft:furnace_redstone_ore" has the same ingredients as msm_sample_bedrock:ruby's recipe but outputs minecraft:redstone instead. Skipping duplicate furnace recipe.`
   Bedrock keeps one furnace recipe an input, where a Java data pack's recipe beside Minecraft's is simply a second recipe; which one Bedrock keeps the log does not say. Not the exporter's mistake in shape: the facts have no table of Minecraft's own Bedrock recipes, so the exporter cannot say so today (F22). The sample stays as it is (its Java side is pinned by other goldens), so `--server --sample` exits 1 until F22 is done.
4. **Left: a crafting recipe with the ingredients of Minecraft's diamond sword.** `example:example_flow_frost_blade`:
   `WARN [Recipes] recipes/diamond_sword.json | minecraft:diamond_sword | Recipe "minecraft:diamond_sword" has the same ingredients as msm_l359:frost_blade's recipe but outputs minecraft:diamond_sword instead. Adding duplicate crafting_table recipe.`
   A warning only: Bedrock adds both crafting recipes (F22).

The floor and the marks did not move: 83 with nothing left out and 11 whole a target, 44 with changes beyond a name (`--library` offline, green after the fixes).

## BPQ10 on the server

- **The behaviour list alone switches a pack on.** With the packs in `behavior_packs/` and `resource_packs/` and the two lists holding the headers' UUIDs and versions, the server's `Pack Stack` names each behaviour pack and loads its blocks, items, recipes and the rest. With the same packs and no `world_behavior_packs.json`, the stack is `None` and nothing loads.
- **The resource list is read** (a resource pack with a broken manifest gives `WARN Configured pack (id: ..., version: 1.0.0) was not found and was ignored`; a good one gives no line), but the server does not read the resource pack's files (below).
- Whether the Windows game reads the lists the same way, and the development folders, stay the user's check (steps 4 to 6 of `docs/guide/bedrock-projects-check.md`).

## What the server cannot show

- **A resource pack's files.** The server only hands a resource pack to players who join: a broken `item_texture.json` and a client entity naming a missing geometry, material and render controller gave no line. Pictures, models, client entities, animations, sounds and words are checked offline only (`--sample --library`), and by the user's eye in the game.
- **Anything drawn**: no player joined, so nothing was rendered.
- **The Windows game's development folders**, the `minecraft://` link, a world's lock while the game has it open, Preview's folders: Windows only, the user's check (F19).
- **The paired version 1.26.60** itself (above).
