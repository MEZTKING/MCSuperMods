# B1398: the games' data forms on a 1.21.11 server

Brief B1398 of the older versions plan (ADR 0158; ADR 0132 for the games and `TargetFacts.dataForms`). Measured on 2026-12-16 on this cloud machine. The decisions are in `packages/targets/mc-1.21.11/src/target.ts` (`dataForms`) and its `CHANGES.md`; nothing here is built, linted or shipped. Only MSM's own packs and the server's console lines are kept: no vanilla file.

## What was run

- **A vanilla 1.21.11 dedicated server** (`server.jar`, SHA-1 `64bb6d763bed0a9f1d632ec347938594144943ed`, equal to the version manifest's; the jar B1394 fetched), JDK 21, a flat world, offline mode, one fresh world per run.
- **The forms as data pack files** (`spike-src/make_pack.mjs`): each form filled as the games fill it, in an advancement (rewards: a function that says `B1398 FIRED <name>` and revokes the advancement, so it can fire again), a predicate, a loot table of type `minecraft:command` and two dialogs. `spike-src/forms-1.21.11.json` are the candidates in 1.21.11's shapes (read from the target's converters in `src/formats/` and its gated vanilla-mcdoc); `spike-src/forms-26.x.json` are 26.3's and 26.4's forms as they are, for the contrast.
- **Two stand-in players**, Ann and Ben (`spike-src/run.mjs`): mineflayer 4.39.1 bots (a scratch install, not a dependency of the repository; 1.21.11 is in its tested versions) joined over the game's own protocol, so every hit, use and drink went through the server's own handlers. The server was driven over stdin; arrows were summoned with an owner and a downward motion.
- **The sample community games** (`spike-src/loadcheck.mjs`): the 19 sample games' vanilla data packs exported for 1.21.11 by `packages/exporters/test/sample-community-games.golden.test.ts` (dumped once from the test, not kept), all in one world.

## Results

`results/server-1.21.11-forms.json` (1.21.11's shapes) and `results/server-1.21.11-26x-forms.json` (26.x's) hold each scenario's console lines between `MARK` lines; `results/sample-community-games-packs-1.21.11.log` the packs' start.

| Scenario | 1.21.11's shapes | 26.x's shapes on 1.21.11 |
|---|---|---|
| Load | no error | the predicate and six of the nine advancements refused ("No key condition", "Not a json array", `#minecraft:is_projectile` "Not a valid resource location") |
| A: Ann kills a zombie by hand | `kill_zombie`, `knifed` | nothing (not loaded) |
| B: Ann's arrow kills a zombie | `kill_zombie`, `shot` | nothing |
| C: Ann kills Ben | `kill_player` | `found` as Ben (the team test ignored) |
| D: Ben, on no team, hits Ann | nothing | `found` (the team test ignored) |
| D: Ben, on the seekers' team, hits Ann; then his arrow | `found`, `found` | `found`, `found` |
| E: Ann drinks plain milk; then milk with `{msm_heart:1b}` | nothing; `eat_heart` | nothing; `eat_heart` |
| F: the guard without and with the root advancement | no; yes | the predicate not loaded |
| G: Ann uses an interaction tagged `msm.anna` without the guard; with it; one tagged `msm.bob` | nothing; `story/talk`; nothing | nothing |
| H: Ann in the box with the guard; without it; outside with it | `story/tower` (each second, as revoked); nothing; nothing | nothing |
| I: the head loot table run as Ann and as Ben | each player's own head (`minecraft:profile` with the name and id) | a head with no owner (`modifier` ignored) |
| J: `dialog show` of the menu and the vote | "Displayed dialog to Ann", the `show_dialog` packet | the same (the dialog parts are 26.x's) |

The 19 sample community games' data packs (1.21.11) load together with no error.

## What this decides

- Every form of 26.x has a 1.21.11 form: none is left out. 1.21.11's shapes are a condition keyed by `condition`, an advancement criterion's entity test a list of conditions, entity predicates by field (`type`, `type_specific` with `type: minecraft:player`, `nbt`, `location`), `team` in a damage source's `source_entity`, and a loot entry's `functions` keyed by `function`. The four dialog parts are 26.x's.
- A single condition where 1.21.11 wants a list is read as an old entity predicate with no fields, which matches every entity; and `minecraft:team` in `source_entity` is ignored, so a hurt by anyone fires. Neither fails to load: the forms must be 1.21.11's own.
- The projectile tag: 1.21.11 reads `minecraft:is_projectile` and refuses `#minecraft:is_projectile`. In the current formats every lowered file is in before the target's `convertLowered`, a bare id is a damage kind, which the converter refuses on 1.21.11; so the target's form keeps the `#` and the conversion gives the game the measured bare tag (`packages/targets/mc-1.21.11/test/target.test.ts` pins both). Every other 1.21.11 form comes through `convertLowered` unchanged.
- Found on the way: `convertLowered` converts a criterion's `damage.type` but not `damage.source_entity` or `damage.direct_entity`, so a 26.x sub-predicate map there would reach a 1.21.11 game unconverted (a follow-up for the converters; the games' form is 1.21.11's own, so it is not affected).
- The console's `No key layers in MapLike[{}]` comes from the flat world's empty generator settings and is printed with or without any pack.
