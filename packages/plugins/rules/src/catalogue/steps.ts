/**
 * The steps of format 1 (ADR 0082 D5), grouped as the Do picker shows them. `action` marks the
 * "(A)" steps: they compile to that format action (`action.mcdoc`) when their target matches the
 * trigger and their numbers are plain; every other step compiles to script. The HUD steps and
 * the plain explosion are ADR 0089 D7 and ADR 0090 D6 (B424).
 */
import type { SlotSpec, StepEntry, StepGroup } from './types';

const WHO: SlotSpec = { name: 'who', type: 'who', optional: true };
const WHERE: SlotSpec = { name: 'where', type: 'place', optional: true };
/** A project HUD element (ADR 0089 D7). */
const HUD: SlotSpec = { name: 'hud', type: 'hud' };

interface Spec {
  id: string;
  label: string;
  sentence: string;
  group: StepGroup;
  slots: readonly SlotSpec[];
  action?: string;
  logic?: boolean;
  needsActor?: StepEntry['needsActor'];
  defaultWho?: string;
  veryEasy?: boolean;
  triggers?: readonly string[];
  changesBlocks?: boolean;
  /** ADR 0144 D2's function table. */
  functionRoute: boolean;
  /** Absent: the step runs on a Paper server (ADR 0144 D6). */
  paper?: { readonly needs: string };
}

const step = (spec: Spec): StepEntry =>
  Object.freeze({
    id: spec.id,
    label: spec.label,
    sentence: spec.sentence,
    slots: Object.freeze([...spec.slots]),
    veryEasy: spec.veryEasy ?? true,
    group: spec.group,
    ...(spec.action === undefined ? {} : { action: spec.action }),
    logic: spec.logic ?? false,
    ...(spec.needsActor === undefined ? {} : { needsActor: spec.needsActor }),
    ...(spec.defaultWho === undefined ? {} : { defaultWho: spec.defaultWho }),
    ...(spec.triggers === undefined ? {} : { triggers: Object.freeze([...spec.triggers]) }),
    ...(spec.changesBlocks === true ? { changesBlocks: true } : {}),
    paper: spec.paper === undefined ? true : Object.freeze({ ...spec.paper }),
    functionRoute: spec.functionRoute,
  });

const COUNT: SlotSpec = { name: 'count', type: 'number', optional: true, min: 1, whole: true };
/** A loot table, vanilla or the project's (ADR 0115 D1). */
const LOOT_TABLE: SlotSpec = { name: 'loot_table', type: 'loot_table' };
/** A team: a project `msm:team` or any team by name. */
const TEAM: SlotSpec = { name: 'team', type: 'team' };
/** An objective: a project `msm:objective` or any objective by name. */
const OBJECTIVE: SlotSpec = { name: 'objective', type: 'objective' };
/** A project timer. */
const TIMER: SlotSpec = { name: 'timer', type: 'timer' };
/** A project game (ADR 0132 D1). */
const GAME: SlotSpec = { name: 'game', type: 'game' };
/**
 * A project game with the `hearts` mechanic, whose hearts score the step changes; absent, the
 * player's most health is set at once (B729).
 */
const HEARTS_GAME: SlotSpec = { name: 'game', type: 'game', optional: true, prefix: 'in' };

