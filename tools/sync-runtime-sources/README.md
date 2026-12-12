# sync-runtime-sources

Copies the runtime's script engine and the client batch into the Java project eject (ADR 0142 D10 as amended, B1013, B1014; ADR 0157 D4 since B1220).

```sh
node tools/sync-runtime-sources/index.ts          # writes the modules
node tools/sync-runtime-sources/index.ts --check  # exits 1 when any is out of date
```

It reads `engine-mod/src/main/java/dev/mcsupermods/runtime/scripting/*.java`, the seven script Mixins (`AdvancementMixin`, `AdvancementRewardsMixin`, `BlockItemPlaceMixin`, `ConsumeMixin`, `CraftedMixin`, `ItemPickupMixin`, `ServerExplosionMixin`), the client batch's sources (`CLIENT_SOURCES`) and each target's client seams (`CLIENT_SEAMS` in the target's `engine-mod/src/mc/<version>/` overlay, `SEAMS_BY_TARGET`), `engine-mod/gradle.properties` (`mod_version`, `rhino_version`) and the repository's `LICENSE`, and writes:

| File | Contents |
|---|---|
| `packages/targets/java-project/src/runtime-sources.generated.ts` | The sources byte for byte as template literals, and the runtime version they come from. The shared Java project generator (`@msm/target-java-project`) copies them into an ejected project with only the runtime's package names rewritten (`<package>.msm.scripting`, `<package>.msm.mixin`). |
| `packages/targets/java-project/src/runtime-client-sources.generated.ts` | The client batch's version-free sources (`RUNTIME_CLIENT_SOURCES`). |
| `packages/targets/<target>/src/java-project/runtime-client-seams.generated.ts` | That target's client seams (`RUNTIME_CLIENT_SEAMS`), which its `JavaSeams.clientSeams` hands to the generator. |
| `packages/exporters/src/java-project/runtime-facts.generated.ts` | The Rhino version an eject with scripts nests, and the MIT notice its copies carry. |

Run it after any change to `scripting/`, the seven Mixins, `rhino_version` or the runtime's `mod_version`. `sync-runtime-sources.test.ts` fails while any module is out of date, and `ScriptingClosureTest` in `engine-mod` fails when `scripting/` or the seven Mixins name a runtime class outside `scripting/` (they must reach the runtime through `ScriptServices` so the copies compile on their own).

The modules under `packages/targets/java-project/` start with the tool's header, so `tools/check-deps` does not grep their copied Java for version literals (ADR 0157 D1 as amended after B1340). The generated modules are part of the Java project generator, which the app loads only when a project is ejected (ADR 0126), so they do not weigh on first paint.
