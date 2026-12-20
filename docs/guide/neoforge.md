# NeoForge mods

A mod made with MCSuperMods runs on **Fabric**, on **NeoForge** (the loader that grew out of Forge) or on both. Fabric and NeoForge are mod loaders: the part of a player's Minecraft that loads mods. Many of the big modpacks are built on NeoForge, so a mod made for NeoForge too reaches their players. Your mod is made the same way for either: every block, item, mob, rule and picture is the same, and only the file you export and the game Play starts differ.

This page says which loader to choose, how to export, play and test a NeoForge mod, and how modpacks, publishing and brought-in NeoForge mods work. For Fabric's side of the same steps, see [Blocks and items](blocks-and-items.md#export-a-fabric-mod-jar) and [Playing and testing your mod](playing-and-testing.md).

## Which mod loader is it for?

To make a mod work on NeoForge, choose **NeoForge** or **Both** where a mod asks **Which mod loader is it for?**. Each of the three choices has one line:

- **Fabric**: "Fabric: lighter, most mods for new versions". Chosen unless you choose otherwise.
- **NeoForge**: "NeoForge: the big modpacks".
- **Both**: "Both: one jar for Fabric and one for NeoForge".

The question is on the last step of **New project from starter…** (beside the **Minecraft version** select for a starter without questions), and under **More options** in **New mod…**. Change it later in **Pack settings**, under **Made for**, beside "Made for Minecraft <version>." The change is one step, so **Undo** (Ctrl+Z) puts it back.

Every mod made before, and every mod left on Fabric, stays a Fabric mod exactly as it was: nothing in it changes. Choose **Both** when you are not sure: Play still starts Fabric, and you can export both files.

### Versions with NeoForge

| Minecraft | NeoForge |
|---|---|
| 26.4 | NeoForge's test build (26.4.0.34-beta). The version picker says "NeoForge mods: made with NeoForge's test build". NeoForge has not released a finished build for 26.4 yet, so a later MCSuperMods may move to a newer build. |
| 26.3 | NeoForge 26.3.0.119. |
| 1.21.11 (older version) | NeoForge 21.11.48. GeckoLib models are not on 1.21.11 on either loader ([Older Minecraft versions](older-versions.md)). |

On a version without a NeoForge build, **NeoForge** and **Both** are greyed with "NeoForge has no build for Minecraft <version> yet". Every place below that offers NeoForge says the same there.

## Export as a mod…

**File → Export → Export as a mod…** (also under **More → Export** on the toolbar, and in the command palette; "export Fabric mod jar" and "neoforge" find it too) saves your mod as a `.jar` file. The dialog is **Save the mod as a file**.

For a Fabric mod it is as before: one file, "For Minecraft with Fabric. Players also need Fabric’s mod library in their mods folder." For a mod made for NeoForge or Both, it has one row a mod loader, each ticked: "Saves your whole mod as one file (a .jar) for each mod loader you tick. Put each file in the mods folder of a Minecraft that has that loader, or give them to friends."

- **Fabric**: "For Minecraft with Fabric. Players also need Fabric’s mod library in their mods folder."
- **NeoForge**: "For Minecraft with NeoForge. Players need nothing else." On 26.4 the row adds "Made with NeoForge's test build."

Each file holds the same blocks, items, mobs, pictures and rules, byte for byte. The NeoForge file carries MCSuperMods' small runtime inside it, and GeckoLib's NeoForge build when your mobs are drawn by GeckoLib, so "Players need NeoForge only: the file holds the rest."

File names: a mod made for one loader keeps today's name, the mod id (`ruby_ore.jar`). A mod made for Both gets two, `<mod id>-<version>+fabric.jar` and `<mod id>-<version>+neoforge.jar`, so they never overwrite each other. Every error in **Problems** blocks both files, and nothing is saved.

**A NeoForge file leaves nothing out.** Everything a Fabric file carries, a NeoForge file carries too. If a later kind of thing could not go into a NeoForge file, its row would say "Left out:" with the reason.

