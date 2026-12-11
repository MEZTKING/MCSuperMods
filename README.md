# MCSuperMods

MCSuperMods is a desktop app for making Minecraft Java Edition mods without writing code. You pick what you want to make, answer a few plain questions and watch it come to life in a live preview: blocks, items, gear, mobs, worlds, mini-games, redstone and more. When it is ready, press **Play** to try it in Minecraft, or share it as a resource pack, a data pack, a Fabric mod, a Paper server plugin or a modpack.

It is free and open source (MIT), runs on Windows and updates itself. Your mods are yours.

<p align="center">
  <img src="docs/images/home.png" alt="Home: the bar What do you want to make?, Start a new mod, Open a mod and Surprise me, and the Learn row with the Redstone showroom" width="49%">
  <img src="docs/images/creator.png" alt="The Creator's Gear set: a Sapphire material, its colour and pieces on the left, the sword, tools and armour drawn on the right" width="49%">
</p>
<p align="center">
  <img src="docs/images/world-designer.png" alt="The World designer on the Islands preset: the land and sea controls on the left, the live biome map of the islands on the right" width="49%">
  <img src="docs/images/game-types.png" alt="The Game and map Studio's Pick a game type: Lifesteal, Manhunt, Bed Wars-style, Sky battles, Spleef and TNT run, each marked Plays without mods" width="49%">
</p>
<p align="center">
  <img src="docs/images/draw.png" alt="The Draw it for me window: Describe it reads mossy cobblestone with cyan crystals, and Blockloom shows eight drawings to pick from" width="49%">
  <img src="docs/images/redstone-showroom.png" alt="The Redstone showroom: contraptions such as Lever and lamp, Wire and its strength and Button and iron door, each with a running clip" width="49%">
</p>
<p align="center">
  <img src="docs/images/try-it.png" alt="Try it, the preview inside the app: a two by two piston door from the Redstone showroom standing on a flat world, with the Redstone tools beside it" width="49%">
  <img src="docs/images/mob-studio.png" alt="The Studio of a flying mount, the Ember Drake: its settings on the left and its animated 3D model on the right" width="49%">
</p>
<p align="center">
  <img src="docs/images/try-it-night.png" alt="Try it at night: a yard of maple fences, stairs and slabs in their own shapes in front of a ruby brick wall, lit only by glow stone blocks, with the Light and night switch on and Light here: 6 from blocks, 15 from the sky" width="49%">
  <img src="docs/images/change-minecraft.png" alt="Change something in Minecraft: the picker's groups (Pictures, Words, Crafting and smelting, Drops and chests, Lists of things) with the Stone bricks recipe drawn as a crafting grid, and the buttons Change this in Minecraft, Start from this and Take it out of the game" width="49%">
</p>
<p align="center">
  <img src="docs/images/copy-a-building.png" alt="Copy a building: four ways in, From a file (.litematic, .schem, .schematic, .nbt or Bedrock's .mcstructure), From one of my worlds, From a 3D model and From photos" width="49%">
  <img src="docs/images/convert-world.png" alt="Convert a world: the world Castle to Bedrock 1.26.60, where the new world goes, the space it needs, and What will not come along listed before Convert" width="49%">
</p>

These pictures were taken from the app itself with no Minecraft folder set up, so every picture in them is drawn by MCSuperMods (the picker of Minecraft's files shows a stand-in folder of MCSuperMods' own files); with your own copy of Minecraft, the previews also show Minecraft's own textures.

## What you can make

The full list, grouped and with a guide link for each, is in [What MCSuperMods can do](docs/FEATURES.md).

Everything starts from Home: type into **What do you want to make?**, press **Start a new mod**, pick a card from the gallery of ready-made examples, or let **Surprise me** choose. Every Studio uses plain words first; the rarer settings, the ids and the raw files wait under **More options** at the bottom of each part.

