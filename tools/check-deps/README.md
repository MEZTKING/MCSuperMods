# check-deps

Checks the monorepo's dependency direction, where version facts may live and the runtime's loader seams.

```sh
node tools/check-deps/index.ts   # part of pnpm lint
```

The checks are numbered in `index.ts`'s header: 1 the layers of `layers.json`, 2 version literals outside the target packages, 3 the shared packages beside the targets importing no target, 4 Bedrock versions and Chunker format names, 5 the parity build's Gradle facts, 6 each target's Fabric facts, and its NeoForge facts (`src/neoforge-facts.ts`, blank where it has none; B1408), against `engine-mod/versions/<line>.properties`, 7 the tools-only Bedrock packages, and 8 below.

## Check 8: the loader seams of the runtime and the parity GameTests (ADR 0159 D2, B1404, B1413)

The runtime (`engine-mod/`) is one source built for each mod loader. Its shared Java, every `.java` file under `engine-mod/src/` outside `engine-mod/src/loader/<loader>/`, names no loader; a loader's calls live in that loader's folder, one class per seam with the same name in each loader (`src/loader/fabric/java/dev/mcsupermods/runtime/platform/`), and a seam that differs by loader and version in `src/loader/<loader>/mc/<mc>/java/`.

Check 8 fails, in the shared Java:

- a `net.fabricmc` or `net.neoforged` token, on any line (imports, fully qualified names, comments);
- a call that compiles only because Fabric API adds a method to one of Minecraft's types or widens its access, which no import shows. The list is the B1400 spike's (its `results/compile-errors.md`, mode B: the shared code compiled against NeoForge's game failed only at these), kept as `LOADER_ONLY_CALLS`:

| Call | What Fabric API does | The seam |
|---|---|---|
| `getAttached(` | injects data attachments into entities, levels and the server | `Attachments` |
| `getAttachedOrElse(` | the same | `Attachments` |
| `setAttached(` | the same | `Attachments` |
| `removeAttached(` | the same | `Attachments` |
| `globalAttachments(` | adds the server's global attachments (26.x) | `scripting/VersionedCalls` (Fabric's, by version) |
| `addValidBlock(` | adds a block to a vanilla block entity type | `registry/VanillaBlockEntityTypes` (Fabric's, by version) |
| `EntityRenderers.register(` | widens vanilla's private registration | `client/EntityRendererRegistration` (Fabric's, by version) |
| `BlockEntityRenderers.register(` | the same | `client/blockentity/BlockEntityRendererRegistration` (Fabric's, by version) |
| `MenuScreens.register(` | the same | `client/screen/ScreenRegistration` (Fabric's, by version) |

A loader's own folder may name that loader and make these calls, but names no other loader (`net.neoforged` in `src/loader/fabric/` fails, and the other way round).

The GameTest folders `engine-mod/src/gametest/` and `engine-mod/src/mc/<mc>/gametest/` were allowed until their own seam move (B1405), which emptied `LOADER_ALLOWED_DIRS`: they carry MSM's own `@GameTest`, and the Fabric registrar, the test seams and the client GameTests are in `engine-mod/src/loader/fabric/gametest/` (and `src/loader/fabric/mc/<mc>/gametest/`). The list may only shrink, so the test holds it empty. The parity GameTests follow the same rule since their seam move (B1413): every `.java` file under `engine-mod/parity/src/` outside `engine-mod/parity/src/loader/<loader>/` names no loader. They carry the same MSM `@GameTest` (the parity builds compile the runtime's `GameTest`, `GameTests` and the version's `GameTestInstances` into the parity package), and the loader's calls (each loader's registrar, `ParityEvents`, NeoForge's command message Mixin, Fabric's probes of brought-in Fabric mods and its client GameTests) are in `engine-mod/parity/src/loader/fabric/` and `engine-mod/parity/src/loader/neoforge/`.
