/**
 * The Game and map Studio topic (game studio plan, B738; ADR 0132): where the Studio opens, its
 * tabs, the catalogue and Make this, one game per mod unless a main lobby lists them (batch 3,
 * B893), the kinds `msm:game`, `msm:kit`, `msm:story` and `msm:main_lobby` with their Studios,
 * the thirty mechanics, testing and sharing (Play with friends, Export as a data pack only when
 * the game needs no mod, Export as a Paper plugin with what it refuses and its rules, ADR 0134,
 * B791, ADR 0144), the eighteen types, Rules 4 for games and Script API 1.8.
 * The six older games kinds, the game flows and Play my game are the games topic (`games.ts`).
 *
 * The app's truth test (`app/test/ai-prompt-truth.game-studio.test.ts`) pins the kinds both ways
 * against the games plugin, the types against the library's game starters, the mechanics, fields
 * and values against `games.mcdoc`, the Rules ids against the catalogue, the type count against
 * the catalogue's list, every quoted label against the source of the component that shows it
 * and the Paper problem codes against the exporter's `ExportProblemCodes`.
 */
import { andList, quoted } from './core';

/** The kinds the Game and map Studio adds to the games plugin (ADR 0132 D1, D3, D4). */
export const GAME_STUDIO_PROMPT_KINDS = Object.freeze([
  'msm:game',
  'msm:kit',
  'msm:story',
  'msm:main_lobby',
]);

/** The game types with a starter, by starter id and title (`ProjectStarter.game`). */
export const GAME_STUDIO_PROMPT_TYPES = Object.freeze({
  lifesteal: 'Lifesteal',
  manhunt: 'Manhunt',
  'bed-wars': 'Bed Wars-style',
  spleef: 'Spleef',
  'sky-battles': 'Sky battles',
  'survival-games': 'Survival games',
  uhc: 'UHC',
  'tnt-run': 'TNT run',
  parkour: 'Parkour',
  'murder-mystery': 'Murder mystery',
  'hide-and-seek': 'Hide and seek',
  'build-battle': 'Build battle',
  duels: 'Duels',
  skyblock: 'Skyblock',
  'one-block': 'One block',
  prison: 'Prison',
  'capture-the-flag': 'Capture the flag',
  'king-of-the-hill': 'King of the hill',
});

/** How many game types the catalogue lists (`GAME_TYPES` of `catalogue-model.ts`). */
export const GAME_STUDIO_PROMPT_TYPE_COUNT = 18;

/**
 * The mechanics of `msm:game`, in the schema's order: `MechanicType`, then batch 2's
 * `MoreMechanicType` (B741; joined by B749), then batch 3's `Batch3MechanicType` of
 * `games.mcdoc` (B881; joined by B893).
 */
export const GAME_STUDIO_PROMPT_MECHANICS = Object.freeze([
  'hearts',
  'tracker',
  'head_start',
  'elimination',
  'fall_out',
  'floor',
  'team_base',
  'generators',
  'shop',
  'border',
  'kit_on',
  'start_spots',
  'loot_refill',
  'grace',
  'healing',
  'vanishing_floor',
  'checkpoints',
  'secret_roles',
  'disguise',
  'plots',
  'themes',
  'voting',
  'flag',
  'hill',
  'series',
  'kit_choice',
  'mines',
  'selling',
  'ranks',
  'own_islands',
]);

/** The Rules entries of Rules 4 for games (B729) the paragraphs explain. */
export const GAME_STUDIO_PROMPT_RULES = Object.freeze([
  'player_died',
  'game_started',
  'game_ended',
  'give_kit',
  'only_one_left',
]);

/**
 * The problem codes of the Paper plugin exporter (`ExportProblemCodes` of `@msm/exporters`,
 * ADR 0134 D4, B791; ADR 0144 A5, B1107) the testing paragraph quotes: what it refuses, test
 * versions, the rules that run and a rule left out.
 */
export const GAME_STUDIO_PROMPT_PAPER_CODES = Object.freeze([
  'export.paper.fabric-only',
  'export.no-paper-target',
  'export.paper.rules-run',
  'export.paper.rule-needs-mod',
]);

/** Every label the paragraphs quote, as the app shows it. */
export const GAME_STUDIO_PROMPT_LABELS = Object.freeze({
  studio: 'Game and map Studio',
  moreEntry: 'Make a game or map…',
  homeRow: 'Games and maps',
  tabs: Object.freeze([
    'Game',
    'Teams and players',
    'Timers and scores',
    'Areas',
    'Command blocks',
    'Map',
    'Story',
    'Lobby',
    'Test and share',
  ]),
  catalogue: 'Pick a game type',
  makeThis: 'Make this',
  emptyGame: 'Start from an empty game',
  addHere: 'Add it to this mod',
  newMod: 'Start a new mod',
  intoGame: 'Turn this into a game',
  makeMainLobby: 'Make a main lobby',
  mainLobbyStudio: 'Main lobby Studio',
  commandBlocks: Object.freeze(['Make a chain', 'Turn into a function', 'Give me this block']),
  rounds: 'Players and rounds',
  addSomething: 'Add something to this game',
  roundView: 'A round, played as you edit',
  madeOf: 'What it is made of',
  withoutMods: 'Plays without mods',
  needsMod: 'Needs MSM’s mod',
  kitStudio: 'Kit Studio',
  storyStudio: 'Story Studio',
  playFromHere: 'Play from here',
  share: Object.freeze([
    'Try it',
    'Watch a round',
    'Play my game',
    'Play with friends',
    'Export as a data pack',
    'Export as a map',
    'Add to a modpack',
  ]),
  paper: 'Export as a Paper plugin',
} as const);

