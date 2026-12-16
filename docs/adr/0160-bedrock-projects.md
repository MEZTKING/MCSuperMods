# ADR 0160: Bedrock projects: start a mod for Bedrock and see what Bedrock takes while you build it

Drafted by the orchestrator on 2026-12-15 beside ADR 0158 (older Minecraft versions, written by another orchestrator at the same time) and ADRs [0159](0159-neoforge.md), [0161](0161-plugin-and-template-catalogue.md) and [0162](0162-working-together.md). The user's word of 2026-12-15, "do all of them", answered a list of five things to make next; this is the third. The four ADRs get a plan each, one after another, after ADR 0158's plan, and each plan starts with a spike. **Planned 2026-12-16 in `docs/PLAN-bedrock-projects.md` (B1425): briefs B1426 to B1444, reserves B1445 to B1449; the choices the plan settles are marked "as planned" below.** Docs only; nothing here is built.

**Status: Proposed (2026-12-15); planned 2026-12-16 (B1425).**

## Context

**The request.** Bedrock add-ons as a project type: start a mod for Bedrock and see in the editor, as you build, what Bedrock supports; built on Export to Bedrock ([ADR 0155](0155-export-to-bedrock.md)) and Bedrock packs through Bring in ([ADR 0151](0151-bring-in-a-pack-or-mod.md) R4).

**What MSM has today** (read at `b2a5eb07`; DESIGN section 29):

- **Export for Bedrock…** makes a `.mcaddon` for Bedrock 1.26.60 from a Java project where the editions overlap: blocks, items, mobs with their own models, recipes, loot tables, pictures, words, sounds, functions whose every line has a form, structures. Each kind may lower to Bedrock (`ElementKind.lowerBedrock?`, plugin API 1.52.0) and says what it leaves out (`bedrockLeftOut?`, `BedrockLeftOut` with a part, a reason code and words); main's assembler resolves references against each Java target's `bedrock-addon-facts/` and measured block and item tables; **What Bedrock gets**, **Left out** and `MSM Bedrock report.txt` say the rest. The library's floor is 73 examples with nothing left out (F3); block types that need code, worn armour looks, particles, world generation, villager trades, rules and scripts are named reserves (B1320 to B1330).
- **On Bedrock** is a preview tab beside **In Java** in the Studio of every kind with a Bedrock lowering, following an edit within 300 ms (ADR 0155 D12).
- **ADR 0155 D2 decided that Bedrock is not a `Target`**: a project stays a Java project; each Java target pairs with one Bedrock version and gives its add-on facts. Its reasons hold: most kinds would refuse a Bedrock target, a target id is `mc-<Java version>`, and Try it, Play and migrations would each need a Bedrock twin.
- **Bring in** reads Bedrock resource packs into a Java mod (R4); a behaviour pack's blocks, items, mobs, functions and scripts are listed and not brought in (vetoable default R-h); MSM's own add-on comes back through the round trip (B1318).
- **Nothing in the editor knows that a mod is meant for Bedrock.** The Add dialog, the starters, the Creator's flows, Things to fix and every Studio show Java's whole range; what Bedrock leaves out is seen only in the On Bedrock tab and at export.

**What was checked outside MSM** (2026-12-15, public pages only): Microsoft's creator documentation says that since the Windows game moved from UWP to the GDK (from Bedrock 1.21.120, per a community guide), development packs go in `%APPDATA%\Minecraft Bedrock\Users\Shared\games\com.mojang\development_behavior_packs` and `development_resource_packs`, and a preview game uses `Minecraft Bedrock Preview`; worlds live under a per-user folder. (verify at implementation): BPQ6.

## Decision

### D1. A project says which edition it is for; Bedrock stays an export, not a target

A project gains **`settings['msm.edition']`**: `"java"` (the default when absent, so every mod made so far is unchanged), `"bedrock"` or `"both"`. A Bedrock project is still a project with a Java target, which pairs with the Bedrock version as today; everything below reads that pairing. ADR 0155 D2 stands; it is amended only to say that a project may be **made for** Bedrock, which changes what the editor offers and says first, not what the project is. Version facts stay in each target's `bedrock-addon-facts/`.