- **Blocks and items**: ores, building blocks, plants and crops, doors, lights, containers and machines, tools, weapons, armour, food and potions. See [Blocks and items](docs/guide/blocks-and-items.md), [Block types and plants](docs/guide/block-types-and-plants.md) and [Containers and machines](docs/guide/containers-and-machines.md).
- **Whole sets in one go with the Creator**: a gear set, a weapon, a mob, a tree, a world and many more from a few questions, with a live preview and one Undo. See [The Creator](docs/guide/creator.md).
- **Mobs**: animals, monsters, pets, mounts and bosses, from a ready-made body or your own Blockbench model, with their behaviour in plain sentences. See [Entities and models](docs/guide/entities-and-models.md) and [Mob behaviours](docs/guide/mob-behaviours.md).
- **Pictures**: Blockloom, built into MCSuperMods, draws 100 of the 101 kinds of picture (block faces, items, tools, plants, armour, patterns, particles and more) from a colour and a few words, offline: pick one of eight drawings, ask for more like the ones you like, match a picture of your own or teach it **My style**. You can also paint, turn a picture into a texture, or use the AI helper. See [Drawing pictures](docs/guide/pictures.md).
- **Worlds**: design a world type of your own in the World designer, with a live map that redraws as you drag, a Nether and an End of your own, then walk in it. Custom biomes, structures and dimensions have their own Studios. See [The World designer](docs/guide/world-designer.md), [The live world map](docs/guide/live-world.md), [Worldgen](docs/guide/worldgen.md) and [Structures](docs/guide/structures.md).
- **Buildings from anywhere**: **Copy a building** brings a build in from a Litematica, WorldEdit or MCEdit schematic, a structure file, Bedrock's `.mcstructure`, a box of one of your worlds, a 3D model or photos, checks it with you, and can put it straight into a world. See [Copy a building](docs/guide/copy-a-building.md).
- **Change something in Minecraft**: pick any of Minecraft's own files that a pack can change (pictures, sounds and music, words in every language, recipes, drops, tags, buildings) from your own game, then start your own thing from it or change the game's own, with **Compare with Minecraft's** and **Put Minecraft's back**. See [Change anything in Minecraft](docs/guide/change-minecraft.md).
- **Games and maps**: the Game and map Studio has eighteen game types, nearly all of which play as a plain data pack with no mods (Lifesteal, Manhunt, Bed Wars-style, Spleef, TNT run, Hide and seek and more), teams, kits, timers, stories, lobbies, command blocks in plain words and maps to share. See [The Game and map Studio](docs/guide/game-studio.md), [Game modes](docs/guide/game-modes.md), [Command blocks](docs/guide/command-blocks.md) and [Maps](docs/guide/maps.md).
- **Redstone**: the Redstone showroom has 29 working contraptions to press, watch and put into your own buildings, from flying machines to sculk sensors. See [Redstone](docs/guide/redstone.md).
- **Rules**: say what happens in plain sentences ("when a player breaks this block, give them…") instead of code. They also run on a Paper server, and rules made of commands play from the data pack alone. See [Rules](docs/guide/rules.md) and [Paper servers](docs/guide/paper.md).
- **More of Minecraft**: villagers and traders, fluids, portals, particles, boats, vehicles, keys and the screen, sounds, status effects, potions, dispense behaviours (what a dispenser does with an item) and additions to Minecraft's own things. The [user guide](docs/guide/README.md) has a page for each.
- **Code, if you want it**: TypeScript scripts that run in the game, or the whole mod as a Fabric Java project. See [Scripting](docs/guide/scripting.md) and [Eject to a Java project](docs/guide/eject.md).

And around it:

