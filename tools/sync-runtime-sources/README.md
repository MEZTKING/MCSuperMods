# sync-runtime-sources

Copies the runtime's script engine into the Java project eject (ADR 0142 D10 as amended, B1013).

```sh
node tools/sync-runtime-sources/index.ts          # writes the two modules
node tools/sync-runtime-sources/index.ts --check  # exits 1 when either is out of date
```

It reads `engine-mod/src/main/java/dev/mcsupermods/runtime/scripting/*.java`, the seven script Mixins (`AdvancementMixin`, `AdvancementRewardsMixin`, `BlockItemPlaceMixin`, `ConsumeMixin`, `CraftedMixin`, `ItemPickupMixin`, `ServerExplosionMixin`), `engine-mod/gradle.properties` (`mod_version`, `rhino_version`) and the repository's `LICENSE`, and writes:

| File | Contents |
|---|---|
| `packages/targets/mc-26.3/src/java-project/runtime-sources.generated.ts` | The sources byte for byte as template literals, and the runtime version they come from. The 26.3 Java generator copies them into an ejected project with only the runtime's package names rewritten (`<package>.msm.scripting`, `<package>.msm.mixin`). |
| `packages/exporters/src/java-project/runtime-facts.generated.ts` | The Rhino version an eject with scripts nests, and the MIT notice its copies carry. |

Run it after any change to `scripting/`, the seven Mixins, `rhino_version` or the runtime's `mod_version`. `sync-runtime-sources.test.ts` fails while either module is out of date, and `ScriptingClosureTest` in `engine-mod` fails when `scripting/` or the seven Mixins name a runtime class outside `scripting/` (they must reach the runtime through `ScriptServices` so the copies compile on their own).

The generated module is part of the 26.3 Java generator, which the app loads only when a project is ejected (ADR 0126), so it does not weigh on first paint.
