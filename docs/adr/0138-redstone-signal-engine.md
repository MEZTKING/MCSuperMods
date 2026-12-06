# ADR 0138: Redstone in the preview: a signal engine in `@msm/sim`, measured against the game

## Context

The user (2026-11-23): "redstone contraption guide and showroom". ADR 0132 D8 and the Game Studio plan's D15 put the showroom last, after a signal engine in `@msm/sim` with its own spike. Batch 4 of `docs/PLAN-game-studio.md` (section 6d, briefs B900 to B912) is that work.

What exists (checked 2026-12-06 at commit `ae3203a1`):

- Try it's Power tool (B391, `packages/sim/src/tick/power.ts`) toggles one block's `powered` or `lit` property; "No signal travels": dust, doors and lamps nearby do not react (ADR 0085 limit L6).
- Command blocks run in Try it as the game runs them (B744, K29), powered only by a redstone block, lever, button or plate right beside them (`command-blocks/engine.ts`); comparators and dust carrying power are said as "Only in Minecraft".
- Project buttons and plates have timers (`tick/timers.ts`); a project block's `msm:redstone` `on_powered` and `on_unpowered` fire only from the Power tool (`events/triggers.ts`).
- Vanilla blocks in Try it are props for looks only; their properties come from the user's client jar when it is set up (`blocks/catalogue.ts`, `vanillaBlockstates`).
- Structure templates can hold any vanilla redstone part, but nothing in the app runs or explains them.

A signal engine is a subsystem of its own: it needs observed timing, an update order, version facts and limits, and it drives four places (Try it, the showroom, the building views, command blocks). That is why it has its own record rather than a line in ADR 0132.

## Decision (proposed; the spike B900 amends it before the engine is built)

- *D1 One engine.* `packages/sim/src/redstone/` holds one signal engine, pure and deterministic like the rest of `@msm/sim`, run on Try it's area (48 by 48 by 32). It drives Try it, the Redstone showroom (ADR 0132 D13), the Structure Studio's **Run its redstone** and command blocks; the Power tool becomes a lever's signal into it.
- *D2 Measured, not guessed.* Every behaviour the engine models has a trace recorded on the real game on both targets (block state changes by game tick, from a GameTest), and the engine plays it tick for tick the same: first in the spike's results (B900), then in `fixtures/redstone-parity/` played by `RedstoneParityTest` on the game and by a vitest in the sim (B909), and as sim-parity scenarios for the first-level behaviours (ADR 0085 D10). What it does not model is said once as "Only in Minecraft" (ADR 0085 D5). Clean room: behaviour by observation only.
- *D3 Facts in the targets.* Every number (delays, durations, the push limit, plate rules, what a comparator reads) and every block state property the engine reads is `TargetFacts.redstone` (plugin API 1.35.0, `@experimental`), per target. The engine holds none, and it runs without the client jar; only drawing needs the jar (ADR 0011).
- *D4 One fixed update order.* The engine follows one written-down order inside a tick (the tick phases the spike observes, R1). A build whose outcome in the game depends on where it stands or how it is turned is not imitated: it is labelled in the app and kept out of the showroom, unless the spike finds a rule the engine can follow exactly within the cost bars.
- *D5 Cost.* The engine wakes only around changes. Bars (vetoable, the spike may change them): at most 0.2 ms a tick for each showroom contraption and 2 ms for a 48 by 48 layer of dust, in Node; first paint unchanged (the engine sits in lazy chunks).
- *D6 Project blocks join.* `msm:redstone` `emit` is a source, `on_powered` and `on_unpowered` fire on a real signal, machines with power `redstone` run on one, and comparators read project containers, as the runtime does (measured by the spike on the runtime's GameTests).

## Alternatives considered

- **Keep the Power tool and draw signals by hand** in the showroom (pre-recorded clips): no build of the user's own would run, and Try it would stay unable to show a contraption; refused.
- **Port the game's own redstone code:** refused (clean room; no Mojang code is read).
- **Imitate the game's place-dependent update order** everywhere: left to the spike (R3, R22); by default refused for its cost and because a build that works only in some places is a poor thing to teach.

## Consequences

- Try it, the showroom and the building views show signals that travel; the old "No signal travels" limit L6 of ADR 0085 ends for what the engine models.
- A new fixture and parity test on the game, run in CI; the sim-parity scenarios grow.
- Plugin API 1.35.0 (`TargetFacts.redstone`, `ExampleProject.showroom`, and `GameRuleFacts.defaults` from batch 3's follow-ups).
- The spike's answers (R1 to R24) and the limits (RL1 onward) join this record at the close (B912).

## Status

Proposed (2026-12-06, filed with batch 4 of `docs/PLAN-game-studio.md`). D1 to D6 are vetoable defaults; amended from B900's report before wave D1; accepted with findings at the close B912.
