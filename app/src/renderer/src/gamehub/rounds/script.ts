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
 *
 * B882 adds batch 3's steps (practice players 3), each also offered in Try it's panel: carry a
 * flag from a team's base to their own (`carry`), stand on a hill for some seconds (`hold`),
 * mine in a mine (`mine`), sell by the trigger or the sell area (`sell`), rank up, choose a kit,
 * go home, and choose a game on the main lobby by its pad, its menu or a vote (`choose_game`).
 * Their places name the mechanics' own (`{ flagOf }`, `{ baseOf }`, `{ hill }`, `{ mine }`,
 * `{ sellArea }`, `{ pad }`). What they lead to is said by the runner as it happens ("Ann took
 * the red flag.", "Sam sold 64 stone for 128.", `run.ts` and `facts.ts`'s marks).
 */

import {
  kitChoicesOf,
  type MainLobbyFacts,
  type RoundFacts,
  splitId,
  type WorldBox,
  type WorldPos,
} from './facts';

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
  | { readonly teamArea: string | { readonly of: PlayerRef } }
  /** B882: the base a team's flag stands in (by element id or scoreboard name). */
  | { readonly flagOf: string }
  /** B882: the flag base of a team, or of a player's own team (where a flag is captured). */
  | { readonly baseOf: string | { readonly of: PlayerRef } }
  /** B882: a hill of the `hill` mechanic, by its place in the list (0 is the first). */
  | { readonly hill: number }
  /** B882: a mine of the `mines` mechanic, by name or area id. */
  | { readonly mine: string }
  /** B882: the `selling` mechanic's sell area. */
  | { readonly sellArea: true }
  /** B882: a game's pad on the main lobby (by game id or name). */
  | { readonly pad: string };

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
    }
  /**
   * B882: walks to `from` (a flag's base: the game hands them the flag) and, once there, on to
   * `to` (their own base: a capture). `thing` is what they carry, in words ("the red flag").
   */
  | {
      readonly do: 'carry';
      readonly who: PlayerRef;
      readonly from: ScriptPlace;
      readonly to: ScriptPlace;
      readonly thing?: string;
    }
  /** B882: walks onto a place (a hill) and stays `seconds`, then steps off it. */
  | {
      readonly do: 'hold';
      readonly who: PlayerRef;
      readonly at: ScriptPlace;
      readonly seconds: number;
    }
  /** B882: mines `count` blocks (8 by default) of a box from the top (a mine). */
  | {
      readonly do: 'mine';
      readonly who: PlayerRef;
      readonly at: ScriptPlace;
      readonly count?: number;
    }
  /** B882: sells by `/trigger <ns>.msm_sell` (the default) or by walking into the sell area. */
  | { readonly do: 'sell'; readonly who: PlayerRef; readonly by?: 'trigger' | 'area' }
  /** B882: `/trigger <ns>.msm_rankup`. */
  | { readonly do: 'rank_up'; readonly who: PlayerRef }
  /** B882: presses a kit's button in the kit menu (`/trigger <ns>.msm_kit set <n>`, n from 1). */
  | { readonly do: 'choose_kit'; readonly who: PlayerRef; readonly kit: string }
  /** B882: `/trigger <ns>.msm_home`. */
  | { readonly do: 'go_home'; readonly who: PlayerRef }
  /**
   * B882: chooses a game on the main lobby: by walking onto its pad, by the menu (the button runs
   * `/trigger <lobby ns>.msm_pick set <n>`) or by a vote (`<lobby ns>.msm_game_vote set <n>`),
   * n from 1 in the lobby's list; `by` defaults to the lobby's own way.
   */
  | {
      readonly do: 'choose_game';
      readonly who: PlayerRef;
      readonly game: string;
      readonly by?: 'pad' | 'menu' | 'vote';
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
  /**
   * B889: the steps of a match's later round `round` (2 on), from the moment it plays, for a
   * game that plays a match of several rounds (the `series` mechanic); `undefined` or empty when
   * the script has none for it. The runner's match mode (`RoundPlayer`'s `match`) plays them.
   */
  laterRound?(facts: RoundFacts, round: number): readonly RoundScriptStep[] | undefined;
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
  'carry',
  'hold',
  'mine',
  'sell',
  'rank_up',
  'choose_kit',
  'go_home',
  'choose_game',
]);

/** A kit's place in a game's kit menu (from 0), by its id or name; -1 when it is not offered. */
export function kitIndex(facts: RoundFacts, kit: string): number {
  return kitChoicesOf(facts).findIndex((one) => one.kit === kit || one.name === kit);
}

/** A game's place on the main lobby (from 0), by its id or name; -1 when it is not there. */
export function lobbyGameIndex(lobby: MainLobbyFacts, game: string): number {
  return lobby.games.findIndex((one) => one.game === game || one.name === game);
}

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
  facts?: RoundFacts,
  lobby?: MainLobbyFacts,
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
    case 'carry':
      return `${actor} goes for ${action.thing ?? 'the flag'}.`;
    case 'hold':
      return `${actor} stands on the hill for ${action.seconds} ${action.seconds === 1 ? 'second' : 'seconds'}.`;
    case 'mine':
      return `${actor} mines.`;
    case 'sell':
      return action.by === 'area' ? `${actor} walks in to sell.` : `${actor} sells.`;
    case 'rank_up':
      return `${actor} ranks up.`;
    case 'choose_kit': {
      const kit =
        facts === undefined ? undefined : kitChoicesOf(facts)[kitIndex(facts, action.kit)];
      return `${actor} chose the ${kit?.name ?? idWords(action.kit)} kit.`;
    }
    case 'go_home':
      return `${actor} goes home.`;
    case 'choose_game': {
      const game =
        lobby === undefined ? undefined : lobby.games[lobbyGameIndex(lobby, action.game)];
      const words = game?.name ?? idWords(splitId(action.game).path);
      const by = action.by ?? (lobby?.choose === 'vote' ? 'vote' : undefined);
      return by === 'vote' ? `${actor} voted for ${words}.` : `${actor} chose ${words}.`;
    }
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
