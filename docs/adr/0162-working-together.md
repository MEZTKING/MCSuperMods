# ADR 0162: Working on a mod together: one person's mod, friends joining by a code, changes shared as they are made over a direct link

Drafted by the orchestrator on 2026-12-15 beside ADR 0158 (older Minecraft versions, written by another orchestrator at the same time) and ADRs [0159](0159-neoforge.md), [0160](0160-bedrock-projects.md) and [0161](0161-plugin-and-template-catalogue.md). The user's word of 2026-12-15, "do all of them", answered a list of five things to make next; this is the fifth. The four ADRs get a plan each, one after another, after ADR 0158's plan, and each plan starts with a spike. **Planned 2026-12-17 in `docs/PLAN-working-together.md`** (briefs B1471 to B1485, reserves B1486 to B1490), at the 1.5.42 release commit `60c8b693`; the choices the plan settles are the "as planned" lines below. Docs only; nothing here is built.

**Status: Proposed (2026-12-15); planned 2026-12-17.**

## Context

**The request.** Working on a mod together: share a project with a friend and edit it at the same time; it needs a server or a peer-to-peer link. Project history ([ADR 0153](0153-project-history.md)) and the command stack exist.

**What MSM has today** (read at `b2a5eb07`):

- **Every edit goes through one command stack** (`packages/core/src/commands/command-stack.ts`): an Immer recipe over a frozen `Project`, recorded as forward and inverse patches and handed to subscribers as **RFC 6902 JSON patches** (`CommandEvent.patches`) with the command's label and its **effects** ([ADR 0045](0045-undoable-asset-writes.md): asset byte writes the host performs on execute and redo and reverts on undo, the old bytes kept in `.msm/undo/`). Value-level edits coalesce by key within 800 ms. The stack lives in the renderer's session; main writes files.
- **A project** is `msm.project.json`, element files under `content/` and assets under `assets/` (JSON with sorted keys, ADR 0012's save that deletes only loaded files). Ids are unique within an id space (ADR 0156); renames rewrite references in one step (ADR 0016).
- **Project history** keeps points of the mod's files in its own `.msm/history/` (content-addressed gzip'd blobs, JSON manifests) after each save and before big changes, with Go back, Bring back one thing and Compare as one undo step; a lock that one window holds; never sent anywhere.
- **Networking** today is file requests (Modrinth, the plugin catalogue, updates) and the local servers of Play with friends (Fabric or Paper, ADR 0133). MSM has no link between two copies of the app, no accounts and no server of its own.
- **Plugins** a project uses are named in `msm.project.json` and never carried (ADR 0137 D9); a project carries no app code. Scripts in a mod run only in the game and in Try it's sandboxed worker.

**What "costs nothing to run" allows.** No MSM server: the user does not want to run or pay for one. A direct link between the two apps works on the same network and, for most home connections, over the internet through peer-to-peer address discovery; a small number of networks need a relay, which the user can supply.

## Decision

### D1. One person's mod, friends join it

**Work together…** (File, the toolbar's share button, the palette) is started by the person whose computer has the mod: the **host**. Friends join as **guests** with a code (D3). The host's copy is the real one: it orders every change, saves to disk, makes history points and holds the lock it holds today. A guest holds a live copy in memory, edits it like their own, and sees everyone's changes as they are made. The host can let each guest **change things** or only **look** (the default for a new guest: change; vetoable).

Why a host and not a shared copy on a server or a peer-to-peer document with no owner: the mod is a folder on one person's disk, with its history, its brought-in originals and its Play instance; one place that orders changes and saves keeps ADR 0012's save, ADR 0153's points and the undoable asset writes as they are, and needs no merge of two folders afterwards.

**As planned (2026-12-17):** a guest's copy is held in memory by the session and, since live views, Try it, Play and the exporters read pictures and sounds from the project folder, in a **working folder** under `<msmHome>/together/<session id>/` that main writes from the host's files and deletes when the guest leaves, is sent out or the host stops (swept at the next start after a crash); it is opened in guest mode (save asks the host, no history, no Publish) and is never in Recent. Vetoable default 8; the spike's TQ9 lists every reader and writer of the project folder (the plan's D-e, briefs B1475 and B1477).

