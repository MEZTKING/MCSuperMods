# Publish to Modrinth

[Modrinth](https://modrinth.com) is the site where most Minecraft mods, data packs and resource packs are shared: players find a mod there, read its page and download the version for their Minecraft. **Publish to Modrinth** puts your mod there from inside MCSuperMods, as a new project or as a new version of a project you already have, with your own Modrinth account.

Nothing is sent to Modrinth until you press a button that says what it sends. Before **Publish**, MCSuperMods shows you every request it will send, in order, and then sends exactly that list.

## Open it

- **File**, **Export**, **Publish to Modrinth…**
- **Save the mod as a file** (the Fabric mod jar's dialog): "Or put it on Modrinth for players to find." with **Publish to Modrinth…**
- The palette or search (Ctrl+K): type "publish my mod", "upload to modrinth", "share my mod online" or "new version on modrinth".

While you work on a mod together ([Working together](working-together.md)), only the person who shares it publishes it: a guest's **Publish to Modrinth…** says "Only the person who shares the mod can publish it."

A mod must be open. The dialog has seven steps, **Where**, **What**, **Page**, **Pictures**, **Version**, **Check** and **What will be sent**, shown as tabs you can go back and forth between; **Done** follows a publish.

## Your Modrinth token

MCSuperMods publishes as you, with a token you make on Modrinth: a personal access token, a long password for programs that can only do what you tick. **Settings**, **Modrinth** (or the palette's **Modrinth token…**) has the card in three steps:

1. **Make a token on Modrinth.** **Open Modrinth’s token page** opens Modrinth's settings in your browser. Sign in, make a personal access token, and tick these six: **Create projects**, **Read projects**, **Write projects**, **Create versions**, **Read versions** and **Read user data**. Give it a name you will recognise, such as "MCSuperMods".
2. **Paste it here.**
3. **Save and check.** MCSuperMods keeps the token encrypted on this computer, empties the box and asks Modrinth whose token it is. You read "The token works: it is <your name>’s." The card then says "Token saved (…abcd), <your name>’s": only the token's last four characters are ever shown.

**Check my token** asks again; **Forget my token** deletes it from this computer (it still works on Modrinth until you delete it there too). The token is never written into your mod, your settings file, a log or an error message, and it is sent only to Modrinth. When the computer cannot encrypt it (on Linux without a keyring such as GNOME Keyring or KWallet), the card says so and the token is not kept.

The dialog says "Publishing with your token (ending …abcd)." at the top, or "Save your Modrinth token first: MCSuperMods needs it to publish for you." with **Open Settings > Modrinth**.

## Where it goes

**Where should it go?**

- **A new project on Modrinth.** MCSuperMods makes it as a draft: only you see it until you submit it for review on Modrinth.
- **A new version of my project <name>.** The project this mod was published to before (MCSuperMods remembers it, see [After publishing](#after-publishing)). Press **Find my project**: MCSuperMods reads the project with your token, drafts too, and says "Found <name> on Modrinth. It has 3 versions."
- **A project I already have.** Paste its Modrinth link or its address (such as `my-mod`), then **Find my project**.

When your Modrinth account is not on the project's team, MCSuperMods says "Your Modrinth account is not on this project’s team, so MCSuperMods cannot add versions to it." and does not publish to it.

## What players get

**What should players get?** Each way you tick becomes its own version on Modrinth, all with the same number and the same **What changed**:

| Way | What it holds | Offered when |
|---|---|---|
| **Fabric mod** | Your whole mod as one `.jar`, with MCSuperMods' runtime inside. Needs Fabric. | Always |
| **NeoForge mod** | The same mod as one `.jar` for NeoForge, with MCSuperMods' runtime inside. Needs NeoForge. Ticked first for a mod made for NeoForge ([NeoForge mods](neoforge.md)). | The Minecraft version has NeoForge; otherwise "NeoForge has no build for Minecraft <version> yet." |
| **Data pack** | Recipes, loot tables, tags, functions and other data, as a `.zip` for any world, with your resource pack as a second file Modrinth marks as needed. | Your mod has data a data pack holds |
| **Resource pack** | Pictures, sounds, models and words, as a `.zip` for the resource packs menu. | Your mod has only pictures, sounds, models and words |
| **Paper plugin** | Your game as one plugin for a Paper server, so players need no mods. | Paper has a server for your mod's Minecraft version |

What MCSuperMods ticks first follows what your mod holds; a way that is not offered says why. The Fabric mod names **Fabric API** as a dependency (Modrinth lists it beside your mod), and GeckoLib when your mobs use it; the NeoForge mod is marked for NeoForge and names GeckoLib, when your mobs use it, as packed inside it. MCSuperMods' runtime always goes inside the Fabric and NeoForge mods: players could not find it on Modrinth on its own, so **Separate runtime and GeckoLib (for modpacks)** is not used for publishing.

A data pack leaves out blocks, items and other things only the Fabric mod carries, as an export of the data pack does; the check step says what it left out.

## The page

For a new project, **The project’s page**:

- **Title**: your mod's name.
- **Address**: the end of the project's link, `modrinth.com/mod/<address>`, made from the title. **Check the name** asks Modrinth whether it is free: "This address is free." or "Another project already has this address. Choose another."
- **Summary**: one or two sentences about what your mod adds, not repeating the title. It starts as your mod's description.
- **Description**: the long text on the project's page, in Markdown. Beside it, **As Modrinth shows it** draws it as you type. **Fill it in for me** writes a draft from the page [What this mod does](bring-in-a-pack-or-mod.md#what-this-mod-does): what your mod adds by name, how to get it, what needs Fabric API, which Minecraft version, and "Made with MCSuperMods." It asks before it replaces what you wrote. Modrinth's rules say the description says honestly what your project adds.
- **Categories**: **Choose categories** reads Modrinth's list and ticks MCSuperMods' suggestion from what your mod holds (mobs, world generation, decoration, equipment, food, magic, adventure), for you to change.
- **Licence**: what players may do with your mod. Your mod's own licence when it has one, or a choice in words (MIT, Apache 2.0, LGPL 3.0, GPL 3.0, MPL 2.0, CC0, CC BY 4.0, CC BY-SA 4.0, **All rights reserved** and **Something else** with its SPDX id and a link). The licence you choose is written into your mod too.
- **Links**, under More options: source code, where to report problems, a wiki and a Discord invite, all optional.

For a project you already have, its page stays as it is on Modrinth: change it there.

## Pictures

- **Icon** (a new project only): shown beside your project's name. It starts as your mod's pack picture when it has one; otherwise choose one. MCSuperMods makes it square and small (at most 512 pixels a side and 256 KB).
- **Gallery**: tick any number of pictures; the first is featured. Each gets a title and a description, and is made smaller to fit Modrinth's 5 MB.

Where the pictures come from:

- **Pictures from Try it.** In [Try it](try-it.md), **Take a picture** (or K) saves the view into your mod's own pictures folder, `.msm/pictures/`. It says "Picture saved in your mod’s pictures. Publish to Modrinth can use it." These pictures are never exported.
- **Pictures of my things**: pictures of your blocks, items and mobs, drawn as My things draws them.
- **Screenshots from Play**: the pictures you took with F2 in MCSuperMods' own game ([Playing and testing](playing-and-testing.md)).
- **A picture from my computer…**

Each chosen picture is shown at its size in pixels. A project you already have keeps its icon, and the pictures you choose are added to its gallery: MCSuperMods never removes or reorders pictures already there.

## The version

- **Version number**: the first publish starts with your mod's own version; after that MCSuperMods suggests the next, with **A small fix**, **New features** and **Bigger change** (1.0.1, 1.1.0, 2.0.0 after 1.0.0). The number is written into your mod, so the file says the same as Modrinth. A number the project already has is refused.
- **Version type**, under More options: **Release**, **Beta** or **Alpha**.
- **What changed**: the changelog players read. **Fill it in for me** drafts it from your mod's [history](project-history.md) (**File**, **History…**) since the last publish (the named points, what was added, changed and removed), or from what the last publish held when there is no history. What is in the box is what Modrinth shows.

**As Modrinth lists it** shows each version as it will appear in Modrinth's list: the name and number, the way, the type and the Minecraft version.

## Before publishing

**Check** builds your mod as it will be published (with the version number written in) and lists, each in one sentence:

- **Fix these before publishing:** a way that has problems, no way ticked, no title, summary or licence, an address that is taken, a version number the project has, a picture too large even made smaller, a Minecraft version Modrinth does not list yet, a project you are not on the team of.
- **Licences of brought-in files.** When your mod holds files from a pack or mod you [brought in](bring-in-a-pack-or-mod.md#licences-and-credit) whose licence does not let you share it freely: "This mod holds files from <name> by <author> (<licence>). Modrinth’s rules say you must have the right to share everything you upload." Publish stays off until you tick **I have <author>’s permission to share this**. A licence that asks for credit adds a credit line to the description's draft.
- **Did AI make a large part of this mod?** Asked every time, with what MCSuperMods knows as a hint: changes the AI helper made (from your mod's history) and pictures made with **Make with AI**. Answer **Yes** or **No**. Modrinth asks every project to say so, does not let a project made mostly by AI be listed publicly, and does not take AI-made icons or gallery pictures: a picture MCSuperMods made with **Make with AI** is refused for the icon and the gallery, quoting Modrinth's rule. Blockloom's drawings are MCSuperMods' own, not made by AI, and are not flagged.
- **Good to know:** what the data pack leaves out, that players need Fabric API, that a new project starts as a draft.

**Check again** builds and checks once more.

## What will be sent

**What will be sent** is every request **Publish** sends to Modrinth, in order, and nothing else: what each one does ("Make the project "My mod" on Modrinth as a draft", "Upload the Fabric mod as version 1.0.0", "Add a picture to the project’s gallery"), its address, the words sent (the `data` part, as sent), each file's name, size and fingerprint (SHA-512), and the total size. Your token is shown only as "Your token (ending …abcd)". **Save this list** saves it as a text file.

**Publish** is on only while the list is of your mod and the form as they are now: change anything and the list says "You changed something since this list was made. Make the list again before publishing." (**Make the list again**). Main keeps the list and sends only a list whose files are still the ones it showed.

While it sends, each request is said in words ("2 of 5: Uploading the Fabric mod as version 1.0.0, 3.2 MB…"). **Stop** stops before the next request; what reached Modrinth stays there. When Modrinth asks MCSuperMods to wait, it waits the time Modrinth names and says so.

## After publishing

**Published** lists what reached Modrinth with links: the project, each version and the pictures in the gallery, with **Open on Modrinth**. A new project ends with "Look at your project’s page, then press Submit for review on Modrinth.": MCSuperMods never submits it for you. When you answered **Yes** to the AI question, it says where to add Modrinth's disclosure "Contains AI-generated content" on the project's page (Modrinth's API has no field for it).

When Modrinth did not take everything, it says so in a sentence, for example "Modrinth did not accept your token for this. Make a token on Modrinth that can create versions, then save it in Settings > Modrinth." or "That address is already taken on Modrinth. Choose another name for the address.", and lists what did reach Modrinth.

Your mod remembers where it went (the project, its address and each version with its files' fingerprints), saved with your mod as the step **Record the publish**, so the next publish offers **A new version of my project** and the next number. It holds nothing about your token or your account. A record MCSuperMods cannot read is said in one sentence with **Forget this record**. With history on, the publish also marks a point "Published <version> to Modrinth".

## Modrinth's rules in words

Modrinth reviews every project before it is listed publicly. Its rules (`modrinth.com/legal/rules`) that matter most here:

- The description says honestly what your project adds.
- You must have the right to share everything you upload: your own work, or others' with their permission or a licence that allows it.
- Every dependency is named on each version (MCSuperMods names Fabric API and GeckoLib for you).
- Unrelated things go in separate projects.
- Substantial use of generative AI is disclosed; a project made mostly by AI is not listed publicly; icons and gallery pictures are never made by AI.

## Limits

- **New projects and versions only.** MCSuperMods does not change an existing project's page, icon or links, never removes or reorders gallery pictures, and never submits a project for review: do those on Modrinth.
- **One project for one mod.** Its ways sit side by side in one project; a modpack (`.mrpack`) cannot be published from the Modpack Studio yet.
- **The preview is MCSuperMods' own.** **As Modrinth shows it** uses MCSuperMods' Markdown, so Modrinth's page may draw tables, pictures and spacing a little differently; **As Modrinth lists it** is a preview of Modrinth's list, not a copy.
- **Sizes.** At most 64 requests and 500 MB in one publish; each gallery picture at most 5 MB and the icon 256 KB after MCSuperMods makes them smaller.
- **Paper plugins** only for Minecraft versions Paper has a server for.
- **CurseForge** is not offered.

## Asking the AI helper

The AI helper knows where Publish to Modrinth is and what each step does. It never publishes, never asks for or reads your token, and has no tool that sends anything: it points you to the dialog.

## Where next

- [Checking Publish to Modrinth](publish-to-modrinth-check.md): your first real publish, step by step, and what to look at on Modrinth.
- [Playing and testing](playing-and-testing.md): check your mod in Minecraft before you publish it.
- [Bring in a pack or mod](bring-in-a-pack-or-mod.md): licences and credit for what you brought in.
- [Try it](try-it.md): **Take a picture** for your gallery.
