/**
 * What a round script is made of (B728, ADR 0132 D10): a short timed list of practice players'
 * actions for one game type, read against the game itself (`facts.ts`), so a script plays the
 * user's own game with its own numbers and places. Players are named (`Alex`) or found by what
 * the game made of them: a role it dealt or the team it put them on.
 *
 * B745 adds the steps batch 2's games need (practice players 2): walk into a box or a team's
 * area and stop; use or hit a thing; shoot an arrow at a player or a thing; `/trigger` with a
 * value, say ready, pick in a dialog (a vote); use an item; place a block. Each has words of its
 * own ({@link stepWords}: "Sam is ready.", "Ann voted 4 for Bob’s plot.") for a step with no
 * caption. A game whose lobby has team areas or a ready rule starts from its lobby
 * (`run.ts`): the players walk into their teams' areas and say ready before the script's clock
 * starts, so a script's times still count from the round's start.
 */

import type { RoundFacts, WorldBox, WorldPos } from './facts';

/** A player a step names: by name, by a role the game dealt, or beside another on a team. */
export type PlayerRef =
  | string
  | { readonly role: string; readonly index?: number }
  | { readonly teamOf: string; readonly other?: boolean; readonly index?: number };

/** A place a step names. */
export type ScriptPlace =
  | { readonly pos: WorldPos }
  | { readonly area: string }
  | { readonly near: PlayerRef; readonly dx?: number; readonly dz?: number }
  /** The bed of a player's team (the game's `team_base`). */
  | { readonly bedOf: PlayerRef }
  /** B745: the middle of a box of world positions, on its lowest blocks. */
  | { readonly box: WorldBox }
  /** B745: the lobby's area of a team (by element id or scoreboard name), or of a player's team. */
  | { readonly teamArea: string | { readonly of: PlayerRef } };

/** What an arrow is shot at: a player, or the nearest thing of a type. */
export type ScriptTarget = PlayerRef | { readonly thing: string };

/** What a step does: a practice player's action with references, or the round's start. */
export type ScriptAction =
  | { readonly do: 'start' }
  | {
      readonly do: 'join';
      readonly who: string;
      readonly at?: ScriptPlace;
      /** A team by scoreboard name, or the team of the game's base at that index. */
      readonly team?: string | { readonly base: number };
    }
  | { readonly do: 'leave'; readonly who: PlayerRef }
  | { readonly do: 'walk'; readonly who: PlayerRef; readonly to: ScriptPlace }
  | { readonly do: 'hit'; readonly who: PlayerRef; readonly target: PlayerRef }
  | { readonly do: 'knock_out'; readonly who: PlayerRef; readonly by: PlayerRef }
  | { readonly do: 'break_under'; readonly who: PlayerRef; readonly target: PlayerRef }
  | { readonly do: 'break'; readonly who: PlayerRef; readonly at: ScriptPlace }
  | { readonly do: 'hit_thing'; readonly who: PlayerRef; readonly type: string }
  | { readonly do: 'type'; readonly who: PlayerRef; readonly line: string }
  /** B745: stops walking. */
  | { readonly do: 'stop'; readonly who: PlayerRef }
  /** B745: uses (right-clicks) the nearest thing of a type, such as an interaction. */
  | { readonly do: 'use_thing'; readonly who: PlayerRef; readonly type: string }
  /** B745: shoots an arrow at a player or the nearest thing of a type. */
  | {
      readonly do: 'shoot';
      readonly who: PlayerRef;
      readonly target: ScriptTarget;
      readonly damage?: number;
    }
  /** B745: `/trigger <objective>` (a scoreboard name), with `set` and a value when given. */
  | {
      readonly do: 'trigger';
      readonly who: PlayerRef;
      readonly objective: string;
      readonly value?: number;
    }
  /** B745: says ready (or, with `false`, not ready) by the lobby's trigger. */
  | { readonly do: 'ready'; readonly who: PlayerRef; readonly ready?: boolean }
  /**
   * B745: picks `choice` in a dialog and presses `button` (a vote): the dialog given, one by id,
   * else the last one opened. `for` names whose build or plot the pick is about, for its words.
   */
  | {
      readonly do: 'pick';
      readonly who: PlayerRef;
      readonly choice?: string | number;
      readonly button?: number | string;
      readonly dialog?: { readonly [key: string]: unknown } | string;
      readonly for?: PlayerRef;
    }
  /** B745: uses an item from the hotbar (right-click in the air: a carrot on a stick). */
  | { readonly do: 'use'; readonly who: PlayerRef; readonly item: string }
  /** B745: places a block at a place. */
  | {
      readonly do: 'place';
      readonly who: PlayerRef;
      readonly at: ScriptPlace;
      readonly block: string;
    };