### D2. The link: direct, peer-to-peer, through the window's own WebRTC

- The apps talk over a **WebRTC data channel** in the renderer (Chromium's, already in Electron; no new dependency, no native module). It finds a path between the two computers by itself: on the same network directly; over the internet through **STUN** (a public address check, free), which works for most home routers; and, where both networks refuse that, through a **TURN relay** the user supplies (Settings > **Working together** > **A relay of your own**: its address, user name and password, for a relay they run themselves, for example on a home server or a cloud machine, or one a friend or a service provides). The channel is encrypted by WebRTC itself (DTLS), with the other side's key fingerprint carried in the codes of D3.
- **The STUN server** is a setting with one default from a provider that offers one free and public (named in the facts after TQ2; "(verify at implementation)"), shown in Settings with what it learns: each computer's public address, nothing of the mod. **None** is a choice: then only the same network, a VPN both people use (the ones Minecraft players use for LAN worlds) or the user's own relay work (vetoable default 3).
- Nothing else is contacted. MSM runs no server, keeps no list of sessions and sees nothing of what is shared.

**As planned (2026-12-17):** the default STUN address is one constant, `TOGETHER_STUN_DEFAULT` in `app/src/main/platform/together-facts.ts`, chosen from the providers' public terms read with dates (TQ2) and used only when the user invites or joins. **Nothing online is contacted by any brief, test or spec:** the tests and the e2e use no ICE servers at all (two instances on one machine, the seam `MSM_E2E_TOGETHER`), a relay is tested by the configuration Chromium reports, and the path between two homes is the user's check (HANDOFF item 69). The relay's password is kept with `safeStorage` like the Modrinth token and handed to the window only into the connection's configuration, which Chromium requires (TQ2); **Only through my relay** sets `iceTransportPolicy: 'relay'`. A Chromium switch for TQ4's `.local` names is set only if TQ12 shows it changes nothing for any other page. Briefs B1475 (main, settings, facts), B1476 (the link), B1478 (Settings > **Working together**) (the plan's D-f, D-h).

### D3. Joining by codes, with no server to introduce the two

WebRTC needs the two sides to swap one message each before they connect, and with no server MSM swaps them through the people:

1. The host presses **Invite someone**: MSM shows an **invite code** (the host's offer with its key fingerprint and a one-time secret, compressed, as text) with **Copy**. The host sends it to the friend through whatever they already talk on.
2. The friend presses **Join a mod…**, pastes the invite code, types their name, and gets an **answer code** to send back.
3. The host pastes the answer code; MSM shows "Ann wants to join with these words: *river, lantern, copper*" (three words from the two fingerprints, shown on both screens) with **Let them in** and **No**. The words let the two check by voice or chat that nobody swapped a code on the way.

An invite code works once and for 30 minutes. On the same network, the spike decides whether the two apps can also find each other without pasting (TQ4); if so, **Join a mod…** lists hosts on this network first, and the three words are still checked.

**As planned (2026-12-17):** the codes carry the reduced offer and answer (ICE user fragment and password, fingerprint, candidates), compressed, at most 2,000 characters (TQ3); the host checks one use and 30 minutes. The check words come from MCSuperMods' own list of 1,024 plain words, three from a hash of both fingerprints and the one-time secret (30 bits); TQ10 (added) says what swapping a code would take within 30 minutes and the fold keeps three or makes it four. Same-network listing without pasting is built only if TQ4 finds it safe and cheap; otherwise it is reserve B1487. Brief B1476 (the plan's D-j).

### D4. What travels: the mod's own files, changes and presence

The protocol (versioned, JSON over the channel, binary chunks for bytes; `@msm/core` `together/` for the pure half, so it is tested without a network):

