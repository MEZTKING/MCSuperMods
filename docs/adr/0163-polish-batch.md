# ADR 0163: Polish batch: the open findings of the last six plans that can be fixed and checked here, a first-paint trim, and nothing new

Drafted by the orchestrator on 2026-12-17, after the 1.5.43 release commit (`1262a624`) with no plan open. The user's word of 2026-12-15, "do all of them", answered a list of six things to make next; items 1 to 5 were ADRs [0158](0158-older-minecraft-versions.md) (older Minecraft versions), [0159](0159-neoforge.md) (NeoForge), [0160](0160-bedrock-projects.md) (Bedrock projects), [0161](0161-plugin-and-template-catalogue.md) (the plugin and template catalogue) and [0162](0162-working-together.md) (working on a mod together), all closed; item 6 is this polish batch (ADR 0158's plan ran its first wave, FX7 to FX10, beside its spike). **Planned 2026-12-17 in `docs/PLAN-polish.md`** (briefs B1491 to B1507, reserves B1508 to B1512).

**Status: Proposed (2026-12-17).**

## Context

Each of the six closes left findings "to a polish batch or the reserves on the user's or the main session's word", and [ADR 0143](0143-ui-polish.md)'s close left follow-ups of its own (the reserves B1206 to B1208 of [ADR 0148](0148-plain-everywhere.md) are three of them). Read at planning (the "Close" sections of ADRs 0143 and 0158 to 0162, `docs/HANDOFF.md` "Next" items 0, ROADMAP's follow-up lines), they fall into four groups:

1. **Fixable and checkable in this container**: wrong or missing words, a missing refusal, a rule written twice, a dead test mapping, tests that wait on load, a runtime gap on one version and loader that a GameTest can show, a test seam, a trim the last plan named but did not take.
2. **The user's own checks**: anything only a real client, a real Windows Bedrock, two homes, or a live repository can show.
3. **Blocked on something the user gives or agrees to**: the catalogue's key (B1465), Mojang's EULA and privacy policy (B1445), a provider's terms read online (Cloudflare's STUN, ADR 0162 F18).
4. **New design**: a plugin API member, a new converter per format, a data map route, an eject for another loader; each needs its own decision and stays a reserve.

