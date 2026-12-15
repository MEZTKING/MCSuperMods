# Eject to a Java project

**Export Java project** turns a project's blocks, items and mobs into a standalone Fabric mod written in Java: a Gradle project with generated source code that builds into a mod jar of its own. The ejected mod does not need `msm_runtime`; it does what the runtime does with the same content, in plain Fabric code you can read and change.

## When to eject

Keep working in MCSuperMods while it can express what you want: the Fabric mod jar export is simpler to share, and the project stays editable in the Studios. Eject when you outgrow it:

- you want behaviour that neither components, events nor [scripts](scripting.md) can express, and are ready to write Java (your scripts come along and keep running);
- you want to publish a mod that depends only on Fabric API (and GeckoLib for mobs), not on `msm_runtime`;
- you want to learn how Fabric mods work, starting from code that already works.

Ejecting is **one-way**. The Java project is yours: edits you make there never come back into MCSuperMods, and exporting again writes a new project instead of updating the old one. Keep the MCSuperMods project if you may want to change the content there later.

## Export the Java project

1. Open the project. Fix any errors in **Problems** first: errors block this export, as they block the Fabric mod jar.
2. Open **More → Export** on the toolbar and choose **Fabric Java project (eject)…**, or use **File → Export → Fabric Java project (eject)…**, or "Export Java project…" in the command palette (Ctrl+Shift+P).
3. The **Export Java project** dialog says what the export writes: "Writes a standalone Fabric Gradle project with generated Java into a new folder. It does not depend on msm_runtime. Edits you make there do not come back into MCSuperMods. Scripts go in with a copy of MCSuperMods' script engine (MIT) and Rhino." When the project has scripts, it counts them ("1 script goes in too, with a copy of MCSuperMods' script engine to run it.") and, under **More options**, names them ("This script goes into the Java project: <id>."). Rules that need a script are listed too: they go in as their scripts.
4. Choose **Choose folder…** and pick a folder (the folder picker is titled "Export Java project: choose a folder"). MCSuperMods writes the project into a new folder named after the mod id inside it, for example `<picked folder>/ruby_ore/`.
5. When it is done, the status bar says "Java project written to <path>"; **Reveal** opens the folder.

The mod id's folder must not exist yet, or must be empty. Otherwise nothing is written and the export says "The folder <path> already exists and is not empty." Pick another folder, or move the old project away first.

## What the project contains