export const STEPS: readonly StepEntry[] = Object.freeze([
  // Players
  step({
    id: 'give_item',
    functionRoute: true,
    label: 'Give an item',
    sentence: 'give {who} {count} {item}',
    group: 'players',
    slots: [WHO, COUNT, { name: 'item', type: 'item' }],
    action: 'give_item',
    defaultWho: 'player',
  }),
  step({
    id: 'take_item',
    functionRoute: true,
    label: 'Take an item away',
    sentence: 'take {count} {item} from {who}',
    group: 'players',
    slots: [COUNT, { name: 'item', type: 'item' }, WHO],
    defaultWho: 'player',
  }),
  step({
    id: 'heal',
    functionRoute: false,
    label: 'Heal',
    sentence: 'heal {who} by {amount} half hearts',
    group: 'players',
    slots: [WHO, { name: 'amount', type: 'number', min: 0 }],
    action: 'heal',
    defaultWho: 'player',
  }),
  step({
    id: 'hurt',
    functionRoute: true,
    label: 'Hurt',
    sentence: 'hurt {who} by {amount} half hearts',
    group: 'players',
    slots: [WHO, { name: 'amount', type: 'number', min: 0 }],
    action: 'damage',
    defaultWho: 'player',
  }),
  step({
    id: 'feed',
    functionRoute: false,
    label: 'Feed',
    sentence: 'feed {who} {food} food',
    group: 'players',
    slots: [
      WHO,
      { name: 'food', type: 'number', min: 0 },
      { name: 'saturation', type: 'number', optional: true, min: 0 },
    ],
    defaultWho: 'player',
  }),
  step({
    id: 'give_experience',
    functionRoute: true,
    label: 'Give experience',
    sentence: 'give {who} {amount} experience {levels}',
    group: 'players',
    slots: [
      WHO,
      { name: 'amount', type: 'number' },
      {
        name: 'levels',
        type: 'choice',
        optional: true,
        choices: [
          { value: false, label: 'points' },
          { value: true, label: 'levels' },
        ],
      },
    ],
    defaultWho: 'player',
  }),
  step({
    id: 'set_game_mode',
    functionRoute: true,
    label: 'Set the game mode',
    sentence: 'put {who} in {mode} mode',
    group: 'players',
    slots: [
      WHO,
      {
        name: 'mode',
        type: 'choice',
        choices: [
          { value: 'survival', label: 'Survival' },
          { value: 'creative', label: 'Creative' },
          { value: 'adventure', label: 'Adventure' },
          { value: 'spectator', label: 'Spectator' },
        ],
      },
    ],
    defaultWho: 'player',
  }),
  step({
    id: 'teleport',
    functionRoute: true,
    label: 'Teleport',
    sentence: 'teleport {who} {to}',
    group: 'players',
    slots: [WHO, { name: 'to', type: 'place' }],
    defaultWho: 'player',
  }),
  step({
    id: 'launch',
    functionRoute: false,
    label: 'Launch',
    sentence: 'launch {who} {direction} with strength {strength}',
    group: 'players',
    slots: [
      WHO,
      {
        name: 'direction',
        type: 'choice',
        optional: true,
        choices: [
          { value: 'look', label: 'the way they look' },
          { value: 'horizontal', label: 'forwards along the ground' },
          { value: 'up', label: 'straight up' },
        ],
      },
      { name: 'strength', type: 'number', min: 0, max: 10 },
      { name: 'up', type: 'number', optional: true, min: -10, max: 10 },
    ],
    action: 'launch',
    defaultWho: 'player',
  }),
  step({
    id: 'show_message',
    functionRoute: true,
    label: 'Show a chat message',
    sentence: 'show {who} the message {text}',
    group: 'players',
    slots: [WHO, { name: 'text', type: 'text' }],
    defaultWho: 'player',
  }),
  step({
    id: 'show_title',
    functionRoute: true,
    label: 'Show a title',
    sentence: 'show {who} the title {title}',
    group: 'players',
    slots: [
      WHO,
      { name: 'title', type: 'text' },
      { name: 'subtitle', type: 'text', optional: true },
    ],
    defaultWho: 'player',
  }),
  step({
    id: 'show_action_bar',
    functionRoute: true,
    label: 'Show text above the hotbar',
    sentence: 'show {who} {text} above the hotbar',
    group: 'players',
    slots: [WHO, { name: 'text', type: 'text' }],
    defaultWho: 'player',
  }),
  step({
    id: 'show_hud',
    functionRoute: false,
    paper: { needs: "Showing something on the screen needs MSM's Fabric mod." },
    label: 'Show on screen',
    sentence: 'show {hud} to {who}',
    group: 'players',
    slots: [HUD, WHO],
    action: 'show_hud',
    defaultWho: 'player',
  }),
  step({
    id: 'hide_hud',
    functionRoute: false,
    paper: { needs: "Hiding something on the screen needs MSM's Fabric mod." },
    label: 'Hide from the screen',
    sentence: 'hide {hud} from {who}',
    group: 'players',
    slots: [HUD, WHO],
    action: 'hide_hud',
    defaultWho: 'player',
  }),
  step({
    id: 'set_hud',
    functionRoute: false,
    paper: { needs: "Changing what the screen shows needs MSM's Fabric mod." },
    label: 'Show a number on screen',
    sentence: 'set {hud} to {value} {text} for {who}',
    group: 'players',
    slots: [
      HUD,
      { name: 'value', type: 'number', optional: true },
      { name: 'text', type: 'text', optional: true },
      WHO,
    ],
    action: 'set_hud',
    defaultWho: 'player',
  }),
  step({
    id: 'give_effect',
    functionRoute: true,
    label: 'Give an effect',
    sentence: 'give {who} {effect} {level} for {seconds}',
    group: 'players',
    slots: [
      WHO,
      { name: 'effect', type: 'effect' },
      { name: 'level', type: 'number', optional: true, min: 1, max: 256, whole: true },
      { name: 'seconds', type: 'seconds', min: 0 },
    ],
    action: 'apply_effect',
    defaultWho: 'player',
  }),
  step({
    id: 'remove_effect',
    functionRoute: true,
    label: 'Remove an effect',
    sentence: 'remove {effect} from {who}',
    group: 'players',
    slots: [{ name: 'effect', type: 'effect' }, WHO],
    defaultWho: 'player',
  }),
  // Dialogs and statistics (ADR 0111 D4, D6; Script API 1.7 `Player.openDialog`, `addStat`).
  step({
    id: 'open_dialog',
    functionRoute: true,
    label: 'Open a dialog',
    sentence: 'open the dialog {dialog} for {who}',
    group: 'players',
    slots: [{ name: 'dialog', type: 'dialog' }, WHO],
    action: 'open_dialog',
    defaultWho: 'player',
  }),
  step({
    id: 'add_to_stat',
    functionRoute: false,
    label: 'Add to a statistic',
    sentence: 'add {amount} to {stat} for {who}',
    group: 'players',
    slots: [
      { name: 'amount', type: 'number', min: 0, whole: true },
      { name: 'stat', type: 'stat' },
      WHO,
    ],
    defaultWho: 'player',
  }),
  // Loot, teams and spawn points (ADR 0115 D1): commands of `TargetFacts.commands.forms`.
  step({
    id: 'give_loot',
    functionRoute: true,
    label: 'Give from a loot table',
    sentence: 'give {who} what {loot_table} rolls',
    group: 'players',
    slots: [WHO, LOOT_TABLE],
    defaultWho: 'player',
  }),
  step({
    id: 'join_team',
    functionRoute: true,
    label: 'Join a team',
    sentence: 'put {who} on {team}',
    group: 'players',
    slots: [WHO, TEAM],
    defaultWho: 'player',
  }),
  step({
    id: 'leave_team',
    functionRoute: true,
    label: 'Leave the team',
    sentence: 'take {who} off their team',
    group: 'players',
    slots: [WHO],
    defaultWho: 'player',
  }),
  // Games (ADR 0132; B729): hearts, kits and a round, through the games kinds' functions.
  step({
    id: 'set_most_hearts',
    functionRoute: true,
    label: 'Set most hearts',
    sentence: 'set the most hearts of {who} to {hearts} {game}',
    group: 'players',
    slots: [WHO, { name: 'hearts', type: 'number', min: 1, max: 512, whole: true }, HEARTS_GAME],
    defaultWho: 'player',
  }),
  step({
    id: 'add_most_hearts',
    functionRoute: true,
    label: 'Add to most hearts',
    sentence: 'add {hearts} to the most hearts of {who} {game}',
    group: 'players',
    slots: [{ name: 'hearts', type: 'number', min: -512, max: 512, whole: true }, WHO, HEARTS_GAME],
    defaultWho: 'player',
  }),
  step({
    id: 'give_kit',
    functionRoute: true,
    label: 'Give a kit',
    sentence: 'give {who} {kit}',
    group: 'players',
    slots: [WHO, { name: 'kit', type: 'kit' }],
    defaultWho: 'player',
  }),
  step({
    id: 'take_out_of_game',
    functionRoute: true,
    label: 'Take out of the game',
    sentence: 'take {who} out of {game}',
    group: 'players',
    slots: [WHO, GAME],
    defaultWho: 'player',
  }),
  step({
    id: 'set_spawn_point',
    functionRoute: true,
    label: "Set the player's spawn point",
    sentence: 'set the spawn point of {who} {where}',
    group: 'players',
    slots: [WHO, WHERE],
    defaultWho: 'player',
  }),
  // World
  step({
    id: 'place_block',
    functionRoute: true,
    label: 'Place a block',
    sentence: 'place {block} {where}',
    group: 'world',
    slots: [{ name: 'block', type: 'block' }, WHERE],
    action: 'set_block_state',
    changesBlocks: true,
  }),
  step({
    id: 'remove_block',
    functionRoute: true,
    label: 'Remove a block',
    sentence: 'remove the block {where}',
    group: 'world',
    slots: [
      WHERE,
      {
        name: 'drop_items',
        type: 'choice',
        optional: true,
        choices: [
          { value: false, label: 'without drops' },
          { value: true, label: 'with drops' },
        ],
      },
    ],
    changesBlocks: true,
  }),
  step({
    id: 'spawn_mob',
    functionRoute: true,
    label: 'Spawn a mob',
    sentence: 'spawn {count} {mob} {where}',
    group: 'world',
    slots: [{ ...COUNT, max: 100 }, { name: 'mob', type: 'mob' }, WHERE],
  }),
  step({
    id: 'drop_item',
    functionRoute: true,
    label: 'Drop an item',
    sentence: 'drop {count} {item} {where}',
    group: 'world',
    slots: [{ ...COUNT, max: 64 }, { name: 'item', type: 'item' }, WHERE],
  }),
  step({
    id: 'explode',
    functionRoute: false,
    label: 'Make an explosion',
    sentence: 'make an explosion of power {power} {where}',
    group: 'world',
    slots: [
      { name: 'power', type: 'number', min: 0, max: 10 },
      WHERE,
      {
        name: 'fire',
        type: 'choice',
        optional: true,
        choices: [
          { value: false, label: 'without fire' },
          { value: true, label: 'with fire' },
        ],
      },
      {
        name: 'break_blocks',
        type: 'choice',
        optional: true,
        choices: [
          { value: true, label: 'breaking blocks' },
          { value: false, label: 'without breaking blocks' },
        ],
      },
    ],
    action: 'explode',
    changesBlocks: true,
  }),
  step({
    id: 'set_weather',
    functionRoute: true,
    label: 'Set the weather',
    sentence: 'set the weather to {weather} {seconds}',
    group: 'world',
    slots: [
      {
        name: 'weather',
        type: 'choice',
        choices: [
          { value: 'clear', label: 'clear' },
          { value: 'rain', label: 'rain' },
          { value: 'thunder', label: 'thunder' },
        ],
      },
      { name: 'seconds', type: 'seconds', optional: true, min: 0, max: 1000000, prefix: 'for' },
    ],
  }),
  // A game rule of the world (ADR 0111 D5; Script API 1.7 `World.setGameRule`).
  step({
    id: 'set_game_rule',
    functionRoute: true,
    label: 'Set a game rule',
    sentence: 'set the game rule {game_rule} to {value}',
    group: 'world',
    slots: [
      { name: 'game_rule', type: 'game_rule' },
      { name: 'value', type: 'game_rule_value' },
    ],
  }),
  step({
    id: 'run_function',
    functionRoute: true,
    label: 'Run a function',
    sentence: 'run the function {function}',
    group: 'world',
    slots: [{ name: 'function', type: 'function' }],
    action: 'run_function',
  }),
  step({
    id: 'run_command',
    functionRoute: true,
    label: 'Run a command',
    sentence: 'run the command {command}',
    group: 'world',
    slots: [{ name: 'command', type: 'text' }],
    veryEasy: false,
  }),
  step({
    id: 'light_portal',
    functionRoute: false,
    paper: { needs: "Lighting a portal needs MSM's Fabric mod." },
    label: 'Light a portal',
    sentence: 'light {portal} {where}',
    group: 'world',
    slots: [{ name: 'portal', type: 'block' }, WHERE],
    action: 'light_portal',
  }),
  // Loot, structures, areas, the world spawn and border (ADR 0115 D1).
  step({
    id: 'drop_loot',
    functionRoute: true,
    label: 'Drop from a loot table',
    sentence: 'drop what {loot_table} rolls {where}',
    group: 'world',
    slots: [LOOT_TABLE, WHERE],
  }),
  step({
    id: 'place_structure',
    functionRoute: true,
    label: 'Place a structure',
    sentence: 'place the structure {structure} {where} {rotation} {mirror}',
    group: 'world',
    slots: [
      { name: 'structure', type: 'structure' },
      WHERE,
      {
        name: 'rotation',
        type: 'choice',
        optional: true,
        choices: [
          { value: 'none', label: 'as it was saved' },
          { value: 'clockwise_90', label: 'turned right' },
          { value: '180', label: 'turned round' },
          { value: 'counterclockwise_90', label: 'turned left' },
        ],
      },
      {
        name: 'mirror',
        type: 'choice',
        optional: true,
        choices: [
          { value: 'none', label: 'not mirrored' },
          { value: 'left_right', label: 'mirrored left to right' },
          { value: 'front_back', label: 'mirrored front to back' },
        ],
      },
    ],
    changesBlocks: true,
  }),
  step({
    id: 'reset_area',
    functionRoute: true,
    label: 'Reset an area',
    sentence: 'reset {area}',
    group: 'world',
    slots: [{ name: 'area', type: 'area' }],
    changesBlocks: true,
  }),
  step({
    id: 'set_world_spawn',
    functionRoute: true,
    label: 'Set the world spawn',
    sentence: 'set the world spawn {where}',
    group: 'world',
    slots: [WHERE],
  }),
  step({
    id: 'set_world_border',
    functionRoute: true,
    label: 'Set the world border',
    sentence: 'set the world border to {width} blocks wide {seconds} {center}',
    group: 'world',
    slots: [
      { name: 'width', type: 'number', min: 1, max: 59999968 },
      { name: 'seconds', type: 'seconds', optional: true, min: 0, max: 86400, prefix: 'over' },
      { name: 'center', type: 'place', optional: true, prefix: 'centred' },
    ],
  }),
  // Sounds and particles
  step({
    id: 'play_sound',
    functionRoute: true,
    label: 'Play a sound',
    sentence: 'play {sound} {where}',
    group: 'sounds',
    slots: [
      { name: 'sound', type: 'sound' },
      WHERE,
      { name: 'volume', type: 'number', optional: true, min: 0 },
      { name: 'pitch', type: 'number', optional: true, min: 0 },
    ],
    action: 'play_sound',
  }),
  step({
    id: 'spawn_particles',
    functionRoute: true,
    label: 'Spawn particles',
    sentence: 'spawn {count} {particle} {where}',
    group: 'sounds',
    slots: [
      { name: 'count', type: 'number', optional: true, min: 1, max: 1000, whole: true },
      { name: 'particle', type: 'particle' },
      WHERE,
      { name: 'spread', type: 'number', optional: true, min: 0 },
      { name: 'speed', type: 'number', optional: true, min: 0 },
    ],
    action: 'spawn_particle',
  }),
  // Mobs
  step({
    id: 'play_animation',
    functionRoute: false,
    paper: { needs: "Playing an animation needs MSM's Fabric mod." },
    label: 'Play an animation',
    sentence: 'play the animation {animation} on the mob',
    group: 'mobs',
    slots: [
      { name: 'animation', type: 'text' },
      { name: 'controller', type: 'text', optional: true },
    ],
    action: 'play_animation',
    needsActor: 'mob',
  }),
  // Looks and block animations (ADR 0142 D12, Script API 1.9): the mob's `msm:variants` and
  // the block's `msm:display` model.
  step({
    id: 'set_variant',
    functionRoute: false,
    paper: { needs: "Changing how a mob looks needs MSM's Fabric mod." },
    label: 'Change how the mob looks',
    sentence: 'change how the mob looks {variant}',
    group: 'mobs',
    slots: [{ name: 'variant', type: 'text', optional: true, prefix: 'to the variant' }],
    action: 'set_variant',
    needsActor: 'mob',
  }),
  step({
    id: 'play_block_animation',
    functionRoute: false,
    paper: { needs: "Playing a block's animation needs MSM's Fabric mod." },
    label: "Play the block's animation",
    sentence: "play the block's animation {animation} {where}",
    group: 'world',
    slots: [{ name: 'animation', type: 'text' }, WHERE],
    action: 'play_block_animation',
  }),
  step({
    id: 'remove_mob',
    functionRoute: false,
    label: 'Remove the mob',
    sentence: 'remove {who}',
    group: 'mobs',
    slots: [WHO],
    defaultWho: 'mob',
  }),
  // Fire (ADR 0127 D1): `data merge entity` of the entity's `Fire` ticks; players are skipped,
  // as no command can light a player.
  step({
    id: 'set_on_fire',
    functionRoute: true,
    label: 'Set on fire',
    sentence: 'set {who} on fire for {seconds}',
    group: 'mobs',
    slots: [WHO, { name: 'seconds', type: 'seconds', min: 0, max: 1000 }],
    defaultWho: 'mob',
  }),
  // Riding (Script API 1.6 `Entity.ride` and `dismount`, B458); nothing rides a player.
  step({
    id: 'ride',
    functionRoute: true,
    label: 'Ride something',
    sentence: 'make {who} ride {mount}',
    group: 'mobs',
    slots: [WHO, { name: 'mount', type: 'who' }],
    defaultWho: 'player',
  }),
  step({
    id: 'dismount',
    functionRoute: true,
    label: 'Get off',
    sentence: 'make {who} get off what they ride',
    group: 'mobs',
    slots: [WHO],
    defaultWho: 'player',
  }),
  step({
    id: 'show_boss_bar',
    functionRoute: true,
    label: 'Show a boss bar',
    sentence: 'show the boss bar {bar} to {who}',
    group: 'mobs',
    slots: [
      { name: 'bar', type: 'text' },
      WHO,
      { name: 'title', type: 'text', optional: true },
      { name: 'value', type: 'number', optional: true },
      { name: 'max', type: 'number', optional: true },
      {
        name: 'color',
        type: 'choice',
        optional: true,
        choices: ['pink', 'blue', 'red', 'green', 'yellow', 'purple', 'white'].map((value) => ({
          value,
          label: value,
        })),
      },
      {
        name: 'visible',
        type: 'choice',
        optional: true,
        choices: [
          { value: true, label: 'shown' },
          { value: false, label: 'hidden' },
        ],
      },
    ],
    defaultWho: 'every_player',
  }),
  // Logic
  step({
    id: 'if',
    functionRoute: true,
    label: 'If ... otherwise ...',
    sentence: 'if these hold, then these steps, otherwise those',
    group: 'logic',
    slots: [],
    logic: true,
  }),
  step({
    id: 'repeat',
    functionRoute: true,
    label: 'Repeat',
    sentence: 'repeat {times} times',
    group: 'logic',
    slots: [{ name: 'times', type: 'number', min: 1, max: 100, whole: true }],
    logic: true,
  }),
  step({
    id: 'for_each_player',
    functionRoute: true,
    label: 'For each player',
    sentence: 'for each player {radius}',
    group: 'logic',
    slots: [{ name: 'radius', type: 'number', optional: true, min: 1, max: 64, whole: true }],
    logic: true,
  }),
  // Weighted choices, compiled in the script (ADR 0115 D1): each step of `do` is one choice.
  step({
    id: 'pick_random',
    functionRoute: true,
    label: 'Pick one at random',
    sentence: 'pick one of these at random',
    group: 'logic',
    slots: [],
    logic: true,
  }),
  step({
    id: 'wait',
    functionRoute: false,
    label: 'Wait',
    sentence: 'wait {seconds}',
    group: 'logic',
    slots: [{ name: 'seconds', type: 'seconds', min: 0.05, max: 3600 }],
  }),
  step({
    id: 'stop_normal_action',
    functionRoute: false,
    label: 'Stop the normal action',
    sentence: 'stop the normal action',
    group: 'logic',
    slots: [],
  }),
  // The placing and explosion events' own stops (ADR 0096 D3, D5).
  step({
    id: 'stop_placing',
    functionRoute: false,
    label: 'Stop the placing',
    sentence: 'stop the placing',
    group: 'logic',
    slots: [],
    triggers: ['any_block_placed'],
  }),
  step({
    id: 'stop_explosion',
    functionRoute: false,
    label: 'Stop the explosion',
    sentence: 'stop the explosion',
    group: 'logic',
    slots: [],
    triggers: ['explosion'],
  }),
  step({
    id: 'keep_blocks_safe',
    functionRoute: false,
    label: 'Keep the blocks safe',
    sentence: 'keep the blocks safe',
    group: 'logic',
    slots: [],
    triggers: ['explosion'],
  }),
  // Counters
  step({
    id: 'set_counter',
    functionRoute: false,
    label: 'Set a counter',
    sentence: 'set {counter} to {amount}',
    group: 'counters',
    slots: [
      { name: 'counter', type: 'counter' },
      { name: 'amount', type: 'number' },
    ],
  }),
  step({
    id: 'add_to_counter',
    functionRoute: false,
    label: 'Add to a counter',
    sentence: 'add {amount} to {counter}',
    group: 'counters',
    slots: [
      { name: 'amount', type: 'number' },
      { name: 'counter', type: 'counter' },
    ],
  }),
  step({
    id: 'take_from_counter',
    functionRoute: false,
    label: 'Take from a counter',
    sentence: 'take {amount} from {counter}',
    group: 'counters',
    slots: [
      { name: 'amount', type: 'number' },
      { name: 'counter', type: 'counter' },
    ],
  }),
  // Scores and timers (ADR 0115 D1, D6): scoreboard scores, apart from the counters.
  step({
    id: 'set_score',
    functionRoute: true,
    label: 'Set a score',
    sentence: 'set the {objective} score of {who} to {amount}',
    group: 'counters',
    slots: [WHO, OBJECTIVE, { name: 'amount', type: 'number', whole: true }],
    defaultWho: 'player',
  }),
  step({
    id: 'add_to_score',
    functionRoute: true,
    label: 'Add to a score',
    sentence: 'add {amount} to the {objective} score of {who}',
    group: 'counters',
    slots: [{ name: 'amount', type: 'number', min: 0, whole: true }, WHO, OBJECTIVE],
    defaultWho: 'player',
  }),
  step({
    id: 'start_timer',
    functionRoute: true,
    label: 'Start a timer',
    sentence: 'start {timer}',
    group: 'counters',
    slots: [TIMER],
  }),
  step({
    id: 'stop_timer',
    functionRoute: true,
    label: 'Stop a timer',
    sentence: 'stop {timer}',
    group: 'counters',
    slots: [TIMER],
  }),
  // A game's round (ADR 0132 D1; B724's `start` and `end`).
  step({
    id: 'start_game',
    functionRoute: true,
    label: 'Start the game',
    sentence: 'start a round of {game}',
    group: 'counters',
    slots: [GAME],
  }),
  step({
    id: 'end_game',
    functionRoute: true,
    label: 'End the game',
    sentence: 'end the round of {game} {winners}',
    group: 'counters',
    slots: [GAME, { name: 'winners', type: 'who', optional: true, prefix: 'won by' }],
  }),
]);
