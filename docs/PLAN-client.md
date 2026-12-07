# The client batch: plan and briefs

Orchestrator (Fable), 2026-12-07, at commit `5820bf8e` (1.5.23). Design: [ADR 0142](adr/0142-client-batch.md) (Proposed). Brief ids **B1000 to B1017**, reserves **B1018 and B1019** (the block B1000 to B1019 was free in ROADMAP, HANDOFF, DEVLOG and every ADR; B970 is the Home layout). Start with the spike **B1000 alone**; its answers amend ADR 0142 before wave C1.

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

## 2. Decisions and questions for the user

The decisions are ADR 0142's D1 to D16; its Status section lists the vetoable defaults. Work goes ahead on the user's standing word "take the recommended options"; the defaults are put to the user at the close. Questions only the user can answer, asked at the close with the in-game checks:

1. Should a byproduct that does not fit be lost (as decided) or stall the machine?
2. Is the fixed aim pose (vanilla's bow-and-arrow arms) right for mobs whose model has no `aim` animation, or should the Studio insist on one?
3. If 26.4 cannot draw a fluid's own fog without a fragile Mixin, is a 26.3-only fog acceptable?
4. Vehicles in the eject (reserve B1018): wanted?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees, commits as the user with no credit lines and ` [skip ci]` on docs-only commits, never `git config`, owner files complete, no loosened tests, screenshots at scale 2, no new dependency without the orchestrator's word).

- **Read first:** root `CLAUDE.md`, the scoped `CLAUDE.md` of the area (`engine-mod/CLAUDE.md` for every Gradle brief), the last DEVLOG entry, ADR 0142 with its amendment after the spike, `docs/reference/spikes/b1000/README.md` once it exists, the ADRs the brief names, and section 9 of this plan.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/LIVE-VIEW-AUDIT.md`, `docs/COVERAGE-AUDIT.md`, `docs/DESIGN.md`, `docs/adr/`, `CHANGELOG.md`, the scoped `CLAUDE.md` files, this plan. Lines for them go in the report's "Notes for the plan".
- **Files with one owner at a time across all plans** (HANDOFF): `App.tsx`, `Toolbar.tsx`, `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` with the pinned hashes, `docs/guide/`, `tryit/TryItView.tsx`, `tryit/tryit-store.ts`, `packages/sim/src/grounds/`. A brief here touches one only where its owner files say so.
- **Versions:** every version fact in `packages/targets` (`TargetFacts.client`) and in `engine-mod/versions/`; every runtime difference behind a seam in `engine-mod/src/mc/<mc>/` with both versions implemented; shared code never names a one-version class (`engine-mod/CLAUDE.md` "Versions").
- **Mixins:** none unless ADR 0142's amendment names it; then a justification comment, a client-only config where it is client-only, and a GameTest that fails without it (DESIGN section 10 "Mixin policy").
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
| C1 | **B1001** format, Codecs and runtime scaffold (Opus, high; Gradle) · **B1002** plugin API 1.39.0 and the client facts (Opus, medium) · **B1013** scripts in the eject (Opus, high; Gradle) | B1000 and the amendment | B1013 needs nothing of the format; it is placed here to use the second Gradle slot. |
| C2 | **B1003** the screen menu and machines with more slots (Opus, high; Gradle) · **B1006** held items, the aim pose and model variants in the runtime (Opus, high; Gradle) · **B1009** app scaffold, lowering and validators (Opus, medium) | B1001, B1002; B1009 also B1002 | |
| C3 | **B1004** screens drawn on the client (Opus, high; Gradle) · **B1005** block displays (Opus, high; Gradle) · **B1010** the Screen Studio (Opus, high) · **B1011** the other live views (Opus, high) | B1003 for B1004 and B1005; B1009 for B1010 and B1011 | B1005 after B1003 because both touch the block entity classes. |
| C4 | **B1007** emitters, fluid fog and the portal overlay (Opus, medium; Gradle) · **B1008** Script API 1.9, actions and Rules (Opus, medium; Gradle) · **B1012** library: templates, flows and examples (Opus, medium; art by Sonnet) | B1001 for B1007; B1005 and B1006 for B1008; B1009 to B1011 for B1012 | |
| C5 | **B1014** client features in the eject (Opus, high; Gradle) · **B1015** fixture, parity, client GameTests and CI (Opus, high; Gradle) | B1013 and B1003 to B1008 for B1014; B1003 to B1008 and B1012 for B1015 | |
| C6 | **B1016** e2e, guide, search, AI helper lines and changelog (Opus and Sonnet) | B1010 to B1015 | |
| C7 | **B1017** close (main session) | B1016 | A release. |
| Reserve | **B1018** vehicles in the eject · **B1019** per-spawn options on project particle types | | Only on the main session's or the user's word. |

The shared files and who owns each (anything not listed is read-only for every brief but its owner; new files belong to the brief that makes them):

| Shared file | Owner |
|---|---|
| `packages/schemas/mcdoc/msm/definition.mcdoc`, `element.mcdoc`, `action.mcdoc`, new `screen.mcdoc`, the conformance corpus `packages/schemas/mcdoc/msm/conformance/`, `symbols.json` | B1001 (a later format change stops and reports) |
| `engine-mod/.../loader/` (`DefinitionScanner`, `DefinitionParser`, new `ScreenDefinition`), `components/` (the new records and Codecs), `MsmRuntimeClient.java` (the init lines), the new empty `client/screen/`, `client/blockentity/`, `client/emitter/`, `client/fog/`, `client/portal/`, `client/mob/` packages with their `init()` stubs, and the seam stubs on both versions named by the amendment | B1001 |
| `packages/plugin-api/src/target.ts`, `index.ts`, `version.ts`, `package.json`, `CHANGELOG.md`, the API report; `packages/targets/mc-26.3/src/target.ts`, `mc-26.4/src/target.ts` (the `client` facts), `packages/targets/all/test/` (a new `client.test.ts`) | B1002 |
| `engine-mod/.../registry/container/ContainerMenus.java`, `MsmStorageBlockEntity.java`, `registry/machine/` (all), `net/MsmNetworking.java` (the menu type's registration) | B1003; then B1005 for `MsmStorageBlockEntity.java` and `MsmMachineBlockEntity.java` (the update packet only) |
| `engine-mod/.../client/screen/`, seams `SlotFactory` and `ScreenRegistration` on both versions | B1003 (`SlotFactory`), B1004 (the rest) |
| `engine-mod/.../client/blockentity/`, `registry/display/` (new), seam `BlockEntityRendererRegistration` | B1005 |
| `engine-mod/.../client/vanilla/`, `GeckolibRenderers.java`, `MsmGeoModel.java`, `client/mob/`, `registry/mob/MobVariants.java`, `MobRanged.java`, new `MobHeldItems.java` | B1006 |
| `engine-mod/.../client/emitter/`, `client/fog/`, `client/portal/`, `client/fluid/FluidClient.java`, `client/hud/MsmHudLayer.java` (the overlay's hook only), `registry/portal/` (the overlay object's reading), seam `FluidFog` | B1007 |
| `engine-mod/.../scripting/` (`ScriptApi`, `ScriptEntity`, `ScriptWorld`, the container wrapper), `events/Action.java`, `events/Events.java`, `packages/plugins/scripting/api/script-api-v1.json` and its snapshot, `packages/plugins/rules/src/catalogue/` | B1008 (B1013 reads `scripting/` only) |
| `packages/plugins/blocks-items/src/` (`index.ts`, `kinds/`, `lowering/`, `validators-containers.ts`, new `validators-screens.ts`, `validators-display.ts`, `validators-fluids.ts`, `validators-portals.ts`, `validators-particles.ts`, `search.ts`), `packages/plugins/entities/src/` (`kinds/`, `lowering/`, `validators-mobs.ts`, new `validators-client.ts`, `search.ts`), `app/src/renderer/src/studios/blocks-items/studios.tsx` (the lazy Screen Studio line), `studios/section-why.ts` | B1009 |
| `app/src/renderer/src/studios/screen/` (new), `preview/` live view registration for `screen` (`liveviews/` registry line) | B1010 |
| `studios/blocks-items/InventorySection.tsx`, `inventory-model.ts`, `FluidPicture.tsx`, `FluidStudio.tsx`, `PortalSection.tsx`, new `DisplaySection.tsx`, `studios/entities/EntityStudio.tsx`, `VariantsSection.tsx`, `RangedSection.tsx`, new `HeldItemsSection.tsx`, `ParticlesSection.tsx`, `studios/RecipeStudio.tsx` (machine recipe view), `preview/` 3D block and mob views, `tryit/` drawing of displays, held items, variants, emitters, fog and project screens (not `TryItView.tsx` or `tryit-store.ts` unless the main session names B1011 their owner) | B1011 |
| `packages/plugins/library/src/` (new starters and examples, `starters/index.ts`, `examples/index.ts`, `search/keywords.ts`), `examples/` mirror, art recipes | B1012 |
| `packages/exporters/src/java-project/`, `packages/targets/mc-26.3/src/java-project/`, new `tools/sync-runtime-sources/` | B1013, then B1014 |
| `fixtures/sample-client/` (new), `packages/exporters/test/sample-client.golden.test.ts`, `engine-mod/parity/` (new `SampleClientParityTest`, `ParityEars` if needed), `engine-mod/src/gametest/` (new `MsmClientBatchClientGameTest` and server GameTests), `.github/workflows/ci.yml`, `tools/run-fabric-server` lists | B1015 (each Gradle brief before it adds its own GameTest classes as new files) |
| `app/e2e/` (new `client-batch-path.spec.ts`, `fixtures.ts`), `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` and the pins, `docs/guide/`, `docs/site/.vitepress/config.ts` | B1016 |

Merge order inside a wave: B1001 before B1002's facts test reads the format; B1003 before B1004 and B1005; B1009 before B1010 and B1011.

## 5. The briefs

### B1000 Spike: what the client APIs allow, on both targets (wave C0; Opus, high; Gradle)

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
- **Read first:** section 3; ADR 0142 D2 to D9, D12 and the amendment; `packages/schemas/CLAUDE.md`; `engine-mod/CLAUDE.md` ("Definitions parsed via Codecs aligned with MSM mcdoc").
- **Owner files:** the format row and the runtime scaffold row of section 4.
- **Scope:** mcdoc for `msm:screen` (new `screen.mcdoc`, `::msm::screen`), the `screen` field on `Container` and `Machine`, `Machine.slots`, the machine recipe's `ingredients` and `results`, `msm:display`, `Fluid.fog`, `AnimatedModel.hands`, `msm:held_items`, `Variant.geometry`, `animations`, `scale`, `msm:particles`, `msm:held_particles`, `Throwable.trail`, the portal `travel.overlay` object, actions `set_variant` and `play_block_animation`; conformance cases (valid and invalid) for each; the runtime records and closed Codecs (`MsmCodecs.closed`) matching them, `DefinitionScanner` kind `screen` (log `registered N screen(s)`), `LoadReport` line; the empty client packages with `init()` stubs called from `MsmRuntimeClient` and the seam stubs on both versions as the amendment names them (each stub compiles and does nothing). Runtime behaviour: none yet; a definition using a new field loads and is ignored with one debug line.
- **Live view:** none (format only); B1009 to B1011 give each field its view.
- **Exit criteria:** `node tools/build-msm-mcdoc/index.ts --check`; the schemas tests; `./gradlew test` (the corpus test reads every new case) and `./gradlew build` on both versions and `-PwithoutGeckolib`; every existing golden unchanged.
- **Out of scope:** behaviour, app forms, lowering.
- **Not beside:** any brief touching the mcdoc files or `loader/`.

### B1002 Plugin API 1.39.0 and the client facts (wave C1; Opus, medium)

- **Purpose:** the version facts of ADR 0142 D11 in `packages/targets`, from the spike's measurements.
- **Read first:** section 3; ADR 0142 D11 and the amendment; `packages/plugin-api/CLAUDE.md`; `packages/targets/CLAUDE.md`; B1000's README (fact table and the numbers for `ClientFacts`).
- **Owner files:** the plugin API and targets row of section 4.
- **Scope:** `TargetFacts.client?: ClientFacts` (`screens`, `displays`, `fluidFog`, `heldItems`, `emitters`, `portalOverlay`, fields as the amendment fixes them), every member `@experimental` with a doc line naming ADR 0142; plugin API 1.39.0 (version, package, CHANGELOG, API report); both targets filled from B1000's results; `packages/targets/all/test/client.test.ts` (both targets have it, values in range, the 26.4 `fluidFog` as measured).
- **Live view:** none (facts).
- **Exit criteria:** the plugin API's and targets' tests; the API report updated; `pnpm typecheck`.
- **Out of scope:** any consumer of the facts.

### B1003 The screen menu and machines with more slots (wave C2; Opus, high; Gradle)

- **Purpose:** the server half of ADR 0142 D2 and D3.
- **Read first:** section 3; ADR 0142 D2, D3; ADR 0074 D2 and findings; ADR 0075 D1 to D3 and findings; B1000's CS1, CS3, CS5, CS6.
- **Owner files:** `registry/container/ContainerMenus.java`, `MsmStorageBlockEntity.java` (slot count from a screen only), `registry/machine/` (all), the menu type's registration (`net/` or a new `registry/screen/MsmScreens.java`), seam `SlotFactory` on both versions, new `registry/screen/` (`MsmScreenMenu`, the pure `ScreenLayout` and `QuickMoveOrder`), new GameTest classes `MsmScreenGameTest`, `MsmMachine2GameTest`, JUnit tests.
- **Scope:** the extended menu type `msm_runtime:screen`; `MsmScreenMenu` with slots by role through `SlotFactory`; shift-click order; machines with up to four inputs and four outputs, fuel optional, hopper faces; recipes with `ingredients` and `results` (shapeless over the inputs, chances by the level's random), the stall and loss rules; a block with `screen` opens our menu, without it today's menus (every existing GameTest passes unchanged).
- **Live view:** the Screen Studio's **Run it** (B1010) mirrors this behaviour; the notes give B1010 the slot rules and quick-move order.
- **Exit criteria:** JUnit for `ScreenLayout`, `QuickMoveOrder` and recipe matching; GameTests: our menu opens with the right slots on a container and a machine, refuses wrong items per role, shift-click order, a two-input machine with a byproduct at a seeded chance, hoppers on each face, a machine without `screen` unchanged; `./gradlew build` both versions and `-PwithoutGeckolib`.
- **Out of scope:** drawing (B1004), the update packet (B1005), the eject.
- **Not beside:** B1005 (block entity classes).

### B1004 Screens drawn on the client (wave C3; Opus, high; Gradle; after B1003)

- **Purpose:** the client half of ADR 0142 D2: `MsmScreen` draws the background, title, labels and bars.
- **Read first:** section 3; ADR 0142 D2; B1000's CS2, CS4; `client/hud/HudLayout.java` and `fixtures/hud-layout/` (the golden pattern).
- **Owner files:** `client/screen/` (all), seam `ScreenRegistration` on both versions, new `MsmScreenClientGameTest`, a new golden folder `fixtures/screen-layout/` (positions of every drawn part for two sample screens at GUI scales 1 to 4) and its JUnit test.
- **Scope:** `MsmScreen` with the pictures cut by bar values and direction, the title and labels (lang keys or text), the player inventory placed or hidden; registration through the seam; the pure layout shared with the golden so the app's drawing (B1010) and the runtime's cannot drift.
- **Live view:** the Screen Studio (B1010) draws from the same golden numbers.
- **Exit criteria:** the golden test; a client GameTest on both versions opening a project screen and `assertScreenshotContains` finding its background, a bar longer after 100 ticks of work; `./gradlew runClientGameTest` both versions.
- **Out of scope:** the menu (B1003), the app.

### B1005 Block displays (wave C3; Opus, high; Gradle; after B1003)

- **Purpose:** ADR 0142 D4: items and animated models drawn on blocks, with the update packet.
- **Read first:** section 3; ADR 0142 D4; ADR 0072 D1 to D3; audit section 2.3; B1000's CS7 to CS9.
- **Owner files:** new `registry/display/` (`MsmDisplayBlockEntity`, `DisplaySync`, the `BlockEntityHooks` lines for display-only blocks), the update-packet lines in `MsmStorageBlockEntity.java` and `MsmMachineBlockEntity.java`, `client/blockentity/` (`MsmDisplayRenderer`), seam `BlockEntityRendererRegistration` on both versions, new `MsmDisplayGameTest`, `MsmDisplayClientGameTest`.
- **Scope:** the update tag with the shown slots only, sent on change at most once a tick a block; display-only blocks with a plain block entity; the renderer drawing items (`item`, `block`, `flat`, spin) and the model with state animations through the existing bakers; a hook `BlockDisplays.playAnimation(level, pos, name)` for B1008 (a clientbound payload `msm_runtime:block_anim_v1` with the position and an animation index, sent to players tracking the chunk).
- **Live view:** the preview panel's 3D block and Try it (B1011).
- **Exit criteria:** GameTests: the update tag carries only shown slots and reaches a second, tracking player on the test server; client GameTests on both versions: a pedestal shows its item (screenshot), a lid opens with `open`; the cost check of CS9 repeated with the real renderer, within the amendment's number; builds on both versions and `-PwithoutGeckolib`.
- **Out of scope:** Rules and scripts (B1008), the app.

### B1006 Held items, the aim pose and model variants in the runtime (wave C2; Opus, high; Gradle)

- **Purpose:** ADR 0142 D6 and D7 in both renderers.
- **Read first:** section 3; ADR 0142 D6, D7; ADR 0070 D4, D9; ADR 0071 D4; ADR 0072; B1000's CS13 to CS17.
- **Owner files:** `client/vanilla/`, `GeckolibRenderers.java`, `MsmGeoModel.java`, `client/mob/` (the item-in-hand layer of our own), `registry/mob/MobVariants.java`, `MobRanged.java`, new `MobHeldItems.java`, the `held_items` reading in the mob driver (one line in `MobDriver`), new `MsmHeldItemsGameTest`, `MsmVariantModelGameTest`, `MsmMobClientBatchClientGameTest`.
- **Scope:** hand bones and held items in the runtime's renderer (and GeckoLib's if CS15 is a go); `msm:held_items` at spawn with drop chances; using the bow while charging, the `aim` animation or the fixed pose; a baked model per variant geometry, variant animations, `scale` as a permanent `minecraft:scale` modifier; a hook `MobVariants.set(mob, id)` for B1008.
- **Live view:** the Mob Studio and Try it (B1011).
- **Exit criteria:** GameTests: items at spawn, drop chances at a seeded random, the bow in use for `charge_ticks`, a scaled variant's hitbox; client GameTests on both versions: a mob holding a bow (screenshot), a variant's own model, the pulled bow while aiming; the geo-parity golden still passes; builds on both versions and `-PwithoutGeckolib`.
- **Out of scope:** emitters on mobs (B1007), Rules (B1008).

### B1007 Emitters, fluid fog and the portal overlay (wave C4; Opus, medium; Gradle)

- **Purpose:** ADR 0142 D5, D8 and D9.
- **Read first:** section 3; ADR 0142 D5, D8, D9; ADR 0080; ADR 0077 P2; ADR 0099 findings; B1000's CS10 to CS12, CS18 to CS20, CS22.
- **Owner files:** `client/emitter/` (a client tick over tracked entities, held items and thrown items, the cap), `client/fog/` with seam `FluidFog` on both versions, `client/fluid/FluidClient.java`, `client/portal/` with the overlay through `HudRegistration` (only the hook line in `MsmHudLayer.java`), the portal overlay object's reading in `registry/portal/`, any client Mixin the amendment names (with `msm_runtime.client.mixins.json`), new `MsmEmitterClientGameTest`, `MsmFogClientGameTest`, `MsmPortalOverlayClientGameTest`.
- **Scope:** as D5, D8, D9; the cap from `ClientFacts.emitters`; the 26.4 fog as the amendment decides (own fog, or none with the info line made by B1009).
- **Live view:** the Particle, Item, Mob, Fluid and Portal views of B1011.
- **Exit criteria:** client GameTests on both versions: a mob's emitter spawns particles within the cap; a thrown item leaves a trail; a held item's particles at the hand; a pixel of the fog colour while the camera is in a project fluid (or the 26.4 no-go recorded); the overlay picture found while standing in a portal, vanilla's overlay absent; a dedicated server starts with no client class loaded (CI's server check); builds on both versions.
- **Out of scope:** per-spawn particle options (reserve B1019).

### B1008 Script API 1.9, actions and Rules (wave C4; Opus, medium; Gradle; after B1005 and B1006)

- **Purpose:** ADR 0142 D12.
- **Read first:** section 3; ADR 0142 D12; ADR 0065 (Script API rules); ADR 0082 and the Rules catalogue's README lines; `packages/plugins/scripting/api/script-api-v1.json`.
- **Owner files:** the scripting and Rules row of section 4.
- **Scope:** the contract first (`Entity.variant`, `setVariant`, held item members for mobs reconciled with the existing `heldItem`, `World.playBlockAnimation`, `Container.role`), labelled "Since runtime" with the release that carries it; the runtime members; actions `set_variant` and `play_block_animation` in `events/Action.java`; Rules steps `set_variant` and `play_block_animation` and condition `mob_variant` with their sentences, lowering, validators (`rules.unknown-variant`, `rules.no-display-model`) and the catalogue counts (69, 70, 27, 17).
- **Live view:** Rules sections show the steps in plain words; Try it runs `set_variant` on its mobs (B1011 reads the action; the notes tell it the shape).
- **Exit criteria:** `ScriptApiContractTest`; a snapshot of the previous contract kept; GameTests for each member and action; the Rules plugin's tests and the catalogue counts test; `./gradlew build` both versions.
- **Out of scope:** the guide's words (B1016).

### B1009 App scaffold, lowering and validators (wave C2; Opus, medium)

- **Purpose:** every new field lowers and is checked in the app; the kind `msm:screen` exists for the app.
- **Read first:** section 3; ADR 0142 D2 to D9, D11; `packages/plugins/CLAUDE.md`; ADR 0066 (vanilla pack safety).
- **Owner files:** the blocks-items and entities plugins row of section 4.
- **Scope:** kind `msm:screen` (folder `screen`, `previewKind: 'live_view'`, a default element of a 9 by 3 crate screen), its lowering to `msm/` and its validators; lowering and validators for every field of B1001; the vanilla pack lines `blocks-items.screen-needs-jar`, `display-needs-jar`, `entities.client-needs-jar` (info) and the 26.4 fog info if the amendment says so (read from `TargetFacts.client.fluidFog`, never from a version string); search words for the kind and each component; the lazy Screen Studio registration line pointing at B1010's folder (a stub component until B1010).
- **Live view:** named for B1010 and B1011 (D14).
- **Exit criteria:** the plugins' tests with a case per validator; `UPDATE_GOLDENS=1` once then clean (no existing golden changes, since every field is optional); `pnpm typecheck`; `check-deps`.
- **Out of scope:** Studios and previews.

### B1010 The Screen Studio (wave C3; Opus, high; after B1009)

- **Purpose:** the live view of `msm:screen` (ADR 0142 D14).
- **Read first:** section 3; ADR 0142 D2, D3, D14; `studios/controls/HudPreview.tsx` and `hud-layout.ts` (drawing a game screen in MSM's look); `fixtures/screen-layout/` (B1004; until it lands, the numbers in B1004's notes).
- **Owner files:** new `app/src/renderer/src/studios/screen/`, the `screen` live view registration, new tests under `app/test/components/screen/`.
- **Scope:** sections Picture (the background, with Draw and import as other pictures), Slots (drag to place on a 1-pixel grid, role and index; **Add a row of slots**), Bars, Words (title and labels), Player inventory, More options (ids, exact numbers); the drawing at GUI scale 2 matching `fixtures/screen-layout/`; **Run it** filling sample items and running the bars; which blocks use the screen; the preview panel's `screen` view; plain words, **New here?**.
- **Live view:** this brief is the live view; it follows every edit at once.
- **Exit criteria:** component tests (dragging a slot writes its place; a validator line shows beside the slot); a test reading `fixtures/screen-layout/` and checking the app's positions are the runtime's; `expectPlain`; the app build and `check-size` from an empty `app/out` within the stop lines; the chunk is lazy (first paint unchanged within 5 kB).
- **Out of scope:** the Inventory section's small copy and Try it (B1011).

### B1011 The other live views (wave C3; Opus, high; after B1009)

- **Purpose:** every other row of ADR 0142 D14.
- **Read first:** section 3; ADR 0142 D4 to D9, D14; `studios/blocks-items/particle-sim.ts`, `FluidPicture.tsx`, `PortalSection.tsx`; `studios/entities/VariantsSection.tsx`, `RangedSection.tsx`; the preview panel's 3D block and mob views; `packages/sim/CLAUDE.md` for Try it.
- **Owner files:** the live views row of section 4.
- **Scope:** the Inventory section's screen copy and picker; **What it shows** (`DisplaySection.tsx`) with **Open**, **Working** and **Powered** toggles in the 3D preview; the machine recipe picture with every input and result and chances; the Fluid picture's **Under the surface**; the Mob Studio's hands, **Held items** and **Aiming**; per-variant models and sizes; **Particles** on mobs, held items and throwables through `particle-sim.ts`; the portal overlay preview with **Play**; Try it drawing displays, held items, variants, emitters, the fog and opening project screens (through the shared screen drawing of B1010; until B1010 merges, the brief stops at Try it's screen and leaves a note).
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

### B1013 Scripts in the eject (wave C1; Opus, high; Gradle)

- **Purpose:** ADR 0142 D10's scripts part (reserve B142).
- **Read first:** section 3; ADR 0142 D10; ADR 0033; ADR 0126; DESIGN section 12; B1000's CS21; `packages/exporters/CLAUDE.md`.
- **Owner files:** `packages/exporters/src/java-project/`, `packages/targets/mc-26.3/src/java-project/`, new `tools/sync-runtime-sources/` and the generated `runtime-sources.generated.ts`, new exporter tests.
- **Scope:** the copied `scripting/` sources with package lines rewritten; Rhino nested by `include` at `engine-mod/gradle.properties`'s version; the transpiled scripts as resources; `run_script` wired; `export.scripts-not-ejected` removed and its tests changed to expect the scripts; a test that the generated bundle equals `engine-mod`'s sources (regenerate with `node tools/sync-runtime-sources/index.ts`); the eject README and `LICENSE-NOTES.md`.
- **Live view:** exempt (D14).
- **Exit criteria:** the exporters' tests; the eject golden updated once; a Gradle build of the ejected `fixtures/sample-script` and `SampleScriptParityTest` green on the ejected jar; the eject generator still lazy (first paint unchanged).
- **Out of scope:** key binds, HUD and this batch's features (B1014).

### B1014 Client features in the eject (wave C5; Opus, high; Gradle; after B1013 and B1003 to B1008)

- **Purpose:** ADR 0142 D10's second part: key binds, HUD elements and this batch's features in the eject.
- **Read first:** section 3; ADR 0142 D10; B1013's report; ADR 0088 D10.
- **Owner files:** as B1013.
- **Scope:** copy `controls/`, `hud/`, `net/` (payloads renamed to the ejected mod's namespace), `client/screen/`, `client/blockentity/`, `client/mob/`, `client/emitter/`, `client/fog/`, `client/portal/` and the 26.3 seams; generated registration; `export.not-in-eject` only for vehicles and anything B1013's route cannot carry (named in the report).
- **Live view:** exempt (D14).
- **Exit criteria:** the ejected `fixtures/sample-client` (B1015 makes it; if B1015 is not merged, the ejected `fixtures/sample-vehicles` minus its vehicles) builds with Gradle and passes its parity test; no `msm_runtime:` id in any ejected file.
- **Out of scope:** vehicles (reserve B1018).

### B1015 Fixture, parity, client GameTests and CI (wave C5; Opus, high; Gradle)

- **Purpose:** prove the batch on the content jar, the ejected jar and a client on both versions.
- **Read first:** section 3; ADR 0142 D15; an existing sample's README and parity test (`fixtures/sample-machines`, `SampleMachinesParityTest`).
- **Owner files:** the fixture and CI row of section 4.
- **Scope:** `fixtures/sample-client` (a project using every feature: a screen, the alloy furnace, the crusher, a pedestal, a lid, the archer, variants, emitters, a trail, a fluid with fog, a portal overlay, a script and a key bind) with its README listing the in-game checks of ADR 0142 D15; `SampleClientParityTest` on the content jar and the 26.3 ejected jar; the exporter golden; CI steps (export, serve, parity, eject build, client GameTests) on both versions, `tools/run-fabric-server` lists.
- **Live view:** the fixture opens in the app with every view of D14 (checked by B1016's e2e).
- **Exit criteria:** CI's `engine-mod` job green on a branch run with the new steps; the parity counts recorded in the notes.
- **Out of scope:** the user's in-game checks.

### B1016 e2e, guide, search, AI helper lines and changelog (wave C6; Opus for e2e and the prompt, Sonnet for the guide)

- **Purpose:** the batch findable, explained and covered end to end.
- **Read first:** section 3; ADR 0142; ADR 0125 D7 (the prompt budget); the guide pages `containers-and-machines.md`, `entities-and-models.md`, `mob-behaviours.md`, `particles.md`, `effects-and-throwables.md`, `fluids.md`, `portals.md`, `scripting.md`, `eject.md`, `commands-and-tabs.md`.
- **Owner files:** the e2e, golden queries, prompt and guide row of section 4; `CHANGELOG.md` lines go in the notes (orchestrator-owned).
- **Scope:** e2e `client-batch-path` (make a machine with its own screen in the Creator, place a slot in the Screen Studio, Run it; give a mob a bow and see Aiming; a variant model; a display with Open; export to the Fabric jar and see the info lines in a vanilla export); a new guide page `screens-and-displays.md` and lines in `containers-and-machines.md`, `entities-and-models.md`, `mob-behaviours.md`, `particles.md`, `effects-and-throwables.md`, `fluids.md`, `portals.md`, `scripting.md`, `eject.md` and `commands-and-tabs.md` (every limit CL1 to CL12 in plain words; client commands' sentence for Q16); search queries for every new thing; the AI helper's topic lines (screens are a kind, `msm:display`, held items, variants, emitters) with the pins and the budget line in ADR 0125 D7 if raised; the docs site config.
- **Live view:** the e2e walks each D14 view once.
- **Exit criteria:** the e2e green under `xvfb-run -a`; `app/test/main/guide.test.ts`; the golden queries test; the prompt truth tests; `check-size`.
- **Out of scope:** the close.

### B1017 Close (wave C7; main session)

- **Purpose:** accept ADR 0142 with findings and release.
- **Scope:** fold the spike's answers, each decision's outcome, the limits as found, budgets and parity counts and the notes of section 9 into ADR 0142 ("Close (B1017)"), status **Accepted with findings**; DESIGN section 10 (the client side) and section 12 (the eject with scripts); ADR 0033 D1 and ADR 0074, 0075, 0077, 0080, 0099 limits marked closed; `docs/COVERAGE-AUDIT.md` (B15, C3, C4, C9, P2, N18, K8 trails, L10, "client commands" closed as not vanilla), `docs/LIVE-VIEW-AUDIT.md` (130 kinds, the components), root `CLAUDE.md` counts (plugin API, Script API, Rules, kinds, library, GameTests), ROADMAP ticks, HANDOFF, CHANGELOG; delete this plan; a release on the user's standing word; put ADR 0142's vetoable defaults and section 2's questions to the user.
- **Exit criteria:** the docs consistent (counts in `CLAUDE.md` equal the code's), CI green on the close commit.

## 6. Reserves

- **B1018 Vehicles in the eject** (Opus, high; Gradle): copy `client/vehicle/` and the vehicle registry through B1013's route. Only on the user's word (section 2, question 4).
- **B1019 Per-spawn options on project particle types** (ADR 0080 D12; Opus, medium; Gradle): colour and size passed at spawn to a project type. Only on the main session's word.

Brief ids after B1019 belong to the next plan.

## 7. In-game checks (for the user, at the close)

As ADR 0142 D15, written step by step in `fixtures/sample-client/README.md` by B1015: each screen with shift-clicks; the two-input machine and its byproduct; a pedestal seen by a second player on a dedicated server; a lid opening; the fog under the fluid on both versions; the archer drawing its bow; three variants side by side; a wand in first and third person; a thrown item's trail; standing in the portal; an ejected copy built and played with its scripts, key binds and HUD.

## 8. What this plan does not change

The vanilla menus for blocks without `screen`; every existing golden (every new field is optional); the eject's target (26.3 only); the channel's serverbound surface (no new serverbound payload); Paper (none of this runs on Paper: the export refuses jar-only things by name as today, ADR 0134).

## 9. Notes from implementation

(Executors' "Notes for the plan" go here, by brief, until the close folds them into ADR 0142.)