| Path | Contents |
|---|---|
| `build.gradle.kts`, `settings.gradle.kts`, `gradle.properties` | The Gradle build, with Fabric Loom and the Minecraft, Fabric Loader and Fabric API versions of the project's target |
| `gradlew`, `gradlew.bat`, `gradle/wrapper/` | The Gradle wrapper, so you do not need to install Gradle |
| `src/main/java/<mod id>/` | The generated Java: the mod class, `ModBlocks.java`, `ModItems.java`, `ModEntities.java` and `ModEffects.java` (one constant per block, item, entity type and status effect), `ModPotions.java` (one constant per [potion](potions.md) and its longer and stronger versions, registered after the status effects they name), `ModSounds.java` (one registered sound event per key of the project's `sounds.json`), classes for content with behaviour under `block/`, `item/`, `entity/` and `effect/`, one `ThrownItemEntity.java` that every throwable uses, the event actions in `Actions.java`, `ModWorldgen.java` and `ModLoot.java` for [additions to vanilla](adding-to-vanilla.md) (world additions through Fabric's biome modifications, extra drops in a loot table listener), `TickLimiter.java` and `CooldownMap.java` for the repeating [triggers](blocks-and-items.md#triggers), and for mobs or throwables the client entrypoint (GeckoLib models under `client/` only with mobs) |
| `src/main/resources/fabric.mod.json` | The mod metadata from the `msm:mod` element, depending on Fabric Loader, Fabric API, Minecraft and, with mobs, GeckoLib (not on `msm_runtime`) |
| `src/main/resources/assets/`, `data/` | The project's models, textures, language files, loot tables, recipes, functions and other pack files, unchanged |
| `src/main/java/<mod id>/msm/` | Code copied from the MCSuperMods runtime with only its package names changed: the script engine and its hooks, screens of your own, what blocks show, held items and the aiming pose, a variant's own model and size, particles on mobs, held items and throws, a fluid's own fog and a portal's own overlay (below) |
| `src/main/resources/msm_scripts/` | Your scripts, and the scripts your rules compile to, as the JavaScript the script engine runs |
| `README.md` | How to build the project, its layout, the copied code ("Code copied from MCSuperMods' runtime (MIT)"), the scripts, and what was left out |
| `LICENSE-NOTES.md` | The licences of the libraries and tools the project uses |
| `msm.export.json` | Which MCSuperMods version and target produced the project |

The Java package is the mod id (with `-` written as `_`). Files that do not apply to the project (for example `ModEntities.java` without mobs, `ModSounds.java` without sounds of your own, `ModEffects.java` without [status effects](effects-and-throwables.md), `ModPotions.java` without potions, `ModWorldgen.java` without world additions, `ModLoot.java` without extra drops) are not written. The output depends only on the project, the target and the MCSuperMods version, so exporting the same project twice gives identical files.

## Build it

You need **JDK 25** (for example Eclipse Temurin 25). Open a terminal in the project folder and run:

```
./gradlew build
```

On Windows, run `gradlew.bat build`. The first build downloads Gradle, Fabric Loom, Minecraft and Fabric API, which takes a few minutes and needs an internet connection; later builds are quick. The mod jar is `build/libs/<mod id>-<version>.jar`. Put it with Fabric API (and GeckoLib, unless it is nested; see below) into the `mods` folder of a Fabric game for the same Minecraft version, as described in [Install the mod in a Fabric game](blocks-and-items.md#install-the-mod-in-a-fabric-game).

Any Java IDE that opens Gradle projects (IntelliJ IDEA, Eclipse, Visual Studio Code with the Java extensions) can open the folder. Fabric's own documentation explains how to run the game from the IDE and how to go further.

## What it covers

Besides blocks, items, mobs, effects, potions, particles and the additions to vanilla, the Java project of a Minecraft 26.3 or 26.4 project contains:

- [commands and creative tabs](commands-and-tabs.md), with all 44 kinds of command words and tabs in your own order, and your [game rules and statistics](commands-and-tabs.md#game-rules);
- the [block types](block-types-and-plants.md) of vanilla parity, growing and climbing plants, flower pots of your own, weathering and waxing, lightning, double and per-player chests, containers that hold water, your own block sounds and set types, and the [rules for vanilla blocks](adding-to-vanilla.md);
- [traders](villagers-and-traders.md) with their levels, restocks, reputation, demand, work sites and **On trade** event, village jobs with their job site blocks, villager looks, your beds as villager homes, mob storage and shoulder pets;
- [fluids](fluids.md) with their buckets, mixing, cauldrons and bottles;
- fish buckets, hovering and phasing flight, the six habits and the dash ([Mob behaviours](mob-behaviours.md));
- [boats](boats.md) and chest boats, with their renderers;
- [scripts](scripting.md), with every `run_script` action, the events of the game's hooks (a block placed, an explosion, crafting, picking up, eating, sleeping, waking, advancements) and the [rules](rules.md) that compile to a script. The script engine (Rhino) is nested in the jar, and the README's **Scripts** section lists them. In the Java project a script's key, on-screen element and vehicle calls do nothing, an item's **On use on a block** gives the script no block, and a command's event belongs to the mod;
- [screens of your own](screens-and-displays.md) and [machines with more slots](screens-and-displays.md#machines-with-more-slots), with their recipes, what [blocks show](screens-and-displays.md#what-a-block-shows) (items and moving models), [held items and aiming](mob-behaviours.md#held-items-and-aiming), a [variant's](mob-behaviours.md#variants) own model and size, [particles on mobs, items and throws](particles.md#particles-on-mobs-items-and-throws), a [fluid's own fog](fluids.md#the-fluid-studio), a [portal's own overlay](portals.md#overlay), and the actions that change how a mob looks and play a block's animation.

Both versions are made by one generator: a 26.3 project comes out exactly as it did before 26.4 had a Java project, and a 26.4 project gets the same parts with 26.4's own names. The Java project is one-way (above).

## What is not included

- **Key binds, on-screen elements and vehicles.** They need the runtime's own client and vehicle code, which runs on the runtime's own event engine; the Java project has its events as generated code instead, so they cannot simply be copied. The export warns once for each (`export.not-in-eject`). They wait for a later decision.
- **A few screen mistakes stop the export.** Where the `msm_runtime` mod would only log a line and open a vanilla window, the export stops with an error: a block naming a screen the project does not have, a holder (no slots) with a screen, or a machine with more than one input or output and no screen it can use. **Problems** shows most of these first.
- **Two poses.** An ejected mob drawn by GeckoLib (on 26.3, and on 26.4 in a project with a mob set to **GeckoLib only**) keeps its normal pose while it roosts or plays dead.
- **The MCSuperMods project itself.** The `msm/` definitions do not appear in the output; the Java code replaces them.

Resource and data pack content (models, textures, recipes, loot tables, functions, structures, worldgen) is copied as it is and works as before.

The additions and triggers behave as with the `msm_runtime` mod: world additions apply when a world opens and reach new chunks only, extra drops skip a loot table that a world's data pack replaces and come back after `/reload` without doubling, the triggers keep the 5-tick minimum and the shared limit of 2,000 firings per server tick, and fuel and compost are item components that need no code. Villager trades are data and are copied with the rest. Potions are registered as vanilla potions by `ModPotions.java`; their brewing recipes and names are data and language files, copied with the rest, so brewing, splash and lingering potions and tipped arrows work as with the runtime. A potion whose effect is neither vanilla nor one of the project's stops the export with an error (the runtime would skip it); **Problems** shows it first as `blocks-items.potion-effect-missing`. Mob skins, goat horns, fonts and the other [data kinds](adding-to-vanilla.md#other-data-kinds) are pack files and are copied as they are.

## GeckoLib and licences

On 26.3, and on 26.4 in a project with a mob set to **GeckoLib only**, a project with mobs uses GeckoLib for all their models and animations, including mobs set to **Built-in renderer** in the Entity Studio, which look the same but may play a few more animation features (the export notes this with `export.eject-uses-geckolib`). The ejected project depends on GeckoLib from the Modrinth Maven, and the build nests it in the mod jar (jar-in-jar), so players do not need to install it. Loom prints a line that GeckoLib's version "is not valid semver" while building; that line is harmless.

### Mobs without GeckoLib

On Minecraft 26.4, a Java project with no mob set to **GeckoLib only** draws its mobs with a copy of the runtime's built-in renderer, written into the project as plain Java, and no GeckoLib at all. Mobs set to **Automatic (GeckoLib when present)** or **Built-in renderer** are drawn this way, with the built-in renderer's limits (no Molang, easings or sound and particle keyframes; see [Mob behaviours](mob-behaviours.md#choose-how-the-mob-is-drawn)). This differs from the Fabric mod jar and **Test in Minecraft**, where **Automatic** mobs on 26.4 are drawn by GeckoLib. A 26.4 project with a mob set to **GeckoLib only** ejects as a 26.3 one does: every mob drawn by GeckoLib, nested in the jar. GeckoLib's build for 26.4 is its own test build (5.6-alpha-1) until GeckoLib releases one. On a version without GeckoLib, a mob set to **GeckoLib only** stops the export, named in **Problems** with what to do. A project with a water-like or lava-like [fluid](fluids.md) gets one small Mixin on 26.4, copied from the runtime, so mobs swim in it as in water or lava.

`LICENSE-NOTES.md` lists the licences: Fabric Loader and Fabric API (Apache 2.0), Fabric Loom (MIT, build only), the Gradle wrapper (Apache 2.0), GeckoLib (MIT) where it is used, and the copied renderer and Mixin (MIT, MCSuperMods' own). Minecraft itself is downloaded by Loom at build time under the Minecraft EULA and is not part of the project or of the built jar. The generated sources carry no licence of their own: choose one for your mod (the `license` field of `fabric.mod.json` comes from the `msm:mod` element).

## After moving to a newer Minecraft

When you move your MCSuperMods mod to a newer Minecraft ([Moving to a newer Minecraft](targets.md)), a Java project you exported earlier stays as it was: MCSuperMods never changes it. The move's report has a part **If you exported a Java project**: it says whether MCSuperMods can export a Java project for the new version, and asks whether you changed the project's Java by hand (**Yes**, **No** or **Not sure**).

- **Look at my Java project…** asks for the project's folder and reads it without changing anything (no file is written, and very large folders are read only in part). The report then says which lines and places in your Java project need changing for the new Minecraft.
- **Save upgrade notes…**, once the folder is read, saves those notes as a Markdown file you can keep beside the project: what changed in Minecraft that touches it, and where. The notes open with advice: where the Java was not changed by hand and MCSuperMods can export for the new version, exporting the Java project again into a new folder is simpler than following them.

The notes are drawn from the same data as the report; when MCSuperMods knows of no Java change for that version, the notes say so.

## Troubleshooting

| Problem | What to do |
|---|---|
| The export says "The folder <path> already exists and is not empty." | Pick another folder, or move or delete the old project first. |
| The export is greyed out with "Fix 1 error first (see Problems)." | Fix the errors in **Problems**; warnings do not block it. |
| The build says the Java version is wrong | Install JDK 25 and make sure `java -version` prints 25 in the same terminal (or set `JAVA_HOME`). |
| The build cannot download anything | The first build needs an internet connection; run it again once you are online. |
| `./gradlew: Permission denied` (macOS, Linux) | Run `chmod +x gradlew` once, or start it as `sh gradlew build`. |
| A block, item or mob behaves differently from the Fabric mod jar export | It should not: CI builds the ejected sample projects and runs the same behaviour tests on both jars. Please report it with the project. |
| Something a script did is missing in the game | Check that the script is listed in the README's **Scripts** section; a key, on-screen element or vehicle call does nothing in the Java project (see [What it covers](#what-it-covers)). |
| A key bind or an on-screen element is missing | They are not part of the Java project (see [What is not included](#what-is-not-included)); write them in Java with Fabric's key binding and HUD APIs. |
