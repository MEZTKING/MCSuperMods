# The client batch: plan and briefs

Orchestrator (Fable), 2026-12-07, at commit `5820bf8e` (1.5.23). Design: [ADR 0142](adr/0142-client-batch.md) (Proposed, amended after the spike B1000 on 2026-12-07). Brief ids **B1000 to B1017**, reserves **B1018 and B1019** (the block B1000 to B1019 was free in ROADMAP, HANDOFF, DEVLOG and every ADR; B970 is the Home layout). The spike **B1000** ran alone and is folded (2026-12-07): its answers are in ADR 0142 "Amendment after the spike (B1000)" and in the briefs below; **wave C1 is next** (B1001, B1002, B1013).

What this batch closes: the client-only gaps every batch since 2026-11-22 left for "the next client batch" (coverage audit B15, ADR 0112 "Client-only rendering"; HANDOFF "Next" item 6): screens, layouts, backgrounds and progress bars of our own and more than three machine slots (ADR 0074 C3, C4), block entity renderers (C9), a project fluid's own fog (N18), held weapons and the bow pose (ADR 0070 D9), variants that change the model (ADR 0071 D10), trails, entity-attached and held-item particles (ADR 0080 D12), a portal overlay of our own (ADR 0077 P2), and scripts in the eject (B142, audit L10). **Client commands are cut** (ADR 0142 D13: vanilla Java has none; `msm:command` at permission 0 and the HUD channel already do what one would). Also cut, with reasons in ADR 0142 D1: buttons and text fields on screens (vanilla's dialogs do that in data), energy and tanks (not vanilla), a custom camera, tooltips and vanilla HUD parts (not asked; ADR 0089 D10), vehicles in the eject (reserve B1018), per-spawn particle options (reserve B1019).

## 1. What was checked, and what is true in the code