**As planned (B1425):** a Bedrock project is a setting over a Java target, neither a target nor a kind. `msm.edition` is one string read by `projectEdition(settings)` in `packages/core/src/project/edition.ts` (the key in `edition-setting.ts`, the pattern of `msm.loaders`); an unknown value reads as `"java"` with the warning `project.edition-unknown`. A Bedrock or Both project starts on the default target among those with Bedrock add-on facts (chosen by presence, never by id; `mc-26.4` today), its version picker names the paired Bedrock version first ("For Bedrock 1.26.60, made with Minecraft Java 26.4") with the Java version under **More options**, and a move to a target without Bedrock facts (`mc-1.21.11`) is refused in words. `msm.loaders` is untouched: a Both project's Java side keeps its loaders. The spike's BPQ12 confirms or moves this.

Why not a Bedrock target after all: the reasons of ADR 0155 D2 hold, and the request is about seeing Bedrock's limits while building, which a setting over the existing pairing gives without a second set of Studios, migrations and a Try it for Bedrock. Why not a separate app mode: ADR 0130 removed modes; one setting that each part of the editor reads is the pattern of the version picker.

### D2. Starting a mod for Bedrock

- **New project** asks **Which Minecraft is it for?**: **Java** (Windows, Mac and Linux computers, with mods), **Bedrock** (phones, tablets, consoles and Windows), **Both**. Plain words, one line each. Home's **What do you want to make?** gains "a Bedrock add-on" as a search phrase that starts one.
- **Starters for Bedrock**: the library's starters and examples whose export leaves nothing out on Bedrock are marked **Works on Bedrock** (computed by the library's existing floor test, so the mark cannot drift), and a Bedrock project's New project shows those first. Three to five new starters made for Bedrock (a block set, a tool and armour set, a mob with spawn rules, a crafting set, a structure) join the library (BPQ8 counts what exists).
- **As planned (B1425):** **Works on Bedrock** means nothing left out (the floor's 73 entries on each target today), not "whole" (5); an entry that goes with changes is marked **Goes with changes**. The tool writes the marks (`tools/check-bedrock-addon --library --write-marks`) into `packages/plugins/library/src/bedrock-marks.json` and `floor.test.ts` checks them, since the library may not import the exporter (`tools/check-deps/layers.json`). The new starters are brief B1440, chosen by BPQ8.
- **The Creator's flows** in a Bedrock project show the flows whose result leaves nothing out; the others sit under **Java only** with the reason.
- **Change an existing mod's edition** in Pack settings; turning a Java mod into a Bedrock one lists, before it applies, what Bedrock will leave out (the existing plan of the exporter), and changes nothing in the mod's elements.

### D3. Seeing what Bedrock takes, everywhere, as you build

- **The Add dialog** marks each template **Goes to Bedrock**, **Goes with changes** or **Java only** (with the kind's sentence), by the kind's static support (D6) and, where it depends on the data, the template's own result checked once and cached. In a Bedrock project, Java-only things are folded under **Java only** at the bottom; they can still be added (a mod made for both, or a Java part kept for later).
- **Every Studio** of a Bedrock or Both project shows **On Bedrock** as its first preview tab (ADR 0155 D12's view), and each field or section whose value Bedrock leaves out or changes carries a short note at the field ("Bedrock leaves this out: Bedrock has no <thing>"). The notes come from the element's own Bedrock lowering, through a pointer each left-out part gives to the place in the element's data it came from (D6). A section entirely left out says so once at its head, not on every field.
- **Things to fix** gains, in a Bedrock project, one warning per element part Bedrock leaves out (`bedrock.left-out`, with **Show me** to the field and, where one exists, **Fix it**: for example a Java path with `/` renamed to Bedrock's identifier rules through the existing rename with references). A clash with Bedrock's identifier rules or a reserved namespace is an error in a Bedrock project, a warning in a Both project, nothing in a Java one.
- **Names as you type**: in a Bedrock project the Name field keeps to Bedrock's identifier rules (lower case letters, digits and underscores; ADR 0155 A8), so the export renames nothing.
- **The status bar** shows the whole add-on's count: "Bedrock: 41 things go, 3 with changes, 2 left out", opening What Bedrock gets. It is computed by the same `plan` the export runs (ADR 0155 D8 and D12), debounced, in main, so what the editor says is what the files hold.
- **The element list** marks a Java-only element in a Bedrock project with a small badge and its reason in the tooltip.

- **As planned (B1425):** the renderer keeps each element's Bedrock lowering in a cache keyed by the element's content and sends what changed over a new `bedrockExport:projectPlan` channel; main keeps the last plan and re-plans only the changed elements if BPQ2 finds a whole plan misses 1 s; the export dialog's `plan` is unchanged. The plan's store starts only in a Bedrock or Both project, so a Java project makes no request.

### D4. Bedrock's own things a project can hold

A mod made for Bedrock should not stop at what Java and Bedrock share:

- **Bedrock extras** for an element (**More options > Bedrock only** in the block, item and mob Studios): Bedrock components and values added to the element's Bedrock file, kept as a new kind **`msm:bedrock_extras`** (`for`: the element's id; `file`: which of its Bedrock files; `merge`: the JSON merged into it, keys sorted), so Java's element schemas are untouched. Component names and their value shapes are checked against the facts (BPQ3); an unknown component is a warning, not a refusal. The On Bedrock tab shows the merged file; Java ignores the kind: `lower` writes nothing, and a Java export's report lists it under **Bedrock only**.
- **A Bedrock file of your own** (`msm:bedrock_file`): any behaviour or resource pack file by its pack and path, as text or JSON, exported as written after the same path and identifier checks as the assembler's. It is the "kept as is" of ADR 0151 for Bedrock: a file MSM has no Studio for still travels with the add-on. Its live view is the file's text, and for JSON files the On Bedrock view of the file type when the tab has one.
- **Bring in a Bedrock pack into a Bedrock project**: a behaviour pack's blocks, items, mobs, functions and other files come in as `msm:bedrock_file` elements, byte for byte, with What this pack does listing them (amends vetoable default R-h for Bedrock projects only; a Java project keeps R-h). Its resource pack comes in as R4 says. A `.mcaddon` exported by MSM comes back with its elements as they were made (the round trip), and only what is not MSM's own becomes Bedrock files.
- **As planned (B1425):** both kinds live in one new plugin, `@msm/plugin-bedrock` (`packages/plugins/bedrock/`), unless BPQ9's sizes say otherwise (D6's last line). A Bedrock file of your own is `{ pack, path, text }`, text so a brought-in file goes back byte for byte; a binary behaviour-pack file, if BPQ4 finds any, is kept as `kept/bedrock/<pack>/<path>` by ADR 0151's kept route.
- **Left out of this ADR**: Bedrock's Script API (reserve B1323, its own spike and ADR), particles (B1325), world generation (B1326), block types that need code (B1324). A Bedrock project offers them only as Bedrock files of your own.

### D5. Testing on Bedrock

- **Test in Bedrock** (Windows only; the toolbar's Play in a Bedrock project): MSM writes the add-on's two packs as folders into the development pack folders of the user's Bedrock (found through the paths in the facts, BPQ6; the user may choose another folder in Settings > **Bedrock**), where Bedrock reads them without a version change, then opens Minecraft Bedrock by its registered link (BPQ7). The first time, MSM says in words how to switch the packs on in a world; **Put it in a Bedrock world…** writes the pack references into a closed world's `world_behavior_packs.json` and `world_resource_packs.json` (a backup first, as Copy a building's writes into a save, ADR 0145), so after that one world always has the mod's newest files. No Bedrock file is read beyond those two lists and the world's name (ADR 0146's reader).
- **As planned (B1425):** the development pack folders are facts of a computer, not of a version, so they join the worlds folders in `@msm/interop` `bedrock/locations.ts` (ADR 0146 A7's rule, after ADR 0019), not the targets' facts as "the paths in the facts" above first said; a folder chosen in Settings > **Bedrock** wins. MSM replaces only its own earlier pack folders (found by the manifest's UUID) and writes a world's pack lists after a backup of both files, never removing another entry. The door is tested on Linux through an injected platform and made-up folders, and in e2e through `MSM_E2E_BEDROCK_DEV_DIR`.
- **Reload**: Bedrock reads development packs when a world is opened, so **Reload** writes the folders and says "Leave the world and open it again in Bedrock". MSM does not drive the Bedrock game.
- **Try it** stays MSM's Java-shaped preview and says so in a line in a Bedrock project ("Try it shows Java's behaviour; Bedrock can look and act a little differently"); a Bedrock Try it is not planned.
- On other systems (Mac, Linux), **Test in Bedrock** is replaced by **Export for Bedrock…** with a line saying the add-on opens on any device where Bedrock can import it.

### D6. Plugin API

One minor (the next free one when the brief merges), every member `@experimental`, additive:

- **`BedrockLeftOut.at?`**: a JSON pointer into the element's data (and `section?`, a Studio section id) for the part left out or changed, so a Studio can mark the field. Built-in kinds give it for every left-out part they name; a part without it is noted at the Studio's head.
- **`ElementKind.bedrockSupport?`**: `"full" | "partial" | "none"`, the kind's static answer for the Add dialog and the Creator, so nothing has to be lowered to sort a list. A kind without it is `"partial"` when it has `lowerBedrock`, else `"none"`.
- **`ProjectEdition`** (`"java" | "bedrock" | "both"`) and its reading from `settings`, in the context that templates, starters and validators get, so a plugin's template can give a Bedrock-shaped default (`TemplateContext.edition?`).
- **As planned (B1425):** **1.56.0** (ADR 0159 took 1.55.0), added once by brief B1429, with three members this list did not name: `at?` on a `BedrockRef`'s `$msm` object (copied into the part the exporter leaves out when a reference has no answer), `ValidationInput.edition?` (validators get the edition beside templates), and in `BedrockAddonFacts` `components?` (blocks', items' and entities' component names with their value kind, enumeration and range, BPQ3) and `behaviourFiles?` (the behaviour-pack file types MSM has no element for and their checks, BPQ4). The development folders are interop's (D5 as planned), not a plugin API member.
- The two kinds of D4 belong to the Bedrock-aware plugins (`@msm/plugin-blocks-items` for extras, a new `bedrock` group in `@msm/plugin-resourcepack` or its own plugin for files; BPQ9 decides, by size).

### D7. Where the work runs

The renderer gathers lowerings (lazy `bedrock/` chunks, as today); main's assembler plans (D3's status bar and notes) as it does for the On Bedrock tab, debounced to at most one plan a second while typing and one at once after a save. Nothing of the Bedrock tables enters the renderer. Test in Bedrock's file writes are main's, under the containment rules of ADR 0145 D10.

### D8. The live view

Every new visible thing has its live view (ADR 0119 D1): Bedrock extras in the On Bedrock tab of the element they extend (the merged file and its drawing where the tab draws one); a Bedrock file of your own as its text, and the tab's view for its file type when one exists (blocks, items, entities, pictures, sounds, words). `docs/LIVE-VIEW-AUDIT.md` gains both kinds.

### D9. Findable and explained

Search words ("bedrock project", "make a bedrock add-on", "bedrock only", "works on bedrock", "test in bedrock", "development packs", "phone mod", "console mod", "pocket edition add-on"), golden queries for at least eight; the guide page `bedrock-projects.md` and `bedrock-projects-check.md` (the user's check on Windows), lines in `export-for-bedrock.md` and `bring-in-a-pack-or-mod.md`; the AI helper knows the project's edition and its `bedrock_check` answers per field (prompt within budget by rewording).

### D10. Budgets

- First paint: at most +2,000 bytes (the edition question and the status bar's line); the Add dialog's marks and the field notes are in lazy chunks.
- Renderer: at most +60 KB. `app.asar`: at most +30 KB.
- Time: the status bar's plan within 1 s for a 300-element project; a field note within 300 ms of an edit (ADR 0155 D17's tab budget).
- e2e: one spec file, `bedrock-project-path`.
- **As planned (B1425):** the first guesses above are amended from what the last five plans spent (ADRs 0151's reserves, 0152, 0153, 0155 and 0159 each overran its first-paint share by about 2,200 to 5,600 bytes; ADR 0155's renderer took +115 KB and its `app.asar` +275 KB with the renderer's chunks): first paint at most **+5,000** bytes (five first-paint files touched: `App.tsx`, the Add dialog, Things to fix, the status bar, the toolbar; the question itself is in the lazy New project), renderer at most **+110 KB** (lazy), `app.asar` at most **+180 KB**, which holds the renderer's +110 KB and main's +70 KB (40 KB of it the facts' new members, one copy a target). The shares by brief are in the plan's section 3 and sum to these totals. Measured at `426d7f97`: first paint 5,709,060 (stop line 5,767,168), renderer 23,693,666 (stop line 23,907,532), `app.asar` 35,678,136 at ADR 0159's close (stop line 36,700,160); after the plan 53,108, 101,226 and 837,704 bytes are left for ADRs 0161 and 0162. The AI prompt: +300 characters.

### D11. What does not change

Java projects (no edition set) look and behave exactly as today. Export for Bedrock, its report and its files for a Java project are unchanged; a Bedrock project's export is the same function with Bedrock extras and Bedrock files added. Every Java export of a Bedrock project still works.

## The spike's questions (BPQ1 to BPQ13)

- **BPQ1** For each built-in kind with `lowerBedrock`, can every left-out part name its place in the element's data (`at`), and which need the lowering's code changed to do so.
- **BPQ2** The cost of planning a whole project in main after each edit: time for the sample add-on and a 300-element project, and whether planning only the changed elements with a cached rest is needed.
- **BPQ3** Bedrock's component names and value shapes for blocks, items and entities at the paired version, from Microsoft's MIT `@minecraft/bedrock-schemas` and documentation (names only, never Mojang's files), and how much of them fits in the facts.
- **BPQ4** Which Bedrock files a behaviour pack holds that MSM has no element for (counted on public MIT or CC samples, never Mojang's), for the Bedrock files kind's checks.
- **BPQ5** The round trip: does an MSM add-on brought back into a Bedrock project come out byte for byte the same.
- **BPQ6** The development pack folders and the worlds' folder of the GDK game on Windows, of a preview game, and of the old UWP game, and how to tell which the user has.
- **BPQ7** Opening Bedrock from MSM on Windows (its registered link, or the shell's way of starting a Store or GDK app), and what happens when Bedrock is already running.
- **BPQ8** How many of the library's starters, examples and Creator flows leave nothing out today on each target, and which new Bedrock starters fill the gaps.
- **BPQ9** Where the two new kinds belong, by the plugins' chunk sizes.
- **BPQ10** Whether `world_behavior_packs.json` and `world_resource_packs.json` with the packs' UUIDs and versions are all a world needs to load development packs, on the user's check.
- **BPQ11** (added as planned, B1425) Bedrock tooling a Linux container can run: Bedrock Dedicated Server for Linux at or after the paired version (its version, download terms and whether they allow an automated local check, all "(verify at implementation)"), run in the scratchpad only once the user has agreed to its terms (an agent never accepts them), whether it loads the sample add-on from a world's pack lists and reports content errors; Microsoft's Creator Tools command line if an MIT package validates add-ons offline; and what is checked offline instead. It keeps the plan's server brief B1441 or moves it to reserve B1445.
- **BPQ12** (added as planned, B1425) What "a Bedrock project" is in the model: every place that reads the project's targets (the version picker, Upgrade project target, migrations, Play, Try it, the export doors) and what each does under D1 as planned; anything a Bedrock project needs that a setting over a Java target does not give.
- **BPQ13** (added as planned, B1425) Sizes: the field notes' machinery, the marks' data, the facts' new members and the new plugin's chunk, against the plan's shares.

## Risks

- **The editor fills with notes.** Mitigation: notes only where a value is left out or changed, a section's note once at its head, and none in a Java project.
- **Planning on every edit is slow on big projects.** Mitigation: BPQ2; a debounce and per-element caching; the status bar may say "Counting…".
- **Bedrock's folders move again.** Mitigation: the paths are facts, the folder is a setting, and Test in Bedrock falls back to Export.
- **Bedrock extras let a user write a component Bedrock refuses.** Mitigation: names checked against the facts, unknown names a warning, and the user's Bedrock check.

## Vetoable defaults

1. Edition is a project setting over the Java target's pairing; Bedrock does not become a target (D1).
2. Java-only things stay addable in a Bedrock project, folded under **Java only** (D3).
3. In a Bedrock project, identifier-rule clashes are errors; left-out parts are warnings (D3).
4. A Bedrock project brings a behaviour pack's files in as Bedrock files of your own, byte for byte (D4, amending R-h for Bedrock projects only).
5. Test in Bedrock writes development packs and a world's pack lists; MSM never drives the Bedrock game (D5).
6. Try it stays Java's preview with a line, no Bedrock Try it (D5).
7. Bedrock's Script API stays reserve B1323 (D4).

## What the user must provide

Nothing to pay for or host. For the check, Minecraft Bedrock on the Windows computer (already needed by ADR 0155's check).

## Consequences

- ADR 0155 D2 gains the edition sentence; ADR 0151's R-h is narrowed for Bedrock projects; DESIGN section 29 gains a part on Bedrock projects at the close.
- Every brief that adds a kind with a Bedrock lowering from now on gives `bedrockSupport` and `at` for its left-out parts.
- The library's floor test also produces the **Works on Bedrock** marks, so a library change that loses one fails as today.
