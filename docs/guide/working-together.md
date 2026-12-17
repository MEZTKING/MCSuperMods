# Working together

Work on one mod with friends, each on their own computer, and see each other's changes as they are made. The mod stays on the computer of the person who shares it: the **host**. Friends who join are **guests**: each holds a live copy, edits it like their own and sees everyone's changes straight away. There is no account, no server of MCSuperMods' own and nothing to install: the two computers talk to each other directly, and you swap two codes through whatever you already talk on (a chat, a message, an email).

## Open it

- **File**, **Work together…** shares the open mod; **File**, **Join a mod…** joins a friend's.
- The **Work together** button in the toolbar.
- The palette or search (Ctrl+K): type "work together", "share my mod with a friend", "edit together", "collaborate", "invite" or "join a mod". While you work together, **Who is here** and **Stop sharing** are in the palette too.

The panel **Working together** opens. It stays alive while you work together: close it and open it again from the same places.

## Invite someone

The host shares the mod:

1. Open the mod, then **Work together…**. Type **Your name**, the name the others see beside your changes (Settings, **Working together** keeps it). The first time, it is filled in with your computer's user name; change it if you like. Nothing is saved until you change it.
2. Press **Invite someone**. An **invite code** appears, a line of about 300 letters and digits. Press **Copy** and send it to your friend however you already talk. An invite code works once and for 30 minutes.
3. Your friend sends back an **answer code**. Paste it into **Their answer code** and press **Connect**.
4. "Connecting…", then "Ann wants to join with these words:" and three words. Check them with your friend (below), then press **Let them in** with **Can change things** or **Can only look**, or **No**.

To let more friends in, press **Invite someone** again: each friend gets their own invite code.

## Join a mod

The guest joins:

