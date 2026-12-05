/**
 * The helpers every part of a game's lowering writes its lines with (B724): the game read once
 * ({@link GameModel}), its names ({@link GameNames}) and short ways to fill the target's command
 * forms (`target.commands.forms`, plugin API 1.22.0 to 1.27.0). Every command goes through
 * {@link fillForm}; nothing here writes command text of its own.
 */
import type {
  CommandFormName,
  Element,
  OutputFile,
  ResourceLocation,
  TargetFacts,
} from '@msm/plugin-api';
import { gameRoundObjective } from '../main-lobby/index';
import {
  dataOf,
  fillForm,
  functionFile,
  GamesLoweringError,
  hookTagFile,
  runHook,
  textComponent,
} from '../shared-functions';
import type { GameLoweringContext } from './mechanics/index';
import {
  GAME_STATES,
  type GameHook,
  type GameModel,
  type GameNames,
  gameNames,
  readGame,
} from './names';

/** A round's state by name. */
export type GameState = keyof typeof GAME_STATES;

/**
 * What a round changed that a game may keep on purpose (`Game.keeps`, ADR 0132 D11, the B880
 * spike's K46): a round puts everything else back when it ends or is stopped (B883).
 */
export type KeptChange = 'border' | 'display_slots' | 'spawn_points' | 'summoned';

/** The kept changes the schema names (`KeptChange` of `games.mcdoc`). */
export const KEPT_CHANGES: readonly KeptChange[] = Object.freeze([
  'border',
  'display_slots',
  'spawn_points',
  'summoned',
]);

const ELEMENT_ID = /^[a-z0-9_.-]+:[a-z0-9_.-]+(\/[a-z0-9_.-]+)*$/;

/** What a part of a game's lowering writes with. */
export interface GameBuild {
  readonly game: GameModel;
  readonly names: GameNames;
  readonly target: TargetFacts;
  /**
   * The main lobby the game is listed on (`Game.behind`, written by the main lobby's expander,
   * ADR 0132 D10): a game behind one starts held and plays once chosen (B883, `held.ts`).
   */
  readonly behind: string | undefined;
  /**
   * The objective each player's round number is kept on (K15: a player whose number is not the
   * round's joined in the middle): the game's own `<ns>.msm_round.<path>` behind a main lobby
   * (K44: one game's number made another's `late` fire), else `<ns>.msm_game`.
   */
  readonly players: string;
  /** Whether the game keeps `change` when a round ends (`Game.keeps`). */
  keeps(change: KeptChange): boolean;
  /**
   * A command form filled with its last value left out, for the query a form's first words make
   * (`gamerule <rule>` of `game_rule`, `scoreboard objectives setdisplay <slot>` of
   * `objective_display`): the form must end in that placeholder. Every such line is checked
   * offline on both targets with the rest.
   */
  formWithout(
    name: CommandFormName,
    values: Readonly<Record<string, string | number | boolean>>,
    last: string,
  ): string;
  /** Fills one of the target's command forms. */
  form(name: CommandFormName, values: Readonly<Record<string, string | number | boolean>>): string;
  /** The line that runs the game's function `name`. */
  run(name: string): string;
  /** The line that runs a function by id (or a `#` tag). */
  runId(id: ResourceLocation | string): string;
  /** The line that runs the game's hook tag. */
  hook(hook: GameHook): string;
  /** `command` when the round is in `state` (or one of the states of a range such as `0..1`). */
  ifState(state: GameState | string, command: string): string;
  /** Sets a holder of the game on its objective. */
  setHolder(name: string, score: number): string;
  /**
   * Counts `entities` into a holder of the game: set to 0 first, so the count is 0 when none
   * is found whatever `execute store` does with a test that fails.
   */
  count(name: string, entities: string): string[];
  /** A tellraw of a plain text to `players`. */
  say(players: string, text: string): string;
  /** The game's function file `name`. */
  file(name: string, lines: readonly string[]): OutputFile;
  /** The game's hook tag file, empty or with `values`. */
  hookFile(hook: GameHook, values?: readonly string[]): OutputFile;
}

const cache = new WeakMap<Element, WeakMap<TargetFacts, GameBuild>>();

/** The build helpers of the game being lowered (made once per element and target). */
export function gameBuild(context: GameLoweringContext): GameBuild {
  const { element, target } = context;
  const byTarget = cache.get(element) ?? new WeakMap<TargetFacts, GameBuild>();
  cache.set(element, byTarget);
  const known = byTarget.get(target);
  if (known !== undefined) return known;
  const game = readGame(element);
  const names = gameNames(game.namespace, game.path);
  const form: GameBuild['form'] = (name, values) => fillForm(target, name, values);
  const data = dataOf(element.data);
  const behind =
    typeof data.behind === 'string' && ELEMENT_ID.test(data.behind) ? data.behind : undefined;
  const kept = new Set(
    Array.isArray(data.keeps)
      ? data.keeps.filter((one): one is KeptChange =>
          (KEPT_CHANGES as readonly unknown[]).includes(one),
        )
      : [],
  );
  const formWithout: GameBuild['formWithout'] = (name, values, last) => {
    const marker = '\u0000';
    const filled = form(name, { ...values, [last]: marker });
    // A form with no placeholders at all (the generated ids' stand-in target) is kept whole.
    if (!filled.includes(marker)) return filled;
    if (!filled.endsWith(marker)) {
      throw new GamesLoweringError(`The command form "${name}" does not end in <${last}>.`);
    }
    return filled.slice(0, -marker.length).trimEnd();
  };
  const build: GameBuild = {
    game,
    names,
    target,
    behind,
    players: behind === undefined ? names.objective : gameRoundObjective(game.namespace, game.path),
    keeps: (change) => kept.has(change),
    formWithout,
    form,
    run: (name) => form('run_function', { function: names.fn(name) }),
    runId: (id) => form('run_function', { function: id }),
    hook: (hook) => runHook(target, game.namespace, names.path(hook)),
    ifState: (state, command) =>
      form('if_score_run', {
        holder: names.holder('state'),
        objective: names.objective,
        range: state in GAME_STATES ? GAME_STATES[state as GameState] : state,
        command,
      }),
    setHolder: (name, score) =>
      form('score_set', { holders: names.holder(name), objective: names.objective, score }),
    count: (name, entities) => [
      form('score_set', { holders: names.holder(name), objective: names.objective, score: 0 }),
      form('store_result_score_if_entity', {
        holder: names.holder(name),
        objective: names.objective,
        entities,
      }),
    ],
    say: (players, text) => form('tellraw', { players, text: textComponent(text) }),
    file: (name, lines) => functionFile(target, game.namespace, names.path(name), lines),
    hookFile: (hook, values = []) => hookTagFile(target, game.namespace, names.path(hook), values),
  };
  byTarget.set(target, build);
  return build;
}
