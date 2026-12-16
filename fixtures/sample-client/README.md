# Sample client project

A kitchen-sink MCSuperMods project for the client batch (ADR 0142), namespace `msm_sample_client`: screens of their own, a machine with two inputs and one with a byproduct, a pedestal that shows its item and a chest whose lid opens, archers holding a bow and a crossbow, variants with their own model, particles from a mob, a hand and a thrown item, a fluid with its own fog, a portal with its own overlay and sound, a room of 200 pedestals, a script and a key bind with a HUD line. It works on **26.3** and on **26.4**. Its siblings are `fixtures/sample-machines/` (containers and machines), `fixtures/sample-vehicles/` (key binds and the HUD) and `fixtures/sample-script/` (scripts).

It is built from three library examples, the **workshop** (`example_msm_workshop`: the alloy furnace, the stone crusher, the display pedestal and the tool crate with their screens), the **archers' camp** (`example_msm_archers_camp`: the camp archer with its variants and smoke bomb) and the **screen** example, with the rest written for this sample. Every model and picture is made by MSM (the library's pictures and box painter); the lid chest and the crossbow archer borrow vanilla's spruce planks and the camp archer's model. Nothing in the folder is a Mojang file.

`packages/exporters/test/sample-client.golden.test.ts` checks it on every run: the folder equals the project built in code, every element validates with zero problems, the plugins' validators report nothing on either target, and the content jar exports for both targets with its SHA-256 pinned per target (`packages/exporters/test/fixtures/<target>/sample-client-jar.sha256`). This README is the one file in the folder that is written by hand; the test leaves it alone. `packages/exporters/test/sample-client.java.golden.test.ts` checks the 26.3 Java project eject (the client features in it are B1014's).

