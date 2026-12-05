/**
 * The mechanic `kit_choice` of `msm:game` (ADR 0132 D12; B885, the B880 spike's K38): players
 * choose their kit from a menu, a dialog whose buttons run `/trigger <ns>.msm_kit set <n>` (n from
 * 1, in the menu's order, as B882's `choose_kit` step presses them). The choice is kept on the
 * player's score `<ns>.msm_kit_kept`, and the chosen kit is given when the round puts them in (and
 * again when they come back after dying); a player who chose nothing gets `default_kit`. A player
 * whose role has a kit gets the role's kit instead (the round's `own_kit` tag), as with `kit_on`.
 *
 * When the menu opens:
 *
 * - `each_round`: when each round's countdown starts (between the rounds of a series too), for
 *   everyone; a player who closes it keeps the kit they had;
 * - `lobby`: when the game is back in its lobby (after a round or a match), for everyone, and when
 *   a countdown starts, for anyone who has not chosen yet.
 *
 * A countdown that opens the menu lasts at least `choose_seconds` (the `countdown` hook raises
 * `#<path>.time`); a game with no countdown starts its round at once and players choose for the
 * next one (the check says so). The trigger is read every tick while the game waits, counts down
 * or plays (a function on the shared tick tag, guarded as the round's own while the game is held,
 * K44), so a player can change their mind until the round starts: the trigger is enabled again
 * after each choice (K5: one use per enable).
 *
 * Functions under `<ns>:msm_games/game/<path>/kit_choice/`: `load` (every load: the trigger and
 * the kept choice), `tick` (the shared tick), `chose` (as the player), `open` (as the player: the
 * dialog), `countdown` (hook `countdown`), with `lobby` also `lobby` (hook `lobby`), `start` (hooks
 * `player_in` and `player_respawned`, as the player), `give` and `give/default`.
 */
