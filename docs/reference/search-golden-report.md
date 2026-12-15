# Search: the fixed query set (B666)

Measured on 2026-11-23 for [ADR 0124](../adr/0124-search-everything.md) D16 and brief B666 of the search plan (deleted at its close B673; [ADR 0124](../adr/0124-search-everything.md) has its findings), over the search as the app builds it: the host (`app/src/renderer/src/search/host.ts`) fed by the sources (`sources/`) from the built-in plugins and the app's lists, the guide layer from `docs/guide` through main's guide service, the vanilla layer of each target from its vendored registries with and without the test's made-up names file, and the project layer of an empty mod or of `fixtures/sample-mod`. Targets mc-26.3 and mc-26.4 (26.4-snapshot-7 at B666; the 26.4 release since its re-pin of 2026-12-10, ADR 0149).

- The set: `app/test/search/golden-queries.json` (240 queries).
- The runner: `app/test/search/golden-runner.ts`, used by `golden.test.ts` (the bars, nonsense, the ids the set names, answers, determinism, availability) and `misspellings.test.ts` (every flow title with one seeded wrong letter).
- Regenerate the per-configuration tables with `GOLDEN_REPORT=<file> pnpm --filter @msm/app exec vitest run test/search/golden.test.ts`.

## Scoring

- **First:** the expected result is the first row the panel shows (Best matches, then each section's rows in order). **Top three:** among the first three. **MRR:** the mean of 1 / its rank among the shown rows (0 when not shown).
- **`same`:** ids that count as the expected result, each a reviewed edit with its reason: a plugin's door that opens the expected flow with a choice made (the door Sword is the Weapon flow with Sword chosen), a door or card that has the flow's own action and so folds into it (the panel shows whichever scored higher), a guide page and its section.
- **Nonsense:** right when there is no Best match.
- **Answers:** the expected answers and behaviour of the expected hit (a door's own values count as read).
- **`needs`:** the query waits on later work (SQ16); it is run and reported, never counted, until the work lands and the line is removed.
- Mine (the open mod's things) runs on the sample mod only; every other class runs on both an empty mod and the sample mod.

## Bars (B650, ADR 0124 D16)

85 % first and 95 % in the top three overall; at least 75 % first and 85 % in the top three in each class; 100 % for ids, commands and nonsense; per target, per names setting and per mod. **All met in all eight configurations.**

## Before and after

The counted numbers are the same on both targets and with or without the names file (the names file moves only the three id queries that wait on the exact-id finding below), so each table stands for four configurations.

### B650's 82 draft queries

"Before" is the engine and words as B653 to B665 left them, with only the ids respelt as B660's `entryIds` (the same results): mc-26.3 and mc-26.4 alike.

| Configuration | Before: first | Before: top three | After: first | After: top three |
|---|---|---|---|---|
| Sample mod, no names | 59 of 82 (72.0 %) | 68 (82.9 %) | 78 (95.1 %) | 79 (96.3 %) |
| Sample mod, names file | 57 of 82 (69.5 %) | 67 (81.7 %) | 76 (92.7 %) | 78 (95.1 %) |
| Empty mod, no names | 51 of 74 (68.9 %) | 61 (82.4 %) | 70 (94.6 %) | 71 (95.9 %) |
| Empty mod, names file | 49 of 74 (66.2 %) | 60 (81.1 %) | 68 (91.9 %) | 70 (94.6 %) |

"After" counts every draft query, the four that now wait on later work included; with those left out it is 76 of 78 (97.4 %) and 77 (98.7 %) on the sample mod, 68 of 70 and 69 on the empty mod. B650's spike reached 72 of 82 (87.8 %) and 78 (95.1 %) on its own throwaway engine; today's matchers 17 and 18.

### The whole set, per class

"Before" here is the final set of 240 queries (with its `same` lines and `needs`) over the engine and words before B666's tuning; "after" the same set after it. Counted queries only.

**Sample mod** (232 queries, 224 counted):

| Class | Counted | Before: first | Before: top three | After: first | After: top three | After: MRR |
|---|---|---|---|---|---|---|
| plain | 28 | 25 (89.3 %) | 27 (96.4 %) | 28 (100 %) | 28 (100 %) | 1.000 |
| misspelt | 24 | 22 (91.7 %) | 24 (100 %) | 24 (100 %) | 24 (100 %) | 1.000 |
| american | 18 | 17 (94.4 %) | 18 (100 %) | 18 (100 %) | 18 (100 %) | 1.000 |
| slang | 20 | **15 (75.0 %)** | 19 (95.0 %) | 19 (95.0 %) | 19 (95.0 %) | 0.960 |
| how-to | 26 | **19 (73.1 %)** | 25 (96.2 %) | 20 (76.9 %) | 25 (96.2 %) | 0.846 |
| id | 16 | **14 (87.5 %)** | **14 (87.5 %)** | 16 (100 %) | 16 (100 %) | 1.000 |
| mine | 22 | 22 (100 %) | 22 (100 %) | 22 (100 %) | 22 (100 %) | 1.000 |
| setting | 18 | 16 (88.9 %) | 18 (100 %) | 18 (100 %) | 18 (100 %) | 1.000 |
| command | 22 | **20 (90.9 %)** | **21 (95.5 %)** | 22 (100 %) | 22 (100 %) | 1.000 |
| behaviour | 20 | 17 (85.0 %) | 19 (95.0 %) | 20 (100 %) | 20 (100 %) | 1.000 |
| nonsense | 18 | 18 (100 %) | 18 (100 %) | 18 (100 %) | 18 (100 %) | 1.000 |
| **overall** | 232 | 205 (88.4 %) | 225 (97.0 %) | **225 (97.0 %)** | **230 (99.1 %)** | 0.979 |

**Empty mod** (209 counted; mine does not run): before 182 (87.1 %) first and 203 (97.1 %) in the top three; after **202 (96.7 %)** and **207 (99.0 %)**, MRR 0.922 to 0.977. Per class as above but for id (15 counted): before 13 (86.7 %) and 14 (93.3 %), after 15 and 15.

Bold "before" cells missed their bar. Answers and behaviours read right: 25 of 28 before, 26 of 28 after (the two wand queries, below).

### What still misses (after, every configuration)

- How-to: `how do I test my mod` (Blocks and items' "Test in Minecraft" first; the Playing and testing page third), `how do rules work` (a Rules trigger "The machine starts working" first: `work` counts as a word), `how do key binds work` (Try it's section "Keys and the screen" first; the keys page's own sections second and third), `how do I make a fluid` (the templates page's "Fluids" list one point above the Fluids page), `how do I make a game` (the Rules section "Games: …" first), `how do I make a machine` (the "Machine" inventory section above "Make a machine in the Creator").
- Slang: `tp to spawn` (examples with "spawn" first; the Teleport step fifth).
- Answers: `a wand that teleports you` and `a wand that strikes lightning` come first (the Magic wand door folds into the Scripted behaviour flow) but read no behaviour: the Scripted behaviour flow is in the Creator group `scripts`, which `GROUP_SORTS` (`sources/flows.ts`) gives no sort, so a per-sort Rules behaviour never fits it.

## What was tuned, and why

### Weights (`packages/search/src/rank/weights.ts`)

| Number | Was | Now | Why (the queries it fixed) |
|---|---|---|---|
| `FIELD_B.words` | 0.5 | 0.3 | A flow's long keyword list lost to a door's two words: "a block that explodes" showed the Glowing block door above Simple block. |
| `make.vanilla` | 0.55 | 0.45 | B650's lesson: under the make lean the flow (or its door) that makes the thing beats the game's thing of that exact name ("netherrite sword", "netherite pick"). |
| `make.kind` | 0.6 | 0.45 | "a new block" opened the element kind Block above the Make a block tile and the Simple block flow. |
| `make.command` | 0.5 | 0.7 | "new project" and "add namespace" read as make (`new`, `add`); kept below `none`'s 0.75 so Very easy still leans away from commands (B658's test). |
| `none.guide` | 0.6 | 0.5 | Guide sections titled like a setting or command came first with no intent: "import structure", "minecraft folder", "world backups"; "mob behavior" still finds its page. |
| `learn.flow` | 0.75 | 0.65 | "how to make particles" found the Particle flow above the guide. |
| `id.kind` | 0.9 | 1.2 | "msm:block", "msm:item" and "minecraft:recipe" with the sample mod open: the mod's elements of that kind (their kind is an id) came first. 1.5 was tried and put `kind:minecraft:zombie_nautilus_variant` above `minecraft:zombie`. |

The confidence floor (3, absolute) is unchanged: on the real corpus every expected first result of the plain to behaviour classes is a Best match except "an item that heals you" (2.8: the Scripted behaviour flow, found through one word) and nonsense never reaches it. Raising `none.command` to 0.9 fixed "import structure" too but put "Install resource pack" above the Resource pack starter for "texture pack" and "Check for updates" above the setting for "automatic updates", so it was left at 0.75 and the guide weight lowered instead.

### Plugin words

- Library (`things.ts`): `block` no longer has the same word `cube` (sulfur and magma cubes came first for "a new block"); `furnace` and `grinder` move from the same words of `machine` to its near words (the Furnace and Grinder doors were exact titles for "machine"); `pie`, `pies`, `tart` move to the near words of `cake` (the Pie door beat the Cake flow for "make a cake"); `potion` leaves the near words of `status effect` (the Status effect flow beat the Potion flow for "make a potion" and the Potions guide for "how do I make a potion"); `items` leaves the near words of `storage` ("an item that heals you" found the Storage crate); `mob` and `animal` are no longer near words of each other (every "a mob that …" chose the Farm animal through the four-legged body); `void world` and `empty world` move from `skyblock` to `void` ("void world" is the Empty sky flow).
- Library (`keywords.ts`): the Weapon flow loses `op` and `overpowered` ("op armor" chose the Weapon flow; `op` is the slang of the materials' `overpowered` idea); the Blank project starter loses `new project` (it beat the New project command); the Scripted behaviour flow gains `usable item` and `magic item`.
- Library (`entries.ts`): the Glowing block door's words are `light`, `lamp`, `lit` (were `light block`, `lamp block`, which doubled the word block).
- Library (`questions.ts`): the dimension terrain choice Floating islands loses `void`, so "skyblock" no longer answers it.
- Games (`search.ts`): `skyblock` loses the same words `sky island` and `void world` and the near word `empty world` (B557 gave sky islands and the empty sky flows of their own).

Every plugin's `test/search.test.ts` passes (validation, no word in two groups, vanilla ids on both targets), the library's 2,350 tests and the exporters' `library.test.ts` (the `examples/` mirror unchanged).

### The answer reader (`packages/search/src/slots/`)

B663 found "custom ore that drops xp" giving the Custom mob flow the name "Custom Ore": the name rule "a thing in place of the title's sort word" took the vocabulary idea `ore`, whose id named no sort. Now a thing named by a typed id or by an idea takes the sort of the listed thing with that id (`things.ts`), and only a thing known to be of the flow's sort stands in (`name.ts`). Tests in `test/slots/answers.test.ts`: "flying gem" (an idea of an item), "flying bone", "flying base:bone" and "flying ruby" give no name; "flying piggy" still gives "Flying Piggy". Two of them fail without the fix.

### Expectations changed (each with its `reason` in the file)

- Ids respelt as B660's `entryIds`: vanilla sorts `mob`, `biome`, `effect`; guide pages without `.md` and with B656's anchors; project elements as `project:element:<id>`; the settings catalogue's ids (27 queries, the same results).
- B659's note: the Rules behaviours are per sort (`block-drops-xp`, `block-explodes`, `item-teleports`).
- Doors that open the expected flow count as it (`same`): blue sword, netherrite sword, op sword, the two sword behaviours (Sword), netherite pick (Pickaxe), glyder (Elytra), a wand that teleports you (Magic wand), vehical (the vehicle card).
- armor and armour: the door Armour (the Gear set with the four pieces) first; the Make armour tile counts too.
- skyblock: its `needs` is met (B557's Skyblock flow), so the Skyblock flow first and Empty sky in the top three, as SQ16 said.
- mob behavior: the guide page's own entry (B661 indexes page titles, B650's lesson).
- how do I add a recipe: the guide now has a Recipes section, so the guide first, as the plan's draft wanted.
- how to make a portal, how do I test my mod, how do rules work: the guide page counts beside its section; the draft's `getting-started#9-try-it-in-minecraft` and `templates-and-examples#templates` sections no longer exist.

New queries, written before the first run and corrected once before this commit (no later change): `kitty` (the Pet flow with a cat's food read, the Cat door counting), `xp bottle` and `armor stand` (the item and the entity share the id and name), `how do I export my mod as a jar` (a how-to finds the guide's export sections, the command in the top three), `how do I make a potion` and `how do key binds work` (more sections of the expected page), `a wand that strikes lightning` (the flow's own Lightning answer, not a rule), `an item that heals you` (the library's `heals-you`, not the Rules `item-heals`), `a new block` (the Make a block tile counts), `customize a villager` replaced by `a red colored sword` (no American spelling a villager query needs), `enderman` replaced by `endreman` (a misspelling).

## Waiting on later work (`needs`, 8 queries, not counted)

All eight met since: B672 the data pack section, the other seven by the follow-ups after the close (the last section).

Each is an engine finding outside B666's files (`query.ts`, `text/stop-words.ts`, `text/intent.ts`) or a guide section still to be written. The three engine fixes were tried in the worktree and reverted, not committed: with them every waiting query below passes but "what is a datapack" (and "how do rules work", counted, still misses).

| Query | Class | Now | Waits on |
|---|---|---|---|
| `minecraft:stone`, `minecraft:plains`, `minecraft:speed` | id | first without the names file, missed or third with it | **Exact id:** `query.ts` takes both the whole id and its path as exact surfaces and matches them against every word, so every id with the word (`end_stone`, `snowy_plains`, `soul_speed`) scores as exact; the right one wins only on its title. The whole id alone: first everywhere. |
| `msm:entity` | id | second (`kind:minecraft:tag/entity_type`) | The same. |
| `very easy mode` | command | second (Easy mode first) | **Stop words in titles:** `very` is dropped from the title and the query alike, so "Easy mode" is an exact title too and shorter. |
| `whats new` | command | fourth, no Best match | The same: `whats` is a stop word and reads as the learn intent, so the command's own title has nothing left but "new". |
| `how does try it work` | how-to | fourth | **"how … work":** `work` counts as a word to match, so Try it's sections that say "works" beat the page. |
| `what is a datapack` | how-to | missed | B672's guide section on data packs (SQ16). |

## The other checks

- **Misspellings** (`misspellings.test.ts`): every flow title with a word of four letters or more (67 of the 70 per target; Bed, Pet and Car are left out, SL13) with one seeded wrong letter in that longest word, never the first letter, in Very easy and in Easy, on both targets: 65 of 67 find their flow (or a door, tile or card with its action) in the top three, before and after B666. The two known misses are engine findings: `tnak` shares no trigram with `tank`, so the typo index never offers it (a swap in a four-letter word), and `soin` is one letter from `skin` and `spin` and the tie goes to the more frequent `spin` (Mob skin). The test pins the list so a fix shows.
- **Determinism:** every query asked again on a fresh build of each target gives the same rows in the same order.
- **Availability:** no flow is unavailable on either target today, so the test marks every third flow (with its doors and tiles) unavailable after collecting, as a target that lacked it would: over the whole set and each such flow's title, an unavailable entry is never a Best match and never first while an available one scores within a fifth of it.
- **Nonsense:** no Best match in any configuration (18 queries).
- **Speed:** the whole file (eight builds, 240 queries each, a ninth to twelfth build for the checks) runs in about 20 s here; the test's timeout is 240 s for a busy runner, no retry.

## Follow-ups (not B666's files)

1. `packages/search/src/query.ts`: count an exact id only on whole-id tokens (`[id.text]`, or the path only against the id field's whole tokens), then remove `needs` from the four id queries.
2. `packages/search/src/text/stop-words.ts` / the title fields: keep a stop word that is part of a title for the exact-title check (`very`, `whats`), then remove `needs` from `very easy mode` and `whats new`.
3. `packages/search/src/text/intent.ts`: read "how do … work" / "how does … work" as part of the question, then remove `needs` from `how does try it work`.
4. `packages/search/src/text/typos.ts`: offer a candidate for a swap of neighbours in a four-letter word (`tnak`); prefer the dictionary word nearer the title words on a tie (`soin`).
5. `app/src/renderer/src/search/sources/flows.ts`: give the Creator group `scripts` (or the Scripted behaviour flow) the sort `item`, so item behaviours fit it.
6. B672: the data pack section, then "what is a datapack" expects it first.

## After the close (2026-11-23)

The follow-ups of ADR 0124's open items (DEVLOG "Search follow-ups after the close"). "Before" is this report's set as B672 left it (241 queries, seven with `needs`) on the engine at B673; "after" is the set with the seven `needs` removed (each with its `reason`), the two "sets mobs on fire" behaviours respelt as the Rules plugin's `item-sets-on-fire`, and four new queries for ADR 0127 (`set on fire`, `a sword that never wears out`, `frost walker`, `unbreakable item`). The numbers are the same on both targets and with or without the names file.

| Configuration | Before: first | Before: top three | After: first | After: top three |
|---|---|---|---|---|
| Sample mod | 227 of 234 (97.0 %), MRR 0.979 | 232 (99.1 %) | 241 of 245 (98.4 %), MRR 0.988 | 243 (99.2 %) |
| Empty mod | 204 of 211 (96.7 %), MRR 0.977 | 209 (99.1 %) | 218 of 222 (98.2 %), MRR 0.987 | 220 (99.1 %) |

Per class (sample mod): how-to 22 of 28 (78.6 %) first and 27 in the top three before, 26 of 29 (89.7 %) and 28 after; id 16 of 16 before (the four waiting ids not counted), 20 of 20 after; command 22 of 22 before, 24 of 24 after; behaviour 20 of 20 before, 21 of 21 after; every other class unchanged. Answers and behaviours read right: 26 of 28 before (the two wand queries), 30 of 30 after. The seven waiting queries: before, `minecraft:stone`, `minecraft:plains` and `minecraft:speed` first only without the names file, `msm:entity` and `very easy mode` second, `whats new` and `how does try it work` missed; after, all seven first in every configuration. Flow titles with one wrong letter: 65 of 67 per target before, 67 of 67 after. SQ3's 302 misspellings through the typo index alone: 278 right first and 4 wrong, before and after.

What still misses (every configuration): `how do rules work` (the Triggers section of Blocks and items, whose title the Rules plugin's `rule` idea reaches through its same word `trigger`, and the Templates page's level-4 list "Rules", above the Rules page), `how do I make a game`, `how do I make a machine` (both third) and `tp to spawn` (slang, not shown).

The one weight added: `BONUS.wholeTitle` 1.25 (`rank/weights.ts`, with its reason). The typo candidates offered per word: two as before, and up to four when more tie with the best on edits and first letter (`TYPO_TIES`, `query.ts`).

## At the picture quality close (2026-12-06)

Re-run at B949 with `GOLDEN_REPORT=<file> pnpm --filter @msm/app exec vitest run test/search/golden.test.ts` (404 queries counted on an empty mod and 427 with the sample mod; three wait on later work). Every bar is met in all four configurations; the tables below are the runner's output as written.

#### mc-26.4, no names, empty mod

| Class | Queries | First | Top three | MRR |
|---|---|---|---|---|
| plain | 105 | 103 (98.1 %) | 105 (100.0 %) | 0.989 |
| misspelt | 24 | 24 (100.0 %) | 24 (100.0 %) | 1.000 |
| american | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| slang | 38 | 37 (97.4 %) | 37 (97.4 %) | 0.977 |
| how-to | 47 | 44 (93.6 %) | 46 (97.9 %) | 0.959 |
| id | 19 | 19 (100.0 %) | 19 (100.0 %) | 1.000 |
| setting | 34 | 31 (91.2 %) | 34 (100.0 %) | 0.951 |
| command | 47 | 47 (100.0 %) | 47 (100.0 %) | 1.000 |
| behaviour | 54 | 53 (98.1 %) | 54 (100.0 %) | 0.991 |
| nonsense | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| **overall** | 404 | 394 (97.5 %) | 402 (99.5 %) | 0.985 |

Answers and behaviours read right: 30 of 30.

Waiting on later work (not counted): `make an instance` top three, `one on one` top three, `skyblock game` top three.

Misses:

- `how do rules work` (how-to): expected `guide:rules#where-rules-live`, got `guide:blocks-and-items#triggers`, `guide:templates-and-examples#rules`, `guide:scripting#scripts-on-the-triggers`
- `automatic updates` (setting): expected `setting:auto-update`, got `setting:plugins-look-for-updates`, `setting:auto-update`, `command:checkForUpdates`
- `tp to spawn` (slang): expected `rule:step:teleport`, got `example:example_trial_spawner`, `example:example_msm_natural_spawn`, `example:example_msm_firefly_jar`
- `how do I make a game` (how-to): expected `guide:creator#make-a-game`, got `guide:rules#games-teams-scores-timers-and-areas`, `guide:creator#make-a-game`, `guide:game-modes#make-a-game-in-a-few-questions`
- `how do I make a machine` (how-to): expected `guide:containers-and-machines#make-a-machine-in-the-creator`, got `guide:containers-and-machines#machine`, `guide:game-modes#generators`, `guide:containers-and-machines#make-a-machine-in-the-creator`
- `minecraft texture` (plain): expected `command:changeMinecraftTexture`, got `example:starter_resource_pack`, `example:starter_combined`, `command:changeMinecraftTexture`
- `change how dirt looks` (plain): expected `command:changeMinecraftTexture`, got `guide:pictures#change-a-minecraft-texture`, `command:changeMinecraftTexture`, `tile:looks`
- `add plugin` (setting): expected `guide:plugins#plugins`, got `command:exportPaperPlugin`, `guide:plugins#plugins`, `guide:search#plugins`
- `theme` (setting): expected `setting:looks`, got `example:build-battle`, `starter:build-battle`, `guide:looks#themes-from-plugins`
- `talk to someone then` (behaviour): expected `command:gameHubStory`, got `example:example_msm_story`, `command:gameHubStory`, `flow:adventure-map`

#### mc-26.4, names file, sample mod

| Class | Queries | First | Top three | MRR |
|---|---|---|---|---|
| plain | 105 | 102 (97.1 %) | 105 (100.0 %) | 0.983 |
| misspelt | 24 | 24 (100.0 %) | 24 (100.0 %) | 1.000 |
| american | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| slang | 38 | 37 (97.4 %) | 37 (97.4 %) | 0.977 |
| how-to | 47 | 44 (93.6 %) | 46 (97.9 %) | 0.959 |
| id | 20 | 20 (100.0 %) | 20 (100.0 %) | 1.000 |
| mine | 22 | 22 (100.0 %) | 22 (100.0 %) | 1.000 |
| setting | 34 | 31 (91.2 %) | 34 (100.0 %) | 0.951 |
| command | 47 | 47 (100.0 %) | 47 (100.0 %) | 1.000 |
| behaviour | 54 | 53 (98.1 %) | 54 (100.0 %) | 0.991 |
| nonsense | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| **overall** | 427 | 416 (97.4 %) | 425 (99.5 %) | 0.984 |

Answers and behaviours read right: 30 of 30.

Waiting on later work (not counted): `make an instance` top three, `one on one` top three, `skyblock game` top three.

Misses:

- `how do rules work` (how-to): expected `guide:rules#where-rules-live`, got `guide:blocks-and-items#triggers`, `guide:templates-and-examples#rules`, `guide:scripting#scripts-on-the-triggers`
- `automatic updates` (setting): expected `setting:auto-update`, got `setting:plugins-look-for-updates`, `setting:auto-update`, `command:checkForUpdates`
- `tp to spawn` (slang): expected `rule:step:teleport`, got `example:example_trial_spawner`, `example:example_msm_natural_spawn`, `example:example_msm_firefly_jar`
- `how do I make a game` (how-to): expected `guide:creator#make-a-game`, got `guide:rules#games-teams-scores-timers-and-areas`, `guide:creator#make-a-game`, `guide:game-modes#make-a-game-in-a-few-questions`
- `how do I make a machine` (how-to): expected `guide:containers-and-machines#make-a-machine-in-the-creator`, got `guide:containers-and-machines#machine`, `guide:game-modes#generators`, `guide:containers-and-machines#make-a-machine-in-the-creator`
- `minecraft texture` (plain): expected `command:changeMinecraftTexture`, got `example:starter_resource_pack`, `example:starter_combined`, `command:changeMinecraftTexture`
- `change how dirt looks` (plain): expected `command:changeMinecraftTexture`, got `guide:pictures#change-a-minecraft-texture`, `command:changeMinecraftTexture`, `tile:looks`
- `add plugin` (setting): expected `guide:plugins#plugins`, got `command:exportPaperPlugin`, `guide:plugins#plugins`, `guide:search#plugins`
- `theme` (setting): expected `setting:looks`, got `example:build-battle`, `starter:build-battle`, `guide:looks#themes-from-plugins`
- `talk to someone then` (behaviour): expected `command:gameHubStory`, got `example:example_msm_story`, `command:gameHubStory`, `flow:adventure-map`
- `and gate` (plain): expected `example:redstone_and_gate`, got `project:element:msm_sample_mod:maple_fence_gate`, `project:element:msm_sample_mod:maple_fence_gate_from_planks`, `example:redstone_and_gate`

#### mc-26.3, no names, empty mod

| Class | Queries | First | Top three | MRR |
|---|---|---|---|---|
| plain | 105 | 103 (98.1 %) | 105 (100.0 %) | 0.989 |
| misspelt | 24 | 24 (100.0 %) | 24 (100.0 %) | 1.000 |
| american | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| slang | 38 | 37 (97.4 %) | 37 (97.4 %) | 0.977 |
| how-to | 47 | 44 (93.6 %) | 46 (97.9 %) | 0.959 |
| id | 19 | 19 (100.0 %) | 19 (100.0 %) | 1.000 |
| setting | 34 | 31 (91.2 %) | 34 (100.0 %) | 0.951 |
| command | 47 | 47 (100.0 %) | 47 (100.0 %) | 1.000 |
| behaviour | 54 | 53 (98.1 %) | 54 (100.0 %) | 0.991 |
| nonsense | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| **overall** | 404 | 394 (97.5 %) | 402 (99.5 %) | 0.985 |

Answers and behaviours read right: 30 of 30.

Waiting on later work (not counted): `make an instance` top three, `one on one` top three, `skyblock game` top three.

Misses:

- `how do rules work` (how-to): expected `guide:rules#where-rules-live`, got `guide:blocks-and-items#triggers`, `guide:templates-and-examples#rules`, `guide:scripting#scripts-on-the-triggers`
- `automatic updates` (setting): expected `setting:auto-update`, got `setting:plugins-look-for-updates`, `setting:auto-update`, `command:checkForUpdates`
- `tp to spawn` (slang): expected `rule:step:teleport`, got `example:example_trial_spawner`, `example:example_msm_natural_spawn`, `example:example_msm_firefly_jar`
- `how do I make a game` (how-to): expected `guide:creator#make-a-game`, got `guide:rules#games-teams-scores-timers-and-areas`, `guide:creator#make-a-game`, `guide:game-modes#make-a-game-in-a-few-questions`
- `how do I make a machine` (how-to): expected `guide:containers-and-machines#make-a-machine-in-the-creator`, got `guide:containers-and-machines#machine`, `guide:game-modes#generators`, `guide:containers-and-machines#make-a-machine-in-the-creator`
- `minecraft texture` (plain): expected `command:changeMinecraftTexture`, got `example:starter_resource_pack`, `example:starter_combined`, `command:changeMinecraftTexture`
- `change how dirt looks` (plain): expected `command:changeMinecraftTexture`, got `guide:pictures#change-a-minecraft-texture`, `command:changeMinecraftTexture`, `tile:looks`
- `add plugin` (setting): expected `guide:plugins#plugins`, got `command:exportPaperPlugin`, `guide:plugins#plugins`, `guide:search#plugins`
- `theme` (setting): expected `setting:looks`, got `example:build-battle`, `starter:build-battle`, `guide:looks#themes-from-plugins`
- `talk to someone then` (behaviour): expected `command:gameHubStory`, got `example:example_msm_story`, `command:gameHubStory`, `flow:adventure-map`

#### mc-26.3, names file, sample mod

| Class | Queries | First | Top three | MRR |
|---|---|---|---|---|
| plain | 105 | 102 (97.1 %) | 105 (100.0 %) | 0.983 |
| misspelt | 24 | 24 (100.0 %) | 24 (100.0 %) | 1.000 |
| american | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| slang | 38 | 37 (97.4 %) | 37 (97.4 %) | 0.977 |
| how-to | 47 | 44 (93.6 %) | 46 (97.9 %) | 0.959 |
| id | 20 | 20 (100.0 %) | 20 (100.0 %) | 1.000 |
| mine | 22 | 22 (100.0 %) | 22 (100.0 %) | 1.000 |
| setting | 34 | 31 (91.2 %) | 34 (100.0 %) | 0.951 |
| command | 47 | 47 (100.0 %) | 47 (100.0 %) | 1.000 |
| behaviour | 54 | 53 (98.1 %) | 54 (100.0 %) | 0.991 |
| nonsense | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| **overall** | 427 | 416 (97.4 %) | 425 (99.5 %) | 0.984 |

Answers and behaviours read right: 30 of 30.

Waiting on later work (not counted): `make an instance` top three, `one on one` top three, `skyblock game` top three.

Misses:

- `how do rules work` (how-to): expected `guide:rules#where-rules-live`, got `guide:blocks-and-items#triggers`, `guide:templates-and-examples#rules`, `guide:scripting#scripts-on-the-triggers`
- `automatic updates` (setting): expected `setting:auto-update`, got `setting:plugins-look-for-updates`, `setting:auto-update`, `command:checkForUpdates`
- `tp to spawn` (slang): expected `rule:step:teleport`, got `example:example_trial_spawner`, `example:example_msm_natural_spawn`, `example:example_msm_firefly_jar`
- `how do I make a game` (how-to): expected `guide:creator#make-a-game`, got `guide:rules#games-teams-scores-timers-and-areas`, `guide:creator#make-a-game`, `guide:game-modes#make-a-game-in-a-few-questions`
- `how do I make a machine` (how-to): expected `guide:containers-and-machines#make-a-machine-in-the-creator`, got `guide:containers-and-machines#machine`, `guide:game-modes#generators`, `guide:containers-and-machines#make-a-machine-in-the-creator`
- `minecraft texture` (plain): expected `command:changeMinecraftTexture`, got `example:starter_resource_pack`, `example:starter_combined`, `command:changeMinecraftTexture`
- `change how dirt looks` (plain): expected `command:changeMinecraftTexture`, got `guide:pictures#change-a-minecraft-texture`, `command:changeMinecraftTexture`, `tile:looks`
- `add plugin` (setting): expected `guide:plugins#plugins`, got `command:exportPaperPlugin`, `guide:plugins#plugins`, `guide:search#plugins`
- `theme` (setting): expected `setting:looks`, got `example:build-battle`, `starter:build-battle`, `guide:looks#themes-from-plugins`
- `talk to someone then` (behaviour): expected `command:gameHubStory`, got `example:example_msm_story`, `command:gameHubStory`, `flow:adventure-map`
- `and gate` (plain): expected `example:redstone_and_gate`, got `project:element:msm_sample_mod:maple_fence_gate`, `project:element:msm_sample_mod:maple_fence_gate_from_planks`, `example:redstone_and_gate`

## At the World designer (B929, 2026-12-06)

Re-run at B929 with `GOLDEN_REPORT=<file> pnpm --filter @msm/app exec vitest run test/search/golden.test.ts` after eight queries for the World designer (ADR 0139 D10: `design a world`, `world designer`, `design my own world`, `bigger continents`, `more caves`, `no structures`, `taller world`, `make them my own files`) and the guide page `world-designer.md`. Before (this report's set as B949 left it, with the new guide page): 394 of 404 (97.5 %) first on an empty mod and 416 of 427 (97.4 %) with the sample mod, both targets. After: 402 of 412 (97.6 %) and 424 of 435 (97.5 %); all eight new queries first in every configuration, and the misses are the same ten (eleven with the sample mod). The tables below are the runner's output as written.

#### mc-26.4, no names, empty mod

| Class | Queries | First | Top three | MRR |
|---|---|---|---|---|
| plain | 112 | 110 (98.2 %) | 112 (100.0 %) | 0.990 |
| misspelt | 24 | 24 (100.0 %) | 24 (100.0 %) | 1.000 |
| american | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| slang | 38 | 37 (97.4 %) | 37 (97.4 %) | 0.977 |
| how-to | 48 | 45 (93.8 %) | 47 (97.9 %) | 0.960 |
| id | 19 | 19 (100.0 %) | 19 (100.0 %) | 1.000 |
| setting | 34 | 31 (91.2 %) | 34 (100.0 %) | 0.951 |
| command | 47 | 47 (100.0 %) | 47 (100.0 %) | 1.000 |
| behaviour | 54 | 53 (98.1 %) | 54 (100.0 %) | 0.991 |
| nonsense | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| **overall** | 412 | 402 (97.6 %) | 410 (99.5 %) | 0.985 |

Answers and behaviours read right: 30 of 30.

Waiting on later work (not counted): `make an instance` top three, `one on one` top three, `skyblock game` top three.

Misses:

- `how do rules work` (how-to): expected `guide:rules#where-rules-live`, got `guide:blocks-and-items#triggers`, `guide:templates-and-examples#rules`, `guide:scripting#scripts-on-the-triggers`
- `automatic updates` (setting): expected `setting:auto-update`, got `setting:plugins-look-for-updates`, `setting:auto-update`, `command:checkForUpdates`
- `tp to spawn` (slang): expected `rule:step:teleport`, got `example:example_trial_spawner`, `example:example_msm_natural_spawn`, `example:example_msm_firefly_jar`
- `how do I make a game` (how-to): expected `guide:creator#make-a-game`, got `guide:rules#games-teams-scores-timers-and-areas`, `guide:creator#make-a-game`, `guide:game-modes#make-a-game-in-a-few-questions`
- `how do I make a machine` (how-to): expected `guide:containers-and-machines#make-a-machine-in-the-creator`, got `guide:containers-and-machines#machine`, `guide:game-modes#generators`, `guide:containers-and-machines#make-a-machine-in-the-creator`
- `minecraft texture` (plain): expected `command:changeMinecraftTexture`, got `example:starter_resource_pack`, `example:starter_combined`, `command:changeMinecraftTexture`
- `change how dirt looks` (plain): expected `command:changeMinecraftTexture`, got `guide:pictures#change-a-minecraft-texture`, `command:changeMinecraftTexture`, `tile:looks`
- `add plugin` (setting): expected `guide:plugins#plugins`, got `command:exportPaperPlugin`, `guide:plugins#plugins`, `guide:search#plugins`
- `theme` (setting): expected `setting:looks`, got `example:build-battle`, `starter:build-battle`, `guide:looks#themes-from-plugins`
- `talk to someone then` (behaviour): expected `command:gameHubStory`, got `example:example_msm_story`, `command:gameHubStory`, `flow:adventure-map`

#### mc-26.4, names file, sample mod

| Class | Queries | First | Top three | MRR |
|---|---|---|---|---|
| plain | 112 | 109 (97.3 %) | 112 (100.0 %) | 0.984 |
| misspelt | 24 | 24 (100.0 %) | 24 (100.0 %) | 1.000 |
| american | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| slang | 38 | 37 (97.4 %) | 37 (97.4 %) | 0.977 |
| how-to | 48 | 45 (93.8 %) | 47 (97.9 %) | 0.960 |
| id | 20 | 20 (100.0 %) | 20 (100.0 %) | 1.000 |
| mine | 22 | 22 (100.0 %) | 22 (100.0 %) | 1.000 |
| setting | 34 | 31 (91.2 %) | 34 (100.0 %) | 0.951 |
| command | 47 | 47 (100.0 %) | 47 (100.0 %) | 1.000 |
| behaviour | 54 | 53 (98.1 %) | 54 (100.0 %) | 0.991 |
| nonsense | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| **overall** | 435 | 424 (97.5 %) | 433 (99.5 %) | 0.984 |

Answers and behaviours read right: 30 of 30.

Waiting on later work (not counted): `make an instance` top three, `one on one` top three, `skyblock game` top three.

Misses:

- `how do rules work` (how-to): expected `guide:rules#where-rules-live`, got `guide:blocks-and-items#triggers`, `guide:templates-and-examples#rules`, `guide:scripting#scripts-on-the-triggers`
- `automatic updates` (setting): expected `setting:auto-update`, got `setting:plugins-look-for-updates`, `setting:auto-update`, `command:checkForUpdates`
- `tp to spawn` (slang): expected `rule:step:teleport`, got `example:example_trial_spawner`, `example:example_msm_natural_spawn`, `example:example_msm_firefly_jar`
- `how do I make a game` (how-to): expected `guide:creator#make-a-game`, got `guide:rules#games-teams-scores-timers-and-areas`, `guide:creator#make-a-game`, `guide:game-modes#make-a-game-in-a-few-questions`
- `how do I make a machine` (how-to): expected `guide:containers-and-machines#make-a-machine-in-the-creator`, got `guide:containers-and-machines#machine`, `guide:game-modes#generators`, `guide:containers-and-machines#make-a-machine-in-the-creator`
- `minecraft texture` (plain): expected `command:changeMinecraftTexture`, got `example:starter_resource_pack`, `example:starter_combined`, `command:changeMinecraftTexture`
- `change how dirt looks` (plain): expected `command:changeMinecraftTexture`, got `guide:pictures#change-a-minecraft-texture`, `command:changeMinecraftTexture`, `tile:looks`
- `add plugin` (setting): expected `guide:plugins#plugins`, got `command:exportPaperPlugin`, `guide:plugins#plugins`, `guide:search#plugins`
- `theme` (setting): expected `setting:looks`, got `example:build-battle`, `starter:build-battle`, `guide:looks#themes-from-plugins`
- `talk to someone then` (behaviour): expected `command:gameHubStory`, got `example:example_msm_story`, `command:gameHubStory`, `flow:adventure-map`
- `and gate` (plain): expected `example:redstone_and_gate`, got `project:element:msm_sample_mod:maple_fence_gate`, `project:element:msm_sample_mod:maple_fence_gate_from_planks`, `example:redstone_and_gate`

#### mc-26.3, no names, empty mod

| Class | Queries | First | Top three | MRR |
|---|---|---|---|---|
| plain | 112 | 110 (98.2 %) | 112 (100.0 %) | 0.990 |
| misspelt | 24 | 24 (100.0 %) | 24 (100.0 %) | 1.000 |
| american | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| slang | 38 | 37 (97.4 %) | 37 (97.4 %) | 0.977 |
| how-to | 48 | 45 (93.8 %) | 47 (97.9 %) | 0.960 |
| id | 19 | 19 (100.0 %) | 19 (100.0 %) | 1.000 |
| setting | 34 | 31 (91.2 %) | 34 (100.0 %) | 0.951 |
| command | 47 | 47 (100.0 %) | 47 (100.0 %) | 1.000 |
| behaviour | 54 | 53 (98.1 %) | 54 (100.0 %) | 0.991 |
| nonsense | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| **overall** | 412 | 402 (97.6 %) | 410 (99.5 %) | 0.985 |

Answers and behaviours read right: 30 of 30.

Waiting on later work (not counted): `make an instance` top three, `one on one` top three, `skyblock game` top three.

Misses:

- `how do rules work` (how-to): expected `guide:rules#where-rules-live`, got `guide:blocks-and-items#triggers`, `guide:templates-and-examples#rules`, `guide:scripting#scripts-on-the-triggers`
- `automatic updates` (setting): expected `setting:auto-update`, got `setting:plugins-look-for-updates`, `setting:auto-update`, `command:checkForUpdates`
- `tp to spawn` (slang): expected `rule:step:teleport`, got `example:example_trial_spawner`, `example:example_msm_natural_spawn`, `example:example_msm_firefly_jar`
- `how do I make a game` (how-to): expected `guide:creator#make-a-game`, got `guide:rules#games-teams-scores-timers-and-areas`, `guide:creator#make-a-game`, `guide:game-modes#make-a-game-in-a-few-questions`
- `how do I make a machine` (how-to): expected `guide:containers-and-machines#make-a-machine-in-the-creator`, got `guide:containers-and-machines#machine`, `guide:game-modes#generators`, `guide:containers-and-machines#make-a-machine-in-the-creator`
- `minecraft texture` (plain): expected `command:changeMinecraftTexture`, got `example:starter_resource_pack`, `example:starter_combined`, `command:changeMinecraftTexture`
- `change how dirt looks` (plain): expected `command:changeMinecraftTexture`, got `guide:pictures#change-a-minecraft-texture`, `command:changeMinecraftTexture`, `tile:looks`
- `add plugin` (setting): expected `guide:plugins#plugins`, got `command:exportPaperPlugin`, `guide:plugins#plugins`, `guide:search#plugins`
- `theme` (setting): expected `setting:looks`, got `example:build-battle`, `starter:build-battle`, `guide:looks#themes-from-plugins`
- `talk to someone then` (behaviour): expected `command:gameHubStory`, got `example:example_msm_story`, `command:gameHubStory`, `flow:adventure-map`

#### mc-26.3, names file, sample mod

| Class | Queries | First | Top three | MRR |
|---|---|---|---|---|
| plain | 112 | 109 (97.3 %) | 112 (100.0 %) | 0.984 |
| misspelt | 24 | 24 (100.0 %) | 24 (100.0 %) | 1.000 |
| american | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| slang | 38 | 37 (97.4 %) | 37 (97.4 %) | 0.977 |
| how-to | 48 | 45 (93.8 %) | 47 (97.9 %) | 0.960 |
| id | 20 | 20 (100.0 %) | 20 (100.0 %) | 1.000 |
| mine | 22 | 22 (100.0 %) | 22 (100.0 %) | 1.000 |
| setting | 34 | 31 (91.2 %) | 34 (100.0 %) | 0.951 |
| command | 47 | 47 (100.0 %) | 47 (100.0 %) | 1.000 |
| behaviour | 54 | 53 (98.1 %) | 54 (100.0 %) | 0.991 |
| nonsense | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| **overall** | 435 | 424 (97.5 %) | 433 (99.5 %) | 0.984 |

Answers and behaviours read right: 30 of 30.

Waiting on later work (not counted): `make an instance` top three, `one on one` top three, `skyblock game` top three.

Misses:

- `how do rules work` (how-to): expected `guide:rules#where-rules-live`, got `guide:blocks-and-items#triggers`, `guide:templates-and-examples#rules`, `guide:scripting#scripts-on-the-triggers`
- `automatic updates` (setting): expected `setting:auto-update`, got `setting:plugins-look-for-updates`, `setting:auto-update`, `command:checkForUpdates`
- `tp to spawn` (slang): expected `rule:step:teleport`, got `example:example_trial_spawner`, `example:example_msm_natural_spawn`, `example:example_msm_firefly_jar`
- `how do I make a game` (how-to): expected `guide:creator#make-a-game`, got `guide:rules#games-teams-scores-timers-and-areas`, `guide:creator#make-a-game`, `guide:game-modes#make-a-game-in-a-few-questions`
- `how do I make a machine` (how-to): expected `guide:containers-and-machines#make-a-machine-in-the-creator`, got `guide:containers-and-machines#machine`, `guide:game-modes#generators`, `guide:containers-and-machines#make-a-machine-in-the-creator`
- `minecraft texture` (plain): expected `command:changeMinecraftTexture`, got `example:starter_resource_pack`, `example:starter_combined`, `command:changeMinecraftTexture`
- `change how dirt looks` (plain): expected `command:changeMinecraftTexture`, got `guide:pictures#change-a-minecraft-texture`, `command:changeMinecraftTexture`, `tile:looks`
- `add plugin` (setting): expected `guide:plugins#plugins`, got `command:exportPaperPlugin`, `guide:plugins#plugins`, `guide:search#plugins`
- `theme` (setting): expected `setting:looks`, got `example:build-battle`, `starter:build-battle`, `guide:looks#themes-from-plugins`
- `talk to someone then` (behaviour): expected `command:gameHubStory`, got `example:example_msm_story`, `command:gameHubStory`, `flow:adventure-map`
- `and gate` (plain): expected `example:redstone_and_gate`, got `project:element:msm_sample_mod:maple_fence_gate`, `project:element:msm_sample_mod:maple_fence_gate_from_planks`, `example:redstone_and_gate`

## At the 1.5.38 build (FX10, 2026-12-15)

Re-run at FX10 on `160eee6d` with `GOLDEN_REPORT=<scratch>/fx10-golden.md pnpm --filter @msm/app exec vitest run test/search/golden.test.ts` (10 of 10 tests passed in 62 s); the tables below are that file as written, with the headings one level down. Targets mc-26.3 and mc-26.4, the 26.4 release. The test runs four configurations: on each target, no names file with an empty mod, and the names file with `fixtures/sample-mod` (`CONFIGS` in `app/test/search/golden.test.ts`); as before, the names file moves no counted query, so each pair stands for both names settings.

The set has 670 queries (667 counted with the sample mod, 644 on an empty mod, where Mine has one; 3 waiting on later work), up from 438 at B929. Overall: 639 of 644 (99.2 %) first and 644 of 644 in the top three on an empty mod, 660 of 667 (99.0 %) first and 667 of 667 in the top three with the sample mod, the same on both targets (at B929: 402 of 412, 97.6 %, and 424 of 435, 97.5 %).

### Bars

85 % first and 95 % in the top three overall; at least 75 % first and 85 % in the top three in each class; 100 % for ids, commands and nonsense. **All met in all four configurations.** The lowest class is setting at 40 of 43 (93.0 %) first and 100 % in the top three; ids, commands and nonsense are 100 % everywhere; answers and behaviours read right 30 of 30.

### What still misses

Every miss is in the top three (second or third). On an empty mod, five, on both targets:

- `automatic updates`, `add plugin`, `theme` and `talk to someone then`: the same as at B929.
- `an animal you can ride` (behaviour): new since B929, where it was first; `tile:pet` now comes before `flow:mount`. Not looked into here (search ranking is out of this brief's scope).

With the sample mod, those five and two more: `minecraft texture` (as at B929, on the sample mod only now) and `and gate` (as at B929; the sample mod's fence gates come first).

No longer missed since B929: `how do rules work`, `tp to spawn`, `how do I make a game`, `how do I make a machine`, `change how dirt looks`, and `minecraft texture` on an empty mod. The three queries waiting on later work (`make an instance`, `one on one`, `skyblock game`) are in the top three, as at B929.

### Queries added since B929

From `git log 3a62db4e..160eee6d -- app/test/search/golden-queries.json`, by brief (232 added, none removed; three changed):

| Brief | Added | Queries |
|---|---|---|
| B1016 (the client batch) | 22 | `custom gui`, `give my crate its own gui`, `furnace with two inputs`, `byproduct`, `crusher with a byproduct`, `msm:screen`, `screen studio`, `try my screen`, `item on a pedestal`, `pedistal`, `chest lid that opens`, `mob holding a sword`, `skeleton bow pose`, `mob with different models`, `particles in hand`, `particles on a mob`, `thrown item trail`, `fog under the liquid`, `fog color for my fluid`, `portal swirl`, `change how the mob looks`, `play the block animation` |
| B1043 (World designer part 2) | 17 | `design the nether`, `mcsupermods nether`, `more open nether`, `lava sea`, `taller nether roof`, `nether rock`, `nether biome size`, `nether biomes in my world type`, `nether of my world type`, `design the end`, `outer end islands`, `outer end biomes`, `crimson isles`, `carved caves side cut`, `open my hand-made world type in the world designer`, `world type at the nearest preset`, `design your own world` |
| B1062b (UI polish) | 4 | `size of everything`, `bigger`, `smaller`, `normal size` |
| B1087 (redstone part 2) | 7 | `flying machine`, `slime door`, `push limit`, `twelve and no more`, `quasi connectivity`, `powered from above`, `slime block`; `and gate` changed |
| B1107 (Rules on Paper) | 4 | `rules on paper`, `paper rules`, `server rules`, `rules without mods` |
| B1131 (Copy a building) | 14 | `copy a building` (two modes), `copy building`, `copy a bilding`, `litematica`, `worldedit`, `mcedit`, `import a build`, `copy from my world`, `paste build`, `voxel`, `photo of a building`, `put it in my world`, `convert a world` |
| B1149 (Convert a world) | 13 | `convert a world`, `convert world`, `java to bedrock`, `bedrock to java`, `world converter`, `mcworld`, `chunker`, `downgrade world`, `upgrade world`, `old world`, `put my world on bedrock`, `convert a wrold`, `mcstructure` |
| B1177 (Try it follow-ups) | 27 | `light`, `night`, `dark`, `sounds`, `footsteps`, `portal travel`, `go through my portal`, `my nether`, `chest contents`, `where I stood`, `animated texture`, `hd texture`, `grow a tree`, `mob health`, `hit a mob`, `mob chases`, `crafting`, `smelting`, `furnace`, `machine works`, `armour slots`, `off hand`, `software drawing`, `graphics card`, `webgl`, `sprint`, `swim` |
| B1187 (redstone follow-ups) | 10 | `item frame`, `turn item frame`, `glow item frame`, `sculk sensor`, `vibration`, `frequency`, `calibrated sculk sensor`, `amethyst resonance`, `footsteps sculk`, `sneak sculk` |
| B1204 (Plain everywhere) | 4 | `wolf sounds`, `wolf bark`, `add a block by name`, `every setting` |
| B1216 (Minecraft 26.4) | 6 | `dispense behaviour`, `dispense behavior`, `dispenser places block`, `what a dispenser does`, `minecraft 26.4`, `update my mod`; `how do I test my mod` changed |
| B1231 (Change anything in Minecraft) | 14 | `change how stone looks`, `change minecraft's words`, `change a minecraft recipe`, `change a minecraft sound`, `change a vanilla loot table`, `change the splash text`, `remove a vanilla recipe`, `put minecraft's back`, `take a recipe out of the game`, `translate minecraft into pirate`, `override vanilla`, `chnage a minecraft sound`, `change something in minecraft`, `start from something in minecraft` |
| B1315 (Export to Bedrock) | 20 | `export for bedrock`, `export to bedrock`, `bedrock edition`, `bedrock add-on`, `mcaddon`, `mcpack`, `resource pack for bedrock`, `windows 10 edition`, `xbox`, `playstation`, `tablet`, `pocket edition`, `mod for xbox`, `bedrok addon`, `make it work on bedrock`, `will my mod work on bedrock`, `play my mod on my phone`, `on bedrock tab`, `bedrock uuid`, `bedrock version number` |
| B1254 (Bring in a pack or mod) | 15 | `import a data pack`, `open a resource pack`, `edit a mod`, `change a mod's texture`, `download a data pack`, `find a data pack on modrinth`, `improt a data pack`, `import zip`, `mod overview`, `what runs every tick in my mod`, `mixins`, `download from modrinth`, `what my mod adds and changes`, `what code does this mod change`, `how do I change a mod without changing it` |
| B1268 (Publish to Modrinth) | 13 | `publish my mod`, `upload to modrinth`, `upload my mod`, `new version on modrinth`, `put my mod on modrinth`, `make a modrinth project`, `update my mod on modrinth`, `modrinth gallery`, `publsh to modrinth`, `modrinth token`, `personal access token`, `how do I publish to modrinth`, `what will be sent to modrinth` |
| B1283 (Project history) | 12 | `undo yesterday`, `go back to before`, `restore my mod`, `older version of my mod`, `roll back my mod`, `version history`, `save a point`, `compare with yesterday`, `changes since yesterday`, `history too big`, `turn off history`, `git commits of my mod` |
| B1295 (Will it slow the game?) | 10 | `lag`, `laggy data pack`, `is my data pack slow`, `my mod lags`, `data pack performance`, `measure lag`, `server tps`, `heavy functions`, `will it slow the game`, `benchmark my functions` |
| B1257 (CurseForge) | 2 | `curseforge key`, `curseforge api` |
| B1346 (approved reserves) | 13 | `import a modpack`, `mrpack`, `bring in a modpack`, `modrinth modpack`, `kept files modpack`, `import a bedrock pack`, `import mcpack`, `bedrock pack pictures`, `changed copy`, `change a mod's jar`, `put the original back`, `java project 26.4`, `eject without geckolib` |
| B1355 (deterministic search tests) | 0 | `change a mod's jar` changed |
| B1360 (follow-ups 2) | 5 | `test in minecraft changed copy`, `reload changed copy`, `changed copy from modrinth`, `modpack fabric loader`, `modpack loader version` |

### The tables

#### mc-26.4, no names, empty mod

| Class | Queries | First | Top three | MRR |
|---|---|---|---|---|
| plain | 249 | 249 (100.0 %) | 249 (100.0 %) | 1.000 |
| misspelt | 31 | 31 (100.0 %) | 31 (100.0 %) | 1.000 |
| american | 20 | 20 (100.0 %) | 20 (100.0 %) | 1.000 |
| slang | 51 | 51 (100.0 %) | 51 (100.0 %) | 1.000 |
| how-to | 76 | 76 (100.0 %) | 76 (100.0 %) | 1.000 |
| id | 20 | 20 (100.0 %) | 20 (100.0 %) | 1.000 |
| mine | 1 | 1 (100.0 %) | 1 (100.0 %) | 1.000 |
| setting | 43 | 40 (93.0 %) | 43 (100.0 %) | 0.961 |
| command | 68 | 68 (100.0 %) | 68 (100.0 %) | 1.000 |
| behaviour | 67 | 65 (97.0 %) | 67 (100.0 %) | 0.985 |
| nonsense | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| **overall** | 644 | 639 (99.2 %) | 644 (100.0 %) | 0.996 |

Answers and behaviours read right: 30 of 30.

Waiting on later work (not counted): `make an instance` top three, `one on one` top three, `skyblock game` top three.

Misses:

- `automatic updates` (setting): expected `setting:auto-update`, got `setting:plugins-look-for-updates`, `setting:auto-update`, `command:checkForUpdates`
- `an animal you can ride` (behaviour): expected `flow:mount`, got `tile:pet`, `flow:mount`, `entry:msm.library:dragon`
- `add plugin` (setting): expected `guide:plugins#plugins`, got `command:exportPaperPlugin`, `guide:plugins#plugins`, `guide:search#plugins`
- `theme` (setting): expected `setting:looks`, got `example:build-battle`, `starter:build-battle`, `guide:looks#themes-from-plugins`
- `talk to someone then` (behaviour): expected `command:gameHubStory`, got `example:example_msm_story`, `command:gameHubStory`, `flow:adventure-map`

#### mc-26.4, names file, sample mod

| Class | Queries | First | Top three | MRR |
|---|---|---|---|---|
| plain | 249 | 247 (99.2 %) | 249 (100.0 %) | 0.995 |
| misspelt | 31 | 31 (100.0 %) | 31 (100.0 %) | 1.000 |
| american | 20 | 20 (100.0 %) | 20 (100.0 %) | 1.000 |
| slang | 51 | 51 (100.0 %) | 51 (100.0 %) | 1.000 |
| how-to | 76 | 76 (100.0 %) | 76 (100.0 %) | 1.000 |
| id | 21 | 21 (100.0 %) | 21 (100.0 %) | 1.000 |
| mine | 23 | 23 (100.0 %) | 23 (100.0 %) | 1.000 |
| setting | 43 | 40 (93.0 %) | 43 (100.0 %) | 0.961 |
| command | 68 | 68 (100.0 %) | 68 (100.0 %) | 1.000 |
| behaviour | 67 | 65 (97.0 %) | 67 (100.0 %) | 0.985 |
| nonsense | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| **overall** | 667 | 660 (99.0 %) | 667 (100.0 %) | 0.994 |

Answers and behaviours read right: 30 of 30.

Waiting on later work (not counted): `make an instance` top three, `one on one` top three, `skyblock game` top three.

Misses:

- `automatic updates` (setting): expected `setting:auto-update`, got `setting:plugins-look-for-updates`, `setting:auto-update`, `command:checkForUpdates`
- `an animal you can ride` (behaviour): expected `flow:mount`, got `tile:pet`, `flow:mount`, `entry:msm.library:dragon`
- `minecraft texture` (plain): expected `command:changeMinecraftTexture`, got `example:starter_resource_pack`, `example:starter_combined`, `command:changeMinecraftTexture`
- `add plugin` (setting): expected `guide:plugins#plugins`, got `command:exportPaperPlugin`, `guide:plugins#plugins`, `guide:search#plugins`
- `theme` (setting): expected `setting:looks`, got `example:build-battle`, `starter:build-battle`, `guide:looks#themes-from-plugins`
- `talk to someone then` (behaviour): expected `command:gameHubStory`, got `example:example_msm_story`, `command:gameHubStory`, `flow:adventure-map`
- `and gate` (plain): expected `example:redstone_and_gate`, got `project:element:msm_sample_mod:maple_fence_gate`, `project:element:msm_sample_mod:maple_fence_gate_from_planks`, `example:redstone_and_gate`

#### mc-26.3, no names, empty mod

| Class | Queries | First | Top three | MRR |
|---|---|---|---|---|
| plain | 249 | 249 (100.0 %) | 249 (100.0 %) | 1.000 |
| misspelt | 31 | 31 (100.0 %) | 31 (100.0 %) | 1.000 |
| american | 20 | 20 (100.0 %) | 20 (100.0 %) | 1.000 |
| slang | 51 | 51 (100.0 %) | 51 (100.0 %) | 1.000 |
| how-to | 76 | 76 (100.0 %) | 76 (100.0 %) | 1.000 |
| id | 20 | 20 (100.0 %) | 20 (100.0 %) | 1.000 |
| mine | 1 | 1 (100.0 %) | 1 (100.0 %) | 1.000 |
| setting | 43 | 40 (93.0 %) | 43 (100.0 %) | 0.961 |
| command | 68 | 68 (100.0 %) | 68 (100.0 %) | 1.000 |
| behaviour | 67 | 65 (97.0 %) | 67 (100.0 %) | 0.985 |
| nonsense | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| **overall** | 644 | 639 (99.2 %) | 644 (100.0 %) | 0.996 |

Answers and behaviours read right: 30 of 30.

Waiting on later work (not counted): `make an instance` top three, `one on one` top three, `skyblock game` top three.

Misses:

- `automatic updates` (setting): expected `setting:auto-update`, got `setting:plugins-look-for-updates`, `setting:auto-update`, `command:checkForUpdates`
- `an animal you can ride` (behaviour): expected `flow:mount`, got `tile:pet`, `flow:mount`, `entry:msm.library:dragon`
- `add plugin` (setting): expected `guide:plugins#plugins`, got `command:exportPaperPlugin`, `guide:plugins#plugins`, `guide:search#plugins`
- `theme` (setting): expected `setting:looks`, got `example:build-battle`, `starter:build-battle`, `guide:looks#themes-from-plugins`
- `talk to someone then` (behaviour): expected `command:gameHubStory`, got `example:example_msm_story`, `command:gameHubStory`, `flow:adventure-map`

#### mc-26.3, names file, sample mod

| Class | Queries | First | Top three | MRR |
|---|---|---|---|---|
| plain | 249 | 247 (99.2 %) | 249 (100.0 %) | 0.995 |
| misspelt | 31 | 31 (100.0 %) | 31 (100.0 %) | 1.000 |
| american | 20 | 20 (100.0 %) | 20 (100.0 %) | 1.000 |
| slang | 51 | 51 (100.0 %) | 51 (100.0 %) | 1.000 |
| how-to | 76 | 76 (100.0 %) | 76 (100.0 %) | 1.000 |
| id | 21 | 21 (100.0 %) | 21 (100.0 %) | 1.000 |
| mine | 23 | 23 (100.0 %) | 23 (100.0 %) | 1.000 |
| setting | 43 | 40 (93.0 %) | 43 (100.0 %) | 0.961 |
| command | 68 | 68 (100.0 %) | 68 (100.0 %) | 1.000 |
| behaviour | 67 | 65 (97.0 %) | 67 (100.0 %) | 0.985 |
| nonsense | 18 | 18 (100.0 %) | 18 (100.0 %) | 1.000 |
| **overall** | 667 | 660 (99.0 %) | 667 (100.0 %) | 0.994 |

Answers and behaviours read right: 30 of 30.

Waiting on later work (not counted): `make an instance` top three, `one on one` top three, `skyblock game` top three.

Misses:

- `automatic updates` (setting): expected `setting:auto-update`, got `setting:plugins-look-for-updates`, `setting:auto-update`, `command:checkForUpdates`
- `an animal you can ride` (behaviour): expected `flow:mount`, got `tile:pet`, `flow:mount`, `entry:msm.library:dragon`
- `minecraft texture` (plain): expected `command:changeMinecraftTexture`, got `example:starter_resource_pack`, `example:starter_combined`, `command:changeMinecraftTexture`
- `add plugin` (setting): expected `guide:plugins#plugins`, got `command:exportPaperPlugin`, `guide:plugins#plugins`, `guide:search#plugins`
- `theme` (setting): expected `setting:looks`, got `example:build-battle`, `starter:build-battle`, `guide:looks#themes-from-plugins`
- `talk to someone then` (behaviour): expected `command:gameHubStory`, got `example:example_msm_story`, `command:gameHubStory`, `flow:adventure-map`
- `and gate` (plain): expected `example:redstone_and_gate`, got `project:element:msm_sample_mod:maple_fence_gate`, `project:element:msm_sample_mod:maple_fence_gate_from_planks`, `example:redstone_and_gate`