Sizes at the start (ADR 0162's close, from an empty `app/out`): first paint **5,123,417** bytes (stop line 5,767,168: 643,751 of room), renderer **22,930,517** (stop line 23,907,532: 977,015), `app.asar` **35,108,199** (stop line 36,700,160: 1,591,961), the AI prompt 109,247 of 110,400 characters. The last five plans each overran their first-paint share (ADR 0162 F1, ADR 0161 F1, ADR 0160 F1, ADR 0159 F1, ADR 0158 F1); ADR 0161 F4 named a trim that was not taken (the search keywords, about 89 KB of first paint, the library's search questions, about 63 KB, and Monaco's TypeScript lib texts, about 300 KB in `ts.worker`) and a start time that was never measured in the window.

## Decision

### D1. The batch takes group 1 only

Each finding taken is named with its brief in `docs/PLAN-polish.md` section 1. In short:

| Source | Findings taken | Brief |
|---|---|---|
| ADR 0161 F4 | The search keywords, the library's search questions and Monaco's TypeScript lib texts packed as B1451 packed five modules; the window's start timed with and without packing | B1491 |
| ADR 0158 F7, F11, F15, F18 (the GameTest) | `assertValueEqual`'s order on 1.21.11; block render layers on 1.21.11; the sample community games' parity count on 1.21.11 run here; `MsmWeathering2GameTest`'s lightning made deterministic | B1492 |
| ADR 0159 F7, F9, F12, F13 | Project villager types through NeoForge's `neoforge:villager_types` data map, the two GameTests back; a GameTest run folder per version; NeoForge parity on 1.21.11 run here; a water- or lava-like project fluid on NeoForge 1.21.11 with its own fluid type, or said in words | B1493 |
| ADR 0158 F4, F18 (the TypeScript tests); ADR 0161 F20 | The dead `needs Fabric (B1382)` mapping; the tests near their time limits fixed at their cause; the specs that read `data-last-log` after a games ground wait for What happened's line | B1494 |
| ADR 0160 F6, F12 | One world lock rule; a Java export's report naming the two Bedrock-only kinds and not logging `kept/bedrock/` as skipped | B1495 |
| ADR 0160 F4, F5, F11 (the preselection), F14 | A reserved namespace refused for a Bedrock or Both mod; the Bedrock check by the hook alone; a move to a version without Bedrock facts refused in words; the Add dialog preselecting a template that goes to Bedrock; Play in a Bedrock mod | B1496 |
| ADR 0162 F4, F8, F12, F13 | A new guest sees the other guests at once; a test seam for the autosave's minute; a source kind for a shared mod; the shown name from the computer | B1497 |
| ADR 0143 F1, F8 (ADR 0148's reserves B1207 and B1206) | The game type sentences in one place; What happened's storage and score lines in words | B1498 |
| ADR 0143 F2, F10 (ADR 0148's reserve B1208) | Plugins' settings pages listed by name in Settings; Bigger and Smaller from Automatic checked in the real window | B1499 |
| ADR 0159 F10, F11 | **Where is it?** for a Both mod opening the folder; `tools/new-target`'s properties draft with the NeoForge keys | B1500 |
| ADR 0143 F6 | The Game Studio's and the Mob Studio's Tab walks under 150 stops | B1501 |
| ADR 0143 F4, F11, F12 | The Weapon flow's sword look; New project and the Creator drawing an example's still; the smaller leftovers listed in F12 | B1502 |
| ADR 0161 F8, F19 | An optional Bedrock left-out count in the template index entry, before the catalogue opens; See it and Get more's Templates tab timed | B1503 |
| ADR 0161 F12 (first half) | **Rename with references** following model picture ids, language keys and a mob's model, animation and event ids | B1504 |
| ADR 0158 F5, F9; ADR 0143 F13 | "older version of my mod" found; the facts 1.21.11 lacks named in words; the Blockloom wishlist lines | B1506 |

### D2. What the batch leaves, and why

- **The user's checks** (group 2): ADR 0158 F8 (a 1.21.11 client's signs, beds and passthrough components), ADR 0159 F8 and F14 (the NeoForge client and behaviour the game reports differently; reserve B1424), ADR 0160 F19 (anything on Windows Bedrock), ADR 0162's internet path (HANDOFF item 69), ADR 0161 F11 (the live repository's answers), and a start time measured on Windows (D3 measures Linux under xvfb).
- **Blocked** (group 3): B1465 and ADR 0161 F10 (the catalogue's key, HANDOFF item 36); B1445 (Mojang's EULA and privacy policy, HANDOFF item 67); ADR 0162 F18 (Cloudflare's STUN terms, question 10 of item 69); ADR 0159 F5 (`lowcodefml`'s removal waits for a NeoForge that drops it).
- **New design** (group 4): ADR 0160 F8 (an `at` for shared entries is a plugin API member; reserve B1511) and F18 (components as forms, reserve B1447); ADR 0158 F9's `biomeAttributes` (the fact's shape is a plugin API question), F12 (reserve B1390) and F13 (a 1.21.11 form per refused format); ADR 0159 F6 (reserve B1421) and F18 (reserve B1420); ADR 0161 F12's second half (ids inside script text and SNBT need parsing; reserve B1512).
- **Investigations without a known cause or a measurement still to make**, kept as reserves so the batch stays bounded: ADR 0159 F4 (the production NeoForge GameTest mode; B1510), ADR 0158 F6 (aquifers on 1.21.11 need the built-in behaviour measured; B1508) and F10 (the `worlds` facts read on a 1.21.11 server; B1509).
- **Records with no work left**: ADR 0158 F1 to F3, F14, F16, F17; ADR 0159 F1 to F3, F15 to F17, F19 (fixed after its close), F20 to F22; ADR 0160 F1 to F3, F7, F9, F10, F13 and F15 (fixed by FX11), F16, F17, F20, F21; ADR 0161 F1 to F3, F5 to F7, F9, F13 to F18, F21, F22; ADR 0162 F1 to F3, F5 to F7, F9 to F11, F14 to F17, F19 to F22; ADR 0143 F3, F5 and F7 (done by B1198 and B1203), F9 (accepted), F14 (a rule) and B1073 (done by B1200).
- **Reserves of the six plans** stay on the user's word: ADR 0158's B1386 to B1392 and B1397, ADR 0159's B1420 to B1424, ADR 0160's B1445 to B1449, ADR 0161's B1466 to B1470, ADR 0162's B1486 to B1490.

### D3. A trim first, and the start timed

B1451's packing (`app/packed-data.ts`, inflated by `src/renderer/src/packed-data.ts` when a module is evaluated) takes three more data sources: the library's search questions (`packages/plugins/library/src/search/questions.ts`, moved to a JSON data file with the same export), the plugins' search keywords that the first paint carries (the modules named by the brief from the bundle's module sizes), and Monaco's TypeScript lib texts in `ts.worker`. The window's time to first paint is measured on the built app under xvfb, median of ten starts, with all packing on and with it off (a build flag for the measurement only). The packing of a first-paint module stays only while the packed first-paint modules together cost the start no more than **30 ms** median; past that, the slowest goes back unpacked and the report says so (vetoable default 1). Expected: at least 60,000 bytes off the first paint and 200,000 off the renderer; the batch's other briefs then spend at most +8,000 of first paint, so the first paint ends lower than it started.