import type { Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { snbtOf } from '../../kit';
import {
  gamesFunctionId,
  isRecord,
  num,
  sharedFunctionFiles,
  splitId,
  titleOf,
} from '../../shared-functions';
import { heldGuard, isHeld } from '../held';
import { kitGiveFunction, refOrUndefined } from '../names';
import type { MechanicLowering } from './index';
import {
  addGameIds,
  fillDataForm,
  IdList,
  type MechanicIds,
  mechanicBuild,
  mechanicObjective,
  namesOf,
} from './kill-pair';

/**
 * Whether the Game Studio offers `kit_choice` and its lowering is real (B885). While it was
 * `false`, a game that had it lowered nothing for it and its check reported one info problem.
 */
export const KIT_CHOICE_LISTED = true;

/** One kit of the menu, read. */
export interface KitOfferSettings {
  /** The kit's `msm:kit` id. */
  readonly kit: string;
  /** The button's words: the offer's `name`, else the kit's id in words. */
  readonly name: string;
  /** The item shown beside it. */
  readonly icon: string;
}

/** A `kit_choice` mechanic read, with its defaults and the schema's limits. */
export interface KitChoiceSettings {
  /** The kits offered, in the menu's order (2 to 8; an offer with no kit id is left out). */
  readonly kits: readonly KitOfferSettings[];
  readonly when: 'lobby' | 'each_round';
  /** The kit of a player who chose nothing, or `undefined` when none is set. */
  readonly defaultKit: string | undefined;
  /** The words of the default kit. */
  readonly defaultName: string;
  /** The least seconds a countdown that opens the menu lasts (5 to 120). */
  readonly chooseSeconds: number;
}

const ITEM = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;

/** A kit id in words: `demo:duels/bow_kit` gives "Bow Kit". */
export const kitWords = (kit: string): string => titleOf(splitId(kit).path);

/** Reads a `kit_choice` mechanic. */
export function readKitChoice(mechanic: JsonObject): KitChoiceSettings {
  const kits: KitOfferSettings[] = [];
  for (const offer of (Array.isArray(mechanic.kits) ? mechanic.kits : []).filter(isRecord)) {
    const kit = refOrUndefined(offer.kit);
    if (kit === undefined) continue;
    kits.push({
      kit,
      name: typeof offer.name === 'string' && offer.name !== '' ? offer.name : kitWords(kit),
      icon:
        typeof offer.icon === 'string' && ITEM.test(offer.icon) ? offer.icon : 'minecraft:chest',
    });
  }
  const defaultKit = refOrUndefined(mechanic.default_kit);
  return {
    kits: kits.slice(0, 8),
    when: mechanic.when === 'each_round' ? 'each_round' : 'lobby',
    defaultKit,
    defaultName:
      defaultKit === undefined
        ? ''
        : (kits.find((one) => one.kit === defaultKit)?.name ?? kitWords(defaultKit)),
    chooseSeconds: Math.min(120, Math.max(5, Math.trunc(num(mechanic.choose_seconds, 15)))),
  };
}

/** The trigger the menu's buttons set: `<ns>.msm_kit`. */
export const kitTrigger = (namespace: string): string => mechanicObjective(namespace, 'kit');

/** Each player's kept choice (the kit's number, from 1): `<ns>.msm_kit_kept`. */
export const kitKeptObjective = (namespace: string): string =>
  mechanicObjective(namespace, 'kit_kept');

/**
 * The words a player is told when they choose ("You will play with the Bow kit.") and when they
 * chose nothing ("You chose no kit: you play with the Sword kit."), for the live views.
 */
export const KIT_CHOICE_WORDS = Object.freeze({
  chose: 'You will play with the ',
  none: 'You chose no kit: you play with the ',
  after: ' kit.',
});

/** The menu's title and the button that keeps the kit a player has. */
export const KIT_MENU = Object.freeze({
  title: 'Choose a kit',
  keep: 'Keep my kit',
  body: (defaultName: string): string =>
    `Pick what you play with. If you pick nothing you get the ${defaultName} kit.`,
});

/**
 * The menu as a dialog (`minecraft:multi_action`): the words, an item and its name for each kit,
 * a button a kit and the button that keeps a player's kit. `button(n, name)` is a button's data,
 * `n` from 1; the lowering fills the target's `dialog_command_button` form, and the Studio draws
 * the same dialog with its own button data.
 */
export function kitMenuDialog(
  settings: KitChoiceSettings,
  button: (n: number, name: string) => Json,
): JsonObject {
  return {
    type: 'minecraft:multi_action',
    title: { text: KIT_MENU.title },
    body: [
      { type: 'minecraft:plain_message', contents: { text: KIT_MENU.body(settings.defaultName) } },
      ...settings.kits.map(
        (offer): Json => ({
          type: 'minecraft:item',
          item: { id: offer.icon, count: 1 },
          description: { contents: { text: offer.name } },
          show_decorations: false,
        }),
      ),
    ],
    actions: settings.kits.map((offer, i) => button(i + 1, offer.name)),
    exit_action: { label: { text: KIT_MENU.keep } },
  };
}

const fn = (name: string): string => `kit_choice/${name}`;

/** Lowers the `kit_choice` mechanic. */
export const lowerKitChoice: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = mechanicBuild(context);
  const { names, form, game, target } = build;
  const settings = readKitChoice(mechanic);
  if (settings.kits.length === 0 || settings.defaultKit === undefined) return [];
  const trigger = kitTrigger(game.namespace);
  const kept = kitKeptObjective(game.namespace);
  const run = (name: string): string => build.run(fn(name));
  const count = settings.kits.length;

  const dialog = kitMenuDialog(settings, (n, name) =>
    fillDataForm(target, 'dialog_command_button', {
      label: { text: name },
      command: form('trigger_set', { objective: trigger, value: n }),
    }),
  );
  const longer = form('if_score_run', {
    holder: names.holder('time'),
    objective: names.objective,
    range: `..${settings.chooseSeconds - 1}`,
    command: build.setHolder('time', settings.chooseSeconds),
  });
  const tell = (text: string): string => build.say('@s', text);

  const files: OutputFile[] = [
    ...build.loadFiles(fn('load'), [
      form('objective_add', { objective: trigger, criterion: 'trigger' }),
      form('objective_add', { objective: kept, criterion: 'dummy' }),
    ]),
    // The shared tick (the round's `tick` hook runs only while a round is played).
    ...sharedFunctionFiles(target, game.namespace, [
      {
        phase: 'tick',
        path: names.path(fn('tick')),
        lines: [
          ...(isHeld(build) ? [heldGuard(build)] : []),
          form('as_run', { entities: `@a[scores={${trigger}=1..}]`, command: run('chose') }),
        ],
      },
    ]),
    build.file(fn('chose'), [
      ...settings.kits.map((offer, i) =>
        form('if_score_run', {
          holder: '@s',
          objective: trigger,
          range: String(i + 1),
          command: tell(`${KIT_CHOICE_WORDS.chose}${offer.name}${KIT_CHOICE_WORDS.after}`),
        }),
      ),
      form('score_operation', {
        holders: '@s',
        objective: kept,
        score_operation: '=',
        holder_2: '@s',
        objective_2: trigger,
      }),
      form('score_set', { holders: '@s', objective: trigger, score: 0 }),
      form('score_enable', { holders: '@s', objective: trigger }),
    ]),
    build.file(fn('open'), [
      form('score_set', { holders: '@s', objective: trigger, score: 0 }),
      form('score_enable', { holders: '@s', objective: trigger }),
      form('dialog_show', { players: '@s', dialog: snbtOf(dialog) }),
    ]),
  ];

  if (settings.when === 'each_round') {
    files.push(
      build.file(fn('countdown'), [
        form('as_run', { entities: '@a', command: run('open') }),
        longer,
      ]),
    );
  } else {
    const unchosen = `@a[scores={${kept}=0}]`;
    files.push(
      build.file(fn('countdown'), [
        form('score_add', { holders: '@a', objective: kept, score: 0 }),
        form('as_run', { entities: unchosen, command: run('open') }),
        form('if_entity_run', { entities: unchosen, command: longer }),
      ]),
      build.file(fn('lobby'), [form('as_run', { entities: '@a', command: run('open') })]),
      build.onHook('lobby', fn('lobby')),
    );
  }
  files.push(build.onHook('countdown', fn('countdown')));

  // Giving: the chosen kit, else the default (the round's role kits come first).
  files.push(
    build.file(fn('start'), [
      form('if_entity_run', {
        entities: `@s[tag=${names.tag('in')},tag=!${names.tag('own_kit')}]`,
        command: run('give'),
      }),
    ]),
    build.onHook('player_in', fn('start')),
    build.onHook('player_respawned', fn('start')),
    build.file(fn('give'), [
      ...settings.kits.map((offer, i) =>
        form('if_score_run', {
          holder: '@s',
          objective: kept,
          range: String(i + 1),
          command: build.runId(kitGiveFunction(offer.kit)),
        }),
      ),
      form('unless_score_run', {
        holder: '@s',
        objective: kept,
        range: `1..${count}`,
        command: run('give/default'),
      }),
    ]),
    build.file(fn('give/default'), [
      build.runId(kitGiveFunction(settings.defaultKit)),
      tell(`${KIT_CHOICE_WORDS.none}${settings.defaultName}${KIT_CHOICE_WORDS.after}`),
    ]),
  );
  return files;
};

/** The ids the `kit_choice` mechanic writes, for `gamesGeneratedIds`. */
export const kitChoiceGeneratedIds: MechanicIds = (mechanic, element) => {
  const settings = readKitChoice(mechanic);
  if (settings.kits.length === 0 || settings.defaultKit === undefined) return {};
  const names = namesOf(element);
  const lobby = settings.when === 'lobby';
  const functions = [
    'load',
    'tick',
    'chose',
    'open',
    'countdown',
    'start',
    'give',
    'give/default',
    ...(lobby ? ['lobby'] : []),
  ];
  const hooks = ['countdown', 'player_in', 'player_respawned', ...(lobby ? ['lobby'] : [])];
  return addGameIds(
    new IdList(),
    names,
    functions.map((name) => fn(name)),
    hooks,
    true,
  )
    .add('tag/function', gamesFunctionId(names.namespace, 'tick'), 'minecraft:tick')
    .add('objective', kitTrigger(names.namespace), kitKeptObjective(names.namespace))
    .done();
};