- **Hello**: each side's MCSuperMods version, the protocol version, the plugins it has and their versions, and the targets it knows. A different MSM version, or a target the guest lacks, stops the join with words ("Ann has MCSuperMods 1.5.40; you have 1.5.38. Update to join.").
- **The mod**: the host sends `msm.project.json`, the element files and the list of assets with their sizes and SHA-256; the guest asks for the bytes it does not already hold (by SHA-256, in chunks, so a second join and a re-join are quick). Never sent: `.msm/` (history, undo, trash, upgrades), `original/` (brought-in originals, which can carry licences that do not allow sharing), and anything outside the mod's files. ADR 0153's definition of the mod's own files is the list.
- **Changes**: each command a person runs is sent as its JSON patch, its label, its effects (an asset write carries the new bytes' SHA-256; the bytes follow by D4's asset path) and the version it was made on. The host applies it, numbers it and sends it to everyone (D5).
- **Presence**: which element and section each person has open, shown as a coloured initial on the element list, the Studio's head and the field being edited, and in a **Who is here** list. Nothing about the person's computer is sent.

**As planned (2026-12-17):** the project's elements are arrays inside namespaces, so a JSON patch names indices that differ between copies as soon as two people add or remove things: a change travels as **addressed operations** (an element by namespace and id, an asset by namespace and path, a setting by key, the project's own fields) and is re-addressed on each copy; an asset write travels as its file and the SHA-256 of its new bytes, and each copy makes its own ADR 0045 effect (TQ8, TQ11 added). Two copies are equal when save would write the same files. The protocol, its validators (hand-written; core has no zod), the addressing, the order and the files list (ADR 0153's `inPoint`) live in `@msm/core/together`, a subpath never in first paint; the limits are set by the fold from TQ1 and TQ6. The hello requires the same MCSuperMods version (vetoable default 9). Brief B1474, with a convergence test of two to four simulated copies in seeded random interleavings (the plan's D-b, D-c, D-k).

### D5. When two people change the same thing

- **The host orders changes.** A change made on a version older than the host's is accepted when nothing it touches changed since that version (checked by the paths its patch touches, element by element); otherwise it is refused, the guest's copy takes the host's value back, and the guest sees, at the field, "Ann changed this at the same moment; your change was not kept" with **Put mine back** (which sends it again, on the newest version). Most edits touch one field of one element, so a refusal needs two people on the same field within a second or two.
- **Text one person writes at a time.** Functions, scripts, rule text and the raw text view are long texts where field-by-field ordering would lose typing: the first person to type in one holds it while they type and for 10 seconds after; the others see "Ann is writing here" and read it live. Shared typing in one text is not built (left out, D10).
- **Big changes** (a rename with references, a version move, going back in history, Add to my open mod, a plugin's or the AI helper's changeset) are taken only from the host, or from a guest after the host's **Allow** for that one change, since they touch many elements; while one runs, the others' changes wait a moment and are then checked as above.

**As planned (2026-12-17):** the clash rule compares paths **cut at the first array index inside an element's data**, so an edit inside a list clashes with any other edit in that list and an accepted change never lands at a shifted index. **Big changes are ADR 0153 D3's list** of actions that make a history point before they run (every `applyChangeset(…, { history: { before } })`: the AI helper's Apply, a plugin's changes, the Creator's Update, a version move, going back, bringing one thing back, Add to my open mod), plus **Rename with references**; an action added later joins by the same option, which is how "every new command states whether it may come from a guest" is kept. Text holds in the editors TQ9 names. Briefs B1474 (the rule), B1477 (the big changes), B1482 (holds and the field's words) (the plan's D-c, D-l).

### D6. Undo, saving and history

- **Undo is each person's own**: it undoes that person's last change by sending its inverse as a new change. If someone else has changed the same thing since, undo says "Ann has changed this since; undo would lose her change" and stops. The command stack gains the means: applying a change from someone else without entering the local undo list, and marking local undo steps whose paths a remote change touched (`CommandStack` in `@msm/core`, D8).
- **Saving is the host's.** The host saves as now (by hand and, while working together, by itself once a minute after a change, so a guest's work reaches the disk; vetoable default 4). A guest's Save says "Saved on Ann's computer at 14:02". History points are made on the host as today, their labels naming who changed what ("Ruby block changed by Ben").
- **Asset bytes** a guest makes (a picture drawn, a sound brought in) travel to the host by SHA-256 and are written by the host's main under the mod's folder, with the same path checks as any asset write. The host's undo of a guest's asset change restores the old bytes as ADR 0045 does.

