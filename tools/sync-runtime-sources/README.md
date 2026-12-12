# sync-runtime-sources

Copies the runtime's script engine, the client batch and the mob renderer into the Java project eject (ADR 0142 D10 as amended, B1013, B1014; ADR 0157 D4 since B1220, D5 since B1342).

```sh
node tools/sync-runtime-sources/index.ts          # writes the modules
node tools/sync-runtime-sources/index.ts --check  # exits 1 when any is out of date
```

It reads `engine-mod/src/main/java/dev/mcsupermods/runtime/scripting/*.java`, the seven script Mixins (`AdvancementMixin`, `AdvancementRewardsMixin`, `BlockItemPlaceMixin`, `ConsumeMixin`, `CraftedMixin`, `ItemPickupMixin`, `ServerExplosionMixin`), the client batch's sources (`CLIENT_SOURCES`), the runtime's renderer of `auto` and `vanilla` mobs (`MOB_RENDERER_SOURCES`: `MsmVanillaRenderer`, `MsmVanillaModel`, `MsmVanillaRenderState`, `HandChain`), each target's client seams (`CLIENT_SEAMS` in the runtime overlay its `src/java-project/runtime-overlay.json` names: `engine-mod/src/mc/<version>/`) and its version-only Mixins (the record's `versionMixins`: 26.4's `EntityFluidMixin`), `engine-mod/gradle.properties` (`mod_version`, `rhino_version`) and the repository's `LICENSE`, and writes:

| File | Contents |
|---|---|
| `packages/targets/java-project/src/runtime-sources.generated.ts` | The sources byte for byte as template literals, and the runtime version they come from. The shared Java project generator (`@msm/target-java-project`) copies them into an ejected project with only the runtime's package names rewritten (`<package>.msm.scripting`, `<package>.msm.mixin`). |
| `packages/targets/java-project/src/runtime-client-sources.generated.ts` | The client batch's version-free sources (`RUNTIME_CLIENT_SOURCES`), and the mob renderer with its links into the runtime cut by a named list of exact replacements (`MOB_RENDERER_EDITS`): the runtime's definition and mob driver become the eject's generated `MobLook` record and `DrawnMob` interface. |
| `packages/targets/<target>/src/java-project/runtime-client-seams.generated.ts` | That target's client seams (`RUNTIME_CLIENT_SEAMS`), which its `JavaSeams.clientSeams` hands to the generator, and its version-only Mixins (`RUNTIME_VERSION_MIXINS`), which its `JavaSeams.fluids.entityMixins` hands on. |
| `packages/exporters/src/java-project/runtime-facts.generated.ts` | The Rhino version an eject with scripts nests, and the MIT notice its copies carry. |

A target has a Java generator when its folder holds `src/java-project/runtime-overlay.json` (`{ "overlay": "engine-mod/src/mc/<version>/java/dev/mcsupermods/runtime", "versionMixins": [...] }`, ADR 0157 F3). The record lives in the target's folder, so a target `tools/new-target` makes from a base starts with the base's record and seams (or its own overlay's, when `engine-mod/src/mc/<line>/` already has every seam) and `--check` passes over it at once.

Run it after any change to `scripting/`, the seven Mixins, a copied client class, seam or Mixin, the mob renderer, `rhino_version` or the runtime's `mod_version`. Each replacement in `MOB_RENDERER_EDITS` names how many times its text occurs; when the runtime's renderer changes so a count no longer holds, the tool (and `--check`) fails with the edit and the file, rather than ejecting a renderer that no longer fits. `sync-runtime-sources.test.ts` fails while any module is out of date, and `ScriptingClosureTest` in `engine-mod` fails when `scripting/` or the seven Mixins name a runtime class outside `scripting/` (they must reach the runtime through `ScriptServices` so the copies compile on their own).

The modules under `packages/targets/java-project/` start with the tool's header, so `tools/check-deps` does not grep their copied Java for version literals (ADR 0157 D1 as amended after B1340). The generated modules are part of the Java project generator, which the app loads only when a project is ejected (ADR 0126), so they do not weigh on first paint.