### D4. The runtime on 1.21.11 (Fabric)

Parity's `assertValueEqual` calls go through one version seam so the message reads expected and actual the right way round on every version (pass and fail unchanged). A project block whose model asks for the cutout or translucent layer is put in that layer on 1.21.11 by Fabric API's block render layer map in the 1.21.11 client overlay (the API's name and the layer type on 1.21.11 "(verify at implementation)"), shown by a client GameTest. `MsmWeathering2GameTest`'s lightning test strikes at a fixed spot instead of relying on random strikes. The sample community games' parity on 1.21.11 is run here and its count recorded (ADR 0158 F15).

### D5. NeoForge

The NeoForge content jar writes NeoForge's `neoforge:villager_types` data map entry for each biome a project villager type names (the file's path and shape "(verify at implementation)" against NeoForge's data map documentation and the spike B1400's notes), the GameTest resources carry the same, and the two `NEOFORGE_VILLAGER_TYPE_MAP` GameTests come back on every version (the left-out list shrinks by two; `NeoForgeLeftOutTest`'s pin follows). The NeoForge GameTest run folder is per `-Pmc`. NeoForge parity on 1.21.11 runs here and its counts are recorded (ADR 0159 F12). On NeoForge 1.21.11 a water- or lava-like project fluid gets a fluid type of its own with its own pictures if the 26.x code ports to the 1.21.11 overlay; otherwise `msm:fluid`'s `neoforgeLeftOut` says on that version that it is drawn with Minecraft's water or lava pictures.

### D6. Tests fixed at their cause

No limit is raised and no wait lengthened. ADR 0158 F4's dead `needs Fabric (B1382)` entries go from `packages/exporters/test/library.test.ts` and `library-older-target.test.ts`; the sample creatures' 26.4 content jar hash test and the two Bedrock library tests near 5 s are made faster (shared set-up, smaller inputs, or the work moved out of the timed part) with their times before and after; every spec that reads `data-last-log` after a games ground waits for What happened's line, as FX12 did for `games-path`.

### D7. Bedrock projects

One function says whether a Bedrock world is open (`@msm/interop`'s `bedrockWorldOpenState`), and main's `convert-world/node.ts` calls it. A Java export's report names `msm:bedrock_extras` and `msm:bedrock_file` under **Bedrock only** and does not log `kept/bedrock/` assets as skipped (`packages/exporters/src/run-export.ts`). New project and Pack settings refuse a reserved namespace (`minecraft` and the rest of the paired facts' `identifiers`) for a Bedrock or Both mod, and find the versions that make Bedrock add-ons by the `loadBedrockAddonFacts` hook alone. **Upgrade project target** and **Move to another Minecraft version…** refuse, for a Bedrock or Both mod, a version without Bedrock facts, in words, with the way out (vetoable default 2). The Add dialog in a Bedrock or Both mod preselects the first template that goes to Bedrock. In a mod made for Bedrock only, File > **Play** and the game commands' **Play** and **Reload** (the toolbar already shows no Java Play there) go to **Test in Bedrock** and its **Reload** where they exist, and elsewhere say why in words (vetoable default 3); a Both mod keeps Java's Play first, as FX11 left it.

### D8. Working together

The host sends a new guest everyone it knows (presence and holds) when the guest joins, through the runners' seam. The autosave's minute is read through `MSM_E2E_TOGETHER`'s seam in the e2e only (`AUTOSAVE_MS` unchanged for users), so `working-together-path` stops waiting about 75 s. **Keep a copy…** records its credit under a new source kind for a shared mod in `bring-in/source-record.ts`, which Credit, the licence lines and Publish read. Main answers the shown name's default from the computer's user name when none is saved (vetoable default 4); it is editable and sent only to people let in.

### D9. The catalogue, before it opens

The template index entry gains an optional count of things left out on Bedrock, written by the community tools' index builder from the same Bedrock plan the manifest read uses, so a catalogue card can say "On Bedrock, 2 of its 5 things are left out." without reading the package. It is added while the catalogue is closed (`CATALOGUE_PUBLIC_KEY` is `''`), so `indexVersion` stays 1 (ADR 0161 D9 as found; vetoable default 5). B1465 runs after this brief has merged. See it (within 2 s of its download) and Get more's Templates tab (within 1 s of the kept index) are timed in `templates-path` over its local stub.

### D10. Rename with references, the structured half

[ADR 0016](0016-reference-index-and-rename.md)'s reference index (`packages/core/src/refs/`) learns the forms ADR 0161's spike counted as missed where the place is structured: a model's texture ids, language keys and their dotted forms, and `msm:entity`'s model, animation and event ids. Ids inside script text and SNBT stay out (reserve B1512); after a rename, the dialog says in words how many such places it did not change and where (vetoable default 6). ADR 0016 is amended at the close.

### D11. The UI leftovers

From ADR 0143's close: the game type sentences in one place (the library's entry holds the short sentence and the longer one; the picker and the Game tab read it; the mcdoc descriptions stay field help; vetoable default 7); What happened's storage and score lines in words, with the id kept under More options (vetoable default 9); plugins' settings pages listed by name in Settings' page list; Bigger and Smaller from Automatic checked in the real window by an e2e test; the Game Studio's and the Mob Studio's long lists one Tab stop each, arrows inside (a roving list, as Home's card grids; vetoable default 8), so the Tab walks fall under 150 stops; the Weapon flow's look a sword; New project and the Creator drawing an example's still; F12's smaller leftovers, each named in the plan.