- **Try it**: a preview of Minecraft inside the app. Place and break your blocks, spawn your mobs, run your redstone and watch a round of your game before you start the real game. Minecraft's blocks take their real shapes, light and night are drawn, Minecraft's sounds play, screens and furnaces work, mobs follow their goals and can be hurt, and portals take you to their dimension. See [Try it](docs/guide/try-it.md).
- **Live views**: what you can see or hear has a live view that follows your edits: models, mobs, maps, loot rolls, sounds and more. See [Live views of your data](docs/guide/live-views.md).
- **Play**: one button builds your mod and starts Minecraft with it through Prism Launcher, and **Reload** brings your changes into the running game. See [Playing and testing](docs/guide/playing-and-testing.md) and [Instances and servers](docs/guide/instances.md).
- **Share my mod**: a resource pack, a data pack, a Fabric mod jar, a Paper server plugin for games, a modpack (`.mrpack`) or a map. See [Paper servers](docs/guide/paper.md) and [Modpacks](docs/guide/modpacks.md).
- **Bring in a pack or mod** (new in 1.5.33): open a resource pack, data pack or Fabric mod made elsewhere as a mod you can change, see **What this mod does** on one page, and keep its licence and where it came from. See [Bring in a pack or mod](docs/FEATURES.md#new-in-1533).
- **Export for Bedrock** (new in 1.5.33): a Bedrock add-on of what Bedrock can take, with what is left out named.
- **Convert a world**: a copy of a Java or Bedrock world for Bedrock or another Java version, with what will not come along said first and a report after. See [Convert a world](docs/guide/convert-a-world.md).
- **Search everything**: one search finds things to make, your own things, settings, examples and guide pages. See [Search everything](docs/guide/search.md).
- **The AI helper** (optional): with your own Anthropic API key it answers questions, explains problems and makes things from a description, always as changes you review first. See [The AI helper](docs/guide/ai-helper.md).
- **Plugins**: add new kinds of things to make, Studios, themes and tools, each in a sandbox that asks before it does anything. See [Plugins](docs/guide/plugins.md) and [Looks](docs/guide/looks.md).
- **Ready-made content**: 334 templates, 99 starters (72 of them Creator flows) and 319 examples, all checked against every supported Minecraft version. See [Templates, starters and examples](docs/guide/templates-and-examples.md).

## Download and install

1. Open the [Releases page](https://github.com/MEZTKING/MCSuperMods/releases) and download the newest `MCSuperMods-<version>-win-x64.exe`.
2. Run it. The installer is not signed, so Windows SmartScreen warns on the first run: choose **More info**, then **Run anyway**.
3. Start MCSuperMods from the Start menu.

MCSuperMods updates itself: a few seconds after start-up, and then every six hours, it looks for a newer release, downloads it in the background and installs it when you close the app (or straight away with **Restart to update**). **Help → What's new…** shows what changed; every release's notes are also in [`CHANGELOG.md`](CHANGELOG.md).

Releases are for Windows 10 and 11. You need Minecraft Java Edition to play what you make, and [Prism Launcher](https://prismlauncher.org/) for **Play**.

## First steps

- [Your first mod](docs/guide/first-mod.md): a tools and armour mod from the Creator, tested in Minecraft, in about fifteen minutes. The app's **Welcome** walks the same steps.
- [Getting started](docs/guide/getting-started.md): installing, telling MCSuperMods where Minecraft is, the Studios and the preview, exporting and trying it in the game.
- [Plain words and More options](docs/guide/more-options.md): how the app is laid out.

## Supported Minecraft versions

| Minecraft | Kind | Notes |
|---|---|---|
| 26.4 | Release (8 December 2026) | The default for new mods. No Paper server plugins, Java project export or GeckoLib models yet (mobs are drawn by the runtime's own renderer); for those, use 26.3 for now. |
| 26.3 | Release | Paper server plugins, the Java project and GeckoLib models work here. |

MCSuperMods supports the newest Minecraft release (26.4, where new mods start), the release before it (26.3) and test versions of the next one when there are any. A test version target stays on the build it was made for until a later MCSuperMods release moves it to a newer snapshot or to the release. When a newer Minecraft is ready for your mod, MCSuperMods says what would change and moves it in one step that Undo takes back. See [Moving to a newer Minecraft](docs/guide/targets.md).

## Using Prism Launcher or the CurseForge app

MCSuperMods finds the official launcher, Prism Launcher and the CurseForge app by itself, installs packs and mods into any of their instances, and reads the preview textures from whichever launcher has your Minecraft version. **Play** and its test world use Prism Launcher; MultiMC and PolyMC work once you add their folder in **Settings → Game locations**; CurseForge and the official launcher are install-only.

| Launcher | Found automatically in | Packs and worlds go into |
|---|---|---|
| Official launcher | `%APPDATA%\.minecraft` (or the folder set in Settings) | `.minecraft\resourcepacks`, `.minecraft\saves\<world>\datapacks` |
| Prism Launcher | `%APPDATA%\PrismLauncher`, the Scoop folder `%USERPROFILE%\scoop\persist\prismlauncher`, or `PRISMLAUNCHER_DATA_DIR` when set | `instances\<folder>\minecraft\resourcepacks`, `...\minecraft\saves\<world>\datapacks` |
| CurseForge app | `%USERPROFILE%\curseforge\minecraft` | `Instances\<name>\resourcepacks`, `Instances\<name>\saves\<world>\datapacks` |
| MultiMC, PolyMC | not detected; add the folder in Settings | as for Prism |

A new instance has no game folder until it has run once: start it from its launcher, close it, then install again. MCSuperMods never bundles Minecraft's files: it reads them from your own copy of the game. More in [Getting started](docs/guide/getting-started.md#2-first-launch-tell-mcsupermods-where-minecraft-is) and [Instances and servers](docs/guide/instances.md#which-launchers).

## Known limitations

- Releases are Windows only and unsigned, so SmartScreen warns on the first install.
- Try it is a preview, not the real game: looks and block states are real, movement and mobs are rough. Check your mod in Minecraft.
- Without your Minecraft folder, previews draw Minecraft's own blocks as MCSuperMods' stand-ins.
- New blocks, items and mobs need the Fabric mod jar: plain resource and data packs cannot add them.
- Minecraft 26.4 has no Paper server plugins, Java project export or GeckoLib models yet: mods that need them stay on 26.3 for now.
- **Play** needs Prism Launcher; for the official launcher and CurseForge, MCSuperMods installs and you start the game yourself.
- Scripts run on the server only, in Rhino's ES5 JavaScript (MCSuperMods compiles your TypeScript down to it).
- The AI helper needs your own Anthropic API key and an internet connection.
- The plugin catalogue (**Get more**) is not open yet: plugins are added from a file or a link.

Each guide page ends with the limits of its own part.

## Run from source

On Windows you need [Git](https://git-scm.com/) and [Node.js](https://nodejs.org/) 24, 25 or 26 (the current LTS from `winget install OpenJS.NodeJS.LTS` works). After installing Node.js, **close every terminal and open a new one** so Node is on your PATH; `node -v` and `npm -v` should both print a version. If they are "not recognized", the terminal predates the install: open a new one, restart Windows, or reload the PATH in the current window with `$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")`.

In PowerShell:

```powershell
git clone https://github.com/MEZTKING/MCSuperMods.git
cd MCSuperMods
npm install -g pnpm@12.16.1        # Node 25+ no longer bundles corepack; on Node 24 `corepack enable` (admin) also works
pnpm install
pnpm dev                           # opens the MCSuperMods window
```

If PowerShell reports "running scripts is disabled on this system" when you run `pnpm`, allow local scripts once with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` and try again.

The repository has sample projects to open with **More → Open a mod…** (copy the folder somewhere else first), each with a README that says what it holds and how to check it in Minecraft: for example [`fixtures/sample-resourcepack`](fixtures/sample-resourcepack/README.md), [`fixtures/sample-datapack`](fixtures/sample-datapack/README.md), [`fixtures/sample-worldgen`](fixtures/sample-worldgen/README.md), [`fixtures/sample-mod`](fixtures/sample-mod/README.md) and [`fixtures/sample-game-modes`](fixtures/sample-game-modes/README.md). Every library example is also an ordinary project under [`examples/`](examples/README.md).

## Documentation

- [User guide](docs/guide/README.md): a page for every part of the app, also published as a site at <https://meztking.github.io/MCSuperMods/>, which also has **Make a plugin** for plugin authors.
- [`CHANGELOG.md`](CHANGELOG.md): what changed in each release.
- [`docs/`](docs/): the design ([`DESIGN.md`](docs/DESIGN.md)), the plan ([`ROADMAP.md`](docs/ROADMAP.md)), the development log ([`DEVLOG.md`](docs/DEVLOG.md)) and the decision records ([`docs/adr/`](docs/adr/)).

How it works, in short: a mod is a folder of JSON files that do not depend on a Minecraft version. Each kind of thing **lowers** to plain Minecraft files for one version (a **target**), checked against the game's own data definitions before anything is written; exporters then make the packs, the Fabric mod jar (with the small `msm_runtime` mod inside), the Paper plugin or the Java project. Version changes stay inside the target packages, so moving a mod to a new Minecraft does not mean rewriting it. Details in [DESIGN.md](docs/DESIGN.md#3-architecture-overview).

## Development

Requires Node 24 or later (see `.nvmrc`) and pnpm 12.16.1 (the version pinned in `package.json`).

```sh
pnpm i                              # install dependencies
pnpm dev                            # run the desktop app
pnpm lint                           # Biome check plus the dependency-direction check
pnpm typecheck                      # tsc -b over all project references
pnpm test                           # unit tests (Vitest)
pnpm build                          # build everything
pnpm --filter @msm/core test        # tests for one package
pnpm --filter @msm/app smoke        # build the app and start it once
pnpm --filter @msm/app e2e          # Playwright end-to-end tests (Linux: xvfb-run -a)
pnpm --filter @msm/app dist:dir     # an unpacked test build (dist: the Windows installer)
node tools/check-size/index.ts      # size budgets, after build and dist:dir
```

The runtime mod is built with JDK 25: `cd engine-mod && ./gradlew build` (and `./gradlew -p parity build` for the behaviour checks); the Paper runtime is in `engine-paper/`. From source, the app picks up the newest runtime jar in `engine-mod/build/libs/`. Vendored Minecraft data is refreshed only by `tools/sync-mcdoc` and `tools/sync-mcmeta`.

The screenshots above are taken by [`app/e2e/readme-shots.spec.ts`](app/e2e/readme-shots.spec.ts), which drives the built app the way the end-to-end tests do; the file says how to run it.

## Releasing

Releases are built and published by the GitHub Actions workflow [`release.yml`](.github/workflows/release.yml), on Windows.

1. Set `"version"` in `app/package.json` to the new version. `mod_version` in `engine-mod/gradle.properties` and in `engine-paper/gradle.properties` must equal it (a test checks this).
2. Give the version its section in [`CHANGELOG.md`](CHANGELOG.md), written for users: rename `## [Unreleased]` to `## [<version>] - <YYYY-MM-DD>` and start a new empty `## [Unreleased]` above it. The workflow stops if the section is missing or empty; otherwise it becomes the release's text, which the in-app updater shows under **What's new**.
3. Commit, push and push a matching tag (`git tag v<version>`, then `git push origin v<version>`), or open **Actions → Release → Run workflow**, type the version and, to release an older commit, paste its full commit SHA: the workflow then makes the tag `v<version>` itself and never moves an existing one. Leave the version empty to build an installer without releasing it.
4. The workflow checks that the tag matches `app/package.json`, builds the `msm_runtime` and `msm_paper` jars for every Minecraft version, packs the plugin API and plugin kit tarballs, builds the installer and uploads it to a draft release. It checks that the draft holds exactly five files (the installer `.exe`, its `.exe.blockmap`, `latest.yml`, `msm-plugin-api-<version>.tgz` and `msm-plugin-kit-<version>.tgz`) and that the installer is at most 150 MB, then publishes it. If a check fails, the release stays a draft: fix the cause and run the workflow again, or run **Actions → Publish release** for a draft that is complete.

Installed copies only see published releases, never drafts.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for running from source, the repository layout, the rules a change must follow, branches and pull requests, adding a Minecraft target and writing a plugin. Issues with ideas, questions, bugs or use cases are welcome.

## Licence

MCSuperMods is released under the [MIT Licence](LICENSE). You may use, modify and redistribute it freely, including commercially, provided the copyright notice and licence text are kept in all copies, which credits the project. The licence covers the MCSuperMods application and source code only: packs and mods you create with it are yours.

Fabric mod jars exported with mobs nest [GeckoLib](https://modrinth.com/mod/geckolib) (MIT Licence, as stated on its Modrinth page and in the `LICENSE.txt` inside the GeckoLib 5.5.7 jar; checked 2026-11-05), the animated-model library by its own authors, which MCSuperMods downloads from Modrinth at export time and does not ship in its installer. GeckoLib remains under its own licence.

Fabric mod jars exported with scripts carry `msm_runtime`, which nests [Rhino](https://github.com/mozilla/rhino) 1.9.2, Mozilla's JavaScript engine, unmodified. Rhino is licensed under the [Mozilla Public License 2.0](https://www.mozilla.org/en-US/MPL/2.0/); its licence text is kept in the runtime jar as `META-INF/licenses/rhino-LICENSE.txt`. Rhino remains under its own licence.

Pictures in the Blockloom style are drawn by `@blockloom/core` 1.17.0, the texture engine of [Blockloom](https://github.com/MEZTKING/blockloom) (MIT Licence, Copyright (c) 2026 Lelouch), vendored unchanged with its licence in `vendor/blockloom-core/` (tag `core-v1.17.0`).

The app transpiles scripts with [TypeScript](https://github.com/microsoft/TypeScript) (Apache License 2.0), which is bundled into the app; the script editor uses the TypeScript service that ships with the Monaco editor.