| # | Subject | Verified in | Finding |
|---|---|---|---|
| A1 | Client code | `engine-mod/src/main/java/dev/mcsupermods/runtime/client/` | `MsmRuntimeClient`, `vanilla/` (mob renderer, `GeoModelBaker`, `GeoAnimationBaker`), `particle/`, `hud/`, `controls/`, `vehicle/` (`VehicleExhaust` spawns client particles a tick), `fluid/FluidClient`, `boat/`, `dev/`. No screen, no block entity renderer, no fog code. |
| A2 | Client seams | `engine-mod/src/mc/26.3/java/.../client/`, `mc/26.4/...` | Two: `EntityRendererRegistration`, `HudRegistration`. Mixins: `mixin/` with the version-only `EntityFluidMixin` (26.4) through `MsmMixinPlugin` and `MixinVersions`; no client Mixin config. |
| A3 | Containers and machines | `registry/container/` (14 files), `registry/machine/` (9 files) | Vanilla menus only (`ContainerMenus`, `MsmFurnaceMenu`); machines have three slots and the furnace's four-value `ContainerData`; no block entity sends an update packet. |
| A4 | Facts already read | ADR 0074 F5 to F7, F18; ADR 0090 V9 to V22; ADR 0101 F17 | `Slot` differs (26.4 `Slot.Section`); `MenuScreens.register` and `BlockEntityRenderers.register` take a `Registry` on 26.4; `extractBackground` has four arguments on 26.3, one on 26.4; Fabric's `BlockEntityRendererRegistry` is missing on 26.4; `ClientCommandRegistrationCallback` exists on both. |
| A5 | Mob format | `packages/schemas/mcdoc/msm/definition.mcdoc` (`EntityBehaviourComponents`, `RangedAttack` with `charge_ticks` "the bow pose", `Variants`) | No hand bones, no held items at spawn, variants are textures only. |
| A6 | Fluids | ADR 0099 findings | 26.3: fog from the fluid's tag; 26.4: `fogType` copied from water or lava. Neither has a colour of the project's own. |
| A7 | Portals | ADR 0077 limit P2, `travel.overlay` | `true`: vanilla's overlay, wobble and whoosh; `false`: nothing. |
| A8 | The eject | `packages/exporters/src/java-project/index.ts`, `packages/targets/mc-26.3/src/java-project/`, ADR 0112 H16 | 26.3 only; `export.scripts-not-ejected` per script; `export.not-in-eject` per key bind, HUD element and vehicle. |
| A9 | Client tests | `engine-mod/src/gametest/java/.../Msm*ClientGameTest.java` (nine) | Headless client GameTests on both versions in CI's `engine-mod` job; `assertScreenshotContains`. |
| A10 | The app | `app/src/renderer/src/studios/blocks-items/` (`InventorySection.tsx`, `inventory-model.ts`, `FluidStudio.tsx`, `FluidPicture.tsx`, `PortalSection.tsx`, `ParticleStudio.tsx`, `particle-sim.ts`), `studios/entities/` (`EntityStudio.tsx`, `VariantsSection.tsx`, `RangedSection.tsx`), `studios/RecipeStudio.tsx`, `studios/controls/HudPreview.tsx` (the pattern for drawing a game screen in MSM's own look) | Every place a live view goes exists; no Screen Studio. |
| A11 | Numbers | root `CLAUDE.md`, `packages/plugin-api` | Plugin API 1.38.0, Script API 1.8, Rules 69, 68, 26, 17; 129 kinds, 120 with a live view; `app.asar` 28.7 MB of 32, renderer 19.2 of 21, first paint about 5.4 of 6 (stop line 5.5). |
| A12 | The spike | `docs/reference/spikes/b1000/README.md` (B1000, 2026-12-07) | CS1 to CS22 answered on both targets; facts CF1 to CF31; four version seams, no `PortalOverlay` or `HeldItemLayer`; one client Mixin `client/fog/FogRendererMixin`; the portal overlay without a Mixin; `ClientFacts` numbers (`displays.maxItems` 9, `warnItemsInView` 200, emitters 250 a tick, the aim pose, `fluidFog: own` on both); scripts in the eject need a `ScriptServices` seam (B1013). |
| A13 | The script call sites | `engine-mod/.../MsmRuntime.java`, `commands/MsmCommands.java`, `events/EventRunner.java`, `hud/HudValues.java`, `mixin/` (seven Mixins in `msm_runtime.mixins.json`) | The only runtime files that name `scripting/` (checked by `grep` at `1ee0dfb9`; `dev/DevMode.java` and `registry/vehicle/VehicleEvents.java` name it in comments only). `fabric.mod.json` lists one Mixin config today. |

## 2. Decisions and questions for the user

The decisions are ADR 0142's D1 to D16; its Status section lists the vetoable defaults. Work goes ahead on the user's standing word "take the recommended options"; the defaults are put to the user at the close. Questions only the user can answer, asked at the close with the in-game checks:

1. Should a byproduct that does not fit be lost (as decided) or stall the machine?
2. Is the fixed aim pose (vanilla's bow-and-arrow arms) right for mobs whose model has no `aim` animation, or should the Studio insist on one?
3. Answered by the spike: a fluid's own fog works the same on both versions through one client Mixin, so no 26.3-only fog is asked. In its place: is a warning in **What it shows** at 200 shown items in view enough, or should a display have a hard limit?
4. Vehicles in the eject (reserve B1018): wanted?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees, commits as the user with no credit lines and ` [skip ci]` on docs-only commits, never `git config`, owner files complete, no loosened tests, screenshots at scale 2, no new dependency without the orchestrator's word).

- **Read first:** root `CLAUDE.md`, the scoped `CLAUDE.md` of the area (`engine-mod/CLAUDE.md` for every Gradle brief), the last DEVLOG entry, ADR 0142 with its "Amendment after the spike (B1000)" and every "Amended after the spike" note, `docs/reference/spikes/b1000/README.md` (the CS sections the brief names, the fact table CF1 to CF31, "Seams"), the ADRs the brief names, and section 9 of this plan.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/LIVE-VIEW-AUDIT.md`, `docs/COVERAGE-AUDIT.md`, `docs/DESIGN.md`, `docs/adr/`, `CHANGELOG.md`, the scoped `CLAUDE.md` files, this plan. Lines for them go in the report's "Notes for the plan".
- **Files with one owner at a time across all plans** (HANDOFF): `App.tsx`, `Toolbar.tsx`, `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` with the pinned hashes, `docs/guide/`, `tryit/TryItView.tsx`, `tryit/tryit-store.ts`, `packages/sim/src/grounds/`. A brief here touches one only where its owner files say so.
- **Versions:** every version fact in `packages/targets` (`TargetFacts.client`) and in `engine-mod/versions/`; every runtime difference behind a seam in `engine-mod/src/mc/<mc>/` with both versions implemented; shared code never names a one-version class (`engine-mod/CLAUDE.md` "Versions").
- **Mixins:** exactly one new, `client/fog/FogRendererMixin` (ADR 0142 D11 as amended; B1007), in the client-only `msm_runtime.client.mixins.json`, with its justification comment and a client GameTest that fails without it (DESIGN section 10 "Mixin policy"). Nothing else goes in `client/fog/` (a class in a Mixin package cannot be referenced). Any other Mixin a brief finds it needs: stop and report. B1013 changes the seven existing Mixins' bodies only (their call into `scripting/`), never their targets.
- **Client tests** follow the spike's patterns: pixel counts of the project's own colours inside the GameTest (no committed screenshot showing Mojang textures), frame cost as frames drawn per 100 ticks, the client Mixin config read from the active transformer (`docs/reference/spikes/b1000/spike-src/`). Sound cannot be checked headless.
- **Clean room:** behaviour learned by observation (GameTests, screenshots), written from the ADR; no Mojang code copied, no Mojang pictures in the repository (the samples draw MSM's own GUI pictures).
- **Live view:** every brief that adds a kind, a component, a field a player sees, a Studio section or a flow names its live view (ADR 0142 D14); lines for `docs/LIVE-VIEW-AUDIT.md` go in the notes. A feature with nothing drawn in the app is refused at review.
- **Findable:** every new kind, section, flow, template and Rules line gets search words and one query; until B1016 owns the golden file the queries go in the notes.
- **One mode:** plain words, a one-line why per section, ids and rare settings under **More options**; default views pass `expectPlain` (`app/test/components/plain-sweep.ts`).
- **Exit criteria always:** `pnpm lint`, `pnpm typecheck`, the touched packages' tests, `node tools/check-deps/index.ts`; mcdoc changes `node tools/build-msm-mcdoc/index.ts --check`; library changes `UPDATE_GOLDENS=1` once, then a clean run; app briefs `pnpm --filter @msm/app build` and `node tools/check-size/index.ts` from an empty `app/out` (stop above 31 MB asar, 20.8 MB renderer, 5.5 MB first paint); engine-mod briefs `./gradlew build`, `./gradlew build -Pmc=26.4`, `-PwithoutGeckolib`, and `./gradlew runClientGameTest` on both versions when client code changed.
- **Models:** Opus `claude-opus-5-5` at medium unless the brief says high; Sonnet `claude-sonnet-5-5` where said; a stuck brief is rerun at high.

## 4. Waves and the owner of each shared file

At most five executors at once across all plans, and **at most two that run Gradle**. Gradle briefs here: B1000, B1001, B1003, B1004, B1005, B1006, B1007, B1008, B1013, B1014, B1015.

| Wave | Briefs (model, effort) | After | Notes |
|---|---|---|---|
| C0 | **B1000** spike (Opus, high; Gradle) | nothing | Alone. Its report amends ADR 0142 (the orchestrator) before C1. |
| C1 | **B1001** format, Codecs and runtime scaffold (Opus, high; Gradle) · **B1002** plugin API 1.39.0 and the client facts (Opus, medium) · **B1013** the `ScriptServices` seam and scripts in the eject (Opus, high; Gradle) | B1000 and the amendment (done 2026-12-07) | Two Gradle briefs (B1001, B1013). B1013 needs nothing of the format; it owns `scripting/` and the runtime's script call sites for this wave (ADR 0142 D10 as amended), so the seam lands before B1008 (C4) builds on it. B1001 and B1013 share no file (B1001 changes none of B1013's; B1013 does not touch `fabric.mod.json`, `loader/`, `components/` or `MsmRuntimeClient.java`). |
| C2 | **B1003** the screen menu and machines with more slots (Opus, high; Gradle) · **B1006** held items, the aim pose and model variants in the runtime (Opus, high; Gradle) · **B1009** app scaffold, lowering and validators (Opus, medium) | B1001, B1002; B1009 also B1002 | |
| C3 | **B1004** screens drawn on the client (Opus, high; Gradle) · **B1005** block displays (Opus, high; Gradle) · **B1010** the Screen Studio (Opus, high) · **B1011** the other live views (Opus, high) | B1003 for B1004 and B1005; B1009 for B1010 and B1011 | B1005 after B1003 because both touch the block entity classes. |
| C4 | **B1007** emitters, fluid fog and the portal overlay (Opus, medium; Gradle) · **B1008** Script API 1.9, actions and Rules (Opus, medium; Gradle) · **B1012** library: templates, flows and examples (Opus, medium; art by Sonnet) | B1001 for B1007; B1005, B1006 and B1013 for B1008; B1009 to B1011 for B1012 | B1008 builds on B1013's `ScriptServices` seam and regenerates the eject's copied bundle. |
| C5 | **B1014** client features in the eject (Opus, high; Gradle) · **B1015** fixture, parity, client GameTests and CI (Opus, high; Gradle) | B1013 and B1003 to B1008 for B1014; B1003 to B1008 and B1012 for B1015 | |
| C6 | **B1016** e2e, guide, search, AI helper lines and changelog (Opus and Sonnet) | B1010 to B1015 | |
| C7 | **B1017** close (main session) | B1016 | A release. |
| Reserve | **B1018** vehicles in the eject · **B1019** per-spawn options on project particle types | | Only on the main session's or the user's word. |

The shared files and who owns each (anything not listed is read-only for every brief but its owner; new files belong to the brief that makes them):

| Shared file | Owner |
|---|---|
| `packages/schemas/mcdoc/msm/definition.mcdoc`, `element.mcdoc`, `action.mcdoc`, new `screen.mcdoc`, the conformance corpus `packages/schemas/mcdoc/msm/conformance/`, `symbols.json` | B1001 (a later format change stops and reports) |
| `engine-mod/.../loader/` (`DefinitionScanner`, `DefinitionParser`, new `ScreenDefinition`), `components/` (the new records and Codecs), `MsmRuntimeClient.java` (the init lines), the new empty `client/screen/`, `client/blockentity/`, `client/emitter/`, `client/portal/`, `client/mob/` packages with their `init()` stubs (no class in `client/fog/`, the Mixin package), the four seam stubs on both versions (`SlotFactory`, `ScreenRegistration` with `VersionedContainerScreen` and `ScreenDraw`, `BlockEntityRendererRegistration`, `FluidFog` in `client/fluid/`), the new empty `src/main/resources/msm_runtime.client.mixins.json` and its entry in `fabric.mod.json` | B1001 |
| `engine-mod/.../scripting/` (all; the new `ScriptServices`), `MsmRuntime.java`, `commands/MsmCommands.java`, `events/EventRunner.java`, `hud/HudValues.java`, `mixin/AdvancementMixin.java`, `AdvancementRewardsMixin.java`, `BlockItemPlaceMixin.java`, `ConsumeMixin.java`, `CraftedMixin.java`, `ItemPickupMixin.java`, `ServerExplosionMixin.java`, the new runtime implementation of `ScriptServices` | B1013 in C1; then `scripting/` and `EventRunner.java` B1008 (C4); `MsmRuntime.java` one brief a wave after C1, only for an init line: B1003 (C2), B1005 (C3), B1008 (C4) |
| `packages/plugin-api/src/target.ts`, `index.ts`, `version.ts`, `package.json`, `CHANGELOG.md`, the API report; `packages/targets/mc-26.3/src/target.ts`, `mc-26.4/src/target.ts` (the `client` facts), `packages/targets/all/test/` (a new `client.test.ts`) | B1002 |
| `engine-mod/.../registry/container/ContainerMenus.java`, `MsmStorageBlockEntity.java`, `registry/machine/` (all), `net/MsmNetworking.java` (the menu type's registration) | B1003; then B1005 for `MsmStorageBlockEntity.java` and `MsmMachineBlockEntity.java` (the update packet only) |
| `engine-mod/.../client/screen/`, seams `SlotFactory` and `ScreenRegistration` on both versions | B1003 (`SlotFactory`), B1004 (the rest) |
| `engine-mod/.../client/blockentity/`, `registry/display/` (new), seam `BlockEntityRendererRegistration` | B1005 |
| `engine-mod/.../client/vanilla/`, `GeckolibRenderers.java`, `MsmGeoModel.java`, `client/mob/`, `registry/mob/MobVariants.java`, `MobRanged.java`, new `MobHeldItems.java` | B1006 |
| `engine-mod/.../client/emitter/`, `client/fog/` (`FogRendererMixin` only), its line in `msm_runtime.client.mixins.json`, `client/portal/`, `client/fluid/` (`FluidClient.java`, new `FluidFogTable.java`), `client/hud/MsmHudLayer.java` (the overlay's hook only), `registry/portal/` (the overlay object's reading and the NONE transition), seam `FluidFog` on both versions | B1007 |
| `engine-mod/.../scripting/` (`ScriptApi`, `ScriptEntity`, `ScriptWorld`, `ScriptContainer`, `ScriptServices` where a member needs a service), `events/Action.java`, `events/Events.java`, `events/EventRunner.java` (the two new actions), `packages/plugins/scripting/api/script-api-v1.json` and its snapshot, `packages/plugins/rules/src/catalogue/` | B1008 (after B1013) |
| `packages/plugins/blocks-items/src/` (`index.ts`, `kinds/`, `lowering/`, `validators-containers.ts`, new `validators-screens.ts`, `validators-display.ts`, `validators-fluids.ts`, `validators-portals.ts`, `validators-particles.ts`, `search.ts`), `packages/plugins/entities/src/` (`kinds/`, `lowering/`, `validators-mobs.ts`, new `validators-client.ts`, `search.ts`), `app/src/renderer/src/studios/blocks-items/studios.tsx` (the lazy Screen Studio line), `studios/section-why.ts` | B1009 |
| `app/src/renderer/src/studios/screen/` (new), `preview/` live view registration for `screen` (`liveviews/` registry line) | B1010 |
| `studios/blocks-items/InventorySection.tsx`, `inventory-model.ts`, `FluidPicture.tsx`, `FluidStudio.tsx`, `PortalSection.tsx`, new `DisplaySection.tsx`, `studios/entities/EntityStudio.tsx`, `VariantsSection.tsx`, `RangedSection.tsx`, new `HeldItemsSection.tsx`, `ParticlesSection.tsx`, `studios/RecipeStudio.tsx` (machine recipe view), `preview/` 3D block and mob views, `tryit/` drawing of displays, held items, variants, emitters, fog and project screens (not `TryItView.tsx` or `tryit-store.ts` unless the main session names B1011 their owner) | B1011 |
| `packages/plugins/library/src/` (new starters and examples, `starters/index.ts`, `examples/index.ts`, `search/keywords.ts`), `examples/` mirror, art recipes | B1012 |
| `packages/exporters/src/java-project/`, `packages/targets/mc-26.3/src/java-project/`, new `tools/sync-runtime-sources/` | B1013, then B1008 (`runtime-sources.generated.ts` regenerated only, since it changes `scripting/`), then B1014 |
| `fixtures/sample-client/` (new), `packages/exporters/test/sample-client.golden.test.ts`, `engine-mod/parity/` (new `SampleClientParityTest`, `ParityEars` if needed), `engine-mod/src/gametest/` (new `MsmClientBatchClientGameTest` and server GameTests), `.github/workflows/ci.yml`, `tools/run-fabric-server` lists | B1015 (each Gradle brief before it adds its own GameTest classes as new files) |
| `app/e2e/` (new `client-batch-path.spec.ts`, `fixtures.ts`), `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` and the pins, `docs/guide/`, `docs/site/.vitepress/config.ts` | B1016 |

Merge order inside a wave: B1001 before B1002's facts test reads the format; B1001 and B1013 in either order (no shared file); B1003 before B1004 and B1005; B1009 before B1010 and B1011; B1007 and B1008 in either order.

## 5. The briefs

### B1000 Spike: what the client APIs allow, on both targets (wave C0; Opus, high; Gradle) — done

Done 2026-12-07 (`docs/reference/spikes/b1000/README.md`); folded into ADR 0142 the same day. The brief as it was:


- **Purpose:** answer ADR 0142's questions CS1 to CS22 on 26.3 and 26.4-snapshot-7 before anything is built, and write the fact table CF1 onward.
- **Read first:** ADR 0142 in full; ADR 0074 findings (F5 to F7, F18, limits C1 to C18), ADR 0075 D1 to D3 and D12, ADR 0072 D1 to D3 and D9, ADR 0080 D4 and D12, ADR 0088 D1 and D7, ADR 0089 findings (the `HudRegistration` seam), ADR 0090 findings V9 to V22, ADR 0077 limit P2, ADR 0099 D3 and findings, ADR 0033 and DESIGN section 12 "Tier 2: eject"; `engine-mod/CLAUDE.md`; `docs/reference/spikes/b920/README.md` for the README shape.
- **Owner files:** new `docs/reference/spikes/b1000/` only (`README.md`, `spike-src/` with throwaway Gradle code and client GameTests, `results/<target>/` with `javap` outputs, screenshots and timings). Nothing else in the repository changes.
- **Method:** `javap` over the Loom-cached merged Minecraft jars and Fabric API module jars of both versions (`./gradlew build` and `-Pmc=26.4` first so the caches exist); for CS5, CS8, CS9, CS12, CS14, CS16 to CS20 a throwaway mod in `spike-src/` built against `engine-mod` with client GameTests run headless (`./gradlew runClientGameTest`, both versions), screenshots kept; for CS21 a hand-made eject of `fixtures/sample-script` with `scripting/` copied in, built with Gradle and run against `SampleScriptParityTest`. Clean room: vanilla behaviour learned by observation; signatures by `javap`, never by copying source.
- **Answers:** each of CS1 to CS22 go, go with a change, or no-go, with the evidence file; the fact table CF1 onward (every class and member the batch will call, per version, marked "same" or "differs, seam"); the seams needed, by name and signature; every Mixin recommended, with the event it would replace and why none serves; the display cost and emitter cap numbers for `ClientFacts`; the aim pose numbers; "What this changes in each brief", brief by brief.
- **Live view:** none (a spike).
- **Exit criteria:** every question answered on both targets with evidence in `results/`; the README's sections above; no file outside `docs/reference/spikes/b1000/` changed; the throwaway build not referenced by any real build.
- **Out of scope:** any product code; app work; changing ADR 0142 (the orchestrator does that from the report).
- **Not beside:** any other Gradle brief of any plan if two already run.

### B1001 Format, Codecs and the runtime scaffold (wave C1; Opus, high; Gradle)

- **Purpose:** the whole format of ADR 0142 (as amended) in one place, so later briefs read it and never change it.
- **Read first:** section 3; ADR 0142 D2 to D9, D11, D12 and the amendment; B1000's "Seams" and CS22; `packages/schemas/CLAUDE.md`; `engine-mod/CLAUDE.md` ("Definitions parsed via Codecs aligned with MSM mcdoc").
- **Owner files:** the format row and the runtime scaffold row of section 4.
- **Scope:** mcdoc for `msm:screen` (new `screen.mcdoc`, `::msm::screen`), the `screen` field on `Container` and `Machine`, `Machine.slots`, the machine recipe's `ingredients` and `results`, `msm:display`, `Fluid.fog`, `AnimatedModel.hands`, `msm:held_items`, `Variant.geometry`, `animations`, `scale`, `msm:particles`, `msm:held_particles`, `Throwable.trail`, the portal `travel.overlay` object, actions `set_variant` and `play_block_animation`; conformance cases (valid and invalid) for each; the runtime records and closed Codecs (`MsmCodecs.closed`) matching them, `DefinitionScanner` kind `screen` (log `registered N screen(s)`), `LoadReport` line; the empty client packages (`client/screen/`, `client/blockentity/`, `client/emitter/`, `client/portal/`, `client/mob/`) with `init()` stubs called from `MsmRuntimeClient`; no class in `client/fog/` (the client Mixin package; the fog's init is B1007's, from `client/fluid/FluidClient`); the four seam stubs on both versions in `src/mc/<mc>/java/.../` with B1000's signatures: `registry/container/SlotFactory` (`create(Container, int, int, int, SlotRole)`, the `SlotRole` enum in shared code, a `SlotMaker` form), `client/screen/ScreenRegistration` with `VersionedContainerScreen` (abstract `drawBackground(ScreenDraw)`, `drawLabels(ScreenDraw)`) and `ScreenDraw` (`blit`, `text`), `client/blockentity/BlockEntityRendererRegistration` (`register(type, provider)`), `client/fluid/FluidFog` (`cameraFluid(Camera)`); no `PortalOverlay` or `HeldItemLayer`; each stub compiles and does nothing; a new `src/main/resources/msm_runtime.client.mixins.json` (package `dev.mcsupermods.runtime.client.fog`, no plugin, `JAVA_25`, `defaultRequire` 1, an empty `client` list) and `fabric.mod.json`'s `mixins` gaining `{ "config": "msm_runtime.client.mixins.json", "environment": "client" }`. Format: no change from the spike (the aim pose needs no field). Runtime behaviour: none yet; a definition using a new field loads and is ignored with one debug line.
- **Live view:** none (format only); B1009 to B1011 give each field its view.
- **Exit criteria:** `node tools/build-msm-mcdoc/index.ts --check`; the schemas tests; `./gradlew test` (the corpus test reads every new case) and `./gradlew build` on both versions and `-PwithoutGeckolib`; `./gradlew runClientGameTest` on both versions still green with the empty client config loaded; CI's dedicated server check (`tools/run-fabric-server`) still starts; every existing golden unchanged.
- **Out of scope:** behaviour, app forms, lowering; B1013's files (`scripting/`, `MsmRuntime.java`, `commands/MsmCommands.java`, `events/EventRunner.java`, `hud/HudValues.java`, `mixin/`).
- **Not beside:** any brief touching the mcdoc files, `loader/`, `components/` or `fabric.mod.json`.

### B1002 Plugin API 1.39.0 and the client facts (wave C1; Opus, medium)

- **Purpose:** the version facts of ADR 0142 D11 in `packages/targets`, from the spike's measurements.
- **Read first:** section 3; ADR 0142 D11 and the amendment; `packages/plugin-api/CLAUDE.md`; `packages/targets/CLAUDE.md`; B1000's README (fact table and the numbers for `ClientFacts`).
- **Owner files:** the plugin API and targets row of section 4.
- **Scope:** `TargetFacts.client?: ClientFacts` (`screens`, `displays`, `fluidFog`, `heldItems`, `emitters`, `portalOverlay`), every member `@experimental` with a doc line naming ADR 0142; plugin API 1.39.0 (version, package, CHANGELOG, API report); both targets filled alike with ADR 0142 D11's amended values (B1000's "ClientFacts numbers"): `screens` (largest 256 by 256, slot size 18, the player inventory 9 by 3 at (8, 84), the hotbar 9 at (8, 142) in a 176 by 166 screen, bar sources `progress` and `fuel`, at most 54 slots, data values signed 16-bit), `displays` (`maxItems` 9, `warnItemsInView` 200), `fluidFog` `'own'`, `heldItems` (the aim pose in radians as offsets on the head's pitch and yaw: right x -π/2, y -0.1, z 0.1; left x -π/2, y 0.5, z -0.1; item properties `using_item`, `use_duration`, `crossbow_pull`), `emitters` (`maxPerTick` 250), `portalOverlay` (`picture`, `sound`, `wobble` true; the curve +0.0125 and -0.05 a tick, maximum 0.8); `packages/targets/all/test/client.test.ts` (both targets have it, values in range, `fluidFog` `'own'` on both, the pose equal to B1000's CS16 table within 1e-4).
- **Live view:** none (facts).
- **Exit criteria:** the plugin API's and targets' tests; the API report updated; `pnpm typecheck`.
- **Out of scope:** any consumer of the facts.

### B1003 The screen menu and machines with more slots (wave C2; Opus, high; Gradle)

- **Purpose:** the server half of ADR 0142 D2 and D3.
- **Read first:** section 3; ADR 0142 D2 (as amended), D3; ADR 0074 D2 and findings; ADR 0075 D1 to D3 and findings; B1000's CS1, CS3, CS5 (the table), CS6 and "Seams" (`SlotFactory`).
- **Owner files:** `registry/container/ContainerMenus.java`, `MsmStorageBlockEntity.java` (slot count from a screen only), `registry/machine/` (all), the menu type's registration (`net/` or a new `registry/screen/MsmScreens.java`), seam `SlotFactory` on both versions, new `registry/screen/` (`MsmScreenMenu`, the pure `ScreenLayout` and `QuickMoveOrder`), new GameTest classes `MsmScreenGameTest`, `MsmMachine2GameTest`, JUnit tests.
- **Scope:** the extended menu type `msm_runtime:screen` (Fabric's `ExtendedMenuType`, opening data the screen id and slot count; registry-synced, so nothing to handle for a client without it); `MsmScreenMenu` with slots by role through `SlotFactory` (26.4 sections: `storage` `CONTAINER`, `input` `INPUT`, `fuel` `FUEL`, `output` `RESULT`, the player's `INVENTORY` and `HOTBAR`); shift-click order written from B1000's CS5 table, not from vanilla's code (input before fuel for an item that is both; an item no slot takes moves between the inventory and the hotbar; a result fills the hotbar from its last slot); its init line in `MsmRuntime.java` if it needs one (after B1013 has merged); machines with up to four inputs and four outputs, fuel optional, hopper faces; recipes with `ingredients` and `results` (shapeless over the inputs, chances by the level's random), the stall and loss rules; a block with `screen` opens our menu, without it today's menus (every existing GameTest passes unchanged).
- **Live view:** the Screen Studio's **Run it** (B1010) mirrors this behaviour; the notes give B1010 the slot rules and quick-move order.
- **Exit criteria:** JUnit for `ScreenLayout`, `QuickMoveOrder` (every row of CS5's table) and recipe matching; GameTests: our menu opens with the right slots on a container and a machine, refuses wrong items per role, shift-click order, a two-input machine with a byproduct at a seeded chance, hoppers on each face, a machine without `screen` unchanged; `./gradlew build` both versions and `-PwithoutGeckolib`.
- **Out of scope:** drawing (B1004), the update packet (B1005), the eject.
- **Not beside:** B1005 (block entity classes).

### B1004 Screens drawn on the client (wave C3; Opus, high; Gradle; after B1003)

- **Purpose:** the client half of ADR 0142 D2: `MsmScreen` draws the background, title, labels and bars.
- **Read first:** section 3; ADR 0142 D2 (as amended); B1000's CS2, CS3 (positions), CS4 and "Seams" (`ScreenRegistration`); `client/hud/HudLayout.java` and `fixtures/hud-layout/` (the golden pattern).
- **Owner files:** `client/screen/` (all), seam `ScreenRegistration` on both versions, new `MsmScreenClientGameTest`, a new golden folder `fixtures/screen-layout/` (positions of every drawn part for two sample screens at GUI scales 1 to 4) and its JUnit test.
- **Scope:** `MsmScreen` over the per-version `VersionedContainerScreen`, drawing through `ScreenDraw` only (no pipeline argument in shared code), with the pictures cut by bar values and direction, the title and labels (lang keys or text), the player inventory placed or hidden; registration through `ScreenRegistration` in the client entrypoint's init (Fabric's access wideners; no access widener of our own); on 26.4 the slot widgets grouped by section, positions as 26.3's (`slot.x + leftPos`, `slot.y + topPos`); the pure layout shared with the golden so the app's drawing (B1010) and the runtime's cannot drift.
- **Live view:** the Screen Studio (B1010) draws from the same golden numbers.
- **Exit criteria:** the golden test; a client GameTest on both versions opening a project screen and finding its own background (a pixel count of the sample's own colour, as B1000's `cs2-screen`), a bar's pixels growing after 100 ticks of work; `./gradlew runClientGameTest` both versions.
- **Out of scope:** the menu (B1003), the app.

### B1005 Block displays (wave C3; Opus, high; Gradle; after B1003)

- **Purpose:** ADR 0142 D4: items and animated models drawn on blocks, with the update packet.
- **Read first:** section 3; ADR 0142 D4 (as amended); ADR 0072 D1 to D3; audit section 2.3; B1000's CS7 to CS9, "Seams" (`BlockEntityRendererRegistration`) and `spike-src/java/shared/B1000DisplayRenderer.java` (the shape only).
- **Owner files:** new `registry/display/` (`MsmDisplayBlockEntity`, `DisplaySync`, the `BlockEntityHooks` lines for display-only blocks), the update-packet lines in `MsmStorageBlockEntity.java` and `MsmMachineBlockEntity.java`, `client/blockentity/` (`MsmDisplayRenderer`), seam `BlockEntityRendererRegistration` on both versions, new `MsmDisplayGameTest`, `MsmDisplayClientGameTest`.
- **Scope:** the update tag with the shown slots only (`getUpdatePacket` with `ClientboundBlockEntityDataPacket.create`, `getUpdateTag` with the shown slots; `setChanged` and `sendBlockUpdated`), sent on change at most once a tick a block; display-only blocks with a plain block entity; the renderer as shared code (the interface is the same on both versions; only registration goes through the seam) drawing items through `ItemModelResolver.updateForTopItem` and `ItemStackRenderState.submit` (`item`, `block`, `flat`, spin) and the model with state animations through the existing bakers and `SubmitNodeCollector.submitModel`; its init line in `MsmRuntime.java` if it needs one; a hook `BlockDisplays.playAnimation(level, pos, name)` for B1008 (a clientbound payload `msm_runtime:block_anim_v1` with the position and an animation index, sent to players tracking the chunk).
- **Live view:** the preview panel's 3D block and Try it (B1011).
- **Exit criteria:** GameTests: the update tag carries only shown slots and reaches a second, tracking player on the test server; client GameTests on both versions: a pedestal shows its item (screenshot), a lid opens with `open`; the cost check of CS9 repeated with the real renderer (200 displays, frames drawn per 100 ticks, both versions; recorded in the notes, not gated: the Studio warns at `warnItemsInView` 200); builds on both versions and `-PwithoutGeckolib`.
- **Out of scope:** Rules and scripts (B1008), the app.

### B1006 Held items, the aim pose and model variants in the runtime (wave C2; Opus, high; Gradle)

- **Purpose:** ADR 0142 D6 and D7 in both renderers.
- **Read first:** section 3; ADR 0142 D6, D7 (as amended); ADR 0070 D4, D9; ADR 0071 D4; ADR 0072; B1000's CS13 to CS17 and `results/evidence/geckolib-layers-26.3.txt`.
- **Owner files:** `client/vanilla/`, `GeckolibRenderers.java`, `MsmGeoModel.java`, `client/mob/` (the `ArmedModel` walk to the hand bone and the fixed aim pose), `registry/mob/MobVariants.java`, `MobRanged.java`, new `MobHeldItems.java`, the `held_items` reading in the mob driver (one line in `MobDriver`), new `MsmHeldItemsGameTest`, `MsmVariantModelGameTest`, `MsmMobClientBatchClientGameTest`.
- **Scope:** hand bones and held items: the runtime's render state extends `ArmedEntityRenderState` (filled by `extractArmedEntityRenderState`) and its model implements `ArmedModel` by walking to the hand bone, so vanilla's `ItemInHandLayer` draws both hands (no layer of our own); GeckoLib on 26.3 through `ItemInHandGeoLayer(renderer, rightHandBone, leftHandBone)` with `withRenderLayer` and the definition's `hands`; `msm:held_items` at spawn with drop chances; using the bow while charging (`startUsingItem` for `charge_ticks`; at the end the runtime fires its own arrow, since vanilla's `BowItem.releaseUsing` shoots nothing for a mob, then `stopUsingItem`), the `aim` animation or the fixed pose (ADR 0142 D6's numbers, a constant in `client/mob/` equal to `ClientFacts.heldItems`, the same on both versions: right x -π/2 + pitch, y -0.1 + yaw, z 0.1; left x -π/2 + pitch, y 0.5 + yaw, z -0.1), crossbows with the bow's numbers; a baked model per variant geometry, variant animations, `scale` as a permanent `minecraft:scale` modifier; a hook `MobVariants.set(mob, id)` for B1008.
- **Live view:** the Mob Studio and Try it (B1011).
- **Exit criteria:** JUnit for the fixed pose against B1000's CS16 table (within 1e-4); GameTests: items at spawn, drop chances at a seeded random, the bow in use for `charge_ticks` and one arrow fired at its end, a scaled variant's hitbox (CS17's numbers); client GameTests on both versions: a mob holding a bow (screenshot), a variant's own model, the pulled bow while aiming; the geo-parity golden still passes; builds on both versions and `-PwithoutGeckolib`.
- **Out of scope:** emitters on mobs (B1007), Rules (B1008).

### B1007 Emitters, fluid fog and the portal overlay (wave C4; Opus, medium; Gradle)

- **Purpose:** ADR 0142 D5, D8 and D9.
- **Read first:** section 3; ADR 0142 D5, D8, D9 and D11's Mixin (as amended); ADR 0080; ADR 0077 P2; ADR 0099 findings; B1000's CS10 to CS12, CS18 to CS20, CS22, "Mixins recommended" and `spike-src/` (the fog probe and the portal HUD wrapper, the shape only).
- **Owner files:** `client/emitter/` (a client tick over tracked entities, held items and thrown items, the cap), `client/fog/FogRendererMixin.java` (the only class in that package) and its line in `msm_runtime.client.mixins.json`, seam `FluidFog` on both versions (`client/fluid/`), `client/fluid/FluidClient.java` and new `client/fluid/FluidFogTable.java`, `client/portal/` with the overlay through `HudRegistration` (only the hook line in `MsmHudLayer.java`), the portal overlay object's reading and the NONE transition in `registry/portal/`, new `MsmEmitterClientGameTest`, `MsmFogClientGameTest`, `MsmPortalOverlayClientGameTest`.
- **Scope:** as D5, D8, D9 amended. Fog: `FogRendererMixin`, `@Inject(method = "setupFog", at = @At("RETURN"))` on `FogRenderer`, handler `(CallbackInfoReturnable<FogData>)` with no target arguments (one class for both versions) and a justification comment (no Fabric fog event; 26.3's list private, 26.4's immutable and `FogType` closed), asking `FluidFog.cameraFluid` and `FluidFogTable.fogFor` and writing only `color`, `environmentalStart`, `environmentalEnd`, `skyEnd`, `cloudEnd`; no reflection; own fog on both versions, no info line. Portal: an object `overlay` makes the portal return `Portal.Transition.NONE`; the overlay element draws the picture with vanilla's curve (+0.0125 a tick to 0.8, -0.05 a tick; verify the maximum), plays `sound` on entry through the sound manager, and for `wobble: true` writes `LocalPlayer.portalEffectIntensity` while holding vanilla's purple back through `HudElementRegistry.replaceElement(VanillaHudElements.MISC_OVERLAYS, …)` (intensity zeroed inside, restored after); `overlay: true` unchanged; no Mixin. Emitters: `ClientLevel.addParticle` from `ClientTickEvents.END_CLIENT_TICK`, the cap 250 a tick (a constant in `client/emitter/` equal to `ClientFacts.emitters.maxPerTick`, the same on both versions), held-item particles at `Player.getRopeHoldPosition(partialTick)` for players and the hand bone (B1006's `ArmedModel` walk) for mobs, trails at the tracked entity's position.
- **Live view:** the Particle, Item, Mob, Fluid and Portal views of B1011.
- **Exit criteria:** client GameTests on both versions: a mob's emitter spawns particles within the cap of 250 a tick; a thrown item leaves a trail; a held item's particles at the hand; the fog colour's pixels while the camera is in a project fluid (a pixel count, both versions), a test that fails with the Mixin's config entry removed; the overlay picture's pixels found while standing in a portal, vanilla's purple absent, `portalEffectIntensity` following the curve; the client Mixin config present on the client; a dedicated server starts with no client class loaded and the client config absent (CI's server check); builds on both versions. The portal's sound is not checked here (no audio device headless; an in-game check).
- **Out of scope:** per-spawn particle options (reserve B1019).

### B1008 Script API 1.9, actions and Rules (wave C4; Opus, medium; Gradle; after B1005, B1006 and B1013)

- **Purpose:** ADR 0142 D12.
- **Read first:** section 3; ADR 0142 D10 (the `ScriptServices` seam, as amended) and D12; B1013's report; ADR 0065 (Script API rules); ADR 0082 and the Rules catalogue's README lines; `packages/plugins/scripting/api/script-api-v1.json`.
- **Owner files:** the scripting and Rules row of section 4; `runtime-sources.generated.ts` (regenerated only); `MsmRuntime.java` (an init line only, if needed).
- **Scope:** the new members reach runtime classes (`MobVariants.set`, `BlockDisplays.playAnimation`, the held-item and container hooks) only through `ScriptServices` (a new service where needed, with the eject's generated implementation given a stub that B1014 fills), so `scripting/` keeps naming nothing outside itself; regenerate the eject's bundle with `node tools/sync-runtime-sources/index.ts`; the contract first (`Entity.variant`, `setVariant`, held item members for mobs reconciled with the existing `heldItem`, `World.playBlockAnimation`, `Container.role`), labelled "Since runtime" with the release that carries it; the runtime members; actions `set_variant` and `play_block_animation` in `events/Action.java`; Rules steps `set_variant` and `play_block_animation` and condition `mob_variant` with their sentences, lowering, validators (`rules.unknown-variant`, `rules.no-display-model`) and the catalogue counts (69, 70, 27, 17).
- **Live view:** Rules sections show the steps in plain words; Try it runs `set_variant` on its mobs (B1011 reads the action; the notes tell it the shape).
- **Exit criteria:** `ScriptApiContractTest`; a snapshot of the previous contract kept; GameTests for each member and action; the Rules plugin's tests and the catalogue counts test; the exporters' bundle-equality test green after regeneration; `./gradlew build` both versions.
- **Not beside:** B1014 (the bundle) or any brief touching `scripting/`, `events/` or `MsmRuntime.java`.
- **Out of scope:** the guide's words (B1016).

### B1009 App scaffold, lowering and validators (wave C2; Opus, medium)

- **Purpose:** every new field lowers and is checked in the app; the kind `msm:screen` exists for the app.
- **Read first:** section 3; ADR 0142 D2 to D9, D11; `packages/plugins/CLAUDE.md`; ADR 0066 (vanilla pack safety).
- **Owner files:** the blocks-items and entities plugins row of section 4.
- **Scope:** kind `msm:screen` (folder `screen`, `previewKind: 'live_view'`, a default element of a 9 by 3 crate screen), its lowering to `msm/` and its validators; lowering and validators for every field of B1001; the vanilla pack lines `blocks-items.screen-needs-jar`, `display-needs-jar`, `entities.client-needs-jar` (info); no 26.4 fog line (B1000: `fluidFog` is `own` on both); no validator for the display cost (a block's count in view is not in the files: B1011's **What it shows** warns from `warnItemsInView`); search words for the kind and each component; the lazy Screen Studio registration line pointing at B1010's folder (a stub component until B1010).
- **Live view:** named for B1010 and B1011 (D14).
- **Exit criteria:** the plugins' tests with a case per validator; `UPDATE_GOLDENS=1` once then clean (no existing golden changes, since every field is optional); `pnpm typecheck`; `check-deps`.
- **Out of scope:** Studios and previews.

### B1010 The Screen Studio (wave C3; Opus, high; after B1009)

- **Purpose:** the live view of `msm:screen` (ADR 0142 D14).
- **Read first:** section 3; ADR 0142 D2, D3, D14; `studios/controls/HudPreview.tsx` and `hud-layout.ts` (drawing a game screen in MSM's look); `fixtures/screen-layout/` (B1004; until it lands, the numbers in B1004's notes).
- **Owner files:** new `app/src/renderer/src/studios/screen/`, the `screen` live view registration, new tests under `app/test/components/screen/`.
- **Scope:** sections Picture (the background, with Draw and import as other pictures), Slots (drag to place on a 1-pixel grid, role and index; **Add a row of slots**), Bars, Words (title and labels), Player inventory, More options (ids, exact numbers); the drawing at GUI scale 2 matching `fixtures/screen-layout/` (slots at `x + left`, `y + top`, the same on both versions); **Run it** filling sample items, moving them on shift-click by B1000's CS5 table (as B1003's `QuickMoveOrder`) and running the bars; which blocks use the screen; the preview panel's `screen` view; plain words, **New here?**.
- **Live view:** this brief is the live view; it follows every edit at once.
- **Exit criteria:** component tests (dragging a slot writes its place; a validator line shows beside the slot); a test reading `fixtures/screen-layout/` and checking the app's positions are the runtime's; `expectPlain`; the app build and `check-size` from an empty `app/out` within the stop lines; the chunk is lazy (first paint unchanged within 5 kB).
- **Out of scope:** the Inventory section's small copy and Try it (B1011).

### B1011 The other live views (wave C3; Opus, high; after B1009)

- **Purpose:** every other row of ADR 0142 D14.
- **Read first:** section 3; ADR 0142 D4 to D9, D14; `studios/blocks-items/particle-sim.ts`, `FluidPicture.tsx`, `PortalSection.tsx`; `studios/entities/VariantsSection.tsx`, `RangedSection.tsx`; the preview panel's 3D block and mob views; `packages/sim/CLAUDE.md` for Try it.
- **Owner files:** the live views row of section 4.
- **Scope:** the Inventory section's screen copy and picker; **What it shows** (`DisplaySection.tsx`) with **Open**, **Working** and **Powered** toggles in the 3D preview; the machine recipe picture with every input and result and chances; the Fluid picture's **Under the surface**; the Mob Studio's hands, **Held items** and **Aiming** (the pose from `TargetFacts.client.heldItems`); per-variant models and sizes; **Particles** on mobs, held items and throwables through `particle-sim.ts`, within `emitters.maxPerTick`; the portal overlay preview with **Play**, faded by the measured curve from `portalOverlay`; **Under the surface** from the definition's colour and distances (no version difference to show); in **What it shows** the line "About N of these in view at once can slow the game" where N is `warnItemsInView` over the block's shown items (22 for nine); Try it drawing displays, held items, variants, emitters, the fog and opening project screens (through the shared screen drawing of B1010; until B1010 merges, the brief stops at Try it's screen and leaves a note).
- **Live view:** this brief is the live views.
- **Exit criteria:** component tests per section; a Try it test per drawn thing (the sim's state, not pixels); `expectPlain`; the app build and `check-size` within the stop lines.
- **Out of scope:** e2e and the guide.

### B1012 Library: templates, flows and examples (wave C4; Opus, medium; art by Sonnet from a designer brief)

- **Purpose:** make the batch usable from Home and the Creator.
- **Read first:** section 3; ADR 0142; `packages/plugins/library/CLAUDE.md` if present, else `packages/plugins/CLAUDE.md`; the flows of ADR 0076 (containers and machines) and ADR 0073 (mobs).
- **Owner files:** the library row of section 4.
- **Scope:** templates: a crate screen, a two-input alloy furnace with its screen, a crusher with a byproduct, a pedestal, a chest with an opening lid, an archer with a bow, a mob with three model variants, a sparkling wand, a thrown item with a trail, a fluid with its own fog, a portal with its own overlay; the existing Machine and Container flows gain "Give it its own screen" (default off, so every golden of the flow with the answer off is unchanged); the Mob flows' archer answer holds a bow; library examples "A workshop" (crusher, alloy furnace, pedestal) and "The archers' camp" (archer, variants, trail); MSM-made GUI pictures (Blockloom where it draws, otherwise drawn by the art designer from a brief: grey panel, slot frames, arrow and flame bars, no Mojang pictures); search words and questions.
- **Live view:** each template opens in the Studios of B1010 and B1011; the examples' Showcase-ready clips are not in scope.
- **Exit criteria:** `UPDATE_GOLDENS=1` once then clean; the library's content test; CI's library vanilla server check still green (the jar-only parts are left out of vanilla packs with their info lines).
- **Out of scope:** Home tiles (none new; the flows appear in the gallery by themselves).

### B1013 The `ScriptServices` seam and scripts in the eject (wave C1; Opus, high; Gradle)

- **Purpose:** ADR 0142 D10's scripts part (reserve B142), with the seam B1000 found it needs (CS21; D10 as amended).
- **Read first:** section 3; ADR 0142 D10 and its amendment; ADR 0033; ADR 0126; DESIGN section 12; B1000's CS21, `results/evidence/scripting-closure-26.3.txt`, `results/26.3/cs21-compile.log` and `spike-src/eject/`; `engine-mod/CLAUDE.md`; `packages/exporters/CLAUDE.md`.
- **Owner files:** in `engine-mod/src/main/java/dev/mcsupermods/runtime/`: `scripting/` (all; new `ScriptServices.java`), `MsmRuntime.java`, `commands/MsmCommands.java`, `events/EventRunner.java`, `hud/HudValues.java`, `mixin/AdvancementMixin.java`, `AdvancementRewardsMixin.java`, `BlockItemPlaceMixin.java`, `ConsumeMixin.java`, `CraftedMixin.java`, `ItemPickupMixin.java`, `ServerExplosionMixin.java` (their bodies' calls only), a new runtime implementation of the seam outside `scripting/` (for example `RuntimeScriptServices.java`); `packages/exporters/src/java-project/`, `packages/targets/mc-26.3/src/java-project/`, new `tools/sync-runtime-sources/` and the generated `runtime-sources.generated.ts`, new exporter tests.
- **Scope, part 1 (the seam, in `engine-mod`, no behaviour change):** an interface `scripting/ScriptServices` grouping what `scripting/` needs from the runtime (B1000's draft: `modId`, `log`, `parseState`, `spawnParticles`, `launch`, `allowTick`, `devLine`, `setHud`, `keyDown`, `vehicle`; names and members fixed from the call sites); one runtime implementation installed by `MsmRuntime` at init before `ScriptBridges.register()`; every direct use of the 18 runtime classes inside `scripting/` (`MsmRuntime`, `KeyBinds`, `DevFiles`, `DevMode`, `AnimationTarget`, `EventContext`, `EventRunner`, `Motion`, `ParticleSpecs`, `TickLimiter`, `HudServer`, `EntityDefinition`, `VehicleDefinition`, `MsmVehicle`, `VehicleEvents`, `VehicleFuel`, `VehicleHealth`, `VehicleWeapons`) moved behind it (vehicles behind `vehicle(Entity)` returning `Optional<ScriptVehicle>`, or the vehicle part of `scripting/` split into a file the eject leaves out; B1013 chooses and says which); the call sites into `scripting/` (`MsmRuntime`, `MsmCommands`, `EventRunner`, `HudValues`, the seven Mixins feeding `MoreEvents`) kept working through the seam's registration where they need it; a JUnit or build check that `scripting/` imports nothing from `dev.mcsupermods.runtime` outside `scripting/` (the closure test).
- **Scope, part 2 (the eject):** the copied `scripting/` sources with package lines rewritten to `<package>.msm.scripting`; a generated `ScriptServices` implementation in the ejected project (mod id and logger its own, dev lines a no-op, HUD values and keys stubbed for B1014, vehicles empty until B1018); the seven Mixins copied with `scripting/` or replaced by the seam's registration (say which, per Mixin); Rhino nested by `include` at `engine-mod/gradle.properties`'s version; the transpiled scripts as resources; `run_script` wired; `export.scripts-not-ejected` removed and its tests changed to expect the scripts; a test that the generated bundle equals `engine-mod`'s sources (regenerate with `node tools/sync-runtime-sources/index.ts`); the eject README and `LICENSE-NOTES.md`.
- **Live view:** exempt (D14).
- **Exit criteria:** `engine-mod`: `./gradlew build` on both versions and `-PwithoutGeckolib`; every existing script GameTest, `ScriptApiContractTest` and `SampleScriptParityTest` on the content jar green and unchanged; the closure check. Eject: the exporters' tests; the eject golden updated once; a Gradle build of the ejected `fixtures/sample-script` and `SampleScriptParityTest` green on the ejected jar; the eject generator still lazy (first paint unchanged).
- **Out of scope:** key binds, HUD and this batch's features in the eject (B1014); new Script API members (B1008); any Mixin's target or `msm_runtime.mixins.json`; `fabric.mod.json`, `loader/`, `components/`, `MsmRuntimeClient.java` (B1001).
- **Not beside:** any brief of any plan touching `scripting/`, `MsmRuntime.java`, `commands/`, `events/`, `hud/HudValues.java`, `mixin/` or `packages/exporters/src/java-project/`; and no third Gradle brief (B1001 is the other one in C1).

### B1014 Client features in the eject (wave C5; Opus, high; Gradle; after B1013 and B1003 to B1008)

- **Purpose:** ADR 0142 D10's second part: key binds, HUD elements and this batch's features in the eject.
- **Read first:** section 3; ADR 0142 D10, D11 (as amended); B1013's report; ADR 0088 D10.
- **Owner files:** as B1013.
- **Scope:** copy `controls/`, `hud/`, `net/` (payloads renamed to the ejected mod's namespace), `client/screen/`, `client/blockentity/`, `client/mob/`, `client/emitter/`, `client/fog/` (`FogRendererMixin`), `client/fluid/` (`FluidFogTable`), `client/portal/` and the 26.3 implementations of the four seams (`SlotFactory`, `ScreenRegistration` with `VersionedContainerScreen` and `ScreenDraw`, `BlockEntityRendererRegistration`, `FluidFog`); the client Mixin config renamed to the ejected mod's (`environment: client` kept), with no Mixin beyond the fog one; the eject's `ScriptServices` gaining HUD values and keys; generated registration; `export.not-in-eject` only for vehicles and anything B1013's route cannot carry (named in the report).
- **Live view:** exempt (D14).
- **Exit criteria:** the ejected `fixtures/sample-client` (B1015 makes it; if B1015 is not merged, the ejected `fixtures/sample-vehicles` minus its vehicles) builds with Gradle and passes its parity test; no `msm_runtime:` id in any ejected file.
- **Out of scope:** vehicles (reserve B1018).

### B1015 Fixture, parity, client GameTests and CI (wave C5; Opus, high; Gradle)

- **Purpose:** prove the batch on the content jar, the ejected jar and a client on both versions.
- **Read first:** section 3; ADR 0142 D15; an existing sample's README and parity test (`fixtures/sample-machines`, `SampleMachinesParityTest`).
- **Owner files:** the fixture and CI row of section 4.
- **Scope:** `fixtures/sample-client` (a project using every feature: a screen, the alloy furnace, the crusher, a pedestal, a lid, the archer with a bow and one with a crossbow, a GeckoLib mob with held items, variants, emitters, a trail, a fluid with fog, a portal overlay with its own sound, a room of 200 pedestals, a script and a key bind) with its README listing the in-game checks of ADR 0142 D15 as amended (section 7); client GameTests in the spike's patterns (pixel counts, frames per 100 ticks, the Mixin config by reflection; no sound check); `SampleClientParityTest` on the content jar and the 26.3 ejected jar; the exporter golden; CI steps (export, serve, parity, eject build, client GameTests) on both versions, `tools/run-fabric-server` lists.
- **Live view:** the fixture opens in the app with every view of D14 (checked by B1016's e2e).
- **Exit criteria:** CI's `engine-mod` job green on a branch run with the new steps; the parity counts recorded in the notes.
- **Out of scope:** the user's in-game checks.

### B1016 e2e, guide, search, AI helper lines and changelog (wave C6; Opus for e2e and the prompt, Sonnet for the guide)

- **Purpose:** the batch findable, explained and covered end to end.
- **Read first:** section 3; ADR 0142; ADR 0125 D7 (the prompt budget); the guide pages `containers-and-machines.md`, `entities-and-models.md`, `mob-behaviours.md`, `particles.md`, `effects-and-throwables.md`, `fluids.md`, `portals.md`, `scripting.md`, `eject.md`, `commands-and-tabs.md`.
- **Owner files:** the e2e, golden queries, prompt and guide row of section 4; `CHANGELOG.md` lines go in the notes (orchestrator-owned).
- **Scope:** e2e `client-batch-path` (make a machine with its own screen in the Creator, place a slot in the Screen Studio, Run it; give a mob a bow and see Aiming; a variant model; a display with Open; export to the Fabric jar and see the info lines in a vanilla export); a new guide page `screens-and-displays.md` and lines in `containers-and-machines.md`, `entities-and-models.md`, `mob-behaviours.md`, `particles.md`, `effects-and-throwables.md`, `fluids.md`, `portals.md`, `scripting.md`, `eject.md` and `commands-and-tabs.md` (every limit CL1 to CL12 in plain words; client commands' sentence for Q16; a pulled bow, a fluid's own fog and a portal's own overlay work the same on both versions, with no 26.4 fog limit; the display warning and the emitter cap in plain words); search queries for every new thing; the AI helper's topic lines (screens are a kind, `msm:display`, held items, variants, emitters) with the pins and the budget line in ADR 0125 D7 if raised; the docs site config.
- **Live view:** the e2e walks each D14 view once.
- **Exit criteria:** the e2e green under `xvfb-run -a`; `app/test/main/guide.test.ts`; the golden queries test; the prompt truth tests; `check-size`.
- **Out of scope:** the close.

### B1017 Close (wave C7; main session)

- **Purpose:** accept ADR 0142 with findings and release.
- **Scope:** the spike's answers are already in ADR 0142 ("Amendment after the spike (B1000)"); fold each decision's outcome, the limits as found, budgets and parity counts and the notes of section 9 into ADR 0142 ("Close (B1017)"), status **Accepted with findings**; DESIGN section 10 (the client side) and section 12 (the eject with scripts); ADR 0033 D1 and ADR 0074, 0075, 0077, 0080, 0099 limits marked closed; `docs/COVERAGE-AUDIT.md` (B15, C3, C4, C9, P2, N18, K8 trails, L10, "client commands" closed as not vanilla), `docs/LIVE-VIEW-AUDIT.md` (130 kinds, the components), root `CLAUDE.md` counts (plugin API, Script API, Rules, kinds, library, GameTests), ROADMAP ticks, HANDOFF, CHANGELOG; delete this plan; a release on the user's standing word; put ADR 0142's vetoable defaults and section 2's questions to the user, with the in-game checks of section 7, including the four a headless machine cannot reach (the portal's own sound, 200 displays and emitters on a real GPU, GeckoLib held items in game, the crossbow charge pose).
- **Exit criteria:** the docs consistent (counts in `CLAUDE.md` equal the code's), CI green on the close commit.

## 6. Reserves

- **B1018 Vehicles in the eject** (Opus, high; Gradle): copy `client/vehicle/` and the vehicle registry through B1013's route. Only on the user's word (section 2, question 4).
- **B1019 Per-spawn options on project particle types** (ADR 0080 D12; Opus, medium; Gradle): colour and size passed at spawn to a project type. Only on the main session's word.

Brief ids after B1019 belong to the next plan.

## 7. In-game checks (for the user, at the close)

As ADR 0142 D15 (as amended), written step by step in `fixtures/sample-client/README.md` by B1015: each screen with shift-clicks; the two-input machine and its byproduct; a pedestal seen by a second player on a dedicated server; a lid opening; the fog under the fluid on both versions; the archer drawing its bow; three variants side by side; a wand in first and third person; a thrown item's trail; standing in the portal; an ejected copy built and played with its scripts, key binds and HUD. Added after the spike B1000, because a headless machine cannot reach them:

- **The portal's own sound:** a portal with an object `overlay` plays only its own sound and no vanilla whoosh; one with `overlay: true` still plays vanilla's.
- **200 displays and emitters on a real GPU** (Windows): frame time with and without the room of 200 pedestals with items, and beside a crowd of emitting mobs at the cap of 250 a tick.
- **GeckoLib held items in game** (26.3): the GeckoLib mob holds its items at its hand bones in first and third person views of it.
- **The crossbow charge pose:** the crossbow archer with no `aim` animation looks right while charging (the bow's pose).

## 8. What this plan does not change

The vanilla menus for blocks without `screen`; every existing golden (every new field is optional); the eject's target (26.3 only); the channel's serverbound surface (no new serverbound payload); Paper (none of this runs on Paper: the export refuses jar-only things by name as today, ADR 0134).

## 9. Notes from implementation

(Executors' "Notes for the plan" go here, by brief, until the close folds them into ADR 0142.)

- **B1000** (2026-12-07): folded into ADR 0142 the same day ("Amendment after the spike (B1000)" and an "Amended after the spike" note on D2, D4 to D11 and D15) and into the briefs above. Values left to verify at implementation: the portal curve's maximum (B1007), GeckoLib's default hand bone names (B1006), the `SlotMaker` form (B1001, B1003), vanilla's furnace and chest slot places (B1002 records them if they differ from (8, 84) and (8, 142)).