**Liquids on NeoForge for 1.21.11.** On Minecraft 1.21.11, NeoForge draws a liquid of yours that behaves like water or lava with Minecraft's own water or lava pictures, not your liquid's pictures and colour: NeoForge 1.21.11 counts a liquid as water (or lava) only when it takes NeoForge's own water (or lava) kind, and that kind brings its look with it. The liquid still goes in the file whole and flows and works as you made it; only its look in the game differs. The NeoForge row then says, for example, "Note: On NeoForge for this version your liquid looks like Minecraft's water in the game, not its own pictures and colour; it still flows and works as you made it." A liquid that behaves like neither keeps its own look, and on 26.3 and 26.4 every liquid keeps its own look on NeoForge too.

**Share my mod** on the toolbar saves what **Export as a mod…** would with its usual settings, without the dialog: the NeoForge file for a mod made for NeoForge, and both files, with the names above, for a mod made for Both (it asks where to save each). It then says "Your mod is saved as two files, one for Fabric and one for NeoForge. Friends put the one for their mod loader in their mods folder." On a version without NeoForge, a mod made for NeoForge alone is not saved ("Your mod could not be made: NeoForge has no build for Minecraft <version> yet."), and a mod made for Both saves only the Fabric file and says why.

## Play and Test in Minecraft on NeoForge

**Play** (F5), **Reload** (Ctrl+R), **Restart** and **Measure in Minecraft** run your mod on its first loader: NeoForge for a mod made for NeoForge, Fabric for one made for Both. The first Play on NeoForge makes the test instance **MCSuperMods Test NeoForge (<version>)** in Prism Launcher, with NeoForge and your mod (no Fabric API), beside the Fabric one; the test world, the chests by the spawn and Reload work as on Fabric ([Playing and testing your mod](playing-and-testing.md)).

For a mod made for Both, the Play menu has **Play on NeoForge** (or **Play on Fabric**, when Play is on NeoForge): it plays on the other loader, and Reload and Restart stay on it until you choose again. On a version without NeoForge it is greyed with "NeoForge has no build for Minecraft <version> yet."

**Test in Minecraft…** puts the mod into a NeoForge game on the mod's first loader:

- **Prism Launcher**: a NeoForge instance of yours, or the test instance MCSuperMods makes.
- **A Fabric instance** is refused: "“<name>” does not run NeoForge. Choose a NeoForge instance for Minecraft <version> in Settings, or create the test instance."
- **The official launcher**: MCSuperMods downloads NeoForge's own installer once, checks it, and runs it to add the profile **NeoForge** to the launcher; then it installs your mod. Start the official launcher once first, or it says "The game folder has no launcher profiles yet, which the NeoForge installer needs. Start the official launcher once, then try again."
- **MultiMC and PolyMC** are slower to list new NeoForge builds. When their list does not have MCSuperMods' build yet, they are refused: "<launcher> has no NeoForge build for Minecraft <version> yet: use Prism Launcher." Today MultiMC has the 26.3 and 1.21.11 builds but not the 26.4 one, and PolyMC has only the 1.21.11 one.
- **CurseForge** is refused for a NeoForge mod: "A CurseForge profile from MCSuperMods carries your mod with Fabric Loader, not NeoForge. For a NeoForge mod, use Prism Launcher."

## A NeoForge server

For a mod made for NeoForge, **Play with friends** offers **NeoForge server** beside the Fabric server (and the Paper server, where your game has one); a mod made for NeoForge alone gets the NeoForge server only. **Make a NeoForge server**: "A NeoForge server on this computer named <name>, with your mod and NeoForge." The first start downloads NeoForge's server installer, checks it and installs NeoForge's server files; after that it starts as the other servers do. "Your friends need the same mods as the server: your mod and NeoForge. Play on NeoForge gives you both." **Join** opens the NeoForge test instance.

A start that fails is stopped and said in words, so it never hangs:

- "NeoForge could not load the mods, so MCSuperMods stopped the server. Its log says why."
- "The NeoForge server did not finish starting in time, so MCSuperMods stopped it. Its log says why."