**As planned (2026-12-17):** `CommandStack.applyRemote(patches, effects, { repath, touches })` applies a re-addressed change without an undo step, ends coalescing, emits a `remote` event with the author, re-paths the stored steps through the given function and marks the steps it touched; undo and redo of a marked step change nothing (brief B1472, beside the spike). If TQ11 finds re-pathing stored steps unsafe, the fold moves to translating a step's inverse at the moment of undo; the members serve both. The host's autosave once a minute after a change runs only while someone is joined, through the ordinary save; points made then name their authors from the changes since the last point (brief B1477; the plan's D-d, D-m).

### D7. Everything else stays each person's own

- **Play, Try it, Test in Minecraft, live views, What this mod does, Will it slow the game?** run on each person's own copy and computer. A guest's Play builds from the copy in memory into the guest's own instance.
- **Exports** may be made by anyone from their copy. **Publish to Modrinth** is the host's only (the token is the host's and the project's Modrinth record lives on the host's disk; vetoable).
- **Plugins**: a guest missing a plugin the mod uses gets **Get it** (ADR 0137 D9); until then, that plugin's elements are read-only for that guest. No plugin code is ever sent.
- **The AI helper**: a person's own key and conversation; its accepted changes travel like any change. The helper sees the shared mod as that person sees it.
- **Leaving**: a guest who leaves keeps nothing on disk, unless they choose **Keep a copy…** (a new mod folder from the copy in memory, credited to the host in Pack settings; vetoable default 5). The host can **Send them out**. When the host ends or loses the link, guests see "Ann has stopped sharing" with Keep a copy.
- **Reconnecting**: a guest whose link drops rejoins with **Try again** for five minutes without new codes (the channel's own restart, TQ5); their unsent changes are sent then and checked as in D5.

**As planned (2026-12-17):** Publish's door for a guest says "Only the person who shares the mod can publish it."; **Keep a copy…** copies the working folder to a folder the guest picks and writes the host into **Credit** through `bring-in/credit.ts`; **Try again** works for five minutes or as TQ5 finds (briefs B1479, B1481).

### D8. Where the code lives

- `@msm/core` `together/` (pure): the protocol's messages and their checks, the ordering and the path conflict rule of D5, the text holds, the list of the mod's own files; `CommandStack` gains `applyRemote(patches, effects)` and the marking of touched undo steps.
- The renderer's `session/together/` (a lazy chunk): the WebRTC connection, codes, presence, the panel, the Studio badges.
- Main: the bytes of guests' assets written under the mod's folder (`together:*` channels with path checks), the STUN and relay settings, the reading of the relay password from Settings (kept like the AI key and the Modrinth token).
- Validation: every change received is checked by the host before it is applied (a patch only inside elements, meta and the asset list; sizes capped; kinds the host knows; no write outside the mod), and a guest that sends a malformed change is sent out with a line in the host's panel.

**As planned (2026-12-17):** `@msm/core/together` (B1474) and the stack's members (B1472); main's `app/src/main/together/` with `platform/together.ts` and `together-facts.ts` and channels `msm:v1:together:*` (B1475); the renderer's `session/together/link/` (B1476), `port.ts`, `bridge.ts`, `big-changes.ts`, `guest-mode.ts` (B1477), `host.ts`, `guest.ts`, `transfer.ts` (B1479), `presence/` (B1480), `holds/` (B1482) and `components/together/` (B1480 to B1482), all lazy but a small hook in `project-session.ts`, the presence marks' hook and the doors. No plugin API change (1.56.0 kept), no runtime change, no Gradle brief, no new dependency (WebRTC is Chromium's; `fflate` is already the app's).

### D9. Safety

Joining someone's mod is like opening a mod they sent: it carries no app code, scripts run only in the game and in Try it's sandbox, and nothing of a guest's computer is reachable by the host or the other way round. Codes carry a one-time secret and the key fingerprints; the three words guard against a swapped code. The host decides who joins and what each may do, and sees every change with its author. Nothing is stored anywhere but the host's disk and, by choice, a guest's copy.

### D10. Left out

- **A server of MSM's own** or any hosted service, accounts and friend lists.
- **Typing together in one text** (a shared text document with merged typing); D5's hold is used instead. A later ADR may add it if the hold proves too narrow.
- **Working together without the host online**: the host's computer must be on and the mod open. Syncing a mod through Git or a shared folder is the user's own choice and works as today (ADR 0153's Git rows read it).
- **Voice or text chat** in MSM: people already use their own.
- **Working together in Try it or in the game**: Play with friends (ADR 0133) is the game's own.

### D11. The live view

Every change from someone else reaches the live views as one's own edits do, since they go through the same command stack; presence marks are shown on the views' Studio heads. No new kind is added.

### D12. Findable and explained

Search words ("work together", "share my mod with a friend", "edit together", "collaborate", "multiplayer editing", "invite", "join a mod", "co-op"), golden queries for at least eight; guide pages `working-together.md` (inviting, joining, who changes what, undo, relays in plain words) and `working-together-check.md` (two computers, the user's check); the AI helper knows whether the mod is shared and by whom.

**As planned (2026-12-17):** brief B1484: the guide pages, the search words, at least eight golden queries, the palette's four commands (**Work together…**, **Join a mod…**, **Who is here**, **Stop sharing**), the changelog and one prompt line within +250 characters (whether the mod is shared and with whom; the helper never invites anyone).

### D13. Budgets

- First paint: at most +1,000 bytes (the share button and the palette's line); everything else is a lazy chunk.
- Renderer: at most +80 KB. `app.asar`: at most +20 KB.
- Time: a change seen on the other screen within 300 ms on the same network and within 1 s over the internet (TQ6); joining a 300-element mod with 20 MB of pictures within 30 s on the same network.
- e2e: one spec file, `working-together-path`, with two app windows on one machine linked through the codes (TQ7).

- **As planned (2026-12-17):** the first guesses above are amended from what the last plans spent (first paint +5,552 against +5,000 for ADR 0161, +10,502 against +9,000 for ADR 0160; renderer +102,218 against +80 KB and +117,427 against +110 KB; `app.asar` +158,467 against +120 KB): first paint at most **+8,000** bytes (seven first-paint files touched: the stack, the session, history's points, the element list and the Studio's head, the toolbar and status bar, Settings' catalogue, the palette), renderer at most **+140 KB** (lazy), `app.asar` at most **+200 KB** (the renderer's +140 KB and main's +50 KB), the AI prompt +250 characters. The room at ADR 0161's close (first paint 652,576, renderer 1,112,821, `app.asar` 1,761,438, the prompt 1,366 under their stop lines) leaves about 644,500, 970,000 and 1,560,000 after the plan. The 300 ms, 30 s and two-instance e2e stand; the 1 s over the internet is the user's check.

### D14. What does not change

A mod not shared works exactly as today. The project format, the save, history's format and the command stack's existing behaviour are unchanged; `applyRemote` and undo marking are new members used only while working together.

## The spike's questions (TQ1 to TQ13)

- **TQ1** A data channel between two Electron windows and between two computers on one network: throughput for asset bytes, message delay, and the channel's limits on message size.
- **TQ2** Free public STUN servers: who runs them, their terms for an application's use, and which to name as the default; how a TURN relay's details are given to the window's WebRTC.
- **TQ3** The codes: size of an offer and an answer with their candidates gathered first, compressed, as text that fits a chat message; the 30-minute and one-use rules.
- **TQ4** The same network without pasting: Chromium hides local addresses behind `.local` names; can two MSM windows find each other on one network (by Electron's settings or a small local announcement from main) without weakening that for other pages.
- **TQ5** Reconnecting after a dropped link (an ICE restart) without new codes, and how long a guest's unsent changes can wait.
- **TQ6** The command stack's patches in practice: how many commands touch more than one element, the biggest patch the library's flows make, and the cost of the path conflict check and of rebuilding the reference index on a remote change.
- **TQ7** Two app instances in one Playwright run on CI, linked through the codes, for the e2e.
- **TQ8** Which commands carry effects beyond asset writes (ADR 0045's list today), and whether each can be replayed on another copy.
- **TQ9** (added as planned, 2026-12-17) The guest's copy: every reader and writer of the project folder, whether a session on a working folder in `<msmHome>/together/` with save, history and Publish off works without other change, which editors are long texts, and how a Studio shows a thing it cannot change.
- **TQ10** (added as planned) The check words: what swapping both codes takes to make the two screens agree, for three and four words of 1,024, within the code's 30 minutes.
- **TQ11** (added as planned) Addressing and undo: every path form the session's commands make with its addressed form and round trip on a copy in another order, and whether stored undo steps can be re-pathed after a remote add, remove or rename or must be translated at undo.
- **TQ12** (added as planned) Safety in Chromium: whether the CSP or any header stops a data channel in Electron, whether a plugin's worker or a shown page can make an `RTCPeerConnection`, the permission handler, and what the connection reveals of a computer.
- **TQ13** (added as planned) Sizes: the first-paint cost of each touched first-paint file and the lazy chunks' sizes against the plan's shares.

## Risks

- **The link fails on some networks.** Mitigation: the same network and VPNs always work; the user's own relay covers the rest; the guide says which to try in order, and the panel says in words which path failed.
- **Changes clash more than expected.** Mitigation: the path rule is per element field; text holds; presence shows where others are; TQ6 counts the cases.
- **A guest's machine is slower or older.** Mitigation: the same MSM version is required; the guest's copy is in memory, so a 300-element mod's size is measured by the spike.
- **The host's disk is the single copy.** Mitigation: autosave while working together, history points with authors, and Keep a copy for guests.

## Vetoable defaults

1. One person hosts and saves; guests hold a copy in memory (D1).
2. New guests can change things; **only look** is the host's choice per guest (D1).
3. One free public STUN server is used by default, named in Settings, with **None** as a choice; a relay only if the user supplies one (D2).
4. While working together the host's mod saves itself once a minute after a change (D6).
5. Guests may keep a copy when they leave, credited to the host (D7).
6. Long texts are written by one person at a time (D5).
7. Only the host publishes to Modrinth (D7).
8. (Added as planned, 2026-12-17.) A guest's copy lives in a working folder MCSuperMods deletes when they leave, unless they choose **Keep a copy…** (D1 as planned).
9. (Added as planned.) Both people need the same MCSuperMods version (D4).

## What the user must provide

Nothing to pay for or host for the same network, a shared VPN, or most home internet connections. Only where both people's networks refuse a direct link: a TURN relay of their own (for example the free open-source coturn on any computer with a public address) or one from a provider, entered in Settings. For the check: two computers with MCSuperMods.

## Consequences

- `@msm/core` gains `together/` and two `CommandStack` members; every new command from now on states whether it may come from a guest (D5's big changes).
- DESIGN section 28's neighbours gain a section on working together at the close, and ADR 0153 a line on points made with authors.
- Settings gains **Working together** (STUN, relay, the name shown to others).