const L = GAME_STUDIO_PROMPT_LABELS;
const T = GAME_STUDIO_PROMPT_TYPES;
const types = andList(Object.entries(T).map(([id, title]) => `${title} (${id})`));
const [tryIt, watch, playGame, friends, dataPack, map, modpack] = L.share;
const [fabricOnly, noPaper, rulesRun, ruleNeedsMod] = GAME_STUDIO_PROMPT_PAPER_CODES;
const [chain, toFunction, give] = L.commandBlocks;
/** Batch 3's mechanics with the types that use them. */
const BATCH_3_USES: Readonly<Record<string, string>> = {
  hill: 'Capture the flag, King of the hill',
  kit_choice: 'Duels',
  ranks: 'Prison',
  own_islands: 'Skyblock: an island each',
};
const mechanics = GAME_STUDIO_PROMPT_MECHANICS.map(
  (m) => `"${m}"${BATCH_3_USES[m] === undefined ? '' : ` (${BATCH_3_USES[m]})`}`,
).join(', ');

export const GAME_STUDIO = `- The ${L.studio} holds a whole game. It opens from More > "${L.moreEntry}", Home's "${L.homeRow}", the palette and a game's row. Tabs ${quoted(L.tabs)}: a list tab shows the mod's things beside a Studio; "Map" is a checklist; "Command blocks" shows the mod's command block chains, with "${chain}", "${toFunction}" and "${give}" (only an operator in creative places one); "Lobby" has team areas, ready by /trigger, a board and "${L.makeMainLobby}". With no game the "Game" tab is the catalogue, "${L.catalogue}", ${GAME_STUDIO_PROMPT_TYPE_COUNT} types, each a starter making a vanilla data pack game (game_name and a few answers): ${types}. "${L.makeThis}" asks the name ("Try it" plays the example); a mod holds one game ("games.too-many-games") unless a main lobby lists them, so with a game already it asks "${L.addHere}" (adds a main lobby) or "${L.newMod}"; a row above the tabs picks the game. "${L.emptyGame}" makes a bare game, "${L.intoGame}" one from a world setup. You make a type with add_starter.
- "msm:game": type, name, players { min, max }, round { kind "endless" or "rounds", start, countdown, length, play_area, win (such as "last_standing", "role_dies", "timer_ends", "first_to_finish", "most_points"), after "lobby", "stay" or "next_round" }, lobby { spawn, area, teams, team_areas, ready, board }, roles, mechanics (each with a type: ${mechanics}), behind (set from the main lobby), keeps (what a round may leave changed, such as "border"; the rest is put back). "msm:kit": name, items, armour, off_hand, effects, clear_first. "msm:story": name, tab, start "first_join", "game_start" or "command", people, steps { id, title, after, hidden, when (type "enters_area", "talks_to", "has_item", "defeats", "finishes_step" or "given"), does (type "say", "dialog", "give", "teleport", "run_function", "loot" and more) }; each step is an advancement. "msm:main_lobby" (one per mod) lists 2 to 12 games { game, icon, pad }, choose "walk" (pads), "menu", "vote" or "in_order", after_round "back_here" or "next_in_order"; one game plays at a time, the others wait; the "${L.mainLobbyStudio}" plays a visit live. Read kind_schema before writing these. The Game Studio has a part per mechanic, then "${L.rounds}" and "${L.addSomething}"; its live view "${L.roundView}" plays a round of practice players after each edit, and "${L.madeOf}" says "${L.withoutMods}" or "${L.needsMod}". The "${L.kitStudio}" draws the kit on a player; the "${L.storyStudio}" charts the steps and "${L.playFromHere}" starts it in Try it.
- Testing and sharing a game ("${L.tabs[8]}"): "${tryIt}", "${watch}" (a round in Try it with practice players), "${playGame}", "${friends}", "${dataPack}" (only while the game needs no mod), "${map}", "${modpack}" and "${L.paper}" (one jar for Paper servers, no mods; "${fabricOnly}" refuses blocks, items, mobs and other mod-only things, "${noPaper}" a version without Paper; rules run there, "${rulesRun}", but one needing the mod is left out with a warning, "${ruleNeedsMod}"). Rules for games: "player_died" has the killer as an actor, "game_started" and "game_ended" take the project's game, "give_kit", the hearts steps and "only_one_left" use its kits and game. Script API 1.8 adds EntityDeathEvent.killer (a knock into the void counts). Limits: a mine is at most 32 by 32 by 32 blocks; two games never play at once in one world; adventure mode does not stop thrown things (pearls, snowballs); time kept out counts only while the server runs; disguises, displays, dialogs and a command block's output show only in Minecraft, and Try it powers a command block only from next to it; you cannot press the Studio's buttons, so name them for the user.`;
