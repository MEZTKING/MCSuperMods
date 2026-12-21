# Sample Bedrock add-on

MCSuperMods' own sample for **Export for Bedrock** (ADR 0155 D14): a small mod with one of everything an add-on carries, exported on both targets with goldens. Nothing in it is Mojang's: every picture is a generated checkerboard and the sound is a tone.

## What is in it

- Blocks: `ruby_block` (a flipbook picture), `ruby_log` (a pillar), `ruby_kiln` (faces the player), `ruby_slab`, `ruby_flower` (a cross), `ruby_table` (a model of boxes), `ruby_lamp` (gives light, drops by its own loot table).
- Items: `ruby`, `ruby_sword`, `ruby_apple` (food).
- Recipes: a shaped one (`ruby_block_from_rubies`), a shapeless one (`ruby_apple_from_apple`) and a smelting one (`ruby_from_redstone_ore`).
- Words in English and German (`lang/en_us`, `lang/de_de`); German leaves some names untranslated on purpose, so the English ones show through.
- A sound, `boar.grunt` (`assets/msm_sample_bedrock/sounds/boar/grunt.ogg`).
- A mob, `moss_boar`, from the farm animal starter: its geo model, animations, spawn rule, loot table and spawn egg.
- Functions: `greet` (it also plays `boar.grunt`, which `/playsound` names `msm_sample_bedrock.boar.grunt` on Bedrock) and `tick` (run every tick by the `minecraft:tick` tag) go to Bedrock; `java_only` uses `/data`, which Bedrock lacks, so it is left out whole and named in the report.
- A structure, `ruby_hut`, written as `structures/msm_sample_bedrock/ruby_hut.mcstructure`.
- Bedrock only settings (`bedrock_extras/ruby_block_extras`): a map colour added to `ruby_block`'s Bedrock file; since B1446 also `ruby_apple_recipe_extras` (the shapeless recipe made at the stonecutter too, priority 1), `ruby_lamp_loot_extras` (Bedrock's `set_data` in the lamp's loot table, which goes with a warning: MSM knows only loot functions Java has too), `moss_boar_spawn_extras` (a brightness filter of 9 to 15 for the boar's spawn rule) and `greet_extras` (a line added at the end of `greet`); and a Bedrock file of the mod's own (`bedrock_file/ruby_trades`), a trade table written as `trading/msm_sample_bedrock/ruby_trades.json` in the behaviour pack. Java ignores both.

## How it is made

The project is written by `packages/exporters/test/bedrock-addon/sample.golden.test.ts`, which builds it in code, and the test checks that this folder holds the same bytes. To change the sample, change the test and run it with `UPDATE_GOLDENS=1`:

```
cd packages/exporters && UPDATE_GOLDENS=1 pnpm exec vitest run test/bedrock-addon/sample.golden.test.ts
```

The one hand-made file is the sound, a 0.4 second 220 Hz tone made with:

```
ffmpeg -f lavfi -i "sine=frequency=220:duration=0.4:sample_rate=22050" -ac 1 -c:a libvorbis -q:a 2 -fflags +bitexact -flags:a +bitexact -map_metadata -1 grunt.ogg
```

## The goldens

`addon/mc-26.3/` and `addon/mc-26.4/` hold the add-on as two folders (the exporter's **Two folders** output) with `MSM Bedrock report.txt`, exported with MCSuperMods 1.5.32 and the fixed UUIDs of the tests. The structure is binary and depends on the block palette, so its golden is `structure-jobs.json` (the blocks handed to the `.mcstructure` writer) rather than the file itself.

## The checks

`node tools/check-bedrock-addon/index.ts --sample` exports the sample on both targets, checks the add-on (structure and schemas, see `tools/check-bedrock-addon/README.md`) and compares it with the goldens; CI runs it with `--library`. The user's check in Bedrock itself is `docs/guide/export-for-bedrock-check.md`.