/** One step of a round script. */
export interface RoundScriptStep {
  /** When the step happens, in ticks from the start of the round. */
  readonly at: number;
  readonly action: ScriptAction;
  /** What the step shows while it plays, in plain words ("Alex takes a heart from Sam"). */
  readonly caption?: string;
}

/** A round script: who plays, and the steps of one type's practice round, in order. */
export interface RoundScript {
  /** The game type it plays (`msm:game`'s `type`). */
  readonly type: string;
  /** The type's starter id in the library (`bed-wars`). */
  readonly starter: string;
  /** The practice players it brings, in the order they join. */
  readonly players: readonly string[];
  /** The steps for this game, read from its own mechanics and places. */
  steps(facts: RoundFacts): readonly RoundScriptStep[];
  /**
   * The places a headless round fits in the 48 by 48 test area, when not all of the game's
   * (a game wider than the area plays where these are).
   */
  focus?(facts: RoundFacts): readonly WorldPos[];
}

/** The action names of {@link ScriptAction}, for the tests and the notes of later briefs. */
export const SCRIPT_ACTIONS: readonly ScriptAction['do'][] = Object.freeze([
  'start',
  'join',
  'leave',
  'walk',
  'hit',
  'knock_out',
  'break_under',
  'break',
  'hit_thing',
  'type',
  'stop',
  'use_thing',
  'shoot',
  'trigger',
  'ready',
  'pick',
  'use',
  'place',
]);

/** An item or block id in words: `minecraft:carrot_on_a_stick` to "carrot on a stick". */
export const idWords = (id: string): string =>
  id
    .slice(id.indexOf(':') + 1)
    .replaceAll('/', ' ')
    .replaceAll('_', ' ');

/**
 * The words a step says when it has no caption of its own (B745), with players named as the
 * round has them (`name`); `undefined` for steps that say nothing by themselves.
 */
export function stepWords(
  action: ScriptAction,
  name: (ref: PlayerRef) => string | undefined,
): string | undefined {
  if (!('who' in action)) return undefined;
  const actor = typeof action.who === 'string' ? action.who : name(action.who);
  if (actor === undefined) return undefined;
  switch (action.do) {
    case 'ready':
      return action.ready === false ? `${actor} is not ready.` : `${actor} is ready.`;
    case 'pick': {
      const whose = action.for === undefined ? undefined : name(action.for);
      if (action.choice === undefined) return `${actor} picked.`;
      return whose === undefined
        ? `${actor} picked ${String(action.choice)}.`
        : `${actor} voted ${String(action.choice)} for ${whose}’s plot.`;
    }
    case 'shoot': {
      const target =
        typeof action.target === 'object' && 'thing' in action.target
          ? `the ${idWords(action.target.thing)}`
          : name(action.target as PlayerRef);
      return target === undefined ? undefined : `${actor} shoots at ${target}.`;
    }
    case 'trigger':
      return action.value === undefined
        ? `${actor} types /trigger ${action.objective}.`
        : `${actor} types /trigger ${action.objective} set ${action.value}.`;
    case 'use':
      return `${actor} uses a ${idWords(action.item)}.`;
    case 'use_thing':
      return `${actor} uses the ${idWords(action.type)}.`;
    case 'place':
      return `${actor} places ${idWords(action.block)}.`;
    case 'stop':
      return `${actor} stops.`;
    default:
      return undefined;
  }
}

/**
 * A script of the lobby alone (B745, the Lobby section's live view): `players` join and start
 * from the lobby (walking into their teams' areas and saying ready, `run.ts`); no round steps.
 */
export function lobbyScript(type: string, players: readonly string[]): RoundScript {
  return {
    type,
    starter: 'lobby',
    players,
    steps: () => players.map((who) => ({ at: 0, action: { do: 'join', who } as const })),
  };
}

/** A number of a mechanic's data, or `fallback`. */
export function numberIn(data: unknown, key: string, fallback: number): number {
  if (typeof data !== 'object' || data === null) return fallback;
  const value = (data as Record<string, unknown>)[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