The rest of the server (the EULA, the address for friends, **Restart the server**, **Stop**) is as in [Instances and servers](instances.md#play-with-friends).

## A modpack's mod loader

A modpack's **Mod loader** is **Fabric** or **NeoForge**: choose it in the Modpack Studio's details ([Modpacks](modpacks.md#details)). After a change the Studio says "The modpack is now a NeoForge one: choose Update mods to get each Modrinth mod's NeoForge version." Then:

- your mods in it are built as NeoForge files, and a mod of yours not made for NeoForge is refused by name: "<mod> is not made for NeoForge, and this modpack is a NeoForge one. Open it and choose NeoForge or Both in Pack settings, under Which mod loader is it for?";
- **Add mod** and **Update mods** ask Modrinth for NeoForge versions: "<mod> has no NeoForge version for Minecraft <version>.";
- **What players get** lists no Fabric library;
- **Export modpack (.mrpack)…** names NeoForge in the file, so Prism Launcher and the Modrinth app make a NeoForge instance;
- **Test modpack in Minecraft** makes the modpack's own NeoForge instance in Prism Launcher. Without Prism: "A NeoForge modpack is tested in its own instance in Prism Launcher. Install Prism Launcher and start it once, then try again."

**Bring in a modpack…** takes a NeoForge `.mrpack` too: the review says "Made for Minecraft <version> with NeoForge <build>.", and the modpack keeps the NeoForge build it came with. Quilt and Forge modpacks are still refused, naming what they are made for.

## Publish to Modrinth

**Publish to Modrinth…** has a **NeoForge mod** way beside the **Fabric mod**, ticked for a mod made for NeoForge ([Publish to Modrinth](publish-to-modrinth.md#what-players-get)). Each ticked way is its own version in the same Modrinth project; the NeoForge one is marked for NeoForge, and names GeckoLib as packed inside it when your mobs use it. Its file is `<mod id>-<version>+neoforge.jar`. The NeoForge file always carries MCSuperMods' runtime inside.

## Brought-in NeoForge mods

A NeoForge mod you [bring in](bring-in-a-pack-or-mod.md) gets what a Fabric mod gets:

- it comes in as a mod made for NeoForge, and **Change this mod** makes an add-on made for NeoForge, so Play and **Play with it** run in the NeoForge test instance;
- **What it registers in the game** fills in after one Play on NeoForge;
- **Make a changed copy for my game** works on its jar: NeoForge's own files and the jars packed inside it stay exactly as they are, with **Put it in my game…** and **Put the original back** for a NeoForge game;
- **Add to my open mod** into a mod made for Fabric only offers "Add NeoForge to <mod> first": "This is a NeoForge mod, and <mod> is made for Fabric only. With NeoForge added, <mod> is made for both."

On a version without NeoForge, a NeoForge mod comes in as a Fabric one, and its card says "This is a NeoForge mod: MSM shows and changes its files; NeoForge has no build for Minecraft <version> yet, so test your changes in a NeoForge game."

## How NeoForge is checked

MCSuperMods' runtime runs every one of its checks in the game on NeoForge servers on 26.3, 26.4 and 1.21.11, as on Fabric, apart from a short named list, and the sample mods play the same on both loaders. NeoForge has no way to drive its client in a check, so the client side (your screens, keys, HUD and mob models) is checked only by starting NeoForge's client to the title screen: try those in the game with **Play on NeoForge** before you share.

Known differences on NeoForge today:

- a boss bar a script shows does not move to a player who respawns.

Villagers of a biome take a villager look of your own given to that biome on NeoForge as on Fabric: the NeoForge file writes it in NeoForge's own list of villager looks by biome.

## Forge and Quilt

MCSuperMods makes mods for Fabric and NeoForge, not for Forge or Quilt. NeoForge grew out of Forge, so choose **NeoForge** for players who use a Forge-style loader on these Minecraft versions. A Forge or Quilt mod you [bring in](bring-in-a-pack-or-mod.md#mods-and-their-code) shows its files and their names, with "Play runs Fabric and NeoForge mods only"; Forge and Quilt modpacks are refused, naming what they are made for.

## Limits

- **Export as a Java project…** makes a Fabric project only.
- A NeoForge file needs NeoForge for its own Minecraft version: a 26.4 file does not run on 26.3.
- Fabric mods do not run on NeoForge, nor NeoForge mods on Fabric; for a mod on both, export both files.

The design behind this is in [ADR 0159](https://github.com/MEZTKING/MCSuperMods/blob/main/docs/adr/0159-neoforge.md) (NeoForge mods).