1. **File**, **Join a mod…**. Type **Your name** (filled in with your computer's user name the first time).
2. **Paste the invite code** your friend sent you, then press **Make my answer code**.
3. Under **Your answer code**, press **Copy** and send it back: "Send this answer code back to Ann."
4. Once the two computers have connected, three words appear: "Check that Ann sees these words too, then wait to be let in:".
5. When Ann lets you in, "Bringing Ann's mod to this computer…" and then the mod opens as Ann has it now, with everyone already here shown at once: who has what open, and the text they are writing. A second join of the same mod is quicker: pictures and sounds you already hold are not sent again.

Your copy is kept in a folder of MCSuperMods' own while you are joined and is deleted when you leave, unless you keep a copy (below). It never appears in your Recent mods.

## The three words

The three words are worked out on both computers from both computers' keys after they connect, so they are the same on both screens only when nobody changed a code on the way. Read them to each other by voice or in your chat before pressing **Let them in**. If they differ, press **No** and start again with new codes. If someone did change a code, the link is closed with "The link could not be checked, so it was closed. Someone may have changed a code on the way. Start again with new codes."

## Who can change what

- The host decides. Each guest's row in the panel has **Can change things** or **Can only look**, and **Send them out**. A guest who can only look sees "You can only look at this mod."
- Everyone sees who is here: the panel's **Who is here** list, and each person's coloured initial beside the thing they have open in the list of things, at the head of the Studio and at the field they are editing.
- The status bar says "Working together with Ann and Ben" (on the host, "Working together: nobody has joined yet" until someone joins).
- A guest who lacks a plugin the mod uses sees that plugin's things but cannot change them until they get it ("Get the … plugin to change this."); the host's row says "They lack …: those things are read-only for them." No plugin is ever sent from one computer to another.

## When two people change the same thing

The host's computer puts everyone's changes in order. Two people rarely change the same field within a second or two, but when they do, the first change is kept and the other person sees, at the field, "Ann changed this at the same moment; your change was not kept" with **Put mine back**, which sends their change again on top of Ann's. A change anywhere inside one list counts as a change of that whole list.

## Text one person writes at a time

Functions, scripts and the raw text view are long texts: the first person to type in one holds it while they type and for 10 seconds after. Everyone else reads it live, with "Ann is writing here" above it, and can type once Ann has stopped for 10 seconds. Short texts, such as names, are fields like any other.

## Big changes

Changes that touch many things at once are big changes: a rename that changes the references to the thing, moving to another Minecraft version, going back to a point in history, bringing one thing back, **Add to my open mod**, the Creator's **Update**, a plugin's changes and the AI helper's changes. The host makes them as always. A guest's big change waits for the host: the host's panel says "Ben wants to make a big change: …" with **Allow** and **No**.

## Undo

Undo is each person's own: it takes back your last change, not someone else's. If someone has changed the same thing since, undo stops and says "Ann has changed this since; undo would lose their change". In a function or a script, Ctrl+Z undoes your typing in that text, as always.

## Saving and history

- **The host saves.** While anyone is joined, the host's mod also saves itself a minute after a change, so everyone's work reaches the disk.
- **A guest's Save** asks the host to save: "Saved on Ann's computer at 14:02".
- **History** is the host's ([Project history](project-history.md)): its points name who changed what, for example "Ruby block changed by Ben". A guest has no history of the shared mod.
- **Pictures and sounds** a guest draws or brings in travel to the host's computer and are written into the mod's folder there, and the host's undo can take them back.

## Keep a copy

When the host stops sharing or the link to the host is lost, a guest sees "Ann has stopped sharing" with **Keep a copy…** and **Close**. **Keep a copy…** saves the copy as a new mod of your own, in a folder you choose, with Ann credited in Pack settings' **Credit** as the mod shared with you (its name, Ann's shown name, when you kept it, and the mod's licence and version); Publish's licence check and the licence lines read it as they read a mod you brought in. It opens as your mod. **Close** leaves nothing on your computer. The host's **Send them out** and a guest's **Leave** end the same way.

## What stays each person's own

- **Play, Try it, Test in Minecraft and the live views** run on each person's own copy and computer: a guest's Play builds from their copy into their own game.
- **Exports** can be made by anyone from their copy. **Publish to Modrinth** is the host's only: a guest sees "Only the person who shares the mod can publish it."
- **The AI helper** uses each person's own key and conversation; changes you accept from it travel like any of yours.
- **Settings, keys, tokens, launchers, worlds and files** outside the mod are never sent. Only the mod's own files (`msm.project.json`, `content/` and `assets/`) travel; MCSuperMods' own folder `.msm/` and a brought-in mod's untouched `original/` stay on the host's computer.

## Finding each other

The two computers look for a way to reach each other by themselves. Which way works depends on the networks you are on.

### On the same network

At home or on one Wi-Fi, the two computers find each other directly once you have swapped the codes. There is no list of mods on the network to pick from: you always paste the codes. A guest Wi-Fi that keeps its devices apart can stop this; a VPN you both use (the kind players use for LAN worlds) puts you on one network again.

### Over the internet

Between two homes, each computer first asks a free address check (STUN) what its public address is, and the two connect through that. Settings, **Working together**, **Finding each other** chooses it:

- **A free address check** (the default): "A free address check run by Cloudflare tells each computer its public address and port; it sees nothing of your mod." It is asked only when you invite or join.
- **None**: "Only the same network, a VPN you both use or your own relay will work."

Most home routers allow this. Some networks (many offices, schools and mobile connections) do not; then you need a relay.

### A relay of your own

A relay passes the connection through a computer you choose, for when the two computers cannot reach each other. MCSuperMods runs none and asks for no account. Use a relay you run yourself (a TURN server, such as coturn, on a home server or a cloud machine), or one a friend or a service gives you. In Settings, **Working together**, **A relay of your own**, type its **Address** (for example `relay.example.org:3478`), **User name** and **Password**, and press **Save relay**. The password is kept encrypted on your computer and is never sent to the other person. **Only through my relay** sends everything through it, so nothing goes straight between the two computers; it can be slower.

The relay only passes the connection on: what travels is encrypted between the two computers, and the relay cannot read your mod.

## When the link drops

If the link drops, MCSuperMods tries again by itself every few seconds for five minutes ("The link to Ann dropped. It is being tried again."); a guest can also press **Try again**. A guest's changes made meanwhile wait and are sent once the link is back. If you quit MCSuperMods or the link stays down for five minutes, start again with new codes.

## When it does not work

- "This code is not complete or has been changed. Copy all of it again."
- "This code has been used or is more than 30 minutes old. Ask for a new one."
- "This is an invite code. Paste the answer code your friend sent back." (and the other way round)
- "Could not reach Ann. Try the same network, a VPN you both use, or a relay of your own."
- "Your relay did not answer within 20 seconds. Check its address, user name and password."
- "Ann has MCSuperMods 1.5.40; you have 1.5.38. Update to join." You both need the same version of MCSuperMods, of the Minecraft versions the mod is for and of its plugins.
- "Too many changes are waiting for Ann's computer. Editing stops until they arrive." It goes on by itself once they have arrived.

## Limits

- **The host must be online** with the mod open; nobody can work on it while the host is away. Sharing a mod through Git or a shared folder works as before.
- **Typing together in one text** is not possible: one person writes a function or a script at a time.
- **Try it and the game** are each person's own; to play together, use **Play with friends** ([Instances and servers](instances.md#play-with-friends)).
- **No chat**: talk the way you already do.
- **Sizes**: one picture or sound at most 16 MB, a whole join at most 256 MB.
- **Modpacks** cannot be shared yet.

## Asking the AI helper

The AI helper knows whether your mod is shared and with whom, and that everyone's changes reach everyone. It never invites anyone, lets anyone in or sends anyone out: it points you to **Work together…**.

## Where next

- [Checking working together](working-together-check.md): two computers on two networks, step by step.
- [Project history](project-history.md): the host's points, with who changed what.
- [Publish to Modrinth](publish-to-modrinth.md): the host's only.
- [Getting started](getting-started.md): Settings and its pages, **Working together** among them.
