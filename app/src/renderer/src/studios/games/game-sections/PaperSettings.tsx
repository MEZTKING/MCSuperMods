/**
 * The Paper settings of a game (ADR 0134 D5, D10; B785's format, controls by B788), each under
 * **More options** of the section it changes (ADR 0130 D3), with one sentence and "Only on a Paper
 * server": the game's own three in **Players and rounds** (`protect_blocks`, `no_death_screen`,
 * `fresh_world`), the hearts' `real_time_ban` in **When someone has no hearts left**, and
 * `chest_menu` on each shop in **Shops** and on **Choosing a kit**.
 *
 * Each is off when absent; turning the last one of an `on_paper` off takes the whole `on_paper`
 * away, so a game that uses none is byte for byte what it was. A setting the game cannot take
 * (a fresh world with own islands, kept changes or a main lobby; a real-time ban when nobody is
 * kept out; a chest menu on a trader) shows why in place of its box, or, when it is on anyway,
 * keeps its box so it can be turned off (the plugin validators say the same in Things to fix).
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { CheckField } from '../../blocks-items/parts';
import { type JsonObject, listOf, objectOf, textOf } from '../games-model';
import {
  At,
  type GameParts,
  type GamePath,
  type MechanicProps,
  mechanicPointer,
  pointerOf,
} from './fields';

/** The words under every Paper setting. */
export const ONLY_ON_PAPER = 'Only on a Paper server with this game’s plugin.';

/** The settings an `on_paper` may hold, by where it is. */
const GAME_SETTINGS = ['protect_blocks', 'no_death_screen', 'fresh_world'] as const;

/**
 * `on_paper` with `key` turned on or off: `undefined` when no setting of `keys` is left on (the
 * whole `on_paper` goes), else the object without the key when off.
 */
export function withPaperSetting(
  current: Json | undefined,
  key: string,
  on: boolean,
  keys: readonly string[],
): JsonObject | undefined {
  const next: JsonObject = { ...objectOf(current) };
  if (on) next[key] = true;
  else delete next[key];
  return keys.some((one) => next[one] === true) ? next : undefined;
}

/** One Paper setting: its box, its sentence and "Only on a Paper server". */
function PaperBox(props: {
  label: string;
  sentence: string;
  checked: boolean;
  /** Why the game cannot take it now, or `null`. */
  notNow: string | null;
  field: string;
  pointer: string;
  testId: string;
  onChange(on: boolean): void;
}) {
  const offered = props.notNow === null || props.checked;
  return (
    <At field={props.field} pointer={props.pointer}>
      {offered && (
        <CheckField
          label={props.label}
          checked={props.checked}
          testId={props.testId}
          onChange={props.onChange}
        />
      )}
      <p className="pl-6 text-xs" data-testid={`${props.testId}-words`}>
        {props.notNow ?? props.sentence}
      </p>
      <p className="pl-6 text-muted text-xs" data-testid={`${props.testId}-only`}>
        {ONLY_ON_PAPER}
      </p>
    </At>
  );
}

/** Why a game cannot be played in a fresh world each round, or `null`. */
export function freshWorldNotNow(game: JsonObject): string | null {
  if (listOf(game.mechanics).some((one) => objectOf(one).type === 'own_islands')) {
    return 'A fresh world each round is not offered here: players own islands in this world, so it has to stay.';
  }
  if (listOf(game.keeps).length > 0) {
    return 'A fresh world each round is not offered here: a round keeps some of its changes, so the world has to stay.';
  }
  if (textOf(game.behind) !== '') {
    return 'A fresh world each round is not offered here: a main lobby shares this world with other games.';
  }
  return null;
}

/** The game's own three Paper settings, in **Players and rounds**' More options. */
export function GamePaperSettings(props: { parts: GameParts }) {
  const { parts } = props;
  const onPaper = objectOf(parts.game.on_paper);
  const set = (key: string, on: boolean): void =>
    parts.set(['on_paper'], withPaperSetting(parts.game.on_paper, key, on, GAME_SETTINGS));
  return (
    <fieldset className="flex flex-col gap-1" data-testid="game-paper">
      <legend className="text-sm">On a Paper server</legend>
      <PaperBox
        label="Keep blocks safe"
        sentence="Players break and place blocks only where the game allows it. Without the plugin, the game keeps blocks safe with adventure mode and the tools it gives."
        checked={onPaper.protect_blocks === true}
        notNow={null}
        field="on_paper.protect_blocks"
        pointer="/on_paper/protect_blocks"
        testId="game-paper-protect-blocks"
        onChange={(on) => set('protect_blocks', on)}
      />
      <PaperBox
        label="No death screen"
        sentence="A player who dies in a round goes straight on, with no death screen to click through."
        checked={onPaper.no_death_screen === true}
        notNow={null}
        field="on_paper.no_death_screen"
        pointer="/on_paper/no_death_screen"
        testId="game-paper-no-death-screen"
        onChange={(on) => set('no_death_screen', on)}
      />
      <PaperBox
        label="A fresh world each round"
        sentence="At the end of each round, the game's world is put back as it was: the blocks the round changed, chests and things left lying about."
        checked={onPaper.fresh_world === true}
        notNow={freshWorldNotNow(parts.game)}
        field="on_paper.fresh_world"
        pointer="/on_paper/fresh_world"
        testId="game-paper-fresh-world"
        onChange={(on) => set('fresh_world', on)}
      />
    </fieldset>
  );
}

/** The hearts' real-time ban, in **When someone has no hearts left**' More options. */
export function HeartsPaperSetting(props: MechanicProps) {
  const data = props.mechanic.data;
  const atZero = textOf(data.at_zero) || 'spectate';
  return (
    <PaperBox
      label="Ban for real time"
      sentence="A player kept out is banned from the server for that long, counted even while the server is off."
      checked={objectOf(data.on_paper).real_time_ban === true}
      notNow={
        atZero === 'kept_out'
          ? null
          : 'A ban for real time needs players kept out when they have no hearts left.'
      }
      field="mechanics[hearts].on_paper.real_time_ban"
      pointer={mechanicPointer(props, ['on_paper', 'real_time_ban'])}
      testId="game-hearts-paper-ban"
      onChange={(on) =>
        props.parts.set(
          ['mechanics', props.mechanic.index, 'on_paper'],
          withPaperSetting(data.on_paper, 'real_time_ban', on, ['real_time_ban']),
        )
      }
    />
  );
}

/** A menu's chest menu: a shop's (not a trader's) or the kit choice's. */
export function ChestMenuSetting(props: {
  parts: GameParts;
  /** The shop or the kit choice mechanic. */
  value: JsonObject;
  /** Its path in the game. */
  path: GamePath;
  field: string;
  testId: string;
  /** Whether it is a trader (which has its own trading screen). */
  trader?: boolean;
}) {
  const on = objectOf(props.value.on_paper).chest_menu === true;
  return (
    <PaperBox
      label="A chest menu"
      sentence="Players click items in a chest menu in place of the buttons the game shows."
      checked={on}
      notNow={
        props.trader === true
          ? 'A trader has its own trading screen, so it has no chest menu. Show the shop as a menu to use one.'
          : null
      }
      field={props.field}
      pointer={pointerOf([...props.path, 'on_paper', 'chest_menu'])}
      testId={props.testId}
      onChange={(next) =>
        props.parts.set(
          [...props.path, 'on_paper'],
          withPaperSetting(props.value.on_paper, 'chest_menu', next, ['chest_menu']),
        )
      }
    />
  );
}