### D12. Words, search and the guide

Every user-visible change in D3 to D11 is in the guide, the search words and the changelog. "older version of my mod" finds the older versions page or the version move first (ADR 0158 F5, a golden query). The facts 1.21.11 lacks with no reserve (ADR 0158 F9: key names for key binds, putting a building in a world, the game rules' defaults, Convert a world to it, the client features, compost chances, stem and plant soils, vanilla trade sets) are named in `older-versions.md` and, where the version picker lists what a version lacks, there. ADR 0143 F13's cards Blockloom cannot draw well yet go into `docs/reference/blockloom-upstream.md` as wishlist lines.

### D13. Budgets

Stop lines unchanged: first paint 5,767,168, renderer 23,907,532, `app.asar` 36,700,160, the AI prompt 110,400.

- **First paint:** B1491 at least **-60,000**; every other brief within its share, **+8,000** in all; the batch ends lower than 5,123,417.
- **Renderer:** B1491 at least **-200,000**; the others **+60 KB** in all, lazy only.
- **`app.asar`:** the renderer's change plus main's **+20 KB** at most.
- **The AI prompt:** at most **+100** characters, only where a sentence the helper reads changes.
- **Time:** the start as D3 says; See it and Get more's Templates tab as D9 says; no test made slower.

### D14. What does not change

Plugin API stays **1.56.0**; Script API 1.9; no new kind, Studio or flow (so no new live view row); no new dependency; no new e2e spec file (102); nothing online is contacted by any brief, test or spec; no Mojang file in a fixture, test or golden; the exporters' goldens and the `examples/` mirror move only where a brief names why (B1493's NeoForge jar, B1495's report).

## Vetoable defaults

1. Packed data stays only where the packed first-paint modules together cost the start at most 30 ms (D3).
2. A Bedrock or Both mod cannot move to a version without Bedrock facts; it is said in words, with "Make it a Java mod first" as the way out (D7).
3. In a mod made for Bedrock only, Play and Reload go to Test in Bedrock where it exists, and say why elsewhere (D7).
4. Working together's shown name starts as the computer's user name, editable, sent only to people let in (D8).
5. The template index gains an optional Bedrock left-out count before the catalogue opens, so `indexVersion` stays 1 (D9).
6. Rename with references changes model picture ids, language keys and a mob's model, animation and event ids; ids inside scripts and NBT text are left and listed in words (D10).
7. Each game type's sentences live in one place, the library's entry (D11).
8. A long list in a Studio is one Tab stop, with the arrow keys inside it (D11).
9. Try it's What happened says storage and score changes in words, the id under More options (D11).

## What the user must provide

Nothing for this batch. The open user items stay as they are (HANDOFF items 36, 45, 65 to 69).

## Consequences

- The first paint, the renderer and `app.asar` end smaller than they started, and the window's start is measured for the first time with the packing.
- Two NeoForge GameTests come back; the 1.21.11 and NeoForge 1.21.11 parity counts are recorded; parity failure messages on 1.21.11 read the right way round.
- Bedrock projects refuse what they could not carry before and route Play where a Bedrock mod plays.
- ADR 0016 gains an amendment for the structured forms (at the close); ADR 0143 F1, F2, F4, F6, F8, F10 to F12, ADR 0158 F4, F5, F7, F9 (in part), F11, F15, F18, ADR 0159 F7, F9 to F13, ADR 0160 F4 to F6, F11 (in part), F12, F14, ADR 0161 F4, F8, F12 (in part), F19, F20 and ADR 0162 F4, F8, F12, F13 are closed at B1507 or recorded as not met.
- After this batch, every plan of the user's "do all of them" is closed; what remains is the user's checks, the blocked items and the reserves.
