# bedrock-names

The names check of [ADR 0155](../../docs/adr/0155-export-to-bedrock.md) A3 (Export to Bedrock, B1302):

```sh
node tools/bedrock-names/index.ts --check
```

It loads every built-in target's add-on facts (`Target.loadBedrockAddonFacts`) and conversion facts through `@msm/targets`, and fails (exit 1) when:

- either package below is of another version than a target's paired Bedrock version (`ConversionFacts.bedrock.version`, `[1, 26, 60, 0, 0]` as `1.26.60`), or the add-on facts name another;
- a Bedrock name in the facts' `names` (biomes, entities, effects, enchantments) is not in `@minecraft/vanilla-data`;
- a name of `notInPairedVersion` (the blocks and items of a target that only a newer Bedrock has, A2) is in `@minecraft/vanilla-data` after all;
- a block component, item component, entity component, goal behaviour or spawn rule condition the facts name is not in `@minecraft/bedrock-schemas` (the block components schema, the item and entity forms, the spawn rule schemas);
- the sound categories or the language codes differ from the schemas package's;
- a block trait, a tool tier tag or a recipe ingredient tag of the facts appears nowhere in the schemas package.

## The two packages

Both are devDependencies of `@msm/tools` only, pinned to the paired version in the workspace catalog (`pnpm-workspace.yaml`; the lockfile's integrity hash is the pin). `tools/check-deps` refuses them in any other package, so nothing of them reaches the app, a package's runtime code, a fixture or an add-on. MSM writes names from them into the targets' facts, never a file (ADR 0155 D5, vetoable default 5).

| Package | Licence | What the check reads |
|---|---|---|
| `@minecraft/vanilla-data` | MIT (Mojang and Microsoft contributors) | The exported name enumerations of blocks, items, entities, biomes, effects and enchantments |
| `@minecraft/bedrock-schemas` | MIT, "Copyright (c) Microsoft Corporation"; its `LICENSE` stays in the installed package | The JSON schemas and forms of the pack file types |

Neither exports its `package.json`, so the check reads them from `tools/node_modules/`.

When the targets' paired Bedrock version moves (ADR 0146's Chunker pin), both catalog entries move with it, and the facts are re-read (`tools/new-target`'s `VERIFY.md`).

## Tests

`bedrock-names.test.ts` runs the check on the installed packages and the built-in targets, and on facts with a made-up biome, a wrong package version, a newer name that is not newer and a made-up component and behaviour.
