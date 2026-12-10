/**
 * The Try it topic (B402; made true by B682, F8 d): what the in-app preview can and cannot show,
 * so the helper never calls it a proof. Its commands and functions are B606's: the chat box runs
 * the game's own commands and the project's functions, and an event's run_function runs its
 * function (B613). Every list and number is a constant the app's truth test (B683) pins to
 * `@msm/sim` and the Try it view.
 */
import { countWord, list, quoted } from './core';

/** The area's size in blocks (`AREA_SIZE_X`, `AREA_SIZE_Z`, `AREA_SIZE_Y` of `@msm/sim`). */
export const TRY_IT_PROMPT_AREA = Object.freeze({ x: 48, z: 48, y: 32 });

/** The grounds' labels, in the picker's order (`GROUND_CHOICES` of the Try it view). */
export const TRY_IT_PROMPT_GROUNDS = Object.freeze([
  'Grid',
  'Flat world',
  'Quick world',
  'From my world',
  'My world generation',
  'Empty sky',
  'One of my buildings',
]);

/** The tools the paragraph names (the tool strip of the Try it view). */
export const TRY_IT_PROMPT_TOOLS = Object.freeze([
  'Grow',
  'Power',
  'Water',
  'Explode',
  'Lightning',
  'Clear the area',
]);

/** The game's own commands the chat box runs (`VANILLA_COMMANDS` of `@msm/sim`, B606). */
export const TRY_IT_PROMPT_COMMANDS = Object.freeze([
  'advancement',
  'clear',
  'clone',
  'data',
  'dialog',
  'effect',
  'execute',
  'fill',
  'function',
  'give',
  'kill',
  'particle',
  'place',
  'playsound',
  'random',
  'return',
  'say',
  'schedule',
  'scoreboard',
  'setblock',
  'spawnpoint',
  'summon',
  'tag',
  'team',
  'teleport',
  'tellraw',
  'time',
  'title',
  'tp',
]);

/** The most commands one tick runs (`TICK_COMMAND_CAP` of `@msm/sim`). */
export const TRY_IT_PROMPT_TICK_COMMANDS = 10_000;

/** The longest a script call may take, in seconds (`SCRIPT_BUDGET_MS` of the script worker). */
export const TRY_IT_PROMPT_SCRIPT_SECONDS = 2;

/** The labels the paragraph quotes (the toolbar, the strip and the log of the Try it view). */
export const TRY_IT_PROMPT_LABELS = Object.freeze({
  button: 'Try it',
  play: 'Play in Minecraft',
  log: 'What happened',
  onlyInMinecraft: 'Only in Minecraft',
  runEveryTime: 'Run every time',
});

/**
 * The redstone labels (B911, ADR 0138): Try it's picker group (`REDSTONE_GROUP_TITLE`), the
 * structure preview's button, the showroom's title (`SHOWROOM_TITLE`, Help's entry) and the
 * cards' button.
 */
export const TRY_IT_PROMPT_REDSTONE = Object.freeze({
  group: 'Redstone',
  run: 'Run its redstone',
  showroom: 'Redstone showroom',
  put: 'Put it in a building',
  /** Try it's words for quasi-connectivity (`FROM_ABOVE_WORDS`, B1085). */
  fromAbove: 'powered from the block above it',
  /** The most blocks a piston pushes (`pistons.pushLimit` of both targets' redstone facts). */
  pushLimit: 12,
});

const L = TRY_IT_PROMPT_LABELS;
const A = TRY_IT_PROMPT_AREA;

export const TRY_IT = `- Try it (the "${L.button}" button, or F6) is a test area ${A.x} by ${A.z} blocks and ${A.y} high, run by MSM's own simulation, not Minecraft, on the grounds ${quoted(TRY_IT_PROMPT_GROUNDS)}. Its ${countWord(TRY_IT_PROMPT_TOOLS.length)} tools are ${quoted(TRY_IT_PROMPT_TOOLS)}: plants grow only with its Grow tool, one bone meal at a time, Power only switches a block's powered or lit look, and its Lightning tool scrapes blocks that age and powers a lightning rod. "${L.log}" lists what rules, events, scripts and commands did, and what only the game does as "${L.onlyInMinecraft}". Its chat box (T, or /) runs the project's commands and the game's ${list(TRY_IT_PROMPT_COMMANDS)} (others said by name) and the project's functions with macros, the "#minecraft:load" tag at the start and after an edit or "Clear the area", the "#minecraft:tick" tag and schedules, at most ${TRY_IT_PROMPT_TICK_COMMANDS} commands a tick, the player's health and hunger fixed; an event's run_function action (and a rule's run_function step) runs the function as the event's player, else its mob. About right: block shapes, sprinting and swimming, working screens and furnaces, mobs' goals, health and death, light and night, Minecraft's sounds (with its folder), saplings' trees, portals to a window. World generation only on "My world generation"; scripts and logic rules run in a sandbox where whatever needs the game is only said (a call over ${TRY_IT_PROMPT_SCRIPT_SECONDS} seconds is stopped; a rule's chance follows "${L.runEveryTime}" or a seeded roll). Never tell a user that Try it proved or tested a behaviour: say what it showed; the real check is "${L.play}".`;

const R = TRY_IT_PROMPT_REDSTONE;

/**
 * Redstone (B911): where it runs in the app and the showroom's contraptions, which are library
 * examples (`ExampleProject.showroom`) the helper finds with search_library.
 */
export const REDSTONE = `- Redstone runs, about right, in Try it (its "${R.group}" group) and in a building's Preview ("${R.run}"), with sticky pistons, the ${R.pushLimit}-block push limit, parts "${R.fromAbove}", item frames hung by hand, flowing water and lava, items, minecarts, TNT and sculk sensors hearing players and mobs (not sneaking). Help's "${R.showroom}" has contraptions, library examples search_library finds; "${R.put}" copies one into a building.`;