A headless Fabric server with the content jar logs `[msm_runtime] registered 6 block(s) and 9 item(s) from 16 definition file(s); 0 error(s), 0 warning(s)` (the fluid's bucket is registered after that line), `registered 2 entity type(s)`, `registered 2 display block(s)` and `loaded 1 script(s); 0 error(s)`, with no `NoClassDefFoundError` (the screens, displays, emitters, fog and overlay are client code). CI checks this and runs `SampleClientParityTest` (15 tests) on the content jar of both versions, and on the 26.3 ejected jar once B1014 is merged (`SAMPLE_CLIENT_EJECT` in `.github/workflows/ci.yml`).

## Contents

| Element | Kind | What it shows |
|---|---|---|
| `msm_sample_client:mod` | mod metadata | `fabric.mod.json`: id `msm_sample_client` |
| `msm_sample_client:alloy_furnace` | block, machine with **two inputs** | Alloy Furnace: four copper ingots and a gold nugget make a gold ingot; four bricks and a clay ball make bricks. Burns furnace fuel. Its own screen `alloy_furnace_screen` (two inputs, the fuel, the output, a progress arrow and a flame) |
| `msm_sample_client:stone_crusher` | block, machine with **two outputs** | Stone Crusher: cobblestone to gravel (a quarter of the time a flint as well), gravel to sand (a tenth of the time a flint), a bone to three bone meal (half the time two more): the second result is the **byproduct**. A crush takes a second. When a crush ends the script says the roles of its four slots in chat. Its own screen `stone_crusher_screen` |
| `msm_sample_client:tool_crate` | block, container | Tool Crate: 27 slots with its own screen `tool_crate_screen` (not vanilla's chest picture) |
| `msm_sample_client:display_pedestal` | block, **display** | Display Pedestal: use it with an item to put the stack on it, with an empty hand to take it back; the item floats and spins above it, seen by every player near |
| `msm_sample_client:lid_chest` | block, **display model** | Lid Chest: a chest of 3 rows whose lid (an MSM model) swings open while it is open; when opened its script makes the lid hop once (`bounce`) and says so in chat |
| `msm_sample_client:camp_archer` | mob, GeckoLib on 26.3 | Camp Archer: holds a **bow**, draws it for a second and shoots at players; **variants** default, variant 1, variant 2 and the **captain** (its own model, a quarter taller) |
| `msm_sample_client:crossbow_archer` | mob, the runtime's renderer | Crossbow Archer: holds a **crossbow** and charges it for 25 ticks; a little flame at its head always and **smoke while angry** (emitters at the `head` bone) |
| `msm_sample_client:smoke_bomb` | item, throwable | Smoke Bomb: thrown, leaves a **trail** of campfire smoke |
| `msm_sample_client:sparkling_wand` | item | Sparkling Wand: end rod sparkles at the hand that holds it, in either hand |
| `msm_sample_client:bog_water` | fluid | Bog Water: flows like water, brown-green, with its own **fog** (dark green, thick: you see 6 blocks under it); Bog Water Bucket |
| `msm_sample_client:sea_portal` | portal | Sea Portal: a frame of prismarine bricks lit like a Nether portal, to the Nether; standing in it shows a **teal overlay** with no wobble and plays the **beacon's activate sound** instead of vanilla's whoosh |
| `msm_sample_client:room_of_pedestals` | function | `/function msm_sample_client:room_of_pedestals`: 200 pedestals in a 20 by 10 room in front of you, each showing a diamond |
| `msm_sample_client:workshop` | script | The captain call (`setVariant`), the lid's bounce (`playBlockAnimation`) and the slot roles (`Container.role`), Script API 1.9 |
| `msm_sample_client:call_captain` | key bind | **Call the captain**, Y by default, group **Sample client**: makes the nearest camp archer within 16 blocks the captain and shows "The captain is coming" at the top of the screen while held |
| `msm_sample_client:captain_line` | HUD text | The key's line; hidden until the key shows it |
| `msm_sample_client:archer/death`, `entities/camp_archer` | function, loot table | The camp archer's death sound and puff, and its drops |

## In-game check (Windows, Minecraft Java 26.3 and 26.4)

Do the whole list twice, once per version (26.4 has no GeckoLib: the camp archer is drawn by the runtime's renderer there).

- **26.3:** the 26.3 content jar, Fabric Loader 0.20.1 or newer and Fabric API 0.165.2+26.3 (or newer for 26.3). The jar contains `msm_runtime` and GeckoLib; do not install them separately.
- **26.4:** the 26.4 jar, with Fabric Loader 0.20.1 and Fabric API 0.165.4+26.4. The jar contains `msm_runtime` only.

**Get the jar** from the latest CI run (Actions, CI, the run, Artifacts, `msm-sample-client-mc<version>`), or from the app: copy this folder outside the repository, open it in MCSuperMods, choose the target and export the Fabric mod jar. **Install it** with Prism Launcher as described in `fixtures/sample-mod/README.md`, with `msm_sample_client.jar` in place of `msm_sample_mod.jar`. Create a new **Creative** superflat world with cheats on; for survival checks switch with `/gamemode survival`. Give yourself the things:

```
/give @s msm_sample_client:alloy_furnace
/give @s msm_sample_client:stone_crusher
/give @s msm_sample_client:tool_crate
/give @s msm_sample_client:display_pedestal 4
/give @s msm_sample_client:lid_chest
/give @s msm_sample_client:camp_archer_spawn_egg 4
/give @s msm_sample_client:crossbow_archer_spawn_egg
/give @s msm_sample_client:smoke_bomb 16
/give @s msm_sample_client:sparkling_wand
/give @s msm_sample_client:bog_water_bucket
/give @s minecraft:copper_ingot 16
/give @s minecraft:gold_nugget 4
/give @s minecraft:bone 16
/give @s minecraft:coal 16
/give @s minecraft:prismarine_bricks 14
/give @s minecraft:flint_and_steel
```

Spawn mobs with their eggs: a mob made by `/summon` with data skips the spawn set-up, so it holds nothing (known limit, as vanilla).

### Loading

| Check | Expected |
|---|---|
| Title screen, **Mods** | `MSM Sample Client` and `MSM Runtime` (and GeckoLib on 26.3) |
| `logs/latest.log` | `[msm_runtime] registered 6 block(s) and 9 item(s) from 16 definition file(s); 0 error(s), 0 warning(s)`, `registered 2 entity type(s)`, `registered 2 display block(s)`; after the world opens `loaded 1 script(s); 0 error(s)`; nothing at warning or error level from `msm_runtime` |
| **Options, Controls, Key Binds** | A group **Sample client** with Call the captain (Y), not shown in red |

### Screens and machines

| Check | Expected |
|---|---|
| Place the **Tool Crate** and open it | Its own picture (not vanilla's chest), 27 slots and your inventory; shift-click a stack in and out: it moves to the crate's first free slot, and back to your hotbar from its last slot |
| Place the **Alloy Furnace** and open it | Its own picture with two input slots, the fuel slot, the output, a flame and an arrow |
| Shift-click 16 copper ingots, then coal, then a gold nugget from your inventory | The copper goes to the first input, the coal to the fuel slot, the nugget to the second input |
| Wait about 10 seconds | The flame burns down, the arrow fills, a **gold ingot** comes out (four copper and the nugget used); shift-click the ingot: it goes to your hotbar from the last slot, with a little experience |
| Hoppers: one on top holding copper and nuggets, one at the side holding coal, one below | The top feeds the inputs, the side the fuel, the bottom takes the gold ingots out |
| Place the **Stone Crusher**, open it, put 16 bones and coal in | Its own screen; each bone makes 3 bone meal and about half of them 2 more (the **byproduct**); each crush says "The crusher finishes; its slots are input, fuel, output, output." in chat |

### Displays

| Check | Expected |
|---|---|
| Use a **Display Pedestal** with a diamond, then with an empty hand | The diamond floats and spins above it; the empty hand takes it back |
| **A second player on a dedicated server** (run a Fabric server with the jar, both join): one puts an item on a pedestal | The other sees the item appear and go at once, without leaving and coming back |
| Open the **Lid Chest** | The lid swings up and stays up while the chest is open, hops once (`bounce`), and chat says "The lid chest bounces: true, its first slot is storage."; closing it brings the lid down |
| `/function msm_sample_client:room_of_pedestals` | 200 pedestals in front of you, each with a spinning diamond |

### Mobs

| Check | Expected |
|---|---|
| Spawn a camp archer and a crossbow archer with their eggs, switch to survival and stand 10 blocks away | The camp archer holds the bow in its right hand, **draws it** for about a second (the bow pulls back) and shoots; the crossbow archer charges its crossbow for a little over a second and shoots |
| Look at the crossbow archer while it charges (it has no `aim` animation) | **The crossbow charge pose** looks right: arms forward holding the crossbow, as a pillager's |
| On 26.3: look at the camp archer (GeckoLib) from the front, the side and the back, and in third person (F5) beside it | **GeckoLib held items in game:** the bow sits in its hand bone in every view and follows the arm |
| Spawn three or four camp archers side by side | **Variants:** at least three different looks (default, variant 1, variant 2); now and then a captain |
| Press **Y** beside one, or say `!captain` in chat | It becomes the captain: its own model, a quarter taller; chat says "Captain called: true (was ..., now captain)."; while Y is held "The captain is coming" shows at the top of the screen and goes when you let go |
| Make the crossbow archer angry (hit it) | Smoke rises from its head while angry; the small flame is always there |

### Particles

| Check | Expected |
|---|---|
| Hold the **Sparkling Wand** in your main hand, then your off hand, in first person and in third person (F5) | End rod sparkles at the hand that holds it, in both views |
| Throw a **Smoke Bomb** | A trail of smoke follows it until it lands |
| **200 displays and emitters on a real GPU** (Windows): note the frame rate (F3) looking at an empty field, then at the room of 200 pedestals, then beside ten crossbow archers made angry (`/summon` is fine here) with the room in view | The frame time with the room and the crowd stays playable; write down the three numbers. The particles never pass 250 a tick (the cap) |

### Fluid and portal

| Check | Expected |
|---|---|
| Empty the **Bog Water Bucket** in a hole two deep and dive in | **The fog under the fluid:** dark green and thick (about 6 blocks of sight), not water's blue; on both versions |
| Build a 4 by 5 frame of prismarine bricks and light it with flint and steel; stand in it | **Standing in the portal:** a teal overlay with no wobble, and after the usual wait you go to the Nether |
| Listen while you step in | **The portal's own sound:** only the beacon's activate sound, **no vanilla whoosh** (a Nether portal next to it still whooshes) |

### The ejected copy (26.3, after B1014)

| Check | Expected |
|---|---|
| In the app, **Export as a Java project** for 26.3, build it with `gradlew build`, install the jar in place of the content jar (no `msm_runtime`) | It loads; every check above behaves the same, with the **script** (the crusher's line, the lid's bounce, `!captain`), the **key bind** (Y) and the **HUD** line |

## Parity on Minecraft 1.21.11 (B1383)

15 of 15 parity GameTests pass on the 1.21.11 content jar, as on 26.4.

## Parity on NeoForge (B1413)

The fixture's parity GameTests on its NeoForge content jar (`@msm/exporters/neoforge-content-jar` with the NeoForge runtime nested), run by `engine-mod/parity/neoforge` on ModDevGradle's GameTest server; Fabric's column is the same filter on the Fabric content jar through `tools/run-fabric-server`, measured the same day on 26.4.

| Filter | Fabric 26.4 | NeoForge 26.4 | NeoForge 26.3 |
| --- | --- | --- | --- |
| `sample_client_*` | 15 | 15 | 15 |

Every test run passed. Left out on NeoForge: None. The mock players opening the screens get NeoForge's mock network, so `neoforge:advanced_open_screen` reaches them. Not on NeoForge yet: the ejected jar (reserve B1420) and 1.21.11 (B1417).
